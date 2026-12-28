import { expect, type Locator, type Page, test } from "@playwright/test";
import { selectTarget } from "../helpers/target";

function sidebarOf(page: Page): Locator {
  return page.getByRole("complementary");
}

async function expectOnlyActive(page: Page, name: string) {
  const active = sidebarOf(page).locator('[aria-current="page"]');
  await expect(active).toHaveCount(1);
  await expect(active).toHaveText(name);
}

test("議員室を選ぶと、その議員室の設定がまとまって並び、開いた項目だけが選択中になる", async ({
  page,
}) => {
  await page.goto("/");
  await selectTarget(page, "サンプル 太郎");
  const settings = sidebarOf(page).getByRole("region", { name: "この議員室の設定" });
  await expect(settings.getByRole("link")).toHaveText([
    "プロフィール",
    "年度帳簿",
    "読み取りプロンプト",
  ]);
  await expect(
    sidebarOf(page)
      .getByRole("region", { name: "調査研究費" })
      .getByRole("link", { name: "読み取りプロンプト" }),
  ).toHaveCount(0);

  await settings.getByRole("link", { name: "プロフィール" }).click();
  await expect(page.getByRole("heading", { name: "サンプル 太郎 を編集" })).toBeVisible();
  await expectOnlyActive(page, "プロフィール");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "調研費の公開" })).toBeVisible();
  await expect(main.getByText(/^(公開|プレビュー) URL$/)).toBeVisible();
  await expect(main.getByRole("switch", { name: "公開する" })).toBeEnabled();

  await settings.getByRole("link", { name: "年度帳簿" }).click();
  await expect(page.getByRole("heading", { name: "サンプル 太郎の帳簿一覧" })).toBeVisible();
  await expectOnlyActive(page, "年度帳簿");

  await settings.getByRole("link", { name: "読み取りプロンプト" }).click();
  await expect(page.getByRole("heading", { name: "読み取りプロンプト" })).toBeVisible();
  await expectOnlyActive(page, "読み取りプロンプト");
});

test("政治団体を選ぶと、団体情報と、選んでいる年度の報告書プロフィールを設定から開ける", async ({
  page,
}) => {
  await page.goto("/transactions");
  await selectTarget(page, "サンプル党", 2025);
  const settings = sidebarOf(page).getByRole("region", { name: "この政治団体の設定" });
  await expect(settings.getByRole("link")).toHaveText(["団体情報", "報告書プロフィール"]);

  await settings.getByRole("link", { name: "団体情報" }).click();
  await expect(page.getByRole("heading", { name: "「サンプル党」を編集" })).toBeVisible();
  await expectOnlyActive(page, "団体情報");

  await settings.getByRole("link", { name: "報告書プロフィール" }).click();
  await expect(
    page.getByRole("heading", { name: "「サンプル党」の報告書プロフィール" }),
  ).toBeVisible();
  await expect(page.getByLabel("報告年")).toHaveValue("2025");
  await expectOnlyActive(page, "報告書プロフィール");

  for (const name of ["取引先マスタ", "寄付者マスタ"])
    await expect(sidebarOf(page).getByRole("link", { name })).toContainText("全団体共通");
});
