import { test, expect } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test.describe("ログインページ", () => {
	test("ログインページが正常に表示される", async ({ page }) => {
		const response = await page.goto("/login");

		expect(response?.status()).toBe(200);
		await expect(page).toHaveTitle("まる見え政治資金 - 管理画面");
	});

	test("正しい認証情報でログインに成功する", async ({ page }) => {
		await page.goto("/login");

		await page.getByLabel("Email").fill("foo@example.com");
		await page.getByLabel("Password").fill("foo@example.com");
		await page.getByRole("button", { name: "ログイン" }).click();

		await expect(page).toHaveURL("/politicians");
		await expect(page.getByRole("heading", { name: "議員室", level: 1 })).toBeVisible();
	});

	test("間違ったパスワードでログインに失敗する", async ({ page }) => {
		await page.goto("/login");

		await page.getByLabel("Email").fill("foo@example.com");
		await page.getByLabel("Password").fill("wrongpassword");
		await page.getByRole("button", { name: "ログイン" }).click();

		await expect(page).toHaveURL(/\/login/);
	});
});
