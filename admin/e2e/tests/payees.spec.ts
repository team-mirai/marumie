import { test, expect } from "@playwright/test";
import { clickUntil, clickBulkAction } from "../helpers/interactions";
import { clearFilter, closeFilter, expectFilterOption, filterOption, filterTrigger, openFilter } from "../helpers/journal-filter";

const YEAR = new Date().getFullYear() - 1;

test("支払先の作成・編集と、確認画面での紐づけ・その場での作成・未設定の絞り込み", async ({ page }) => {
  const name = `e2e-payee-${Date.now()}`;
  await page.goto("/politicians/new");
  await page.getByLabel("氏名").fill(name);
  await page.getByLabel("スラッグ").fill(name);
  await page.getByLabel("当選日").fill(`${YEAR}-02-08`);
  await page.getByRole("button", { name: "作成", exact: true }).click();
  await expect(page).toHaveURL("/politicians");
  const politicianCard = page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await politicianCard.getByRole("link", { name: "年度帳簿" }).click();
  await page.getByLabel(/^年度/).fill(String(YEAR));
  await page.getByRole("button", { name: "帳簿を作成" }).click();
  await expect(page.getByRole("heading", { name: `${YEAR}年度` })).toBeVisible();
  await page.getByRole("button", { name: "現在の対象を切り替え" }).click();
  await Promise.all([
    page.waitForNavigation({ waitUntil: "load" }),
    page.getByRole("button", { name: `${name}／${YEAR}年度` }).click(),
  ]);

  await page.getByRole("link", { name: "支払先", exact: true }).click();
  await expect(page.getByRole("heading", { name: "支払先" })).toBeVisible();
  await page.getByRole("link", { name: "支払先を追加" }).click();
  await expect(page).toHaveURL(/\/payees\/new$/);
  await page.getByLabel(/^名称/).fill("東京タクシー");
  await page.getByLabel("郵便番号", { exact: true }).fill("１００ー０００１");
  await page.getByLabel("住所", { exact: true }).fill("東京都千代田区千代田1-1");
  await page.getByLabel("インボイス登録番号", { exact: true }).fill("t1234567890123");
  await page.getByRole("button", { name: "作成", exact: true }).click();

  await expect(page).toHaveURL(/\/payees\/\d+$/);
  await expect(page.getByRole("heading", { name: "東京タクシー" })).toBeVisible();
  await expect(page.getByLabel("郵便番号", { exact: true })).toHaveValue("100-0001");
  await expect(page.getByLabel("インボイス登録番号", { exact: true })).toHaveValue("T1234567890123");

  await page.getByLabel(/^名称/).fill("東京タクシー株式会社");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByRole("heading", { name: "東京タクシー株式会社" })).toBeVisible();

  await page.getByRole("link", { name: "支払先", exact: true }).click();
  const taxi = page.getByRole("row").filter({ hasText: "東京タクシー株式会社" });
  await expect(taxi).toContainText("100-0001");
  await expect(taxi).toContainText("T1234567890123");
  await expect(taxi.getByRole("button", { name: "編集" })).toHaveCount(0);

  const dialog = page.getByRole("dialog");
  await page.getByRole("link", { name: "仕訳の確認・編集" }).click();
  await expect(page.getByRole("heading", { name: "仕訳の確認・編集" })).toBeVisible();
  for (const description of ["タクシー代", "会議室の利用料"]) {
    await clickUntil(page.getByRole("button", { name: "手動で仕訳を作成" }), (options) =>
      expect(dialog.getByLabel("日付", { exact: true })).toBeVisible(options),
    );
    await dialog.getByLabel("日付", { exact: true }).fill(`${YEAR}-08-01`);
    await dialog.getByLabel("金額", { exact: true }).fill("3000");
    await dialog.getByLabel("項目名", { exact: true }).fill(description);
    await dialog.getByLabel("科目", { exact: true }).selectOption("printing");
    await dialog.getByRole("button", { name: "下書きを作成" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("row").filter({ hasText: description })).toBeVisible();
  }
  const taxiRow = page.getByRole("row").filter({ hasText: "タクシー代" });
  const meetingRow = page.getByRole("row").filter({ hasText: "会議室の利用料" });
  await expect(taxiRow).toContainText("未設定");
  await expect(meetingRow).toContainText("未設定");

  await clickUntil(taxiRow, (options) =>
    expect(page.getByLabel("項目名", { exact: true })).toHaveValue("タクシー代", options),
  );
  await clickUntil(page.getByRole("button", { name: "支払先を選ぶ" }), (options) =>
    expect(dialog.getByRole("combobox", { name: "支払先を検索" })).toBeVisible(options),
  );
  await dialog.getByRole("combobox", { name: "支払先を検索" }).fill("千代田");
  await dialog.getByRole("option", { name: /東京タクシー株式会社/ }).click();
  await expect(dialog.getByText("紐づけ先：東京タクシー株式会社")).toBeVisible();
  await dialog.getByRole("button", { name: "紐づける", exact: true }).click();
  await expect(page.getByText("1件の支払先を「東京タクシー株式会社」にしました")).toBeVisible();
  await expect(taxiRow).toContainText("東京タクシー株式会社");
  await expect(page.getByText("手動で紐づけ")).toBeVisible();

  await openFilter(page, "支払先");
  await filterOption(page, /^未設定/).click();
  await expect(meetingRow).toBeVisible();
  await expect(taxiRow).toHaveCount(0);
  await expect(filterTrigger(page, "支払先")).toHaveText("支払先：未設定");
  await closeFilter(page);
  await clearFilter(page, "支払先");
  await expect(taxiRow).toBeVisible();

  await meetingRow.getByRole("checkbox").click();
  await expect(page.getByText("1件選択")).toBeVisible();
  await clickBulkAction(page, "支払先をまとめて設定");
  await dialog.getByRole("button", { name: "新しい支払先を作成して紐づける" }).click();
  await expect(dialog.getByLabel("会社名", { exact: true })).toHaveValue("");
  await dialog.getByLabel(/^名称/).fill("貸会議室センター");
  await dialog.getByRole("button", { name: "作成して紐づける" }).click();
  await expect(page.getByText("支払先「貸会議室センター」を作成し、1件に紐づけました")).toBeVisible();
  await expect(meetingRow).toContainText("貸会議室センター");
  await expectFilterOption(page, "支払先", /^未設定/, null);

  await clickUntil(taxiRow, (options) =>
    expect(page.getByLabel("項目名", { exact: true })).toHaveValue("タクシー代", options),
  );
  await page.getByRole("link", { name: "東京タクシー株式会社", exact: true }).click();
  await expect(page.getByRole("heading", { name: "東京タクシー株式会社" })).toBeVisible();
  await expect(page.getByLabel("住所", { exact: true })).toHaveValue("東京都千代田区千代田1-1");

  await page.getByRole("link", { name: "支払先", exact: true }).click();
  await expect(page.getByRole("row").filter({ hasText: "貸会議室センター" })).toContainText("1");

  await page.getByRole("link", { name: "貸会議室センター", exact: true }).click();
  await expect(page.getByRole("heading", { name: "貸会議室センター" })).toBeVisible();
  const detailUrl = page.url();
  expect(detailUrl).toMatch(/\/payees\/\d+$/);
  await page.reload();
  await expect(page.getByRole("heading", { name: "貸会議室センター" })).toBeVisible();
  await expect(page.getByText(/紐づいている仕訳（1件）/)).toBeVisible();
  const linkedRow = page.getByRole("row").filter({ hasText: "会議室の利用料" });
  await expect(linkedRow).toContainText(`${YEAR}-08-01`);
  await expect(linkedRow).toContainText("¥3,000");
  await expect(linkedRow).toContainText("下書き");

  await page.getByLabel("住所", { exact: true }).fill("東京都港区芝公園4-2-8");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText("支払先「貸会議室センター」を保存しました")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("住所", { exact: true })).toHaveValue("東京都港区芝公園4-2-8");

  const missing = await page.goto(detailUrl.replace(/\d+$/, "999999999"));
  expect(missing?.status()).toBe(404);
});
