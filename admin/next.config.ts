import type { NextConfig } from "next";

/** 公開用の版を作る Route Handler が実行時に読むファイル（PDFium と OCR の WASM、OCR のモデル） */
const DOCUMENT_MASKING_FILES = [
  "./node_modules/@hyzyla/pdfium/dist/pdfium.wasm",
  "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs",
  "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm",
  "./node_modules/pdfmarkdown-ppocrv5-models/detection/*.ort",
  "./node_modules/pdfmarkdown-ppocrv5-models/recognition/*",
];

const nextConfig: NextConfig = {
  // srcディレクトリは自動的に認識されます

  // next dev は AI エージェントを検知すると AGENTS.md / CLAUDE.md をアプリ直下に自動生成する。
  // このリポジトリの正本はリポジトリ直下の CLAUDE.md なので、生成を止めて作業ツリーが汚れないようにする。
  agentRules: false,

  // Vercel のカスタム環境名（ステージングでは "staging"）をクライアントからも読めるよう、
  // ビルド時にバンドルへ埋め込む。VERCEL_ENV はステージングと PR Preview のどちらも
  // "preview" になるため区別できない（判定は client/lib/deploy-environment.ts）。
  env: {
    NEXT_PUBLIC_DEPLOY_TARGET_ENV: process.env.VERCEL_TARGET_ENV ?? "",
  },
  // 書類の公開用の版を作る PDFium は、同じディレクトリの pdfium.wasm を実行時に読み込む（#1802）。
  // バンドルするとファイルの場所がずれるので node_modules から読ませ、デプロイ先に wasm を含める。
  // 黒塗りの位置を決める OCR（#2234）の ONNX Runtime の WASM 版も、実行時に dist の .mjs と .wasm を読み込むので同様にする。
  serverExternalPackages: ["@hyzyla/pdfium", "onnxruntime-web"],
  // 作成はキューと定期実行から呼ばれる Route Handler で行う（#1812）。
  // OCR のモデル（PP-OCRv5）は process.cwd() からの相対パスで読むので、関数に含める
  outputFileTracingIncludes: {
    "/politicians/[id]/books/[bookId]/**": ["./node_modules/@hyzyla/pdfium/dist/pdfium.wasm"],
    "/api/queues/document-masking": DOCUMENT_MASKING_FILES,
    "/api/cron/document-masking": DOCUMENT_MASKING_FILES,
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "100mb",
    },
  },
};

export default nextConfig;
