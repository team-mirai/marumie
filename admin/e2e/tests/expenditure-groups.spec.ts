import { test, expect } from "@playwright/test";
import { clickUntil } from "../helpers/interactions";
import { openTargetList, selectTarget, targetRow, targetSwitcher } from "../helpers/target";

test("活用方針を保存し、仕訳を束ねた支出群を作って編集し、同じ仕訳の二重紐づけを拒む", async ({ page }) => {
  const name = `e2e-group-${Date.now()}`;
  await page.goto("/politicians/new");
  await page.getByLabel("氏名").fill(name);
  await page.getByLabel("スラッグ").fill(name);
  await page.getByLabel("当選日").fill("2026-02-08");
  await page.getByRole("button", { name: "作成", exact: true }).click();
  await expect(page).toHaveURL("/politicians");
  const politicianRow = targetRow(page, name);
  await politicianRow.getByRole("link", { name: "年度帳簿を作る" }).click();
  await page.getByLabel(/^年度/).fill("2026");
  await page.getByRole("button", { name: "帳簿を作成" }).click();
  await expect(page.getByRole("heading", { name: "2026年度" })).toBeVisible();
  await selectTarget(page, name);

  await page.getByRole("link", { name: "仕訳の確認・編集" }).click();
  for (const [description, date, amount] of [
    ["視察先への移動", "2026-03-01", "1200"],
    ["資料の印刷", "2026-05-14", "3000"],
  ]) {
    const dialog = page.getByRole("dialog");
    // why: SSR された DOM はハイドレーションが終わる前でもクリックでき、そのクリックは握り潰される
    await expect(async () => {
      await page.getByRole("button", { name: "手動で仕訳を作成" }).click();
      await expect(dialog).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 20000 });
    await dialog.getByLabel("日付", { exact: true }).fill(date);
    await dialog.getByLabel("金額", { exact: true }).fill(amount);
    await dialog.getByLabel("項目名", { exact: true }).fill(description);
    await dialog.getByLabel("科目", { exact: true }).selectOption("transportation");
    await dialog.getByRole("button", { name: "下書きを作成" }).click();
    await expect(dialog).toBeHidden();
  }

  await page.getByRole("link", { name: "支出群と成果" }).click();
  await expect(page.getByRole("heading", { name: "支出群と成果" })).toBeVisible();
  await expect(page.getByText("まだ支出群がありません")).toBeVisible();

  const policy = page.getByLabel("活用方針（帳簿全体・議員本人が書く1〜2行）");
  await policy.fill("調査ツールとIT環境の整備に重点を置いて使います。");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByText("活用方針を保存しました")).toBeVisible();
  await page.reload();
  await expect(policy).toHaveValue("調査ツールとIT環境の整備に重点を置いて使います。");

  await page.getByRole("link", { name: "支出群を作る" }).click();
  await expect(page.getByRole("heading", { name: "支出群を作る" })).toBeVisible();
  await page.getByLabel("タイトル").fill("議会質問づくりの相棒");
  await page.getByLabel("使った目的と、そこから生まれたもの").fill("質問主意書2本の下調べに使った。");
  await page.getByLabel("成果物1のラベル").fill("議事録");
  await page.getByLabel("成果物1のURL").fill("https://example.com/minutes");
  await page.getByRole("button", { name: "成果物を追加" }).click();
  await page.getByLabel("成果物2のラベル").fill("レポート");

  const summary = page.getByRole("status", { name: "紐づけの集計" });
  const linkList = page.getByRole("listitem").filter({ hasText: "視察先への移動" });
  await linkList.getByRole("checkbox").check();
  await page.getByRole("listitem").filter({ hasText: "資料の印刷" }).getByRole("checkbox").check();
  await expect(summary).toContainText("¥4,200");
  await expect(summary).toContainText("2件");
  await expect(summary).toContainText("2026.03.01 〜 05.14");

  await page.getByRole("button", { name: "作成する" }).click();
  await expect(page).toHaveURL(/expenditure-groups$/);
  const card = page.locator('[data-slot="card"]').filter({ has: page.getByRole("heading", { name: "議会質問づくりの相棒" }) });
  await expect(card).toContainText("¥4,200");
  await expect(card).toContainText("2件");
  await expect(card).toContainText("2026.03.01 〜 05.14");
  await expect(card.getByRole("link", { name: "議事録" })).toHaveAttribute("href", "https://example.com/minutes");
  await expect(card).toContainText("レポート（報告は準備中）");

  await page.getByRole("link", { name: "支出群を作る" }).click();
  const taken = page.getByRole("listitem").filter({ hasText: "視察先への移動" });
  await expect(taken.getByRole("checkbox")).toBeDisabled();
  await expect(taken).toContainText("「議会質問づくりの相棒」に紐づけ済み");
  await page.getByLabel("仕訳を検索").fill("印刷");
  await expect(page.getByRole("listitem").filter({ hasText: "視察先への移動" })).toHaveCount(0);
  await page.getByRole("button", { name: "資料の印刷の詳細を表示" }).click();
  const detail = page.getByRole("complementary", { name: "仕訳の詳細" });
  await expect(detail).toContainText("資料の印刷");
  await expect(detail).toContainText("領収書なし");
  await page.getByRole("link", { name: "支出群の一覧に戻る" }).click();

  await card.getByRole("link", { name: "編集" }).click();
  await expect(page.getByRole("heading", { name: "支出群を編集" })).toBeVisible();
  await expect(page.getByLabel("タイトル")).toHaveValue("議会質問づくりの相棒");
  await expect(page.getByLabel("成果物2のURL")).toHaveValue("");
  await page.getByRole("listitem").filter({ hasText: "資料の印刷" }).getByRole("checkbox").uncheck();
  await page.getByLabel("タイトル").fill("議会質問づくりの相棒（改）");

  const targets = await openTargetList(page);
  const asked = page.waitForEvent("dialog");
  const clicked = targets.getByRole("button", { name: "サンプル党", exact: true }).click();
  const leaving = await asked;
  expect(leaving.message()).toContain("未保存の変更");
  await leaving.dismiss();
  await clicked;
  await page.keyboard.press("Escape");
  await expect(targets).toBeHidden();
  await expect(page.getByLabel("タイトル")).toHaveValue("議会質問づくりの相棒（改）");
  await expect(targetSwitcher(page)).toContainText(name);

  await page.getByRole("button", { name: "保存する" }).click();
  await expect(page).toHaveURL(/expenditure-groups$/);
  const askedAfterSave: string[] = [];
  page.on("dialog", (dialog) => {
    askedAfterSave.push(dialog.message());
    void dialog.accept();
  });
  await selectTarget(page, "サンプル党");
  await selectTarget(page, name);
  expect(askedAfterSave).toEqual([]);
  await page.getByRole("link", { name: "支出群と成果" }).click();
  await expect(page).toHaveURL(/expenditure-groups$/);
  const edited = page.locator('[data-slot="card"]').filter({ has: page.getByRole("heading", { name: "議会質問づくりの相棒（改）" }) });
  await expect(edited).toContainText("¥1,200");
  await expect(edited).toContainText("1件");
  await expect(edited).toContainText("2026.03.01");

  await page.getByRole("link", { name: "支出群を作る" }).click();
  const printed = page.getByRole("listitem").filter({ hasText: "資料の印刷" }).getByRole("checkbox");
  await expect(printed).toBeEnabled();
  await page.getByLabel("タイトル").fill("視察のまとめ");
  await page.getByLabel("使った目的と、そこから生まれたもの").fill("視察の記録を残した。");
  await printed.check();
  await page.getByRole("button", { name: "作成する" }).click();
  await expect(page).toHaveURL(/expenditure-groups$/);

  const titles = page.locator('[data-slot="card"]:has(h2) h2');
  await expect(titles).toHaveText(["議会質問づくりの相棒（改）", "視察のまとめ"]);
  await page.getByRole("button", { name: "視察のまとめを前に移動" }).click();
  await expect(titles).toHaveText(["視察のまとめ", "議会質問づくりの相棒（改）"]);
  await page.reload();
  await expect(titles).toHaveText(["視察のまとめ", "議会質問づくりの相棒（改）"]);

  const doomed = page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByRole("heading", { name: "視察のまとめ" }) });
  await doomed.getByRole("link", { name: "編集" }).click();
  await page.getByRole("button", { name: "この支出群を削除" }).click();
  await page.getByRole("button", { name: "削除する", exact: true }).click();
  await expect(page.getByText("支出群を削除しました")).toBeVisible();
  await expect(page).toHaveURL(/expenditure-groups$/);
  await expect(titles).toHaveText(["議会質問づくりの相棒（改）"]);
  await page.getByRole("link", { name: "支出群を作る" }).click();
  await expect(
    page.getByRole("listitem").filter({ hasText: "資料の印刷" }).getByRole("checkbox"),
  ).toBeEnabled();

  await page.goto("/politicians");
  await politicianRow.getByRole("button", { name: "削除", exact: true }).click();
  await page.getByRole("button", { name: "削除する", exact: true }).click();
  await expect(politicianRow).toHaveCount(0);
});

