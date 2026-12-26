import { test, expect, type Page } from "@playwright/test";

async function failServerActions(page: Page) {
  await page.route("**/balance-snapshots", (route) =>
    route.request().method() === "POST" ? route.abort() : route.fallback(),
  );
}

test("残高の登録と削除は、失敗も成功も画面に表示される", async ({ page }) => {
  const balance = 100_000_000 + (Date.now() % 100_000_000);
  const row = page.getByRole("row").filter({ hasText: balance.toLocaleString("ja-JP") });
  const date = page.getByLabel("残高日付");
  const amount = page.getByLabel("残高 (円)");
  const submit = page.getByRole("button", { name: "残高を登録" });
  const success = page.getByText("残高スナップショットが正常に登録されました");
  page.on("dialog", (dialog) => dialog.accept());

  await page.goto("/balance-snapshots");
  await expect(page.getByRole("table")).toBeVisible();

  await failServerActions(page);
  await date.fill("2020-01-01");
  await amount.fill(String(balance));
  await submit.click();
  await expect(page.getByText("残高スナップショットの登録に失敗しました")).toBeVisible();
  await expect(success).toHaveCount(0);
  await expect(date).toHaveValue("2020-01-01");
  await expect(amount).toHaveValue(String(balance));

  await page.unroute("**/balance-snapshots");
  await submit.click();
  await expect(success).toBeVisible();
  await expect(amount).toHaveValue("");
  await expect(row).toBeVisible();

  await failServerActions(page);
  await row.getByRole("button", { name: "削除" }).click();
  await expect(page.getByText("残高スナップショットの削除に失敗しました")).toBeVisible();
  await expect(row).toBeVisible();

  await page.unroute("**/balance-snapshots");
  await row.getByRole("button", { name: "削除" }).click();
  await expect(page.getByText("残高スナップショットを削除しました")).toBeVisible();
  await expect(row).toHaveCount(0);
});
