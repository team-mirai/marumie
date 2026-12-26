import { test, expect } from "@playwright/test";
import { clickUntil } from "../helpers/interactions";

test("支給日と金額を指定して確認済登録し、二重生成を拒み、仕訳一覧に並べる", async ({ page }) => {
  const year = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;
  const name = `e2e-grant-${Date.now()}`;
  await page.goto("/politicians/new");
  await page.getByLabel("氏名").fill(name);
  await page.getByLabel("スラッグ").fill(name);
  await page.getByLabel("当選日").fill(`${year}-01-01`);
  await page.getByRole("button", { name: "作成", exact: true }).click();
  await expect(page).toHaveURL("/politicians");
  const politicianCard = page.locator('[data-slot="card"]').filter({ has: page.getByRole("heading", { name, exact: true }) });
  await politicianCard.getByRole("link", { name: "年度帳簿" }).click();
  await page.getByLabel(/^年度/).fill(String(year));
  await page.getByRole("button", { name: "帳簿を作成" }).click();
  await expect(page.getByRole("heading", { name: `${year}年度` })).toBeVisible();
  await page.getByRole("button", { name: "現在の対象を切り替え" }).click();
  await Promise.all([
    page.waitForNavigation({ waitUntil: "load" }),
    page.getByRole("button", { name: `${name}／${year}年度` }).click(),
  ]);

  await page.getByRole("link", { name: "支給の登録" }).click();
  await expect(page.getByRole("heading", { name: "支給の登録" })).toBeVisible();
  await expect(page.getByText("借方 普通預金 ／ 貸方 調査研究費収入")).toBeVisible();
  await expect(page.getByText("下書きを経ずに「確認済」で作成されます")).toBeVisible();

  const january = page.getByRole("listitem").filter({ hasText: "1月" }).first();
  const januaryAmount = january.getByLabel("1月分の金額");
  await expect(januaryAmount).toHaveValue("1000000");
  const januaryDate = january.getByLabel("1月分の支給日");
  await expect(januaryDate).toHaveValue(`${year}-01-01`);
  await januaryDate.fill(`${year}-01-15`);
  await januaryAmount.fill("980000");
  await clickUntil(january.getByRole("button", { name: "この月を登録" }), (options) =>
    expect(january).toContainText("登録済み", options),
  );
  await expect(january.getByRole("button", { name: "この月を登録" })).toHaveCount(0);
  await page.reload();
  const registeredJanuary = page.getByRole("listitem").filter({ hasText: "1月" }).first();
  await expect(registeredJanuary).toContainText("登録済み");
  await expect(registeredJanuary).toContainText("¥980,000");
  if (currentMonth < 12) {
    await expect(page.getByRole("listitem").filter({ hasText: "12月" }).first()).toContainText("未到来");
  }

  await page.getByRole("link", { name: "仕訳の確認・編集" }).click();
  const grantRow = page.getByRole("row").filter({ hasText: "調査研究広報滞在費 1月分" });
  await expect(grantRow).toContainText("01.15");
  await expect(grantRow).toContainText("確認済");
  await expect(grantRow).toContainText("支給");
  await expect(grantRow).toContainText("980,000");

  await grantRow.click();
  const publicGroup = page.getByRole("region", { name: "公開される内容" });
  await expect(publicGroup).toContainText("調査研究広報滞在費 1月分");
  await expect(page.getByLabel("金額", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("項目名", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "破棄" })).toHaveCount(0);
  await page.getByLabel("日付", { exact: true }).fill(`${year}-01-20`);
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(grantRow).toContainText("01.20");

  await page.goto("/politicians");
  await politicianCard.getByRole("button", { name: "削除", exact: true }).click();
  await page.getByRole("button", { name: "削除する", exact: true }).click();
  await expect(politicianCard).toHaveCount(0);
});
