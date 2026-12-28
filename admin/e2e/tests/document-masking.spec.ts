import { expect, test } from "@playwright/test";
import { clickUntil } from "../helpers/interactions";

test("仕訳の書類で、公開領収書でマスクした種類が分かり、位置が保存されていない書類は箇所数だけが出る", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "現在の対象を切り替え" }).click();
  await Promise.all([
    page.waitForNavigation({ waitUntil: "load" }),
    page
      .getByRole("dialog")
      .getByRole("button", { name: /サンプル 太郎.*／2026年度/ })
      .click(),
  ]);
  await page.getByRole("link", { name: "仕訳の確認・編集" }).click();
  await expect(page.getByRole("heading", { name: "仕訳の確認・編集" })).toBeVisible();

  const search = page.getByLabel("科目・項目・支払先で検索");
  const documentPanel = page.getByRole("region", { name: "書類", exact: true });

  await search.fill("イヤホン代");
  await clickUntil(page.getByRole("row").filter({ hasText: "イヤホン代" }), (options) =>
    expect(documentPanel).toContainText("マスク 3 箇所", options),
  );
  await expect(documentPanel.getByText("マスク箇所：住所、電話番号", { exact: true })).toBeVisible();

  await search.fill("ボネクタ利用料");
  await clickUntil(page.getByRole("row").filter({ hasText: "ボネクタ利用料" }), (options) =>
    expect(documentPanel).toContainText("マスク 2 箇所", options),
  );
  await expect(documentPanel.getByText(/マスク箇所：/)).toHaveCount(0);
});
