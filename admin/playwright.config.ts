import { defineConfig, devices } from "@playwright/test";

export const STORAGE_STATE = "e2e/.output/.auth/user.json";

// why: next dev はルートの都度ビルドで Fast Refresh が走り、配信中の RSC ストリームが切れる。
// 復帰するまでの SSR された DOM はハンドラが付いておらず、Playwright のクリックが握り潰される
const useDevServer = process.env.E2E_DEV_SERVER === "1";

export default defineConfig({
  testDir: "./e2e/tests",
  outputDir: "./e2e/.output/test-results",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [["html", { outputFolder: "./e2e/.output/report" }]],
  use: {
    baseURL: "http://localhost:3001",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "setup",
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], storageState: STORAGE_STATE },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    command: process.env.CI
      ? "pnpm start --port 3001"
      : useDevServer
        ? "pnpm dev"
        : "pnpm build && pnpm start --port 3001",
    url: "http://localhost:3001/login",
    reuseExistingServer: useDevServer,
    timeout: 300 * 1000,
  },
});
