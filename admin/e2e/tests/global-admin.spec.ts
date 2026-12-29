import { expect, type Page, test } from "@playwright/test";
import { clickUntil, waitForHydration } from "../helpers/interactions";
import { selectTarget, targetRow, targetSwitcher } from "../helpers/target";

const ORGANIZATION = "サンプル党";
const OTHER_ORGANIZATION = "E2Eテスト団体";
const POLITICIAN = "サンプル 太郎";
const MENU = ["対象", "人", "データ"];

const sidebarOf = (page: Page) => page.getByRole("complementary");

async function enter(page: Page) {
  const link = sidebarOf(page).getByRole("link", { name: "全体の管理" });
  await waitForHydration(link);
  await link.click();
}

async function goBackTo(page: Page, screen: string) {
  const link = sidebarOf(page).getByRole("link", { name: "帳簿に戻る" });
  await expect(link).toHaveAttribute("href", screen);
  await link.click();
  await expect(page).toHaveURL(screen);
}

async function expectGlobalAdminMenu(page: Page) {
  const sidebar = sidebarOf(page);
  await expect(targetSwitcher(page)).toHaveCount(0);
  await expect(sidebar.getByRole("region")).toHaveCount(MENU.length);
  for (const name of MENU)
    await expect(sidebar.getByRole("region", { name, exact: true })).toBeVisible();
  const links = sidebar.getByRole("navigation").getByRole("link");
  expect((await links.allInnerTexts()).slice(0, 4)).toEqual([
    "議員室",
    "政治団体",
    "ユーザーと権限",
    "環境間の同期",
  ]);
}

test("全体の管理のメニューは選んだ対象で変わらず、帳簿に戻ると入る前の画面に戻る", async ({
  page,
}) => {
  await page.goto("/counterparts?q=%E6%9D%B1%E4%BA%AC");
  await enter(page);
  await expect(page).toHaveURL("/politicians");
  await expectGlobalAdminMenu(page);
  await sidebarOf(page).getByRole("link", { name: "ユーザーと権限" }).click();
  await expect(page.getByRole("heading", { name: "ユーザーと権限", level: 1 })).toBeVisible();
  await expectGlobalAdminMenu(page);
  await goBackTo(page, "/counterparts?q=%E6%9D%B1%E4%BA%AC");
  await expect(targetSwitcher(page)).toContainText(ORGANIZATION);

  await selectTarget(page, POLITICIAN);
  await sidebarOf(page).getByRole("link", { name: "支払先" }).click();
  await expect(page).toHaveURL(/\/payees$/);
  const payees = new URL(page.url()).pathname;
  await enter(page);
  await expect(page).toHaveURL("/politicians");
  await expectGlobalAdminMenu(page);
  await goBackTo(page, payees);
});

test("対象を選んでいなければ、入口は全体の管理になる", async ({ page, context }) => {
  await context.clearCookies({ name: /^admin-target-/ });
  await page.goto("/");
  await expect(page).toHaveURL("/politicians");
  await expectGlobalAdminMenu(page);
  await expect(sidebarOf(page).getByRole("link", { name: "帳簿に戻る" })).toHaveCount(0);
});

test("対象を選んでいれば、入口はその帳簿になる", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL("/transactions");
});

for (const path of [
  "/politicians/new",
  "/political-organizations",
  "/users",
  "/data-sync",
  "/public-receipt-regeneration",
])
  test(`${path} を直接開いても全体の管理のメニューが出て、選んでいる対象の帳簿に戻れる`, async ({
    page,
  }) => {
    await page.goto(path);
    await expectGlobalAdminMenu(page);
    await goBackTo(page, "/transactions");
  });

test("公開領収書の作り直しは全体の管理のデータにあり、議員室の一覧には出ない", async ({ page }) => {
  await page.goto("/politicians");
  await expect(page.getByRole("heading", { name: "議員室", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "一括で作り直す" })).toHaveCount(0);

  await sidebarOf(page)
    .getByRole("region", { name: "データ", exact: true })
    .getByRole("link", { name: "公開領収書の作り直し" })
    .click();
  await expect(page).toHaveURL("/public-receipt-regeneration");
  await expect(page.getByRole("heading", { name: "公開領収書の作り直し" })).toBeVisible();
  await expect(page.getByText("マスクする対象の決まりを変えたあとに")).toBeVisible();
  for (const term of ["対象", "作成待ち・作成中", "失敗"])
    await expect(page.getByRole("term").filter({ hasText: new RegExp(`^${term}$`) })).toBeVisible();
  await expect(page.getByRole("button", { name: "最新の状態にする" })).toBeVisible();
  await expectGlobalAdminMenu(page);
});

test("議員室の表から、設定と帳簿を開くと対象も切り替わる", async ({ page }) => {
  await page.goto("/politicians");
  await expect(page.getByRole("columnheader")).toHaveText([
    "議員",
    "年度",
    "調研費のページ",
    "編集できる担当者",
    "操作",
  ]);
  await expect(targetRow(page, "サンプル 花子")).toContainText("qux@example.com");
  await expect(targetRow(page, "サンプル 健太")).toContainText("非公開（準備中として表示）");
  const row = targetRow(page, POLITICIAN);
  await expect(row).toContainText(/公開中|非公開/);
  await clickUntil(row.getByRole("button", { name: "設定" }), (options) =>
    expect(page.getByRole("heading", { name: `${POLITICIAN} を編集` })).toBeVisible(options),
  );
  await expect(targetSwitcher(page)).toContainText(POLITICIAN);

  await enter(page);
  await clickUntil(row.getByRole("button", { name: "帳簿を開く" }), (options) =>
    expect(page).toHaveURL(/\/politicians\/\d+\/books\/\d+\/entries$/, options),
  );
  await expect(targetSwitcher(page)).toContainText(POLITICIAN);
});

test("政治団体の表に担当者が出て、設定と帳簿を開くと対象も切り替わる", async ({ page }) => {
  await page.goto("/political-organizations");
  await expect(page.getByRole("columnheader")).toHaveText([
    "名称",
    "年度",
    "編集できる担当者",
    "操作",
  ]);
  await expect(targetRow(page, ORGANIZATION)).toContainText("bar@example.com");
  await expect(targetRow(page, ORGANIZATION)).toContainText("2025");

  const row = targetRow(page, OTHER_ORGANIZATION);
  await clickUntil(row.getByRole("button", { name: "設定" }), (options) =>
    expect(
      page.getByRole("heading", { name: `「${OTHER_ORGANIZATION}」を編集` }),
    ).toBeVisible(options),
  );
  await expect(targetSwitcher(page)).toContainText(OTHER_ORGANIZATION);

  await enter(page);
  await sidebarOf(page).getByRole("link", { name: "政治団体" }).click();
  await clickUntil(
    targetRow(page, ORGANIZATION).getByRole("button", { name: "帳簿を開く" }),
    (options) => expect(page).toHaveURL("/transactions", options),
  );
  await expect(targetSwitcher(page)).toContainText(ORGANIZATION);
});
