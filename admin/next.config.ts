import type { NextConfig } from "next";

const DOCUMENT_MASKING_FILES = [
  "./node_modules/@hyzyla/pdfium/dist/pdfium.wasm",
  "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs",
  "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm",
  "./node_modules/pdfmarkdown-ppocrv5-models/detection/*.ort",
  "./node_modules/pdfmarkdown-ppocrv5-models/recognition/*",
];

const nextConfig: NextConfig = {
  // why: next dev は AI エージェントを検知すると、アプリ直下に AGENTS.md / CLAUDE.md を自動生成する
  agentRules: false,

  // why: Vercel のカスタム環境では VERCEL_ENV が "preview" になり、VERCEL_TARGET_ENV はブラウザから読めない
  env: {
    NEXT_PUBLIC_DEPLOY_TARGET_ENV: process.env.VERCEL_TARGET_ENV ?? "",
  },
  // why: PDFium と ONNX Runtime は、自分と同じディレクトリの .wasm や .mjs を実行時に読む。バンドルすると場所がずれる（#1802、#2234）
  serverExternalPackages: ["@hyzyla/pdfium", "onnxruntime-web"],
  // why: Next.js は実行時にパスを組み立てて読むファイルを検出できず、関数に含めない
  outputFileTracingIncludes: {
    "/politicians/[id]/books/[bookId]/**": ["./node_modules/@hyzyla/pdfium/dist/pdfium.wasm"],
    "/api/research-fund/documents/**": ["./node_modules/@hyzyla/pdfium/dist/pdfium.wasm"],
    "/api/queues/document-masking": DOCUMENT_MASKING_FILES,
    "/api/cron/document-masking": DOCUMENT_MASKING_FILES,
  },
  async redirects() {
    const toDataSync = (source: string, direction: string, kind: string) => ({
      source,
      destination: `/data-sync?direction=${direction}&kind=${kind}`,
      permanent: false,
    });
    return [
      toDataSync("/sync-export", "export", "political-fund"),
      toDataSync("/sync-import", "import", "political-fund"),
      toDataSync("/research-fund-sync-export", "export", "research-fund"),
      toDataSync("/research-fund-sync-import", "import", "research-fund"),
    ];
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "100mb",
    },
  },
};

export default nextConfig;
