import { readFile } from "node:fs/promises";
import { test, expect, type Locator, type Page } from "@playwright/test";
import * as iconv from "iconv-lite";
import { clickUntil } from "../helpers/interactions";
import { mfCsv, previewCsv, saveCsv } from "../helpers/transactions";

function keyValueCell(page: Page, label: string): Locator {
	return page
		.getByRole("row")
		.filter({ has: page.getByRole("rowheader", { name: label, exact: true }) })
		.getByRole("cell");
}

async function readYen(cell: Locator): Promise<number> {
	const text = (await cell.textContent())?.trim() ?? "";
	expect(text).toMatch(/^¥-?[\d,]+$/);
	return Number(text.replace(/[¥,]/g, ""));
}

function xmlText(xml: string, tag: string): string | undefined {
	return new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(xml)?.[1];
}

async function readSummary(page: Page) {
	return {
		syunyuSgk: await readYen(keyValueCell(page, "収入総額")),
		zennenKksGk: await readYen(keyValueCell(page, "前年繰越額")),
		honnenSyunyuGk: await readYen(keyValueCell(page, "本年収入額")),
		sisyutuSgk: await readYen(keyValueCell(page, "支出総額")),
		yokunenKksGk: await readYen(keyValueCell(page, "翌年繰越額")),
		kojinKifuGk: await readYen(keyValueCell(page, "個人寄附")),
	};
}

async function switchTarget(page: Page, orgName: string, year: number): Promise<void> {
	await clickUntil(page.getByRole("button", { name: "現在の対象を切り替え" }), (options) =>
		expect(page.getByRole("dialog")).toBeVisible(options),
	);
	await page
		.getByRole("dialog")
		.getByRole("button", { name: `${orgName}／${year}年度` })
		.click();
	await expect(page.getByRole("button", { name: "現在の対象を切り替え" })).toContainText(
		`${orgName}／${year}年度`,
	);
}

