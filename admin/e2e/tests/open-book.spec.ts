import { expect, type Page, test } from "@playwright/test";
import { clickUntil } from "../helpers/interactions";
import { selectTarget, targetSwitcher, yearSwitcher } from "../helpers/target";

const POLITICIAN = "サンプル 美咲";

async function openBookList(page: Page) {
  await page
    .getByRole("complementary")
    .getByRole("region", { name: "この議員室の設定" })
    .getByRole("link", { name: "年度帳簿" })
    .click();
  await expect(page.getByRole("heading", { name: `${POLITICIAN}の帳簿一覧` })).toBeVisible();
}

function bookCard(page: Page, year: number) {
  return page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByRole("heading", { name: `${year}年度`, exact: true }) });
}

for (const { action, screen, title } of [
  { action: "スキャンする", screen: "scan", title: "書類スキャン" },
  { action: "仕訳を確認", screen: "entries", title: "仕訳の確認・編集" },
]) {
  test(`年度帳簿の一覧の「${action}」で、選んでいる帳簿も選んでいない年度の帳簿も開ける`, async ({
    page,
  }) => {
    await page.goto("/");
    await selectTarget(page, POLITICIAN, 2026);

    for (const year of [2026, 2025]) {
      await openBookList(page);
      const card = bookCard(page, year);
      await expect(card.getByText("現在の対象")).toHaveCount(year === 2026 ? 1 : 0);
      await clickUntil(card.getByText(action, { exact: true }), (options) =>
        expect(page).toHaveURL(new RegExp(`/politicians/\\d+/books/\\d+/${screen}$`), options),
      );
      await expect(page.getByRole("main").getByRole("heading", { name: title, exact: true })).toBeVisible();
      await expect(targetSwitcher(page)).toContainText(POLITICIAN);
      await expect(yearSwitcher(page)).toContainText(`${year}年度`);
    }
  });
}
