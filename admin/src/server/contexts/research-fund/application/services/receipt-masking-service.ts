import "server-only";
import { paintMaskingLabels } from "@/server/contexts/research-fund/application/services/masking-label-painter";
import type { DocumentMime } from "@/server/contexts/research-fund/domain/models/document-format";
import { DocumentMaskingPolicy } from "@/server/contexts/research-fund/domain/models/document-masking";
import type {
  MaskingRegion,
  RasterImage,
} from "@/server/contexts/research-fund/domain/models/masking-region";
import {
  type PageText,
  PageTextPolicy,
} from "@/server/contexts/research-fund/domain/models/page-text";
import type {
  DocumentRasterCodec,
  RasterDocument,
} from "@/server/contexts/research-fund/domain/repositories/document-raster-codec.interface";
import type { PageTextReader } from "@/server/contexts/research-fund/domain/repositories/page-text-reader.interface";
import type { PersonalInfoRegionDetector } from "@/server/contexts/research-fund/domain/repositories/personal-info-region-detector.interface";
import type { PersonalInfoTextSelector } from "@/server/contexts/research-fund/domain/repositories/personal-info-text-selector.interface";
import { locateMaskingTargets } from "@/server/contexts/research-fund/domain/services/masking-target-locator";
import { findRuleMaskingTargets } from "@/server/contexts/research-fund/domain/services/personal-info-masking-rules";

/**
 * LLM に渡すページ画像の長辺と画像トークン数（28 × 28 画素で 1 トークン）の上限。
 * どちらかを超えると API 側で縮小され、返る座標がずれる。標準解像度のモデルに切り替えても収まる値にしている
 */
const DETECTION_MAX_EDGE = 1568;
const DETECTION_MAX_TOKENS = 1568;
const DETECTION_PATCH = 28;
/**
 * LLM が答えた座標で塗るときに、矩形の四辺に足す余白（ページ画像の長辺に対する割合）。
 * 読み取った文字に塗る対象が見つからなかったときだけ使う。LLM の座標は行がずれることがあるので、広めに塗る（#2234）
 */
const FALLBACK_PADDING_RATIO = 0.012;

/** 書類のページ数が黒塗りできる上限を超えている。message はドメインが返した却下理由 */
export class MaskingPageLimitError extends Error {
  constructor(
    readonly pageCount: number,
    reason: string,
  ) {
    super(reason);
  }
}

/**
 * 書類（PDF・JPEG・PNG）の個人情報を黒塗りした PDF を作る。
 * 下の文字が残らないよう、全ページを画像にしてから塗り、画像だけの PDF に組み直す。
 *
 * 塗った箇所には、塗った情報の種類の名前（「電話番号」など）を描く（#2236）。
 *
 * 何を塗るかは LLM と規則（形や見出しで決まる個人情報。#2235）が決め、どこを塗るかは書類から読み取った文字の位置で決める（#2234）。
 * 文字情報を持つ PDF はその文字を、画像とスキャンした PDF はサーバー内の OCR で読み取った文字を使う。
 * LLM が塗ると答えた文字列が読み取った文字に見つからないページは、漏らさないよう LLM の座標でも広めに塗る。
 *
 * メモリがページ数に比例しないよう、1 ページずつ描画・塗り・PDF への追加を済ませてから次のページに進む。
 * DB・Storage には触れず、バイト列を受け取って返す。
 */
export class ReceiptMaskingService {
  constructor(
    private readonly codec: DocumentRasterCodec,
    private readonly reader: PageTextReader,
    private readonly selector: PersonalInfoTextSelector,
    private readonly fallbackDetector: PersonalInfoRegionDetector,
  ) {}

  /** instruction は書類ごとの黒塗りへの追加の指示（#1867）。全ページの判定に添える */
  async mask(document: {
    bytes: Uint8Array;
    mime: DocumentMime;
    instruction?: string | null;
  }): Promise<{ bytes: Uint8Array; mime: "application/pdf"; regionCount: number }> {
    const source = await this.codec.open(document);
    try {
      // LLM を呼ぶ前に、ページを描画せずに分かるページ数で断る
      const pageLimit = DocumentMaskingPolicy.pageLimitRejection(source.pageCount);
      if (pageLimit !== null) throw new MaskingPageLimitError(source.pageCount, pageLimit);
      const pdf = await this.codec.createImagePdf();
      let regionCount = 0;
      // ページを順に処理し、LLM への同時リクエストを増やさない
      for (let index = 0; index < source.pageCount; index += 1) {
        const page = await source.renderPage(index);
        regionCount += await this.maskPage(source, page, index, document.instruction ?? null);
        await pdf.addPage(page);
      }
      return { bytes: await pdf.save(), mime: "application/pdf", regionCount };
    } finally {
      source.close();
    }
  }

