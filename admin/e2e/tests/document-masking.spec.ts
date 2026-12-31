import { expect, type Page, test } from "@playwright/test";
import { clickUntil } from "../helpers/interactions";
import { closeFilter, filterOption, openFilter } from "../helpers/journal-filter";
import { selectTarget } from "../helpers/target";

test("詳細カードの領収書の行で、個人情報をマスクした箇所の数が分かる", async ({
  page,
}) => {
  await page.goto("/");
  await selectTarget(page, "サンプル 太郎", 2026);
  await page.getByRole("link", { name: "仕訳の確認・編集" }).click();
  await expect(page.getByRole("heading", { name: "仕訳の確認・編集" })).toBeVisible();

  const search = page.getByLabel("科目・項目・支払先で検索");
  const receipt = receiptRow(page);

  await search.fill("イヤホン代");
  await clickUntil(page.getByRole("row").filter({ hasText: "イヤホン代" }), (options) =>
    expect(receipt).toContainText("個人情報を 3 箇所マスク", options),
  );

  await search.fill("ボネクタ利用料");
  await clickUntil(page.getByRole("row").filter({ hasText: "ボネクタ利用料" }), (options) =>
    expect(receipt).toContainText("個人情報を 2 箇所マスク", options),
  );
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

const receiptRow = (page: Page) =>
  page
    .getByRole("region", { name: "公開ページの項目" })
    .getByRole("region", { name: "領収書", exact: true });
const viewer = (page: Page) => page.getByRole("dialog", { name: "領収書の個人情報マスクを確認" });
const row = (page: Page, name: string) => page.getByRole("row").filter({ hasText: name });
const receiptCell = (page: Page, name: string) =>
  row(page, name).getByRole("button", { name: /^公開領収書/ });

const linkOf = (page: Page) => {
  const { searchParams } = new URL(page.url());
  return { receipt: searchParams.get("receipt"), page: searchParams.get("page") };
};
const withParams = (page: Page, params: Record<string, string>) => {
  const url = new URL(page.url());
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  return url.toString();
};

async function openReceipt(page: Page, name: string) {
  await clickUntil(receiptCell(page, name), (options) =>
    expect(viewer(page)).toBeVisible(options),
  );
  await expect.poll(() => linkOf(page).page).toBe("1");
}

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

test("公開領収書の印は少し外側を押しても開き、さらに外側では何も起きない", async ({ page }) => {
  await stubPageImages(page, 1);
  await openLedger(page);
  const name = "ボネクタ利用料";
  const cell = receiptCell(page, name);
  await clickUntil(row(page, "イヤホン代"), (options) =>
    expect(row(page, "イヤホン代")).toHaveAttribute("aria-selected", "true", options),
  );
  await cell.scrollIntoViewIfNeeded();
  const box = await cell.boundingBox();
  if (!box) throw new Error("公開領収書の印が表示されていません");
  const middle = box.y + box.height / 2;

  await page.mouse.click(box.x - 9, middle);
  await expect(viewer(page)).toHaveCount(0);
  await expect(row(page, name)).toHaveAttribute("aria-selected", "false");

  await page.mouse.click(box.x - 4, middle);
  await expect(viewer(page)).toBeVisible();
});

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
    const original = dialog.getByRole("region", { name: "原本" });
    const originalWidth = () => original.evaluate((pane) => pane.scrollWidth / pane.clientWidth);
    await dialog.getByRole("button", { name: "拡大", exact: true }).click();
    await expect.poll(originalWidth).toBeCloseTo(2, 1);
    await original.evaluate((pane) => {
      pane.scrollTop = 300;
    });
    await expect.poll(() => masked.evaluate((pane) => Math.round(pane.scrollTop))).toBe(300);
    await dialog.getByRole("button", { name: "元の大きさ" }).click();
    await expect.poll(originalWidth).toBeCloseTo(1, 1);

    const arrow = dialog.getByRole("button", { name: "次の領収書" });
    const before = await arrow.boundingBox();
    await dialog.getByRole("button", { name: "確認済みにして次へ" }).click();
    await expect(dialog.getByText("2 / 2", { exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "未確認 残り 1 枚" })).toBeVisible();

    await dialog.getByRole("button", { name: "確認済みにする" }).click();
    await expect(dialog.getByText("すべて確認済み")).toBeVisible();
    await expect(dialog.getByText("2 / 2", { exact: true })).toBeVisible();

    await dialog.getByRole("button", { name: "前の領収書" }).click();
    await expect(dialog.getByText(/^\d{4}\.\d{2}\.\d{2} foo@example\.com が確認$/)).toBeVisible();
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
    await expect(dialog.getByText("マスク箇所：住所、電話番号")).toBeVisible();
    await dialog.getByRole("button", { name: /^確認済みに/ }).click();
    await expect(dialog.getByText("イヤホン代", { exact: true })).toHaveCount(0);
    await dialog.getByRole("button", { name: "前の領収書" }).click();
    await expect(dialog.getByText("イヤホン代", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");

    await expect(row(page, "イヤホン代")).toHaveAttribute("aria-selected", "true");
    await expect(receiptCell(page, "イヤホン代")).toHaveAttribute("title", "公開領収書 確認済み");
    const receipt = receiptRow(page);
    await expect(receipt.getByText("公開ページに表示中", { exact: true })).toBeVisible();
    await expect(receipt.getByText("確認済み", { exact: true })).toBeVisible();

    await receipt.getByRole("button", { name: "拡大して比較" }).click();
    await dialog.getByRole("button", { name: "未確認に戻す" }).click();
    await expect(dialog.getByRole("button", { name: /^確認済みに/ })).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(receipt.getByText("未確認", { exact: true })).toBeVisible();
    await expect(receipt.getByText("公開ページでは「準備中」と表示中", { exact: true })).toBeVisible();

    await receipt.getByRole("button", { name: "公開領収書を拡大して原本と見比べる" }).click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await page
      .getByRole("region", { name: "書類", exact: true })
      .getByRole("button", { name: /^プレビューを押して/ })
      .click();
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
    const nextPage = dialog.getByRole("button", { name: "次のページへ", exact: true });

    await expect(dialog.getByText("1 / 2 ページ")).toBeVisible();
    await expect(nextPage).toBeVisible();
    await expect(confirm).toHaveCount(0);
    await nextPage.click();
    await expect(dialog.getByText("2 / 2 ページ")).toBeVisible();
    await expect(confirm).toBeEnabled();
    await expect(nextPage).toHaveCount(0);
    await dialog.getByRole("button", { name: "前のページ" }).click();
    await expect(dialog.getByText("1 / 2 ページ")).toBeVisible();
    await expect(nextPage).toBeVisible();
    await expect(confirm).toHaveCount(0);
    await dialog.getByRole("button", { name: "次のページ", exact: true }).click();
    await expect(confirm).toBeEnabled();
  });

  test("次の領収書と次のページの画像は移る前に読み込まれ、移っても戻っても読み直さない（#2372）", async ({ page }) => {
    await stubPageImages(page, 1);
    await openLedger(page);
    await resetToUnconfirmed(page, "イヤホン代");
    await resetToUnconfirmed(page, "ボネクタ利用料");
    await openFilter(page, "公開領収書");
    await filterOption(page, /^未確認/).click();
    await closeFilter(page);

    const requested: string[] = [];
    await page.route(PAGE_IMAGES, async (route) => {
      const url = route.request().url();
      if (!url.includes("size=thumbnail")) requested.push(url);
      await route.fulfill({
        contentType: "image/svg+xml",
        headers: { "X-Page-Count": "2" },
        body: TALL_IMAGE,
      });
    });
    const documentsOf = (pageNumber: number) => [
      ...new Set(
        requested
          .filter((url) => url.includes(`/pages/${pageNumber}?`))
          .map((url) => url.match(/documents\/([^/]+)\//)?.[1]),
      ),
    ];
    const requestsOf = (id: string | undefined, pageNumber: number) =>
      requested.filter((url) => url.includes(`/documents/${id}/pages/${pageNumber}?`)).length;

    await page.getByRole("button", { name: /^公開領収書 未確認/ }).first().click();
    const dialog = viewer(page);
    const images = dialog.getByRole("img", { name: /^(原本|公開領収書)$/ });
    await expect(dialog.getByText("1 / 2", { exact: true })).toBeVisible();
    await expect.poll(() => requested.length).toBe(6);
    const [current, next] = documentsOf(1);
    expect(requestsOf(current, 1)).toBe(2);
    expect(requestsOf(current, 2)).toBe(2);
    expect(requestsOf(next, 1)).toBe(2);
    await expect(dialog.getByRole("button", { name: /^確認済みに/ })).toHaveCount(0);

    await dialog.getByRole("button", { name: "次のページへ", exact: true }).click();
    await expect(dialog.getByText("2 / 2 ページ")).toBeVisible();
    await expect(images).toHaveCount(2);
    await expect(dialog.getByRole("button", { name: /^確認済みに/ })).toBeEnabled();

    await dialog.getByRole("button", { name: "次の領収書" }).click();
    await expect(dialog.getByText("2 / 2", { exact: true })).toBeVisible();
    await expect(images).toHaveCount(2);
    await expect(dialog.getByRole("button", { name: /^確認済みに/ })).toHaveCount(0);
    await expect.poll(() => requestsOf(next, 2)).toBe(2);

    await dialog.getByRole("button", { name: "前の領収書" }).click();
    await expect(dialog.getByText("1 / 2", { exact: true })).toBeVisible();
    await expect(images).toHaveCount(2);
    await expect(dialog.getByText("1 / 2 ページ")).toBeVisible();
    expect(requested).toHaveLength(8);
    expect(new Set(requested).size).toBe(8);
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
    await expect(confirm).toHaveCount(0);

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

    const missing = dialog.getByRole("region", { name: "公開領収書" });
    await expect(missing.getByText("未作成", { exact: true })).toBeVisible();
    await expect(missing.getByText("順番に作成します。完了後、この画面に表示します")).toBeVisible();
    await expect(dialog.getByText("公開領収書の作成後に確認できます")).toBeVisible();
    await expect(dialog.getByRole("button", { name: /^確認済みに/ })).toHaveCount(0);
    await expect(dialog.getByText(/未作成・失敗など \d+ 枚/)).toBeVisible();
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
    await dialog.getByRole("button", { name: "マスク箇所を修正する" }).click();
    await expect(dialog.getByRole("textbox", { name: "修正内容" })).toBeVisible();
    await expect(published).toBeVisible();
    await dialog.getByRole("button", { name: "キャンセル" }).click();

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

  test("公開画面の案内は、仕訳を選ぶ前から出て選んでも一覧が動かず、すべて確認済みにすると消える（#2369）", async ({
    page,
  }) => {
    await stubPageImages(page, 1);
    const openPage = async (name: string) => {
      await page.getByRole("link", { name, exact: true }).click();
      await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    };
    await page.goto("/");
    await selectTarget(page, "E2E 議員", 2026);
    await openPage("仕訳の確認・編集");
    await resetToUnconfirmed(page, "視察の資料代");

    await openPage("公開");
    const notice = page.getByRole("note").filter({ hasText: "確認済みでない公開領収書" });
    const withReceipt = page.getByRole("checkbox", { name: "視察の資料代を公開対象にする" });
    const withoutReceipt = page.getByRole("checkbox", { name: "視察の電車代を公開対象にする" });
    await expect(notice).toContainText("確認済みでない公開領収書が 1 枚あります。");
    await expect(withReceipt).not.toBeChecked();
    const before = await withReceipt.boundingBox();
    const noticeBox = await notice.boundingBox();
    if (!before || !noticeBox) throw new Error("案内か仕訳の一覧が表示されていません");
    expect(noticeBox.y + noticeBox.height).toBeLessThanOrEqual(before.y);

    await clickUntil(withoutReceipt, (options) => expect(withoutReceipt).toBeChecked(options));
    await expect(notice).toContainText("確認済みでない公開領収書が 1 枚あります。");
    expect(await withReceipt.boundingBox()).toEqual(before);
    await withReceipt.click();
    await expect(withReceipt).toBeChecked();
    expect(await withReceipt.boundingBox()).toEqual(before);

    await notice.getByRole("link", { name: "帳簿で確認する" }).click();
    await expect(page.getByText("指定した仕訳 1件")).toBeVisible();
    await clickUntil(receiptCell(page, "視察の資料代"), (options) =>
      expect(viewer(page)).toBeVisible(options),
    );
    await viewer(page).getByRole("button", { name: /^確認済みに/ }).click();
    await expect(viewer(page).getByRole("button", { name: "未確認に戻す" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(viewer(page)).toHaveCount(0);

    await openPage("公開");
    await expect(page.locator("label").filter({ hasText: "視察の資料代" })).toContainText(
      "公開領収書確認済み",
    );
    await expect(notice).toHaveCount(0);

    await openPage("仕訳の確認・編集");
    await resetToUnconfirmed(page, "視察の資料代");
  });

  test("リンクで開いた後に確認して画面が更新されても、移った先の領収書のままになる（#2386）", async ({ page }) => {
    await stubPageImages(page, 1);
    await openLedger(page);
    await resetToUnconfirmed(page, "イヤホン代");
    await stubPageImages(page, 2);
    await openReceipt(page, "イヤホン代");
    const { receipt } = linkOf(page);
    const firstPage = /\/api\/research-fund\/documents\/[^/]+\/pages\/1\?/;
    await page.route(firstPage, (route) => route.fulfill({ status: 500 }));
    await page.goto(withParams(page, { page: "2" }));
    const dialog = viewer(page);
    const confirm = dialog.getByRole("button", { name: /^確認済みに/ });

    await expect(dialog.getByText("2 / 2 ページ")).toBeVisible();
    await expect(confirm).toHaveCount(0);
    const fromFirstPage = dialog.getByRole("button", { name: "1 ページ目から確認する" });
    await test.step("1 ページ目を表示できないうちは、確認済みにできない", async () => {
      await fromFirstPage.click();
      await expect(dialog.getByRole("button", { name: "読み直す" })).toHaveCount(2);
      await dialog.getByRole("button", { name: "次のページへ", exact: true }).click();
      await expect(dialog.getByRole("img", { name: "公開領収書" })).toBeVisible();
      await expect(fromFirstPage).toBeVisible();
      await expect(confirm).toHaveCount(0);
    });
    await page.unroute(firstPage);
    await fromFirstPage.click();
    await expect(dialog.getByRole("img", { name: "原本" })).toBeVisible();
    await expect(dialog.getByRole("img", { name: "公開領収書" })).toBeVisible();
    await dialog.getByRole("button", { name: "次のページへ", exact: true }).click();
    await confirm.click();
    await expect.poll(() => linkOf(page).receipt).not.toBe(receipt);
    await expect(dialog.getByText("1 / 2 ページ")).toBeVisible();

    await dialog.getByRole("button", { name: "前の領収書" }).click();
    await dialog.getByRole("button", { name: "未確認に戻す" }).click();
    await expect(dialog.getByRole("button", { name: "未確認に戻す" })).toHaveCount(0);
    await expect.poll(() => linkOf(page)).toEqual({ receipt, page: "1" });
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
      await expect(viewer(page).getByRole("button", { name: "マスク箇所を修正する" })).toBeDisabled();
      await expect(viewer(page).getByRole("button", { name: /^確認済みに/ })).toHaveCount(0);
    });
  });
});

test.describe("マスクの直したい所だけを、言葉で伝えて修正する（#2321）", () => {
  async function openMisakiLedger(page: Page) {
    await page.goto("/");
    await selectTarget(page, "サンプル 美咲", 2026);
    await page.getByRole("link", { name: "仕訳の確認・編集" }).click();
    await expect(page.getByRole("heading", { name: "仕訳の確認・編集" })).toBeVisible();
  }

  test("修正内容の入力欄はキャンセルと Esc で元に戻り、詳細カードには作り直しのボタンが無い", async ({ page }) => {
    await stubPageImages(page, 1);
    await openLedger(page);

    const receipt = receiptRow(page);
    await page.getByLabel("科目・項目・支払先で検索").fill("イヤホン代");
    await clickUntil(row(page, "イヤホン代"), (options) =>
      expect(receipt).toContainText("個人情報を 3 箇所マスク", options),
    );
    await expect(receipt.getByRole("button", { name: /作り直す|再作成する/ })).toHaveCount(0);

    await clickUntil(receiptCell(page, "イヤホン代"), (options) => expect(viewer(page)).toBeVisible(options));
    const dialog = viewer(page);
    const input = dialog.getByRole("textbox", { name: "修正内容" });

    await dialog.getByRole("button", { name: "マスク箇所を修正する" }).click();
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute("placeholder", "例：宿泊者の住所をマスクする。合計金額のマスクを解除する");
    await expect(dialog.getByRole("button", { name: "マスクを作り直す", exact: true })).toBeEnabled();
    await input.fill("合計金額のマスクを解除する\n宿泊者の住所をマスクする");
    await expect(input).toHaveValue("合計金額のマスクを解除する\n宿泊者の住所をマスクする");
    await page.keyboard.press("Escape");
    await expect(input).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "前の領収書" })).toBeVisible();

    await dialog.getByRole("button", { name: "マスク箇所を修正する" }).click();
    await expect(input).toHaveValue("");
    await dialog.getByRole("button", { name: "キャンセル" }).click();
    await expect(input).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "マスク箇所を修正する" })).toBeVisible();
  });

  test("位置が保存されていない公開領収書は、先に作り直しが要ると伝え、その場で作り直せる", async ({ page }) => {
    await stubPageImages(page, 1);
    await openLedger(page);
    await clickUntil(receiptCell(page, "ボネクタ利用料"), (options) => expect(viewer(page)).toBeVisible(options));
    const dialog = viewer(page);

    await dialog.getByRole("button", { name: "マスク箇所を修正する" }).click();
    await expect(dialog.getByRole("alert")).toHaveText(
      "この公開領収書はマスク箇所の位置が保存されていないため、修正する前に作り直す必要があります",
    );
    await expect(dialog.getByRole("textbox", { name: "修正内容" })).toHaveCount(0);
    await dialog.getByRole("button", { name: "作り直す" }).click();
    await expect(page.getByRole("dialog", { name: "公開領収書を作り直しますか？" })).toBeVisible();
  });

  for (const { title, name, instruction } of [
    { title: "修正内容を書いて", name: "書籍代", instruction: "合計金額のマスクを解除する" },
    { title: "修正内容を空のまま", name: "会議室利用料", instruction: "" },
  ]) {
    test(`${title}作り直すと、同じ領収書のまま生成中になり、移って戻っても生成中が出る`, async ({ page }) => {
      await stubPageImages(page, 1);
      await openMisakiLedger(page);
      await openReceipt(page, name);
      const dialog = viewer(page);
      const { receipt } = linkOf(page);
      const generating = dialog
        .getByRole("region", { name: "公開領収書" })
        .getByText("生成中", { exact: true });

      const revise = dialog.getByRole("button", { name: "マスク箇所を修正する" });
      await expect(revise.or(generating)).toBeVisible();
      // why: CI は失敗したテストをやり直すので、前の試行で送った作り直しが残っていても続けられるようにする
      if (await revise.isVisible()) {
        await revise.click();
        await expect(
          dialog.getByText("空のまま押すと、共通の決まりだけで最初から作り直します"),
        ).toBeVisible();
        await dialog.getByRole("textbox", { name: "修正内容" }).fill(instruction);
        await dialog.getByRole("button", { name: "マスクを作り直す", exact: true }).click();
        await expect(dialog.getByRole("textbox", { name: "修正内容" })).toHaveCount(0);
      }

      const expectGenerating = async () => {
        await expect(dialog.getByText(name, { exact: true })).toBeVisible();
        await expect(generating).toBeVisible();
        await expect(dialog.getByRole("img", { name: "公開領収書" })).toHaveCount(0);
        await expect(dialog.getByRole("img", { name: "原本" })).toBeVisible();
        await expect(dialog.getByText("生成中です。完了後、この画面を更新します")).toBeVisible();
        await expect(revise).toHaveCount(0);
        await expect(dialog.getByRole("button", { name: /^確認済みに/ })).toHaveCount(0);
      };
      await expectGenerating();
      expect(linkOf(page).receipt).toBe(receipt);

      const next = dialog.getByRole("button", { name: "次の領収書" });
      const previous = dialog.getByRole("button", { name: "前の領収書" });
      const [leave, comeBack] = (await next.isEnabled()) ? [next, previous] : [previous, next];
      await leave.click();
      await expect.poll(() => linkOf(page).receipt).not.toBe(receipt);
      await comeBack.click();
      await expectGenerating();
    });
  }

  test("修正が終わった公開領収書は未確認に戻り、伝えた内容と変わった箇所が枠付きで出る", async ({ page }) => {
    await stubPageImages(page, 1);
    await openMisakiLedger(page);
    await expect(receiptCell(page, "チラシ印刷代")).toHaveAttribute("title", "公開領収書 未確認");
    await clickUntil(receiptCell(page, "チラシ印刷代"), (options) => expect(viewer(page)).toBeVisible(options));
    const dialog = viewer(page);
    const result = dialog.getByRole("region", { name: "マスク箇所の修正" });

    await expect(dialog.getByText("修正済み・再確認", { exact: true })).toBeVisible();
    await expect(result).toContainText("修正内容：合計金額のマスクを解除する");
    await expect(result.getByText("「合計金額」のマスクを解除しました", { exact: true })).toBeVisible();
    const masked = dialog.getByRole("region", { name: "公開領収書" });
    await expect(masked.locator("[data-masking-change]")).toHaveAttribute("title", "「合計金額」のマスクを解除しました");
  });
});

