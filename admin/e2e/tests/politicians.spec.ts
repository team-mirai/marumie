import { test, expect } from "@playwright/test";
import { targetRow } from "../helpers/target";

test("議員の一覧→作成→編集→削除", async ({ page }) => {
  const slug = `e2e-politician-${Date.now()}`;
  await page.goto("/politicians");
  await expect(page.getByRole("heading", { name: "議員室", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "議員室を追加" }).click();
  await page.getByLabel("氏名").fill(slug);
  await page.getByLabel("スラッグ").fill(slug);
  await page.getByLabel("当選日").fill("2026-02-08");
  await page.getByLabel("所属").selectOption({ label: "サンプル党" });
  await page.getByRole("button", { name: "作成", exact: true }).click();
  await expect(page).toHaveURL("/politicians");
  const row = targetRow(page, slug);
  await expect(row).toContainText("年度帳簿なし");
  await expect(row).toContainText("非公開");
  await expect(row.getByRole("link", { name: "年度帳簿を作る" })).toBeVisible();

  await row.getByRole("link", { name: "設定" }).click();
  await expect(page.getByRole("switch", { name: "公開する" })).not.toBeChecked();
  await expect(page.getByLabel("氏名")).toHaveValue(slug);
  await expect(page.getByLabel("当選日")).toHaveValue("2026-02-08");
  await expect(page.getByLabel("所属").locator("option:checked")).toHaveText("サンプル党");
  await page.getByLabel("氏名").fill(`${slug}-updated`);
  await page.getByLabel("所属").selectOption("");
  await page.getByRole("button", { name: "更新", exact: true }).click();
  await expect(page.getByRole("heading", { name: `${slug}-updated を編集` })).toBeVisible();
  await expect(page).toHaveURL(/\/politicians\/\d+\/edit$/);
  await page.reload();
  await expect(page.getByLabel("所属")).toHaveValue("");
  await page.goto("/politicians");
  const updatedRow = targetRow(page, `${slug}-updated`);
  await updatedRow.getByRole("button", { name: "削除", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "年度帳簿・仕訳・領収書・公開ページもすべて削除されます",
  );
  await page.getByRole("button", { name: "キャンセル", exact: true }).click();
  await expect(updatedRow).toBeVisible();
  await updatedRow.getByRole("button", { name: "削除", exact: true }).click();
  await page.getByRole("button", { name: "削除する", exact: true }).click();
  await expect(updatedRow).toHaveCount(0);
});
