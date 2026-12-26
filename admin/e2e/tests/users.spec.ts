import { expect, test } from "@playwright/test";

test.describe("担当の政治団体の割り当て（#2249）", () => {
	test("招待（予約）を登録するときに担当の政治団体を選べる", async ({ page }) => {
		const email = `invite-${Date.now()}@example.com`;
		await page.goto("/users");

		await page.getByLabel("招待するメールアドレス").fill(email);
		await page.getByRole("checkbox", { name: "招待（予約）の担当政治団体: サンプル党" }).check();
		await page.getByRole("button", { name: "招待を登録" }).click();

		const row = page.getByRole("row").filter({ hasText: email });
		await expect(row).toContainText("サンプル党");

		page.once("dialog", (dialog) => dialog.accept());
		await row.getByRole("button", { name: `${email} への招待を取り消す` }).click();
		await expect(row).toHaveCount(0);
	});

	test("既存ユーザーの担当の政治団体を付け外しできる", async ({ page }) => {
		const email = "baz@example.com";
		await page.goto("/users");
		const row = page.getByRole("row").filter({ hasText: email });
		const dialog = page.getByRole("dialog");
		const checkbox = dialog.getByRole("checkbox", { name: `${email} の担当政治団体: E2Eテスト団体` });
		const openDialog = () => row.getByRole("button", { name: `${email} の担当政治団体を変更` }).click();

		await openDialog();
		await checkbox.check();
		await dialog.getByRole("button", { name: "保存" }).click();
		await expect(dialog).toHaveCount(0);
		await page.reload();
		await expect(row).toContainText("E2Eテスト団体");

		await openDialog();
		await checkbox.uncheck();
		await dialog.getByRole("button", { name: "保存" }).click();
		await expect(dialog).toHaveCount(0);
		await page.reload();
		await expect(row).not.toContainText("E2Eテスト団体");
	});
});
