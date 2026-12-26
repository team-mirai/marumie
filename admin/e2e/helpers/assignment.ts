import { expect, type Locator, type Page } from "@playwright/test";
import { clickUntil } from "./interactions";

export async function assignFromDialog(
	page: Page,
	row: Locator,
	{
		button,
		searchLabel,
		candidate,
		submit,
	}: { button: string; searchLabel: string; candidate: string; submit: RegExp },
) {
	const dialog = page.getByRole("dialog");
	await clickUntil(row.getByRole("button", { name: button, exact: true }), (options) =>
		expect(dialog).toBeVisible(options),
	);
	await dialog.getByLabel(searchLabel).fill(candidate);
	// why: Playwright はアクセシブルネームの全角スペースを半角に正規化する
	await dialog
		.getByRole("option", { name: new RegExp(candidate.replace(/\s/g, "\\s")) })
		.click();
	await dialog.getByRole("button", { name: submit }).click();
	await expect(dialog).toBeHidden();
}
