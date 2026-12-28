import { expect, type Page, test } from "@playwright/test";
import { clickUntil } from "../helpers/interactions";
import { closeFilter, filterOption, openFilter } from "../helpers/journal-filter";
import { selectTarget } from "../helpers/target";

test("仕訳の書類で、公開領収書でマスクした種類が分かり、位置が保存されていない書類は箇所数だけが出る", async ({
  page,
}) => {
  await page.goto("/");
  await selectTarget(page, "サンプル 太郎", 2026);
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

const PAGE_IMAGES = "**/api/research-fund/documents/*/pages/**";
const TALL_IMAGE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="2400"><rect width="600" height="2400" fill="#fff"/></svg>';

// why: シードの書類は実ファイルを持たないので、ページの画像だけを差し替える
async function stubPageImages(page: Page, pageCount: number) {
  await page.route(PAGE_IMAGES, (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      headers: { "X-Page-Count": String(pageCount) },
      body: TALL_IMAGE,
    }),
  );
}

async function openLedger(page: Page) {
  await page.goto("/");
  await selectTarget(page, "サンプル 太郎", 2026);
  await page.getByRole("link", { name: "仕訳の確認・編集" }).click();
  await expect(page.getByRole("heading", { name: "仕訳の確認・編集" })).toBeVisible();
}

const viewer = (page: Page) => page.getByRole("dialog", { name: "領収書の確認" });
const row = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });
const receiptCell = (page: Page, name: string) =>
  row(page, name).getByRole("button", { name: /^公開領収書/ });

async function resetToUnconfirmed(page: Page, name: string) {
  await clickUntil(receiptCell(page, name), (options) => expect(viewer(page)).toBeVisible(options));
  const next = viewer(page).getByRole("button", { name: /^確認済みに/ });
  const undo = viewer(page).getByRole("button", { name: "未確認に戻す" });
  await expect(next.or(undo)).toBeVisible();
  if (await undo.isVisible()) await undo.click();
  await expect(next).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(viewer(page)).toHaveCount(0);
}