  /** ページ画像の個人情報を塗る（渡した画像をそのまま塗る）。塗った箇所の数を返す */
  private async maskPage(
    source: RasterDocument,
    page: RasterImage,
    index: number,
    instruction: string | null,
  ): Promise<number> {
    const text = await this.readText(source, page, index);
    const preview = this.codec.shrink(page, detectionMaxEdge(page));
    const jpeg = this.codec.toJpeg(preview);
    const pageRegions = await withPageError(index, async () => {
      const selected = await this.selector.select({
        jpeg,
        lines: text.lines.map((line) => PageTextPolicy.lineText(line)),
        instruction,
      });
      // 形や見出しで決まる個人情報は、LLM の答えに関わらず規則でも塗る（#2235）。どちらか一方でも塗るとした箇所は塗る
      const targets = [...selected, ...findRuleMaskingTargets(text)];
      const located = locateMaskingTargets(text, targets, page);
      if (located.unresolved.length === 0) return located.regions;
      // 読み取った文字に見つからない塗る対象があった。塗らずに済ませると漏れるので、LLM の座標でも広めに塗る
      const fallback = await this.fallbackDetector.detect({
        jpeg,
        width: preview.width,
        height: preview.height,
        instruction,
      });
      return [
        ...located.regions,
        ...toPageRegions(fallback, preview, page, FALLBACK_PADDING_RATIO),
      ];
    });
    fillRegions(page, pageRegions);
    paintMaskingLabels(page, pageRegions);
    return pageRegions.length;
  }

  /** ページの文字とその位置。PDF に十分な文字が埋め込まれていればそれを、無ければ OCR で読み取る */
  private async readText(
    source: RasterDocument,
    page: RasterImage,
    index: number,
  ): Promise<PageText> {
    const embedded = await source.readEmbeddedText(index);
    if (PageTextPolicy.isEmbeddedTextUsable(embedded)) return embedded;
    try {
      return await this.reader.read(page);
    } catch (error) {
      // 塗る位置が分からないまま元の書類を返すことはしない
      throw new Error(`Failed to read text on page ${index + 1}: ${errorMessage(error)}`);
    }
  }
}

/** 塗る箇所が分からないまま元の書類を返すことはしないので、判定の失敗はページ番号を付けて投げ直す */
async function withPageError<T>(index: number, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    throw new Error(`Failed to detect personal info on page ${index + 1}: ${errorMessage(error)}`);
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * LLM に渡すために縮める長辺を、長辺と画像トークン数の両方の上限に収まるよう決める。
 * 縮めた大きさは shrink と同じ丸め方で求める
 */
export function detectionMaxEdge(page: { width: number; height: number }): number {
  const longEdge = Math.max(page.width, page.height);
  let edge = Math.min(DETECTION_MAX_EDGE, longEdge);
  while (edge > DETECTION_PATCH) {
    const ratio = edge / longEdge;
    const width = Math.max(1, Math.round(page.width * ratio));
    const height = Math.max(1, Math.round(page.height * ratio));
    const tokens = Math.ceil(width / DETECTION_PATCH) * Math.ceil(height / DETECTION_PATCH);
    if (tokens <= DETECTION_MAX_TOKENS) break;
    edge -= 1;
  }
  return edge;
}

/**
 * 縮小画像の座標で返った矩形を元のページ画像の座標に直し、余白（ページ画像の長辺に対する paddingRatio の割合）を足してページ内に収める。
 * 幅・高さが 0 以下になるものは捨てる。矩形が持つ座標以外の値（表示する種類の名前など）はそのまま残す。
 */
export function toPageRegions<T extends MaskingRegion>(
  regions: T[],
  from: { width: number; height: number },
  to: { width: number; height: number },
  paddingRatio: number,
): T[] {
  const scaleX = to.width / from.width;
  const scaleY = to.height / from.height;
  const padding = Math.ceil(Math.max(to.width, to.height) * paddingRatio);
  return regions.flatMap((region) => {
    const left = Math.max(0, Math.floor(region.x * scaleX) - padding);
    const top = Math.max(0, Math.floor(region.y * scaleY) - padding);
    const right = Math.min(to.width, Math.ceil((region.x + region.width) * scaleX) + padding);
    const bottom = Math.min(to.height, Math.ceil((region.y + region.height) * scaleY) + padding);
    if (right <= left || bottom <= top) return [];
    return [{ ...region, x: left, y: top, width: right - left, height: bottom - top }];
  });
}

/**
 * 画像の矩形の範囲を黒で塗る。ページ 1 枚分の複製を持たないよう、渡した画像をそのまま書き換える。
 * 矩形はページ内に収まっている前提
 */
export function fillRegions(image: RasterImage, regions: MaskingRegion[]): void {
  const { rgba } = image;
  for (const region of regions) {
    for (let y = region.y; y < region.y + region.height; y += 1) {
      const rowStart = (y * image.width + region.x) * 4;
      for (let i = 0; i < region.width; i += 1) {
        const offset = rowStart + i * 4;
        rgba[offset] = 0;
        rgba[offset + 1] = 0;
        rgba[offset + 2] = 0;
        rgba[offset + 3] = 255;
      }
    }
  }
}
