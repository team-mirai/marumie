import { readFileSync } from "fs";
import { join } from "path";
import { test, expect } from "@playwright/test";
import { clickUntil, clickBulkAction } from "../helpers/interactions";

test.skip(process.env.INTEGRATION_TEST !== "true", "INTEGRATION_TEST=true のときだけ動かす");

const RECEIPTS = ["amazon-receipt-01.png", "amazon-receipt-02.png"].map((name) => ({
  name,
  mimeType: "image/png",
  buffer: readFileSync(join(__dirname, "../../tests/data/research-fund", name)),
}));

test("2 枚の Amazon の領収書を読み取ると、Amazon の支払先が 1 件だけ登録され、仕訳件数が 2 になり、詳細ページで書類上の表記を確認・削除できる", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const name = `e2e-scan-payee-${Date.now()}`;
  await page.goto("/politicians/new");
  await page.getByLabel("氏名").fill(name);
  await page.getByLabel("スラッグ").fill(name);
  await page.getByLabel("当選日").fill("2026-02-08");
  await page.getByRole("button", { name: "作成", exact: true }).click();
  await expect(page).toHaveURL("/politicians");
  const politicianCard = page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await politicianCard.getByRole("link", { name: "年度帳簿" }).click();
  await page.getByLabel(/^年度/).fill("2026");
  await page.getByRole("button", { name: "帳簿を作成" }).click();
  await expect(page.getByRole("heading", { name: "2026年度" })).toBeVisible();
  await page.getByRole("button", { name: "現在の対象を切り替え" }).click();
  await Promise.all([
    page.waitForNavigation({ waitUntil: "load" }),
    page.getByRole("button", { name: `${name}／2026年度` }).click(),
  ]);

  await page.getByRole("link", { name: "読み取りプロンプト" }).click();
  const receiptPrompt = page.getByRole("region", { name: "領収書の読み取り" });
  await clickUntil(receiptPrompt.getByRole("button", { name: "保存して v1 にする" }), (options) =>
    expect(receiptPrompt.getByText("v1 有効")).toBeVisible(options),
  );

  await page.getByRole("link", { name: "書類スキャン" }).click();
  await expect(page.getByRole("button", { name: "ファイルを選ぶ" })).toBeEnabled();
  await page.getByLabel("領収書・請求書").setInputFiles(RECEIPTS);
  const batch = page.locator('[data-slot="card"]').filter({ hasText: "のバッチ" });
  await expect(batch).toContainText("2件中 2件完了・0件失敗", { timeout: 240_000 });

  await page.getByRole("link", { name: "仕訳の確認・編集" }).click();
  await expect(page.getByRole("heading", { name: "仕訳の確認・編集" })).toBeVisible();
  const dialog = page.getByRole("dialog");
  const companyName = dialog.getByLabel("会社名", { exact: true });
  const scannedRow = page
    .getByRole("row")
    .filter({ has: page.getByRole("checkbox", { name: /を選択$/ }) })
    .first();
  await clickUntil(scannedRow, (options) =>
    expect(page.getByLabel("項目名", { exact: true })).not.toHaveValue("", options),
  );
  const description = await page.getByLabel("項目名", { exact: true }).inputValue();
  await clickUntil(page.getByRole("button", { name: "支払先を変更" }), (options) =>
    expect(dialog.getByRole("button", { name: "新しい支払先を作成して紐づける" })).toBeVisible(
      options,
    ),
  );
  await dialog.getByRole("button", { name: "新しい支払先を作成して紐づける" }).click();
  await expect(companyName).toHaveValue(/Amazon|アマゾン/i);
  await expect(companyName).not.toHaveValue(description);
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await expect(dialog).toBeHidden();

  await scannedRow.getByRole("checkbox").click();
  await clickBulkAction(page, "支払先をまとめて設定");
  await dialog.getByRole("button", { name: "新しい支払先を作成して紐づける" }).click();
  await expect(companyName).toHaveValue(/Amazon|アマゾン/i);
  await expect(companyName).not.toHaveValue(description);
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await dialog.getByRole("button", { name: "キャンセル" }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("link", { name: "支払先", exact: true }).click();
  await expect(page.getByRole("heading", { name: "支払先" })).toBeVisible();
  const rows = page.getByRole("row").filter({ has: page.getByRole("link") });
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(/Amazon|アマゾン/i);
  await expect(rows.first().getByRole("cell").nth(4)).toHaveText("2");

  await rows.first().getByRole("link").click();
  const aliases = page.getByRole("button", { name: /^表記「.+」を削除$/ });
  await expect(aliases.first()).toBeVisible();
  const before = await aliases.count();
  await aliases.first().click();
  await page.getByRole("button", { name: "削除する" }).click();
  await expect(page.getByText(/^表記「.+」を削除しました$/)).toBeVisible();
  await expect(aliases).toHaveCount(before - 1);
});
