import { expect, test as setup } from "@playwright/test";
import { selectTarget } from "../helpers/target";
import { STORAGE_STATE } from "../../playwright.config";

setup("ログインしてグローバル対象を選び storageState を保存する", async ({ page }) => {
	await page.goto("/login");
	await page.getByLabel("Email").fill("foo@example.com");
	await page.getByLabel("Password").fill("foo@example.com");
	await page.getByRole("button", { name: "ログイン" }).click();
	await expect(page).toHaveURL("/politicians");

	await page.goto("/transactions");
	await selectTarget(page, "サンプル党", 2025);
	await expect(page).toHaveURL("/transactions");

	await page.context().storageState({ path: STORAGE_STATE });
});
