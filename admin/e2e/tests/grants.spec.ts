import { test, expect } from "@playwright/test";
import { clickUntil, waitForHydration } from "../helpers/interactions";
import { selectTarget, targetRow } from "../helpers/target";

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
  const politicianRow = targetRow(page, name);
  await politicianRow.getByRole("link", { name: "年度帳簿を作る" }).click();
  await page.getByLabel(/^年度/).fill(String(year));
  await page.getByRole("button", { name: "帳簿を作成" }).click();
  await expect(page.getByRole("heading", { name: `${year}年度` })).toBeVisible();
  await selectTarget(page, name);

  await page.getByRole("link", { name: "支給の登録" }).click();
  await expect(page.getByRole("heading", { name: "支給の登録" })).toBeVisible();
  await expect(page.getByText("借方 普通預金 ／ 貸方 調査研究費収入")).toBeVisible();
  await expect(page.getByText("下書きを経ずに「確認済」で作成されます")).toBeVisible();

  const january = page.getByRole("listitem").filter({ hasText: "1月" }).first();
  const januaryAmount = january.getByLabel("1月分の金額");
  await expect(januaryAmount).toHaveValue("1000000");
  const januaryDate = january.getByLabel("1月分の支給日");
  await expect(januaryDate).toHaveValue(`${year}-01-01`);
  await waitForHydration(januaryDate);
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
  const publicGroup = page.getByRole("region", { name: "公開ページの項目" });
  await expect(publicGroup).toContainText("調査研究広報滞在費 1月分");
  await expect(publicGroup.getByRole("region", { name: "領収書", exact: true })).toHaveCount(0);
  await expect(page.getByLabel("金額", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("項目名", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "破棄" })).toHaveCount(0);
  await page.getByLabel("日付", { exact: true }).fill(`${year}-01-20`);
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(grantRow).toContainText("01.20");

  await page.goto("/politicians");
  await politicianRow.getByRole("button", { name: "削除", exact: true }).click();
  await page.getByRole("button", { name: "削除する", exact: true }).click();
  await expect(politicianRow).toHaveCount(0);
});

test("画面の準備が終わるまで入力を受け付けず、入力した金額と支給日のとおりに登録する（#2359）", async ({
  page,
}) => {
  const year = new Date().getFullYear();
  const name = `e2e-grant-hydration-${Date.now()}`;
  await page.goto("/politicians/new");
  await page.getByLabel("氏名").fill(name);
  await page.getByLabel("スラッグ").fill(name);
  await page.getByLabel("当選日").fill(`${year}-01-01`);
  await page.getByRole("button", { name: "作成", exact: true }).click();
  await expect(page).toHaveURL("/politicians");
  const politicianRow = targetRow(page, name);
  await politicianRow.getByRole("link", { name: "年度帳簿を作る" }).click();
  await page.getByLabel(/^年度/).fill(String(year));
  await page.getByRole("button", { name: "帳簿を作成" }).click();
  await expect(page.getByRole("heading", { name: `${year}年度` })).toBeVisible();
  await selectTarget(page, name);
  await page.getByRole("link", { name: "支給の登録" }).click();
  await expect(page.getByRole("heading", { name: "支給の登録" })).toBeVisible();

  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/_next/static/**/*.js*", async (route) => {
    await held;
    await route.fallback();
  });
  await page.reload({ waitUntil: "commit" });

  const january = page.getByRole("listitem").filter({ hasText: "1月" }).first();
  const amount = january.getByLabel("1月分の金額");
  const entryDate = january.getByLabel("1月分の支給日");
  const register = january.getByRole("button", { name: "この月を登録" });
  await expect(amount).toHaveValue("1000000");
  await expect(amount).toBeDisabled();
  await expect(entryDate).toBeDisabled();
  await expect(register).toBeDisabled();

  release();
  await amount.fill("980000");
  await entryDate.fill(`${year}-01-15`);
  await clickUntil(register, (options) => expect(january).toContainText("登録済み", options));
  await expect(january).toContainText("¥980,000");

  await page.getByRole("link", { name: "仕訳の確認・編集" }).click();
  const grantRow = page.getByRole("row").filter({ hasText: "調査研究広報滞在費 1月分" });
  await expect(grantRow).toContainText("01.15");
  await expect(grantRow).toContainText("980,000");

  await page.goto("/politicians");
  await politicianRow.getByRole("button", { name: "削除", exact: true }).click();
  await page.getByRole("button", { name: "削除する", exact: true }).click();
  await expect(politicianRow).toHaveCount(0);
});
