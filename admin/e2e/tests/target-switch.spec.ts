import { expect, type Page, test } from "@playwright/test";
import { clickUntil } from "../helpers/interactions";
import {
  openTargetList,
  selectTarget,
  selectYear,
  targetSwitcher,
  yearSwitcher,
} from "../helpers/target";

const ORGANIZATION = "サンプル党";
const OTHER_ORGANIZATION = "E2Eテスト団体";
const POLITICIAN = "サンプル 太郎";

async function createPolitician(page: Page, name: string) {
  await page.goto("/politicians/new");
  await page.getByLabel("氏名").fill(name);
  await page.getByLabel("スラッグ").fill(name);
  await page.getByLabel("当選日").fill("2026-01-01");
  await page.getByRole("button", { name: "作成", exact: true }).click();
  await expect(page).toHaveURL("/politicians");
}

test("対象は議員室と政治団体に分かれて 1 回ずつ出て、名前で検索できる", async ({ page }) => {
  await page.goto("/transactions");
  await expect(yearSwitcher(page)).toContainText("2025年度");
  const list = await openTargetList(page);
  const offices = list.getByRole("region", { name: "議員室（調査研究費）" });
  const organizations = list.getByRole("region", { name: "政治団体（政治資金）" });

  await expect(offices.getByRole("button", { name: POLITICIAN, exact: true })).toHaveCount(1);
  await expect(organizations.getByRole("button", { name: ORGANIZATION, exact: true })).toHaveCount(1);
  await expect(
    organizations.getByRole("button", { name: ORGANIZATION, exact: true }),
  ).toHaveAttribute("aria-pressed", "true");

  await list.getByLabel("議員室・政治団体を検索").fill("サンプル太郎");
  await expect(offices.getByRole("button", { name: POLITICIAN, exact: true })).toBeVisible();
  await expect(organizations).toHaveCount(0);
  await list.getByLabel("議員室・政治団体を検索").fill("該当しない名前");
  await expect(list.getByText("一致する対象がありません")).toBeVisible();
});

test("同じ種類の切り替えと年度の切り替えでは、同じ画面のまま年度も引き継ぐ", async ({ page }) => {
  await page.goto("/balance-snapshots");
  await selectTarget(page, OTHER_ORGANIZATION);
  await expect(page).toHaveURL("/balance-snapshots");
  await expect(page.getByRole("main")).toContainText(`${OTHER_ORGANIZATION}／2025年度`);

  await clickUntil(yearSwitcher(page), (options) =>
    expect(page.getByRole("menuitemradio").first()).toBeVisible(options),
  );
  const years = (await page.getByRole("menuitemradio").allInnerTexts()).map((text) =>
    Number.parseInt(text, 10),
  );
  expect(years).toEqual([...years].sort((a, b) => b - a));
  await page.keyboard.press("Escape");

  const year = years.find((candidate) => candidate !== 2025) as number;
  await selectYear(page, year);
  await expect(page).toHaveURL("/balance-snapshots");
  await expect(page.getByRole("main")).toContainText(`${OTHER_ORGANIZATION}／${year}年度`);
});

test("種類が変わると決まった画面に移り、選択はリロード後も別のタブでも同じになる", async ({
  page,
  context,
}) => {
  await page.goto("/transactions");
  const otherTab = await context.newPage();
  await otherTab.goto("/balance-snapshots");
  await expect(targetSwitcher(otherTab)).toContainText(ORGANIZATION);

  await selectTarget(page, POLITICIAN);
  await expect(page).toHaveURL(/\/politicians\/\d+\/books\/\d+\/entries$/);
  await expect(targetSwitcher(otherTab)).toContainText(POLITICIAN);
  await expect(otherTab).toHaveURL(page.url());

  const sidebar = page.getByRole("complementary");
  await expect(sidebar.getByRole("link", { name: "取引一覧" })).toHaveCount(0);
  for (const name of [
    "書類スキャン",
    "仕訳の確認・編集",
    "支払先",
    "支給の登録",
    "公開",
    "支出群と成果",
    "読み取りプロンプト",
  ]) {
    await expect(sidebar.getByRole("link", { name })).toHaveAttribute(
      "href",
      /\/politicians\/\d+\/books\/\d+\//,
    );
  }
  await page.reload();
  await expect(targetSwitcher(page)).toContainText(POLITICIAN);

  await selectTarget(page, ORGANIZATION);
  await expect(page).toHaveURL("/transactions");
  await expect(otherTab).toHaveURL("/transactions");
  await otherTab.close();
});

