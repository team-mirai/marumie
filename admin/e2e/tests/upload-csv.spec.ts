import { test, expect, type Page } from "@playwright/test";
import {
	deleteTransactions,
	mfCsv,
	previewCsv,
	saveCsv,
	switchTargetYear,
} from "../helpers/transactions";

const YEAR_USED_ONLY_BY_THIS_SPEC = 2019;
const TRANSACTION_NOS = ["9001", "9002", "9003"];

const VALID_ROWS = [
	`9001,${YEAR_USED_ONLY_BY_THIS_SPEC}/04/10,普通預金,,,,対象外,,12345,個人からの寄附,,,,対象外,,12345,E2E取込 寄附A,寄附,`,
	`9002,${YEAR_USED_ONLY_BY_THIS_SPEC}/05/20,事務所費,,,,対象外,,23456,普通預金,,,,対象外,,23456,"E2E取込 家賃B\n5月分",家賃,`,
	`9003,${YEAR_USED_ONLY_BY_THIS_SPEC}/06/30,備品・消耗品費,,,,対象外,,34567,普通預金,,,,対象外,,34567,E2E取込 備品C,備品,`,
];

function previewTable(page: Page) {
	return page
		.getByRole("table")
		.filter({ has: page.getByRole("columnheader", { name: /摘要/ }) });
}

async function gotoTransactions(page: Page) {
	await page.goto("/transactions");
	await expect(page.getByRole("heading", { name: "取引一覧" })).toBeVisible();
	await expect(page.getByRole("main")).toContainText(`サンプル党／${YEAR_USED_ONLY_BY_THIS_SPEC}年度`);
}

