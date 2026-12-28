import { test, expect, type Page } from "@playwright/test";
import { clickUntil, clickBulkAction } from "../helpers/interactions";
import {
  clearFilter,
  closeFilter,
  expectFilterOption,
  filterOption,
  filterTrigger,
  openFilter,
} from "../helpers/journal-filter";
import { selectTarget, targetRow } from "../helpers/target";

const YEAR = new Date().getFullYear() - 1;
const dotted = (isoDate: string) => isoDate.replaceAll("-", ".");

async function expectArrowKeysKeepSelection(page: Page) {
  const selected = page.locator('tr[aria-selected="true"]');
  const entryId = await selected.getAttribute("data-entry-id");
  expect(entryId).not.toBeNull();
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  for (const key of ["ArrowDown", "ArrowUp"]) {
    await page.keyboard.press(key);
    await expect(selected).toHaveAttribute("data-entry-id", entryId ?? "");
  }
}

test("立替者の入力→一括設定→確認済→一括精算、未精算の絞り込みと集計", async ({ page }) => {
  const name = `e2e-advance-${Date.now()}`;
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

  for (const [description, amount] of [
    ["会議室の利用料", "3000"],
    ["資料の印刷代", "2000"],
  ]) {
    const dialog = page.getByRole("dialog");
    await clickUntil(page.getByRole("button", { name: "手動で仕訳を作成" }), (options) =>
      expect(dialog.getByLabel("日付", { exact: true })).toBeVisible(options),
    );
    await dialog.getByLabel("日付", { exact: true }).fill(`${YEAR}-08-01`);
    await dialog.getByLabel("金額", { exact: true }).fill(amount);
    await dialog.getByLabel("項目名", { exact: true }).fill(description);
    await dialog.getByLabel("科目", { exact: true }).selectOption("printing");
    await dialog.getByRole("button", { name: "下書きを作成" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("row").filter({ hasText: description })).toBeVisible();
  }
  const meeting = page.getByRole("row").filter({ hasText: "会議室の利用料" });
  const printing = page.getByRole("row").filter({ hasText: "資料の印刷代" });

  await clickUntil(meeting, (options) =>
    expect(page.getByLabel("項目名", { exact: true })).toHaveValue("会議室の利用料", options),
  );
  const publicGroup = page.getByRole("region", { name: "公開ページの項目" });
  const officeGroup = page.getByRole("region", { name: "事務所内の管理" });
  await expect(publicGroup.getByLabel("項目名", { exact: true })).toBeVisible();
  await expect(publicGroup.getByLabel("立替者", { exact: true })).toHaveCount(0);
  await expect(publicGroup.getByRole("region", { name: "領収書", exact: true })).toContainText("書類なし");
  await expect(officeGroup.getByLabel("立替者", { exact: true })).toBeVisible();
  await expect(officeGroup.getByLabel("備考", { exact: true })).toBeVisible();
  await expect(officeGroup.getByLabel("項目名", { exact: true })).toHaveCount(0);
  await page.getByLabel("立替者", { exact: true }).fill(" 秘書A ");
  await page.getByLabel("備考", { exact: true }).fill("立替の確認メモ");
  await expect(page.getByText("未保存の変更")).toBeVisible();
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText("保存しました（立替者を「秘書A」にしました）")).toBeVisible();
  await expect(meeting).toContainText("立替 秘書A");
  await expect(page.getByLabel("備考", { exact: true })).toHaveValue("立替の確認メモ");
  await expectFilterOption(page, "立替", /^未精算/, "未精算¥3,0001");
  await expect(page.getByRole("button", { name: "精算済にする" })).toHaveCount(0);
  await expect(page.getByText("精算は確認済にしてからできます")).toBeVisible();

  await page.getByRole("checkbox", { name: "表示中の支出の仕訳をすべて選択" }).click();
  await expect(page.getByText("2件選択")).toBeVisible();
  await expect(page.getByRole("button", { name: "まとめて精算" })).toHaveCount(0);
  await clickBulkAction(page, "立替者をまとめて設定");
  const assignDialog = page.getByRole("dialog");
  await expect(assignDialog).toBeVisible();
  await expectArrowKeysKeepSelection(page);
  await assignDialog.getByLabel("立替者", { exact: true }).fill("秘書B");
  await assignDialog.getByRole("button", { name: "設定する" }).click();
  await expect(page.getByText("2件の立替者を「秘書B」にしました")).toBeVisible();
  await expect(meeting).toContainText("立替 秘書B");
  await expect(printing).toContainText("立替 秘書B");
  await openFilter(page, "立替");
  await expect(filterOption(page, /^未精算/)).toHaveText("未精算¥5,0002");
  await filterOption(page, /^未精算/).click();
  await expect(filterOption(page, /^未精算/)).toBeChecked();
  await filterOption(page, /^秘書B/).click();
  await expect(filterTrigger(page, "立替")).toHaveText("立替：未精算／秘書B");
  await expect(page.getByRole("tab", { name: /^すべて 2$/ })).toBeVisible();
  await closeFilter(page);
  await clearFilter(page, "立替");

  await page.getByRole("checkbox", { name: "表示中の支出の仕訳をすべて選択" }).click();
  await page.getByRole("button", { name: "まとめて確認済にする" }).click();
  await expect(page.getByRole("tab", { name: /^確認済 2$/ })).toBeVisible();
  await page.getByRole("checkbox", { name: "表示中の支出の仕訳をすべて選択" }).click();
  await expect(page.getByText("2件選択")).toBeVisible();
  await page.getByRole("button", { name: "まとめて精算" }).click();
  const settleDialog = page.getByRole("dialog");
  await expect(settleDialog).toContainText("選択中の2件の立替");
  await expect(settleDialog).toContainText("秘書B：¥5,000");
  await expect(settleDialog).toContainText("（2件）");
  await expectArrowKeysKeepSelection(page);
  const settledAt = `${YEAR}-09-30`;
  await settleDialog.getByLabel("精算日").fill(settledAt);
  await settleDialog.getByRole("button", { name: "精算済にする" }).click();
  await expect(page.getByText(`2件の立替を精算済（${dotted(settledAt)}）にしました`)).toBeVisible();
  await expect(meeting).toContainText("精算済");
  await expect(printing).toContainText("精算済");
  await openFilter(page, "立替");
  await expect(filterOption(page, /^未精算/)).toHaveCount(0);
  await filterOption(page, /^精算済/).click();
  await filterOption(page, /^秘書B/).click();
  await closeFilter(page);
  await expect(page.getByRole("tab", { name: /^すべて 2$/ })).toBeVisible();
  await expectFilterOption(page, "月", /^9月/, null);
  await clearFilter(page, "立替");

  await clickUntil(meeting, (options) =>
    expect(page.getByLabel("項目名", { exact: true })).toHaveValue("会議室の利用料", options),
  );
  await expect(page.getByLabel("金額", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "破棄", exact: true })).toHaveCount(0);
  await expect(page.getByLabel("立替者", { exact: true })).toHaveCount(0);
  await expect(page.getByText(`秘書B ／ 精算済 ${dotted(settledAt)}`)).toBeVisible();
  await page.getByRole("button", { name: "未精算に戻す" }).click();
  await expect(page.getByText("1件を未精算に戻しました")).toBeVisible();
  await clickUntil(meeting, (options) =>
    expect(page.getByLabel("立替者", { exact: true })).toBeVisible(options),
  );
  await expect(page.getByLabel("金額", { exact: true })).toBeEnabled();

  await page.getByLabel("立替者", { exact: true }).fill("秘書C");
  await expect(page.getByRole("button", { name: "精算済にする" })).toHaveCount(0);
  await expect(page.getByText("立替者の変更を保存してから精算してください")).toBeVisible();
  await page.getByLabel("立替者", { exact: true }).fill("秘書B");
  await expect(page.getByText("未保存の変更")).toHaveCount(0);
  await page.getByRole("button", { name: "精算済にする" }).click();
  const singleSettledAt = `${YEAR}-10-31`;
  await expect(page.getByLabel("精算日")).not.toHaveValue("");
  await page.getByLabel("精算日").fill(singleSettledAt);
  await page.getByRole("button", { name: "精算する" }).click();
  await expect(
    page.getByText(`1件の立替を精算済（${dotted(singleSettledAt)}）にしました`),
  ).toBeVisible();
  await expect(meeting).toContainText("精算済");
  await clickUntil(meeting, (options) =>
    expect(page.getByText(`秘書B ／ 精算済 ${dotted(singleSettledAt)}`)).toBeVisible(options),
  );
  // why: Playwright は既定で確認ダイアログを却下する
  await page.getByLabel("備考", { exact: true }).fill("未精算に戻す前のメモ");
  await page.getByRole("button", { name: "未精算に戻す" }).click();
  await expect(page.getByText(`秘書B ／ 精算済 ${dotted(singleSettledAt)}`)).toBeVisible();
  await expect(page.getByLabel("備考", { exact: true })).toHaveValue("未精算に戻す前のメモ");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "未精算に戻す" }).click();
  await expect(page.getByText("1件を未精算に戻しました")).toBeVisible();
  await clickUntil(meeting, (options) =>
    expect(page.getByLabel("立替者", { exact: true })).toBeVisible(options),
  );

  await page.getByLabel("備考", { exact: true }).fill("立替者の解除と一緒のメモ");
  await page.getByLabel("立替者", { exact: true }).fill("");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText("保存しました（立替者を解除しました）")).toBeVisible();
  await expect(meeting).not.toContainText("立替 ");
  await expect(page.getByLabel("備考", { exact: true })).toHaveValue("立替者の解除と一緒のメモ");
  await page.getByRole("checkbox", { name: "資料の印刷代を選択" }).click();
  await clickBulkAction(page, "まとめて未精算に戻す");
  await expect(printing).not.toContainText("精算済");
  await expectFilterOption(page, "立替", /^未精算/, "未精算¥2,0001");

  await page.goto("/politicians");
  await politicianRow.getByRole("button", { name: "削除", exact: true }).click();
  await page.getByRole("button", { name: "削除する", exact: true }).click();
  await expect(politicianRow).toHaveCount(0);
});
