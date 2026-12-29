import { test, expect, type Page } from "@playwright/test";
import { clickUntil } from "../helpers/interactions";
import {
  clearFilter,
  closeFilter,
  expectFilterOption,
  filterOption,
  openFilter,
} from "../helpers/journal-filter";
import { selectTarget, targetRow } from "../helpers/target";

const YEAR = new Date().getFullYear() - 1;

const pageOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);

test("支出に徴難を付けて徴し難かった事情を書き、徴難を外すと事情も消え、書類も徴難もない仕訳を絞り込める", async ({
  page,
}) => {
  const name = `e2e-receipt-absence-${Date.now()}`;
  await page.goto("/politicians/new");
  await page.getByLabel("氏名").fill(name);
  await page.getByLabel("スラッグ").fill(name);
  await page.getByLabel("当選日").fill(`${YEAR}-02-08`);
  await page.getByRole("button", { name: "作成", exact: true }).click();
  await expect(page).toHaveURL("/politicians");
  const politicianRow = targetRow(page, name);
  await politicianRow.getByRole("link", { name: "年度帳簿を作る" }).click();
  await page.getByLabel(/^年度/).fill(String(YEAR));
  await page.getByRole("button", { name: "帳簿を作成" }).click();
  await expect(page.getByRole("heading", { name: `${YEAR}年度` })).toBeVisible();
  await selectTarget(page, name);

  await page.getByRole("link", { name: "仕訳の確認・編集" }).click();
  await expect(page.getByRole("heading", { name: "仕訳の確認・編集" })).toBeVisible();
  const dialog = page.getByRole("dialog");
  for (const description of ["電車代", "会議室の利用料"]) {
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
  const trainRow = page.getByRole("row").filter({ hasText: "電車代" });
  const meetingRow = page.getByRole("row").filter({ hasText: "会議室の利用料" });
  await expect(trainRow).toContainText("書類なし・徴難なし");
  await expectFilterOption(page, "公開領収書", /^書類なし・徴難なし/, "書類なし・徴難なし2");

  await clickUntil(trainRow, (options) =>
    expect(page.getByLabel("項目名", { exact: true })).toHaveValue("電車代", options),
  );
  await expect(page.getByRole("button", { name: "書類の事情を編集" })).toHaveCount(0);
  const absent = page.getByLabel("領収書等を徴し難かった", { exact: true });
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 1280, height: 600 });
  await expect(absent).not.toBeInViewport();
  expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
  const memo = page.getByLabel("備考", { exact: true });
  await memo.scrollIntoViewIfNeeded();
  await expect(memo).toBeInViewport({ ratio: 1 });
  expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
  if (viewport) await page.setViewportSize(viewport);
  await absent.click();
  await expect(page.getByText("徴難にしました")).toBeVisible();
  await expect(absent).toBeChecked();
  await expect(trainRow).toContainText("徴難・事情未入力");
  await expectFilterOption(page, "公開領収書", /^書類なし・徴難なし/, "書類なし・徴難なし1");

  const officeGroup = page.getByRole("region", { name: "事務所内の管理" });
  await expect(officeGroup).toContainText("未入力");
  await page.getByRole("button", { name: "書類の事情を編集" }).click();
  await page.getByLabel("書類の事情", { exact: true }).fill("自動券売機で購入したため");
  await page.getByRole("button", { name: "事情を保存" }).click();
  await expect(page.getByText("徴し難かった事情を保存しました")).toBeVisible();
  await expect(trainRow).not.toContainText("事情未入力");
  await expect(officeGroup).toContainText("自動券売機で購入したため");

  await openFilter(page, "公開領収書");
  await filterOption(page, /^書類なし・徴難なし/).click();
  await expect(meetingRow).toBeVisible();
  await expect(trainRow).toHaveCount(0);
  await closeFilter(page);
  await clearFilter(page, "公開領収書");
  await expect(trainRow).toBeVisible();

  await clickUntil(trainRow, (options) =>
    expect(page.getByLabel("項目名", { exact: true })).toHaveValue("電車代", options),
  );
  page.once("dialog", (dialog) => dialog.accept());
  await absent.click();
  await expect(page.getByText("徴難を外しました")).toBeVisible();
  await expect(absent).not.toBeChecked();
  await expect(officeGroup).not.toContainText("自動券売機で購入したため");
  await expect(trainRow).toContainText("書類なし・徴難なし");
  await expectFilterOption(page, "公開領収書", /^書類なし・徴難なし/, "書類なし・徴難なし2");
});
