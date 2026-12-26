import { test, expect, type Locator, type Page } from "@playwright/test";
import { clickUntil } from "../helpers/interactions";
import {
	deleteTransactions,
	mfCsv,
	previewCsv,
	saveCsv,
	switchTargetYear,
} from "../helpers/transactions";

const YEAR_USED_ONLY_BY_THIS_SPEC = 2018;
const DONOR_TRANSACTION = {
	no: "8001",
	description: "E2E紐付け 個人寄附",
	row: `8001,${YEAR_USED_ONLY_BY_THIS_SPEC}/04/10,普通預金,,,,対象外,,30000,個人からの寄附,,,,対象外,,30000,E2E紐付け 個人寄附,寄附,`,
};
const COUNTERPART_TRANSACTION = {
	no: "8002",
	description: "E2E紐付け 事務所家賃",
	row: `8002,${YEAR_USED_ONLY_BY_THIS_SPEC}/05/20,事務所費,,,,対象外,,60000,普通預金,,,,対象外,,60000,E2E紐付け 事務所家賃,家賃,`,
};
const UNDER_THRESHOLD_GRANT_TRANSACTION = {
	no: "8003",
	description: "E2E紐付け 少額交付金",
	row: `8003,${YEAR_USED_ONLY_BY_THIS_SPEC}/06/15,事務所費,,,,対象外,,30000,普通預金,,,,対象外,,30000,E2E紐付け 少額交付金,家賃,`,
};

async function importUnassignedTransaction(page: Page, transaction: { no: string; row: string }) {
	await deleteTransactions(page, YEAR_USED_ONLY_BY_THIS_SPEC, [transaction.no]);
	await previewCsv(page, YEAR_USED_ONLY_BY_THIS_SPEC, "assign.csv", mfCsv([transaction.row]));
	await saveCsv(page, 1);
}

async function searchTransactions(page: Page, query: string) {
	await page.getByLabel("摘要、メモ、相手先で検索").fill(query);
	await clickUntil(page.getByRole("button", { name: "検索" }), (options) =>
		expect(page).toHaveURL(/search=/, options),
	);
}

async function assignFromDialog(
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

test.describe("寄付者・取引先の紐付け", () => {
	// why: Playwright の fullyParallel は同じ describe のテストも並列に動かす。"default" で解除しないと、CSV の取り込みがぶつかる
	test.describe.configure({ mode: "default", timeout: 90_000 });

	test.beforeEach(async ({ context }) => {
		await switchTargetYear(context, YEAR_USED_ONLY_BY_THIS_SPEC);
	});

	test("寄付者を紐付けると紐付け済みとして表示され、別の寄付者に変更できる", async ({ page }) => {
		await importUnassignedTransaction(page, DONOR_TRANSACTION);

		await page.goto("/assign/donors");
		await expect(page.getByRole("heading", { name: "寄付者紐付け管理", level: 1 })).toBeVisible();
		await expect(page.getByRole("main")).toContainText(`サンプル党／${YEAR_USED_ONLY_BY_THIS_SPEC}年度`);

		await searchTransactions(page, DONOR_TRANSACTION.description);
		const row = page.getByRole("row", { name: new RegExp(DONOR_TRANSACTION.description) });
		await expect(row).toContainText("未紐付け");

		await assignFromDialog(page, row, {
			button: "紐付け",
			searchLabel: "寄付者を検索",
			candidate: "寄附　太郎",
			submit: /この寄付者を紐付け/,
		});

		await expect(row).toBeHidden();

		await clickUntil(page.getByLabel("未紐付けのみ表示"), (options) =>
			expect(page).toHaveURL(/unassigned=false/, options),
		);
		await expect(row).toContainText("紐付け済み");
		await expect(row).toContainText("寄附　太郎");

		await assignFromDialog(page, row, {
			button: "変更",
			searchLabel: "寄付者を検索",
			candidate: "寄附　花子",
			submit: /この寄付者を紐付け/,
		});
		await expect(row).toContainText("寄附　花子");
		await expect(row).not.toContainText("寄附　太郎");

		await page.reload();
		await expect(row).toContainText("紐付け済み");
		await expect(row).toContainText("寄附　花子");
	});

	test("取引先を紐付けると紐付け済みとして表示され、別の取引先に変更できる", async ({ page }) => {
		await importUnassignedTransaction(page, COUNTERPART_TRANSACTION);

		await page.goto("/assign/counterparts");
		await expect(page.getByRole("heading", { name: "取引先紐付け管理", level: 1 })).toBeVisible();
		await expect(page.getByRole("main")).toContainText(`サンプル党／${YEAR_USED_ONLY_BY_THIS_SPEC}年度`);

		await searchTransactions(page, COUNTERPART_TRANSACTION.description);
		const row = page.getByRole("row", { name: new RegExp(COUNTERPART_TRANSACTION.description) });
		await expect(row).toContainText("未紐付け");
		await expect(row).toContainText("取引先必須");

		await assignFromDialog(page, row, {
			button: "紐付け",
			searchLabel: "取引先を検索",
			candidate: "不動産管理株式会社",
			submit: /紐付け \(1件\)/,
		});

		await expect(row).toBeHidden();

		await clickUntil(page.getByLabel("未紐付けのみ表示"), (options) =>
			expect(page).toHaveURL(/unassigned=false/, options),
		);
		await expect(row).toContainText("紐付け済み");
		await expect(row).toContainText("不動産管理株式会社");

		await assignFromDialog(page, row, {
			button: "変更",
			searchLabel: "取引先を検索",
			candidate: "NTT東日本",
			submit: /紐付け \(1件\)/,
		});
		await expect(row).toContainText("NTT東日本");
		await expect(row).not.toContainText("不動産管理株式会社");

		await page.reload();
		await expect(row).toContainText("紐付け済み");
		await expect(row).toContainText("NTT東日本");
	});

	test("5万円未満の支出も、交付金をONにすると取引先必須として表示される", async ({ page }) => {
		await importUnassignedTransaction(page, UNDER_THRESHOLD_GRANT_TRANSACTION);

		await page.goto("/assign/counterparts");
		await searchTransactions(page, UNDER_THRESHOLD_GRANT_TRANSACTION.description);
		const row = page.getByRole("row", {
			name: new RegExp(UNDER_THRESHOLD_GRANT_TRANSACTION.description),
		});
		const requiredOnly = page.locator("#counterpart-required-only");
		await expect(requiredOnly).toBeChecked();
		await expect(row).toBeHidden();

		await clickUntil(requiredOnly, (options) =>
			expect(page).toHaveURL(/counterpartRequired=false/, options),
		);
		await expect(row).toContainText("未紐付け");
		await expect(row).not.toContainText("取引先必須");

		await row.getByRole("switch", { name: "交付金フラグ" }).click();
		await expect(row).toContainText("取引先必須");

		await requiredOnly.click();
		await expect(page).not.toHaveURL(/counterpartRequired=false/);
		await expect(requiredOnly).toBeChecked();
		await expect(row).toContainText("取引先必須");
	});
});