test.describe("詳細カードで、領収書を公開ページの項目として見せる（#2322）", () => {
  test("原本は上部にだけ出て、領収書の行の縮小画像はマスクした画像から作られる", async ({ page }) => {
    await stubPageImages(page, 1);
    await openLedger(page);
    await clickUntil(row(page, "イヤホン代"), (options) =>
      expect(receiptRow(page)).toContainText("個人情報を 3 箇所マスク", options),
    );

    const original = page.getByRole("region", { name: "書類", exact: true });
    await expect(original).toContainText("原本");
    await expect(original).toContainText("公開ページには出ません");
    await expect(original).not.toContainText("公開領収書");
    await expect(page.getByText("公開中は、領収書以外を編集できません", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "確認済に戻す", exact: true })).toBeVisible();

    const thumbnail = receiptRow(page).getByRole("img", { name: "公開領収書の 1 ページ目" });
    await expect(thumbnail).toBeVisible();
    await expect(thumbnail).toHaveAttribute("src", /\/pages\/1\?.*version=masked/);
  });

  test("公開領収書がまだ無い書類は、縮小画像の代わりに空枠が出て、押すと確認画面が開く（#2367）", async ({ page }) => {
    await stubPageImages(page, 1);
    await openLedger(page);
    await clickUntil(row(page, "新聞購読料").first(), (options) =>
      expect(receiptRow(page).getByText("未作成", { exact: true })).toBeVisible(options),
    );
    await expect(receiptRow(page).getByRole("img")).toHaveCount(0);

    await receiptRow(page).getByTitle("公開領収書はまだありません").click();
    await expect(viewer(page).getByText("新聞購読料", { exact: true })).toBeVisible();
  });

  for (const width of [1280, 1440]) {
    test(`一覧の列は状態・公開領収書の順に並び、${width}px 幅で重ならない`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openLedger(page);
      const table = page.getByRole("table", { name: "仕訳の一覧" });
      await expect(table.getByRole("columnheader").nth(-2)).toHaveText("状態");
      await expect(table.getByRole("columnheader").last()).toContainText("公開領収書");
      await expect(row(page, "イヤホン代")).toBeVisible();

      const overlaps = await table.getByRole("row").evaluateAll((rows) =>
        rows.flatMap((line) => {
          const boxes = [...line.children].flatMap((cell) => {
            const range = document.createRange();
            range.selectNodeContents(cell);
            const content = range.getBoundingClientRect();
            const box = cell.getBoundingClientRect();
            if (content.width === 0) return [];
            const clipped = getComputedStyle(cell).overflowX === "hidden";
            return [
              clipped
                ? { left: Math.max(content.left, box.left), right: Math.min(content.right, box.right) }
                : { left: content.left, right: content.right },
            ];
          });
          return boxes.some((box, i) => i > 0 && box.left < boxes[i - 1].right - 0.5)
            ? [line.textContent]
            : [];
        }),
      );
      expect(overlaps).toEqual([]);
    });
  }
});