test.describe("報告書エクスポート", () => {
	test("プレビューに対象団体・年度のプロフィールと取引の集計が表示される", async ({ page }) => {
		await page.goto("/export-report");

		await expect(page.getByRole("heading", { name: "報告書エクスポート", level: 1 })).toBeVisible();
		await expect(page.getByRole("tab", { name: "表形式プレビュー" })).toHaveAttribute(
			"aria-selected",
			"true",
		);

		await expect(keyValueCell(page, "報告年")).toHaveText("2025");
		await expect(keyValueCell(page, "政治団体名称")).toHaveText("サンプル党");
		await expect(keyValueCell(page, "主たる事務所の所在地")).toHaveText(
			"東京都千代田区永田町一丁目1番1号 テストビル4階",
		);

		const summary = await readSummary(page);
		expect(summary.honnenSyunyuGk).toBeGreaterThan(0);
		expect(summary.sisyutuSgk).toBeGreaterThan(0);
		expect(summary.syunyuSgk).toBe(summary.zennenKksGk + summary.honnenSyunyuGk);
		expect(summary.yokunenKksGk).toBe(summary.syunyuSgk - summary.sisyutuSgk);
	});

	test("ダウンロードした XML にプレビューと同じ内容が入っている", async ({ page }) => {
		await page.goto("/export-report");
		await expect(keyValueCell(page, "政治団体名称")).toHaveText("サンプル党");

		const summary = await readSummary(page);

		const downloadPromise = page.waitForEvent("download");
		await clickUntil(page.getByRole("button", { name: "XMLをダウンロード" }), (options) =>
			expect(page.getByText("XMLファイルをダウンロードしました")).toBeVisible(options),
		);
		const download = await downloadPromise;

		expect(download.suggestedFilename()).toMatch(/^report_2025_sample-party_\d{8}_\d{4}\.xml$/);

		const xml = iconv.decode(await readFile(await download.path()), "shift_jis");

		expect(xmlText(xml, "HOUKOKU_NEN")).toBe("2025");
		expect(xmlText(xml, "DANTAI_NM")).toBe("サンプル党");
		expect(xmlText(xml, "JIM_ADR")).toBe("東京都千代田区永田町一丁目1番1号");

		expect(xmlText(xml, "SYUNYU_SGK")).toBe(String(summary.syunyuSgk));
		expect(xmlText(xml, "ZENNEN_KKS_GK")).toBe(String(summary.zennenKksGk));
		expect(xmlText(xml, "HONNEN_SYUNYU_GK")).toBe(String(summary.honnenSyunyuGk));
		expect(xmlText(xml, "SISYUTU_SGK")).toBe(String(summary.sisyutuSgk));
		expect(xmlText(xml, "YOKUNEN_KKS_GK")).toBe(String(summary.yokunenKksGk));
		expect(xmlText(xml, "KOJIN_KIFU_GK")).toBe(String(summary.kojinKifuGk));
	});

	test("報告書プロフィールに入力した前年繰越額がプレビューと XML に反映される", async ({ page }) => {
		const orgName = `前年繰越額テスト団体 ${Date.now()}`;
		await page.goto("/political-organizations/new");
		await page.getByLabel(/表示名/).fill(orgName);
		await page.getByLabel(/スラッグ/).fill(`export-report-carryover-${Date.now()}`);
		await page.getByRole("button", { name: "作成" }).click();
		await expect(page).toHaveURL("/political-organizations");

		const year = new Date().getFullYear();
		await switchTarget(page, orgName, year);

		await page.goto("/export-report");
		await page.getByRole("link", { name: "プロフィール登録ページへ" }).click();
		await expect(page.locator(`form[data-financial-year="${year}"]`)).toBeVisible();

		const carryoverInput = page.getByLabel("前年繰越額（円）");
		await carryoverInput.fill("1234567");
		await page.getByRole("button", { name: /^保存/ }).click();
		await expect(page.getByText("保存しました")).toBeVisible();

		await page.reload();
		await expect(carryoverInput).toHaveValue("1234567");

		await page.goto("/export-report");
		await expect(keyValueCell(page, "前年繰越額")).toHaveText("¥1,234,567");
		await expect(keyValueCell(page, "収入総額")).toHaveText("¥1,234,567");
		await expect(keyValueCell(page, "翌年繰越額")).toHaveText("¥1,234,567");

		const downloadPromise = page.waitForEvent("download");
		await clickUntil(page.getByRole("button", { name: "XMLをダウンロード" }), (options) =>
			expect(page.getByText("XMLファイルをダウンロードしました")).toBeVisible(options),
		);
		const download = await downloadPromise;
		const xml = iconv.decode(await readFile(await download.path()), "shift_jis");

		expect(xmlText(xml, "ZENNEN_KKS_GK")).toBe("1234567");
		expect(xmlText(xml, "SYUNYU_SGK")).toBe("1234567");
		expect(xmlText(xml, "YOKUNEN_KKS_GK")).toBe("1234567");
	});

	test("プレビューを開いたあとに収入総額が 12 桁を超えると、ダウンロード時に理由が表示される", async ({
		page,
		context,
	}) => {
		const orgName = `桁数超過テスト団体 ${Date.now()}`;
		await page.goto("/political-organizations/new");
		await page.getByLabel(/表示名/).fill(orgName);
		await page.getByLabel(/スラッグ/).fill(`export-report-limit-${Date.now()}`);
		await page.getByRole("button", { name: "作成" }).click();
		await expect(page).toHaveURL("/political-organizations");

		const year = new Date().getFullYear();
		await switchTarget(page, orgName, year);

		const row = `1,${year}/01/01,普通預金,,,,対象外,,1,個人からの寄附,,,,対象外,,1,E2E桁数超過 寄附,寄附,`;
		await previewCsv(page, year, "limit.csv", mfCsv([row]), orgName);
		await saveCsv(page, 1);

		await page.goto("/export-report");
		await page.getByRole("link", { name: "プロフィール登録ページへ" }).click();
		await expect(page.locator(`form[data-financial-year="${year}"]`)).toBeVisible();
		const profileUrl = page.url();
		await page.getByLabel("前年繰越額（円）").fill("0");
		await page.getByRole("button", { name: /^保存/ }).click();
		await expect(page.getByText("保存しました")).toBeVisible();

		await page.goto("/export-report");
		await expect(keyValueCell(page, "収入総額")).toHaveText("¥1");

		const otherTab = await context.newPage();
		await otherTab.goto(profileUrl);
		await otherTab.getByLabel("前年繰越額（円）").fill("999999999999");
		await otherTab.getByRole("button", { name: /^保存/ }).click();
		await expect(otherTab.getByText("保存しました")).toBeVisible();

		const reason = page.getByText("収入総額が様式の上限（12桁）を超えています");
		await clickUntil(page.getByRole("button", { name: "XMLをダウンロード" }), (options) =>
			expect(reason).toBeVisible(options),
		);
	});

	test("報告書プロフィールが未登録の団体では、登録を促す案内が表示される", async ({ page }) => {
		const orgName = `報告書未登録テスト団体 ${Date.now()}`;
		await page.goto("/political-organizations/new");
		await page.getByLabel(/表示名/).fill(orgName);
		await page.getByLabel(/スラッグ/).fill(`export-report-no-profile-${Date.now()}`);
		await page.getByRole("button", { name: "作成" }).click();
		await expect(page).toHaveURL("/political-organizations");

		const year = new Date().getFullYear();
		await switchTarget(page, orgName, year);

		await page.goto("/export-report");

		const main = page.getByRole("main");
		await expect(main).toContainText(
			`${year}年の報告書プロフィールが登録されていません。先にプロフィールを登録してください。`,
		);
		await expect(main.getByRole("link", { name: "プロフィール登録ページへ" })).toHaveAttribute(
			"href",
			new RegExp(`/political-organizations/\\d+/report-profile\\?year=${year}$`),
		);
		await expect(main.getByRole("button", { name: "XMLをダウンロード" })).toHaveCount(0);
		await expect(main.getByRole("tab", { name: "表形式プレビュー" })).toHaveCount(0);
	});
});