test.describe("CSVアップロード（MFクラウド会計）", () => {
	// why: Playwright の fullyParallel は同じ describe のテストも並列に動かす。"default" で解除しないと、同じ取引の取り込みと削除がぶつかる
	test.describe.configure({ mode: "default" });

	test.beforeEach(async ({ page, context }) => {
		await switchTargetYear(context, YEAR_USED_ONLY_BY_THIS_SPEC);
		await deleteTransactions(page, YEAR_USED_ONLY_BY_THIS_SPEC, TRANSACTION_NOS);
	});

	test("プレビューに件数と内容が表示され、保存すると取引一覧に反映される", async ({ page }) => {
		await previewCsv(page, YEAR_USED_ONLY_BY_THIS_SPEC, "import.csv", mfCsv(VALID_ROWS));

		await expect(page.getByRole("tab", { name: "全件 (3)" })).toBeVisible();
		await expect(page.getByRole("tab", { name: "挿入 (3)" })).toBeVisible();
		await expect(page.getByRole("tab", { name: "無効 (0)" })).toBeVisible();

		const preview = previewTable(page);
		await expect(preview.locator("tbody tr")).toHaveCount(3);
		await expect(preview.getByRole("row", { name: /E2E取込 寄附A/ })).toContainText("¥12,345");
		await expect(preview.getByRole("row", { name: /E2E取込 寄附A/ })).toContainText(
			"個人からの寄附",
		);
		await expect(preview.getByRole("row", { name: /E2E取込 家賃B/ })).toContainText("¥23,456");
		await expect(preview.getByRole("row", { name: /E2E取込 備品C/ })).toContainText("¥34,567");

		await saveCsv(page, 3);

		await gotoTransactions(page);
		await expect(page.getByText("全 3 件中 1 - 3 件を表示")).toBeVisible();
		const table = page.getByRole("table");
		await expect(table.getByRole("row", { name: /E2E取込 寄附A/ })).toContainText("9001");
		await expect(table.getByRole("row", { name: /E2E取込 寄附A/ })).toContainText("¥12,345");
		await expect(table.getByRole("row", { name: /E2E取込 家賃B/ })).toContainText("9002");
		await expect(table.getByRole("row", { name: /E2E取込 備品C/ })).toContainText("9003");
	});

	test("同じ CSV を再度取り込むと重複はスキップされ、内容が変わった取引だけ更新される", async ({
		page,
	}) => {
		await previewCsv(page, YEAR_USED_ONLY_BY_THIS_SPEC, "import.csv", mfCsv(VALID_ROWS));
		await saveCsv(page, 3);

		await previewCsv(page, YEAR_USED_ONLY_BY_THIS_SPEC, "import.csv", mfCsv(VALID_ROWS));
		await expect(page.getByRole("tab", { name: "スキップ (3)" })).toBeVisible();
		await expect(page.getByRole("tab", { name: "挿入 (0)" })).toBeVisible();
		await expect(page.getByText("重複のためスキップされます")).toHaveCount(3);
		await expect(page.getByRole("button", { name: "このデータを保存する" })).toBeDisabled();

		const changedRows = [
			VALID_ROWS[0].replaceAll("12345", "54321"),
			VALID_ROWS[1],
			VALID_ROWS[2],
		];
		await previewCsv(page, YEAR_USED_ONLY_BY_THIS_SPEC, "import-changed.csv", mfCsv(changedRows));
		await expect(page.getByRole("tab", { name: "更新 (1)" })).toBeVisible();
		await expect(page.getByRole("tab", { name: "スキップ (2)" })).toBeVisible();
		await saveCsv(page, 1);

		await gotoTransactions(page);
		await expect(page.getByText("全 3 件中 1 - 3 件を表示")).toBeVisible();
		const updatedRow = page.getByRole("table").getByRole("row", { name: /E2E取込 寄附A/ });
		await expect(updatedRow).toContainText("¥54,321");
		await expect(updatedRow).not.toContainText("¥12,345");
	});

	test("不正な行はエラーとともに無効と表示され、取引一覧に取り込まれない", async ({ page }) => {
		const rows = [
			VALID_ROWS[0],
			`9002,${YEAR_USED_ONLY_BY_THIS_SPEC}/05/20,存在しない科目,,,,対象外,,23456,普通預金,,,,対象外,,23456,E2E取込 不正科目,家賃,`,
			`9003,${YEAR_USED_ONLY_BY_THIS_SPEC}/06/30,備品・消耗品費,,,,対象外,,34567,普通預金,,,,対象外,,34567,E2E取込 カテゴリなし,,`,
		];
		await previewCsv(page, YEAR_USED_ONLY_BY_THIS_SPEC, "invalid-rows.csv", mfCsv(rows));

		await expect(page.getByRole("tab", { name: "挿入 (1)" })).toBeVisible();
		await expect(page.getByRole("tab", { name: "無効 (2)" })).toBeVisible();
		const preview = previewTable(page);
		await expect(preview.getByRole("row", { name: /E2E取込 不正科目/ })).toContainText(
			'無効な借方科目: "存在しない科目"',
		);
		await expect(preview.getByRole("row", { name: /E2E取込 カテゴリなし/ })).toContainText(
			"独自のカテゴリが設定されていません",
		);

		await saveCsv(page, 1);

		await gotoTransactions(page);
		await expect(page.getByText("全 1 件中 1 - 1 件を表示")).toBeVisible();
		await expect(page.getByRole("table")).toContainText("E2E取込 寄附A");
		await expect(page.getByRole("table")).not.toContainText("E2E取込 不正科目");
		await expect(page.getByRole("table")).not.toContainText("E2E取込 カテゴリなし");
	});

	test("MFクラウド会計の形式でない CSV は形式の誤りがエラーとして表示され、保存できない", async ({
		page,
	}) => {
		await page.goto("/upload-csv");
		await expect(page.getByRole("main")).toContainText(`サンプル党／${YEAR_USED_ONLY_BY_THIS_SPEC}年度`);

		const alert = page.getByRole("alert").filter({ hasText: "プレビューに失敗しました" });
		await expect(async () => {
			await page.getByLabel("CSVファイル", { exact: true }).setInputFiles({
				name: "not-mf.csv",
				mimeType: "text/csv",
				buffer: Buffer.from("名前,金額\n山田,1000\n", "utf-8"),
			});
			await page.getByRole("button", { name: "プレビューを表示" }).click({ timeout: 5_000 });
			await expect(alert).toBeVisible({ timeout: 10_000 });
		}).toPass({ timeout: 30_000 });

		await expect(alert).toContainText("MFクラウド会計の仕訳帳の形式ではありません");
		await expect(page.getByRole("heading", { name: "取り込みプレビュー" })).toHaveCount(0);
		await expect(page.getByRole("button", { name: "このデータを保存する" })).toHaveCount(0);

		await gotoTransactions(page);
		await expect(page.getByText("トランザクションが登録されていません")).toBeVisible();
	});

	test("見出しだけでデータ行が無い CSV は取り込む取引が無いと表示され、保存できない", async ({
		page,
	}) => {
		await previewCsv(page, YEAR_USED_ONLY_BY_THIS_SPEC, "header-only.csv", mfCsv([]));

		await expect(page.getByText("取り込み対象の取引が見つかりませんでした。")).toBeVisible();
		await expect(page.getByRole("button", { name: "このデータを保存する" })).toHaveCount(0);
	});
});
