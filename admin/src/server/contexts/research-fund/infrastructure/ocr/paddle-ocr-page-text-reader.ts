import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import * as ort from "onnxruntime-web";
import type {
  MaskingRegion,
  RasterImage,
} from "@/server/contexts/research-fund/domain/models/masking-region";
import type {
  PageText,
  TextChar,
  TextLine,
} from "@/server/contexts/research-fund/domain/models/page-text";
import type { PageTextReader } from "@/server/contexts/research-fund/domain/repositories/page-text-reader.interface";

// why: Vercel の関数には import をたどれるファイルしか含まれないので、next.config.ts の outputFileTracingIncludes にも同じパスを書く
const MODEL_DIR = join(process.cwd(), "node_modules/pdfmarkdown-ppocrv5-models");
const DETECTION_MODEL = "detection/PP-OCRv5_mobile_det_infer.ort";
const RECOGNITION_MODEL = "recognition/PP-OCRv5_mobile_rec_infer.onnx";
const RECOGNITION_DICT = "recognition/ppocrv5_dict.txt";

// why: 検出のメモリと時間は画素数に比例する（2560 では WASM のメモリが約 800MB 増えた）。6pt の文字の行も検出できる範囲で抑えている。モデルの入力の都合で 32 の倍数にする
const DETECTION_MAX_SIDE = 1920;
// why: PaddleOCR の既定値（det_db_thresh）に合わせる
const DETECTION_PIXEL_THRESHOLD = 0.3;
// why: PaddleOCR の既定値（det_db_box_thresh）に合わせる
const DETECTION_BOX_THRESHOLD = 0.6;
// why: PaddleOCR の既定値（det_db_unclip_ratio）に合わせる。モデルは文字の芯だけを検出するので、広げて文字全体を囲む
const DETECTION_UNCLIP_RATIO = 1.5;
const DETECTION_MIN_SIZE = 3;
// why: PP-OCRv5 の認識モデルの入力の高さ
const RECOGNITION_HEIGHT = 48;
const RECOGNITION_MAX_WIDTH = 3200;
// why: PaddleOCR の既定値（drop_score）に合わせる
const RECOGNITION_MIN_SCORE = 0.5;

interface Models {
  detection: ort.InferenceSession;
  recognition: ort.InferenceSession;
  dict: string[];
}

let models: Promise<Models> | null = null;

function loadModels(): Promise<Models> {
  if (models === null) {
    models = (async () => {
      // why: Vercel の関数で動かすため、WASM 版のランタイムをスレッド無しで使う
      ort.env.wasm.numThreads = 1;
      const [detection, recognition, dict] = await Promise.all([
        readFile(join(MODEL_DIR, DETECTION_MODEL)).then((bytes) =>
          ort.InferenceSession.create(bytes),
        ),
        readFile(join(MODEL_DIR, RECOGNITION_MODEL)).then((bytes) =>
          ort.InferenceSession.create(bytes),
        ),
        readFile(join(MODEL_DIR, RECOGNITION_DICT), "utf8"),
      ]);
      // why: 辞書のファイルには、モデルの出力のクラスに対応しない空行がある
      return { detection, recognition, dict: dict.split("\n").filter((line) => line.length > 0) };
    })();
    models.catch(() => {
      models = null;
    });
  }
  return models;
}

export class PaddleOcrPageTextReader implements PageTextReader {
  async read(image: RasterImage): Promise<PageText> {
    const { detection, recognition, dict } = await loadModels();
    const boxes = await detectTextBoxes(detection, image);
    const lines: TextLine[] = [];
    for (const box of boxes) {
      const line = await recognizeLine(recognition, dict, image, box);
      if (line !== null) lines.push(line);
    }
    return { lines };
  }
}

