import { test, expect, type Page } from "@playwright/test";

const VIEWPORT = { width: 1280, height: 800 };
const SP_VIEWPORT = { width: 390, height: 844 };

// why: 文字の描画は OS で違い、Mac のブラウザで撮った画像は Linux の基準画像と一致しない
test.skip(
  process.platform !== "linux" && !process.env.PW_TEST_CONNECT_WS_ENDPOINT,
  "基準画像は Linux（CI）の描画結果のため、Linux のブラウザでのみ比べる",
);

test.use({
  viewport: VIEWPORT,
  timezoneId: "UTC",
  locale: "ja-JP",
  reducedMotion: "reduce",
});

async function stabilize(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const step = window.innerHeight;
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    window.scrollTo(0, 0);

    // why: ブラウザは、非表示の要素の loading="lazy" の画像をスクロールしても読み込まない
    for (const img of Array.from(document.images)) {
      img.loading = "eager";
    }
    await Promise.all(
      Array.from(document.images)
        .filter((img) => !img.complete)
        .map(
          (img) =>
            new Promise((resolve) => {
              img.addEventListener("load", resolve, { once: true });
              img.addEventListener("error", resolve, { once: true });
            }),
        ),
    );

    // why: toHaveScreenshot の animations: "disabled" は CSS のアニメーションだけを止め、JS で描くグラフを待たない
    const svgSnapshot = () =>
      Array.from(document.querySelectorAll("svg"))
        .map((svg) => svg.outerHTML)
        .join("");
    let previous = svgSnapshot();
    let stableSince = Date.now();
    const deadline = Date.now() + 20_000;
    while (Date.now() - stableSince < 1_000 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      const current = svgSnapshot();
      if (current !== previous) {
        previous = current;
        stableSince = Date.now();
      }
    }

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.textContent && /\d{4}\.\d{1,2}\.\d{1,2}( ?)更新/.test(node.textContent)) {
        node.textContent = node.textContent.replace(/\d{4}\.\d{1,2}\.\d{1,2}( ?)更新/g, "2000.1.1$1更新");
      }
    }
  });
}

async function expectPageScreenshot(page: Page, name: string) {
  await stabilize(page);
  await expect(page).toHaveScreenshot(name, {
    fullPage: true,
    timeout: 15_000,
    // why: 線の縁のアンチエイリアスは、CI でも実行ごとに最大 1,000 ピクセルほど揺れる。
    // maxDiffPixelRatio は縦長のページほど許容が増え、小さな要素の欠けを見逃す
    maxDiffPixels: 2000,
  });
}

test.describe("主要画面の見た目", () => {
  test("トップページ", async ({ page }) => {
    await page.goto("/");

    await expect(
      page.getByRole("region", { name: "政党の収支" }).getByRole("heading", { name: "サンプル党の収支" }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "所属議員の調研費" })
        .getByRole("heading", { name: "サンプル 太郎の調研費" }),
    ).toBeVisible();

    await expectPageScreenshot(page, "home.png");
  });

  test("政党ページ", async ({ page }) => {
    await page.goto("/o/sample-party/2025");

    await expect(
      page.locator('#cash-flow [role="group"][aria-label="政治資金の収支フロー図"]'),
    ).toBeVisible();
    await expect(page.locator("#monthly-trends svg").first()).toBeVisible();

    await expectPageScreenshot(page, "organization.png");
  });

  test("政治団体（政党以外）のページ", async ({ page }) => {
    await page.goto("/o/e2e-test-org/2025");

    await expect(
      page.locator('#cash-flow [role="group"][aria-label="政治資金の収支フロー図"]'),
    ).toBeVisible();
    await expect(page.locator("#monthly-trends svg").first()).toBeVisible();

    await expectPageScreenshot(page, "political-organization.png");
  });

  test("取引一覧ページ", async ({ page }) => {
    await page.goto("/o/sample-party/2025/transactions");

    await expect(page.locator('table[aria-label="政治資金取引一覧表"]')).toBeVisible();

    await expectPageScreenshot(page, "transactions.png");
  });

  test("調査研究費のページ", async ({ page }) => {
    await page.goto("/p/sample-taro/2026");

    await expect(
      page.locator('[role="group"][aria-label="調査研究費の使いみちの流れ図"]'),
    ).toBeVisible();
    await expect(
      page.locator('#monthly-trends [role="img"][aria-label="月ごとの調査研究費の支給と支出"]'),
    ).toBeVisible();

    await expectPageScreenshot(page, "research-fund.png");
  });
});

test.describe("主要画面の見た目（SP）", () => {
  test.use({ viewport: SP_VIEWPORT });

  test("トップページ", async ({ page }) => {
    await page.goto("/");

    await expect(
      page
        .getByRole("region", { name: "政党の収支" })
        .locator('[role="group"][aria-label="政治資金の収支フロー図"]')
        .first(),
    ).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "所属議員の調研費" })
        .locator('[role="group"][aria-label="サンプル 太郎の調査研究費の使いみちの流れ図"]')
        .locator("visible=true"),
    ).toBeVisible();

    await expectPageScreenshot(page, "home-sp.png");
  });

  test("政治団体のページ", async ({ page }) => {
    await page.goto("/o/sample-party/2025");

    await expect(
      page.locator('#cash-flow [role="group"][aria-label="政治資金の収支フロー図"]'),
    ).toBeVisible();
    await expect(page.locator("#monthly-trends svg").first()).toBeVisible();

    await expectPageScreenshot(page, "organization-sp.png");
  });

  test("調査研究費のページ", async ({ page }) => {
    await page.goto("/p/sample-taro/2026");

    await expect(
      page.locator('[role="group"][aria-label="調査研究費の使いみちの流れ図"]'),
    ).toBeVisible();
    await expect(
      page.locator('#monthly-trends [role="img"][aria-label="月ごとの調査研究費の支給と支出"]'),
    ).toBeVisible();

    await expectPageScreenshot(page, "research-fund-sp.png");
  });
});
