import { defineConfig, devices } from "@playwright/test";

// why: next dev はルートの都度ビルドで Fast Refresh が走り、配信中の RSC ストリームが切れる。
// 復帰するまでの SSR された DOM はハンドラが付いておらず、Playwright のクリックが握り潰される
const useDevServer = process.env.E2E_DEV_SERVER === "1";

export default defineConfig({
  testDir: "./e2e/tests",
  outputDir: "./e2e/.output/test-results",
  // why: 文字の描画は OS で違うので、基準画像は Linux のブラウザで撮ったものだけを持つ。
  // 既定のファイル名にはテストを動かす OS の名前が入り、Mac から Linux のブラウザにつないで撮ると別のファイルになる
  snapshotPathTemplate: "{testDir}/{testFilePath}-snapshots/{arg}-{projectName}{ext}",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [["html", { outputFolder: "./e2e/.output/report" }]],
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: process.env.CI
      ? "pnpm start --port 3000"
      : useDevServer
        ? "pnpm dev"
        : "pnpm build && pnpm start --port 3000",
    url: "http://localhost:3000",
    reuseExistingServer: useDevServer,
    timeout: 300 * 1000,
  },
});