test("年度帳簿の無い議員室を選ぶと年度帳簿の画面に移り、帳簿を作ると選べるようになる", async ({
  page,
}) => {
  const name = `e2e-bookless-${Date.now()}`;
  await createPolitician(page, name);
  await page.goto("/transactions");

  let list = await openTargetList(page);
  await list.getByRole("link", { name: new RegExp(`${name}.*年度帳簿なし`) }).click();
  await expect(page).toHaveURL(/\/politicians\/\d+\/books$/);
  await expect(list).toBeHidden();
  await expect(page.getByRole("heading", { name: `${name}の帳簿一覧` })).toBeVisible();

  const sidebar = page.getByRole("complementary");
  const settings = sidebar.getByRole("region", { name: "この議員室の設定" });
  await expect(targetSwitcher(page)).toContainText(name);
  await expect(settings.getByRole("link")).toHaveText(["プロフィール", "年度帳簿"]);
  await expect(sidebar.getByRole("link", { name: "書類スキャン" })).toHaveCount(0);
  await settings.getByRole("link", { name: "プロフィール" }).click();
  await expect(page.getByRole("heading", { name: `${name} を編集` })).toBeVisible();
  await expect(settings.getByRole("link")).toHaveText(["プロフィール", "年度帳簿"]);
  await settings.getByRole("link", { name: "年度帳簿" }).click();
  await expect(page.getByRole("heading", { name: `${name}の帳簿一覧` })).toBeVisible();

  await page.getByLabel(/^年度/).fill("2026");
  await page.getByRole("button", { name: "帳簿を作成" }).click();
  await expect(page.getByRole("heading", { name: "2026年度" })).toBeVisible();
  list = await openTargetList(page);
  await expect(list.getByRole("button", { name, exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await selectTarget(page, name, 2026);
});

test("未保存の変更があるときは確かめ、取りやめると入力も対象も変わらない", async ({ page }) => {
  await page.goto("/balance-snapshots");
  const balance = page.getByLabel(/残高 \(円\)/);
  await expect(async () => {
    await balance.fill("12345");
    await expect(page.getByRole("button", { name: "残高を登録" })).toBeDisabled();
    const list = await openTargetList(page);
    const asked = page.waitForEvent("dialog", { timeout: 5_000 });
    const clicked = list.getByRole("button", { name: OTHER_ORGANIZATION, exact: true }).click();
    const confirm = await asked;
    expect(confirm.message()).toContain("未保存の変更");
    await confirm.dismiss();
    await clicked;
  }).toPass({ timeout: 30_000 });
  await expect(balance).toHaveValue("12345");
  await expect(targetSwitcher(page)).toContainText(ORGANIZATION);

  await page.keyboard.press("Escape");
  const messages: string[] = [];
  page.on("dialog", (dialog) => {
    messages.push(dialog.type());
    void dialog.accept();
  });
  await selectTarget(page, OTHER_ORGANIZATION);
  expect(messages).toEqual(["confirm"]);
  await expect(balance).toHaveValue("");
});

test("折りたたんだサイドバーでも、キーボードだけで開く・選ぶ・閉じるができる", async ({ page }) => {
  await page.goto("/transactions");
  const sidebar = page.getByRole("complementary");
  await clickUntil(sidebar.getByRole("button", { name: "サイドバーを折りたたむ" }), (options) =>
    expect(sidebar).toHaveAttribute("data-collapsed", "true", options),
  );
  const list = page.getByRole("dialog", { name: "対象を選ぶ" });

  await targetSwitcher(page).focus();
  await page.keyboard.press("Enter");
  await expect(list.getByLabel("議員室・政治団体を検索")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(list).toBeHidden();
  await expect(targetSwitcher(page)).toBeFocused();

  await yearSwitcher(page).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitemradio").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitemradio")).toHaveCount(0);
  // why: Radix はメニューが DOM から消えた後に非同期でフォーカスを戻すので、待たずに一覧を開くとフォーカスを奪われて閉じる
  await expect(yearSwitcher(page)).toBeFocused();

  await targetSwitcher(page).focus();
  await page.keyboard.press("Enter");
  await expect(list.getByLabel("議員室・政治団体を検索")).toBeFocused();
  await page.keyboard.type(OTHER_ORGANIZATION);
  await expect(list.getByRole("button")).toHaveCount(1);
  await page.keyboard.press("ArrowDown");
  await expect(list.getByRole("button", { name: OTHER_ORGANIZATION, exact: true })).toBeFocused();
  await Promise.all([
    page.waitForNavigation({ waitUntil: "load" }),
    page.keyboard.press("Enter"),
  ]);
  await expect(targetSwitcher(page)).toHaveAccessibleName(new RegExp(OTHER_ORGANIZATION));
});

test("画面の「対象を切り替え」ボタンからも同じ一覧を開ける", async ({ page }) => {
  await page.goto("/transactions");
  const list = page.getByRole("dialog", { name: "対象を選ぶ" });
  await clickUntil(
    page.getByRole("main").getByRole("button", { name: "対象を切り替え" }),
    (options) => expect(list).toBeVisible(options),
  );
  await expect(list.getByRole("button", { name: POLITICIAN, exact: true })).toBeVisible();
  await expect(list.getByRole("button", { name: OTHER_ORGANIZATION, exact: true })).toBeVisible();
});