async function detectTextBoxes(
  session: ort.InferenceSession,
  image: RasterImage,
): Promise<MaskingRegion[]> {
  const scale = Math.min(1, DETECTION_MAX_SIDE / Math.max(image.width, image.height));
  const width = Math.max(32, Math.round((image.width * scale) / 32) * 32);
  const height = Math.max(32, Math.round((image.height * scale) / 32) * 32);
  const input = toTensorData(
    image,
    { x: 0, y: 0, width: image.width, height: image.height },
    width,
    height,
    {
      // why: PaddleOCR の検出の前処理と同じ値にする
      mean: [0.485, 0.456, 0.406],
      std: [0.229, 0.224, 0.225],
    },
  );
  const output = await session.run({
    [session.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, height, width]),
  });
  const probability = output[session.outputNames[0]].data as Float32Array;
  const regions = findRegions(probability, width, height);
  const scaleX = image.width / width;
  const scaleY = image.height / height;
  return regions
    .flatMap((region) => {
      const left = Math.max(0, Math.floor(region.x * scaleX));
      const top = Math.max(0, Math.floor(region.y * scaleY));
      const right = Math.min(image.width, Math.ceil((region.x + region.width) * scaleX));
      const bottom = Math.min(image.height, Math.ceil((region.y + region.height) * scaleY));
      if (right - left < 2 || bottom - top < 2) return [];
      return [{ x: left, y: top, width: right - left, height: bottom - top }];
    })
    .sort((a, b) => sortKey(a, b));
}

function sortKey(a: MaskingRegion, b: MaskingRegion): number {
  const centerA = a.y + a.height / 2;
  const centerB = b.y + b.height / 2;
  const sameRow = Math.abs(centerA - centerB) < Math.min(a.height, b.height) / 2;
  return sameRow ? a.x - b.x : centerA - centerB;
}

export function findRegions(
  probability: Float32Array,
  width: number,
  height: number,
): MaskingRegion[] {
  const visited = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  const regions: MaskingRegion[] = [];
  for (let start = 0; start < probability.length; start += 1) {
    if (visited[start] || probability[start] <= DETECTION_PIXEL_THRESHOLD) continue;
    visited[start] = 1;
    let size = 1;
    stack[0] = start;
    let [left, top, right, bottom] = [width, height, 0, 0];
    let sum = 0;
    let count = 0;
    while (size > 0) {
      const index = stack[--size];
      const x = index % width;
      const y = (index - x) / width;
      sum += probability[index];
      count += 1;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
      const neighbors = [
        x > 0 ? index - 1 : -1,
        x < width - 1 ? index + 1 : -1,
        y > 0 ? index - width : -1,
        y < height - 1 ? index + width : -1,
      ];
      for (const neighbor of neighbors) {
        if (neighbor < 0 || visited[neighbor] || probability[neighbor] <= DETECTION_PIXEL_THRESHOLD)
          continue;
        visited[neighbor] = 1;
        stack[size++] = neighbor;
      }
    }
    const boxWidth = right - left + 1;
    const boxHeight = bottom - top + 1;
    if (Math.min(boxWidth, boxHeight) < DETECTION_MIN_SIZE) continue;
    if (sum / count < DETECTION_BOX_THRESHOLD) continue;
    // why: PaddleOCR の unclip と同じ計算（面積 × 割合 ÷ 周長）で広げる
    const distance = (boxWidth * boxHeight * DETECTION_UNCLIP_RATIO) / (2 * (boxWidth + boxHeight));
    regions.push({
      x: left - distance,
      y: top - distance,
      width: boxWidth + distance * 2,
      height: boxHeight + distance * 2,
    });
  }
  return regions;
}

