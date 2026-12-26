const path = require("node:path");
const vm = require("node:vm");

// why: Node 24.9 以降で --experimental-vm-modules を付けると、jest は "type": "module" のパッケージの .js を ESM として読む。
// @phosphor-icons/react は require 用の入口が CommonJS なので読めず、ESM の入口を直接読ませる（#2234）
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
  // why: jest は VM の中からグローバルを参照するのが遅く、画像処理は Math を頻繁に使う
  sandboxInjectedGlobals: ["Math"],
  roots: ["<rootDir>/tests"],
  // why: watchman が壊れた環境では、jest がテストを 1 件も収集せず exit 0 で終わる
  watchman: false,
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