test.describe("表示中の領収書とページを、リンクで渡せる（#2386）", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  const stubTwoPages = (page: Page) =>
    page.route(PAGE_IMAGES, (route) =>
      Number(route.request().url().match(/\/pages\/(\d+)\?/)?.[1]) > 2
        ? route.fulfill({ status: 416, body: "ページが見つかりません" })
        : route.fulfill({
            contentType: "image/svg+xml",
            headers: { "X-Page-Count": "2" },
            body: TALL_IMAGE,
          }),
    );

  test("移るたびに URL が変わり、コピーしたリンクで同じページが開き、閉じると絞り込みだけが残る", async ({
    page,
    context,
  }) => {
    await stubTwoPages(page);
    await openLedger(page);
    await page.goto(withParams(page, { status: "published" }));
    await openReceipt(page, "イヤホン代");
    const dialog = viewer(page);
    const { receipt } = linkOf(page);
    const historyLength = await page.evaluate(() => window.history.length);

    await dialog.getByRole("button", { name: "次の領収書" }).click();
    await expect.poll(() => linkOf(page).receipt).not.toBe(receipt);
    await dialog.getByRole("button", { name: "前の領収書" }).click();
    await expect.poll(() => linkOf(page)).toEqual({ receipt, page: "1" });
    await dialog.getByRole("button", { name: "次のページ", exact: true }).click();
    await expect.poll(() => linkOf(page)).toEqual({ receipt, page: "2" });
    expect(await page.evaluate(() => window.history.length)).toBe(historyLength);

    await dialog.getByRole("button", { name: "リンクをコピー" }).click();
    await expect(dialog.getByRole("button", { name: "コピーしました" })).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(page.url());
    expect([...new URL(copied).searchParams.keys()].sort()).toEqual(["page", "receipt", "status"]);

    const other = await context.newPage();
    await stubTwoPages(other);
    await other.goto(copied);
    for (const step of ["開く", "再読み込み"]) {
      await test.step(step, async () => {
        if (step === "再読み込み") await other.reload();
        await expect(viewer(other).getByText("イヤホン代", { exact: true })).toBeVisible();
        await expect(viewer(other).getByText("2 / 2 ページ")).toBeVisible();
      });
    }
    await other.keyboard.press("Escape");
    await expect(viewer(other)).toHaveCount(0);
    expect(new URL(other.url()).search).toBe("?status=published");
    await other.reload();
    await expect(row(other, "イヤホン代")).toBeVisible();
    await expect(viewer(other)).toHaveCount(0);
  });

  test("絞り込みに含まれない領収書も、ページの指定がおかしいリンクも開ける", async ({ page }) => {
    await stubTwoPages(page);
    await openLedger(page);
    await openReceipt(page, "イヤホン代");
    const { receipt } = linkOf(page);
    const dialog = viewer(page);

    for (const number of ["99", "0", "abc"]) {
      await page.goto(withParams(page, { status: "draft", page: number }));
      await expect(dialog.getByText("イヤホン代", { exact: true })).toBeVisible();
      await expect(dialog.getByText("1 / 2 ページ")).toBeVisible();
      await expect(dialog.getByRole("img", { name: "原本" })).toBeVisible();
      expect(linkOf(page).receipt).toBe(receipt);
    }
    await page.goto(withParams(page, { page: "99" }));
    await expect.poll(() => linkOf(page).page).toBe("1");
  });

  test("見つからない領収書のリンクでは一覧が出て、見つからないことが伝わる", async ({ page }) => {
    await stubPageImages(page, 1);
    await page.goto("/");
    await selectTarget(page, "サンプル 美咲", 2026);
    await page.getByRole("link", { name: "仕訳の確認・編集" }).click();
    await openReceipt(page, "書籍代");
    const otherBook = linkOf(page).receipt ?? "";

    await openLedger(page);
    for (const receipt of [otherBook, "999999999", "abc"]) {
      await page.goto(withParams(page, { receipt }));
      await expect(page.getByText("リンクの領収書が、この帳簿に見つかりません")).toBeVisible();
      await expect(row(page, "イヤホン代")).toBeVisible();
      await expect(viewer(page)).toHaveCount(0);
    }
  });

  test("別の議員室を選んでいるときは、対象を切り替えて同じ領収書を開ける", async ({ page }) => {
    await stubTwoPages(page);
    await openLedger(page);
    await openReceipt(page, "イヤホン代");
    const link = withParams(page, { page: "2" });
    await page.goto("/");
    await selectTarget(page, "サンプル 美咲", 2026);

    await page.goto(link);
    await expect(page.getByText(/サンプル 太郎・2026年の帳簿を指しています/)).toBeVisible();
    await clickUntil(page.getByRole("button", { name: "対象を切り替えて開く" }), (options) =>
      expect(viewer(page)).toBeVisible(options),
    );
    await expect(viewer(page).getByText("イヤホン代", { exact: true })).toBeVisible();
    await expect(viewer(page).getByText("2 / 2 ページ")).toBeVisible();
  });

  test("コピーできなかったときは、失敗したことが分かる", async ({ page }) => {
    await page.addInitScript(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error("denied"));
    });
    await stubPageImages(page, 1);
    await openLedger(page);
    await openReceipt(page, "イヤホン代");
    await viewer(page).getByRole("button", { name: "リンクをコピー" }).click();
    await expect(page.getByText("リンクをコピーできませんでした")).toBeVisible();
  });
});