async function recognizeLine(
  session: ort.InferenceSession,
  dict: string[],
  image: RasterImage,
  box: MaskingRegion,
): Promise<TextLine | null> {
  const width = Math.min(
    RECOGNITION_MAX_WIDTH,
    Math.max(RECOGNITION_HEIGHT / 4, Math.round((RECOGNITION_HEIGHT * box.width) / box.height)),
  );
  const input = toTensorData(image, box, width, RECOGNITION_HEIGHT, {
    mean: [0.5, 0.5, 0.5],
    std: [0.5, 0.5, 0.5],
  });
  const output = await session.run({
    [session.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, RECOGNITION_HEIGHT, width]),
  });
  const tensor = output[session.outputNames[0]];
  const [, steps, classes] = tensor.dims;
  if (classes !== dict.length + 1)
    throw new Error(
      `OCR dictionary size mismatch: ${dict.length + 1} classes expected, got ${classes}`,
    );
  const decoded = decodeCtc(tensor.data as Float32Array, steps, classes);
  if (decoded.length === 0) return null;
  const score = decoded.reduce((total, char) => total + char.score, 0) / decoded.length;
  if (score < RECOGNITION_MIN_SCORE) return null;
  const centers = decoded.map((char) => box.x + ((char.center + 0.5) / steps) * box.width);
  const chars: TextChar[] = decoded.map((char, index) => {
    const left =
      index === 0
        ? Math.max(box.x, centers[0] - halfGap(centers, 0))
        : (centers[index - 1] + centers[index]) / 2;
    const right =
      index === decoded.length - 1
        ? Math.min(box.x + box.width, centers[index] + halfGap(centers, index))
        : (centers[index] + centers[index + 1]) / 2;
    return {
      text: dict[char.classIndex - 1],
      box: { x: left, y: box.y, width: Math.max(0, right - left), height: box.height },
    };
  });
  return { chars };
}

function halfGap(centers: number[], index: number): number {
  if (centers.length < 2) return Number.POSITIVE_INFINITY;
  const neighbor = index === 0 ? centers[1] : centers[index - 1];
  return Math.abs(centers[index] - neighbor) / 2;
}

// why: CTC の出力では、続く同じクラスが 1 文字を、クラス 0（blank）が文字の無い時刻を表す
export function decodeCtc(
  probabilities: Float32Array,
  steps: number,
  classes: number,
): { classIndex: number; center: number; score: number }[] {
  const chars: { classIndex: number; center: number; score: number }[] = [];
  let previous = 0;
  let runStart = 0;
  for (let step = 0; step <= steps; step += 1) {
    let best = 0;
    let bestScore = 0;
    if (step < steps) {
      bestScore = -1;
      const offset = step * classes;
      for (let c = 0; c < classes; c += 1) {
        const value = probabilities[offset + c];
        if (value > bestScore) {
          bestScore = value;
          best = c;
        }
      }
    }
    if (step === steps || best !== previous) {
      if (previous !== 0) {
        const last = chars[chars.length - 1];
        last.center = (runStart + step - 1) / 2;
      }
      if (step < steps && best !== 0)
        chars.push({ classIndex: best, center: step, score: bestScore });
      runStart = step;
      previous = best;
    } else if (best !== 0) {
      const last = chars[chars.length - 1];
      last.score = Math.max(last.score, bestScore);
    }
  }
  return chars;
}

function toTensorData(
  image: RasterImage,
  region: MaskingRegion,
  width: number,
  height: number,
  normalize: { mean: number[]; std: number[] },
): Float32Array {
  const data = new Float32Array(3 * width * height);
  const plane = width * height;
  const scaleX = region.width / width;
  const scaleY = region.height / height;
  for (let y = 0; y < height; y += 1) {
    const sourceY = Math.min(image.height - 1, Math.max(0, region.y + (y + 0.5) * scaleY - 0.5));
    const y0 = Math.floor(sourceY);
    const y1 = Math.min(image.height - 1, y0 + 1);
    const fy = sourceY - y0;
    for (let x = 0; x < width; x += 1) {
      const sourceX = Math.min(image.width - 1, Math.max(0, region.x + (x + 0.5) * scaleX - 0.5));
      const x0 = Math.floor(sourceX);
      const x1 = Math.min(image.width - 1, x0 + 1);
      const fx = sourceX - x0;
      for (let c = 0; c < 3; c += 1) {
        // why: PaddleOCR のモデルは、OpenCV で読んだ BGR の順の画像を入力にしている
        const channel = 2 - c;
        const top =
          image.rgba[(y0 * image.width + x0) * 4 + channel] * (1 - fx) +
          image.rgba[(y0 * image.width + x1) * 4 + channel] * fx;
        const bottom =
          image.rgba[(y1 * image.width + x0) * 4 + channel] * (1 - fx) +
          image.rgba[(y1 * image.width + x1) * 4 + channel] * fx;
        const value = (top * (1 - fy) + bottom * fy) / 255;
        data[c * plane + y * width + x] = (value - normalize.mean[c]) / normalize.std[c];
      }
    }
  }
  return data;
}