test("仕訳の詳細で、公開領収書の状態が分かり、作成済みのときだけ公開領収書を開ける", async ({ page }) => {
  await page.goto("/");
  await selectTarget(page, "サンプル 太郎", 2026);
  await page.getByRole("link", { name: "支出群と成果" }).click();
  await page.getByRole("link", { name: "支出群を作る" }).click();
  await expect(page.getByRole("heading", { name: "支出群を作る" })).toBeVisible();

  const detail = page.getByRole("complementary", { name: "仕訳の詳細" });
  const openLink = detail.getByRole("link", { name: "開く", exact: true });
  const candidate = (name: string) =>
    page
      .getByRole("listitem")
      .filter({ hasText: name })
      .filter({ hasText: "領収書あり" })
      .getByRole("button", { name: `${name}の詳細を表示` });

  await clickUntil(candidate("イヤホン代"), (options) =>
    expect(detail.getByText("作成済み", { exact: true })).toBeVisible(options),
  );
  await expect(detail).toContainText("マスク 3 箇所");
  await expect(openLink).toHaveAttribute(
    "href",
    /^\/api\/research-fund\/documents\/[^/?]+\?.*version=masked/,
  );
  await expect(detail.getByRole("button", { name: "再作成する" })).toHaveCount(0);

  await candidate("新聞購読料").click();
  await expect(detail.getByText("未作成", { exact: true })).toBeVisible();
  await expect(openLink).toHaveCount(0);
  await expect(detail.getByRole("button", { name: "再作成する" })).toHaveCount(0);
});