test.describe("原本と公開領収書を見比べて確認する（#2326）", () => {
  test.describe.configure({ mode: "serial" });

  test("絞り込んだ領収書を順に送って確認済みにでき、条件から外れても戻って未確認に戻せる", async ({
    page,
  }) => {
    await stubPageImages(page, 1);
    await openLedger(page);
    await resetToUnconfirmed(page, "イヤホン代");
    await resetToUnconfirmed(page, "ボネクタ利用料");

    await openFilter(page, "公開領収書");
    await expect(page.getByRole("menuitemcheckbox").first()).toHaveText("未確認2");
    await filterOption(page, /^未確認/).click();
    await closeFilter(page);

    await page.getByRole("button", { name: /^公開領収書 未確認/ }).first().click();
    const dialog = viewer(page);
    await expect(dialog.getByText("1 / 2", { exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "前の領収書" })).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "未確認 残り 2 枚" })).toBeVisible();
    await expect(dialog.getByRole("img", { name: "原本" })).toBeVisible();
    await expect(dialog.getByRole("img", { name: "公開領収書" })).toBeVisible();

    const policy = dialog.getByRole("button", { name: "マスクのポリシー" });
    await expect(dialog.getByText("マスクしないもの")).toBeHidden();
    await policy.click();
    await expect(dialog.getByText("マスクしないもの")).toBeVisible();
    await policy.click();

    const masked = dialog.getByRole("region", { name: "公開領収書" });
    await dialog.getByRole("button", { name: "拡大", exact: true }).click();
    await dialog.getByRole("region", { name: "原本" }).evaluate((pane) => {
      pane.scrollTop = 300;
    });
    await expect.poll(() => masked.evaluate((pane) => Math.round(pane.scrollTop))).toBe(300);

    const arrow = dialog.getByRole("button", { name: "次の領収書" });
    const before = await arrow.boundingBox();
    await dialog.getByRole("button", { name: "確認済みにして次へ" }).click();
    await expect(dialog.getByText("2 / 2", { exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "未確認 残り 1 枚" })).toBeVisible();

    await dialog.getByRole("button", { name: "確認済みにする" }).click();
    await expect(dialog.getByText("すべて確認済み")).toBeVisible();
    await expect(dialog.getByText("2 / 2", { exact: true })).toBeVisible();

    await dialog.getByRole("button", { name: "前の領収書" }).click();
    await expect(dialog.getByText(/^foo@example\.comが\d{4}\.\d{2}\.\d{2}に確認$/)).toBeVisible();
    expect(await arrow.boundingBox()).toEqual(before);
    await dialog.getByRole("button", { name: "未確認に戻す" }).click();
    await expect(dialog.getByRole("button", { name: "未確認 残り 1 枚" })).toBeVisible();
    await dialog.getByRole("button", { name: "次の領収書" }).click();
    await dialog.getByRole("button", { name: "未確認に戻す" }).click();
    await expect(dialog.getByRole("button", { name: "未確認 残り 2 枚" })).toBeVisible();
  });

  test("確認すると一覧と詳細カードに出て、閉じると最後に見ていた行が選ばれている", async ({ page }) => {
    await stubPageImages(page, 1);
    await openLedger(page);
    await resetToUnconfirmed(page, "イヤホン代");

    await receiptCell(page, "イヤホン代").click();
    const dialog = viewer(page);
    await expect(dialog.locator("[data-masking-region]")).toHaveCount(3);
    await expect(dialog.getByText("マスク箇所：住所、電話番号（3 箇所）")).toBeVisible();
    await dialog.getByRole("button", { name: /^確認済みに/ }).click();
    await expect(dialog.getByText("イヤホン代", { exact: true })).toHaveCount(0);
    await dialog.getByRole("button", { name: "前の領収書" }).click();
    await expect(dialog.getByText("イヤホン代", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");

    await expect(row(page, "イヤホン代")).toHaveAttribute("aria-selected", "true");
    await expect(receiptCell(page, "イヤホン代")).toHaveAttribute("title", "公開領収書 確認済み");
    const documentPanel = page.getByRole("region", { name: "書類", exact: true });
    await expect(documentPanel.getByText("確認済み", { exact: true })).toBeVisible();

    await documentPanel.getByRole("button", { name: "拡大して比較" }).click();
    await dialog.getByRole("button", { name: "未確認に戻す" }).click();
    await expect(dialog.getByRole("button", { name: /^確認済みに/ })).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(documentPanel.getByText("未確認", { exact: true })).toBeVisible();

    await documentPanel.getByRole("button", { name: /^プレビューを押して/ }).click();
    await expect(dialog).toBeVisible();
  });

  test("複数ページの書類は、最後のページを見るまで確認済みにできない", async ({ page }) => {
    await stubPageImages(page, 2);
    await openLedger(page);
    await clickUntil(receiptCell(page, "イヤホン代"), (options) =>
      expect(viewer(page)).toBeVisible(options),
    );
    const dialog = viewer(page);
    const confirm = dialog.getByRole("button", { name: /^確認済みに/ });

    await expect(dialog.getByText("ページ 1 / 2")).toBeVisible();
    await expect(confirm).toBeDisabled();
    await dialog.getByRole("button", { name: "次のページ" }).click();
    await expect(confirm).toBeEnabled();
    await dialog.getByRole("button", { name: "前のページ" }).click();
    await expect(confirm).toBeEnabled();
  });

  test("画像を表示できないうちは確認済みにできず、読み直すと確認済みにできる", async ({ page }) => {
    await stubPageImages(page, 1);
    await openLedger(page);
    await resetToUnconfirmed(page, "イヤホン代");
    await page.route(PAGE_IMAGES, (route) =>
      route.fulfill({
        contentType: "image/jpeg",
        headers: { "X-Page-Count": "1" },
        body: "broken",
      }),
    );
    await receiptCell(page, "イヤホン代").click();
    const dialog = viewer(page);
    const confirm = dialog.getByRole("button", { name: /^確認済みに/ });

    await expect(dialog.getByText("書類の画像を表示できませんでした")).toHaveCount(2);
    await expect(confirm).toBeDisabled();

    await stubPageImages(page, 1);
    for (const name of ["原本", "公開領収書"]) {
      const pane = dialog.getByRole("region", { name });
      await pane.getByRole("button", { name: "読み直す" }).click();
      await expect(pane.getByRole("img", { name })).toBeVisible();
    }
    await expect(confirm).toBeEnabled();
  });

  test("確認済みにする処理の途中では閉じず、終わると次の領収書へ移る", async ({ page }) => {
    await stubPageImages(page, 1);
    await openLedger(page);
    await resetToUnconfirmed(page, "イヤホン代");
    await receiptCell(page, "イヤホン代").click();
    const dialog = viewer(page);
    const confirm = dialog.getByRole("button", { name: "確認済みにして次へ" });
    await expect(confirm).toBeEnabled();

    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/*", async (route) => {
      if (route.request().method() === "POST") await held;
      await route.fallback();
    });
    await confirm.click();
    await expect(confirm).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    release();

    await expect(dialog.getByText("イヤホン代", { exact: true })).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "前の領収書" }).click();
    await dialog.getByRole("button", { name: "未確認に戻す" }).click();
    await expect(confirm).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });

  test("公開領収書がまだ無い書類は、状態だけが出て確認済みにできない", async ({ page }) => {
    await stubPageImages(page, 1);
    await openLedger(page);
    await clickUntil(receiptCell(page, "新聞購読料").first(), (options) =>
      expect(viewer(page)).toBeVisible(options),
    );
    const dialog = viewer(page);

    await expect(dialog.getByRole("region", { name: "公開領収書" })).toHaveText("未作成");
    await expect(dialog.getByRole("button", { name: /^確認済みに/ })).toBeDisabled();
    await expect(dialog.getByText(/公開領収書がまだ無いもの \d+ 枚/)).toBeVisible();
  });

  test("公開中の仕訳の領収書は、確認の状態に応じて公開ページでの出方が出る（#2320）", async ({ page }) => {
    await stubPageImages(page, 1);
    await openLedger(page);
    await resetToUnconfirmed(page, "イヤホン代");

    await receiptCell(page, "イヤホン代").click();
    const dialog = viewer(page);
    const preparing = dialog.getByText("公開ページでは「準備中」と表示しています", { exact: true });
    const published = dialog.getByText(
      "公開中です。変更すると、再確認が終わるまで「準備中」と表示されます",
      { exact: true },
    );
    await expect(preparing).toBeVisible();
    await expect(published).toHaveCount(0);

    await dialog.getByRole("button", { name: /^確認済みに/ }).click();
    await expect(dialog.getByText("イヤホン代", { exact: true })).toHaveCount(0);
    await dialog.getByRole("button", { name: "前の領収書" }).click();
    await expect(dialog.getByText("イヤホン代", { exact: true })).toBeVisible();
    await expect(published).toBeVisible();
    await expect(preparing).toHaveCount(0);

    await dialog.getByRole("button", { name: "未確認に戻す" }).click();
    await expect(preparing).toBeVisible();
  });

  test("一括の作り直しの確認ダイアログに、未確認に戻る枚数が出る", async ({ page }) => {
    await stubPageImages(page, 1);
    await openLedger(page);
    await resetToUnconfirmed(page, "ボネクタ利用料");
    await resetToUnconfirmed(page, "イヤホン代");
    await receiptCell(page, "イヤホン代").click();
    const review = viewer(page);
    await review.getByRole("button", { name: "確認済みにして次へ" }).click();
    await expect(review.getByText("イヤホン代", { exact: true })).toHaveCount(0);
    await expect(review.getByRole("button", { name: "前の領収書" })).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(review).toHaveCount(0);
    await expect(receiptCell(page, "イヤホン代")).toHaveAttribute("title", "公開領収書 確認済み");

    await page.goto("/public-receipt-regeneration");
    const dialog = page.getByRole("dialog");
    await clickUntil(page.getByRole("button", { name: "一括で作り直す" }), (options) =>
      expect(dialog).toBeVisible(options),
    );
    await expect(
      dialog.getByText("確認済みの公開領収書1枚は、未確認に戻ります。", { exact: true }),
    ).toBeVisible();
    await expect(dialog.getByRole("heading")).not.toHaveText(/^1件/);

    await openLedger(page);
    await resetToUnconfirmed(page, "イヤホン代");
  });

  test.describe("担当外の議員室を見る人", () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test("見比べることはできるが、確認済みにはできない", async ({ page }) => {
      await stubPageImages(page, 1);
      await page.goto("/login");
      await page.getByLabel("Email").fill("baz@example.com");
      await page.getByLabel("Password").fill("baz@example.com");
      await page.getByRole("button", { name: "ログイン" }).click();
      await expect(page).toHaveURL("/");
      await openLedger(page);
      await clickUntil(receiptCell(page, "イヤホン代"), (options) =>
        expect(viewer(page)).toBeVisible(options),
      );

      await expect(viewer(page).getByRole("img", { name: "公開領収書" })).toBeVisible();
      await expect(viewer(page).getByRole("button", { name: /^確認済みに/ })).toBeDisabled();
    });
  });
});
