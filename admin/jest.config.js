const path = require("node:path");
const vm = require("node:vm");

// test スクリプトは onnxruntime-web の動的 import のために --experimental-vm-modules を付けている（#2234）。
// Node 24.9 以降ではこのとき jest が package.json の "type": "module" に従って .js を ESM として読むため、
// "type": "module" なのに require 用の入口が CommonJS の index.cjs.js である @phosphor-icons/react が
// 「exports is not defined」で読めない。ESM を同期で読める Node では、ESM の入口を直接読ませる。
const supportsSyncEsm = typeof vm.SourceTextModule?.prototype.hasAsyncGraph === "function";
const phosphorDist = path.dirname(require.resolve("@phosphor-icons/react"));
const phosphorEsmMapper = supportsSyncEsm
  ? {
      "^@phosphor-icons/react/dist/ssr$": path.join(phosphorDist, "ssr/index.es.js"),
      "^@phosphor-icons/react$": path.join(phosphorDist, "index.es.js"),
    }
  : {};

module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  // 画像処理で頻繁に使う Math の VM 内グローバル参照コストを減らす。
  sandboxInjectedGlobals: ["Math"],
  // テストは tests/ に src/ と同じ階層で置く方針（src/ 配下の *.test.ts は意図的に収集しない）。
  // src/ 配下に置かれたテストは dependency-cruiser の no-tests-in-src ルールで検出される。
  roots: ["<rootDir>/tests"],
  // 単発実行（CI / pnpm verify）では watchman の恩恵が無く、watchman が壊れた環境では
  // jest がテストを 1 件も収集せず exit 0 で素通りするため、常に node crawler で収集する。
  watchman: false,
  // コンポーネントのテスト（*.test.tsx）は、ファイル先頭の @jest-environment jsdom で DOM 環境に切り替える
  testMatch: ["**/*.test.ts", "**/*.test.tsx"],
  moduleFileExtensions: ["ts", "tsx", "js", "jsx"],
  transform: {
    "^.+\\.tsx?$": "ts-jest",
  },
  moduleNameMapper: {
    "^@/prisma/(.*)$": "<rootDir>/../prisma/$1",
    "^@/shared/(.*)$": "<rootDir>/../shared/$1",
    "^@/(.*)$": "<rootDir>/src/$1",
    "^server-only$": "<rootDir>/tests/mocks/server-only.ts",
    ...phosphorEsmMapper,
  },
  globalSetup: "<rootDir>/tests/global-setup.js",
  setupFilesAfterEnv: ["<rootDir>/tests/setup.ts"],
  collectCoverageFrom: ["src/**/*.{ts,tsx}", "!src/**/*.d.ts"],
  coverageReporters: ["text", "lcov"],
};
