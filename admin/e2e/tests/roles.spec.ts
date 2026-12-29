import { expect, type Page, test } from "@playwright/test";
import { assignFromDialog } from "../helpers/assignment";
import { clickUntil } from "../helpers/interactions";
import { openTargetList, selectTarget } from "../helpers/target";
import {
	deleteTransactions,
	mfCsv,
	previewCsv,
	saveCsv,
	searchTransactionsToDelete,
	switchTargetYear,
} from "../helpers/transactions";

test.use({ storageState: { cookies: [], origins: [] } });

async function loginAs(page: Page, email: string) {
	await page.goto("/login");
	await page.getByLabel("Email").fill(email);
	await page.getByLabel("Password").fill(email);
	await page.getByRole("button", { name: "ログイン" }).click();
	await expect(page).not.toHaveURL(/\/login/);
}

async function selectOrganization(page: Page, name: string) {
	await page.goto("/transactions");
	await selectTarget(page, name);
	await expect(page).toHaveURL("/transactions");
}

async function openOrganizationSettings(page: Page) {
	await page.getByRole("complementary").getByRole("link", { name: "団体情報" }).click();
	await expect(page.getByRole("heading", { name: /を編集$/ })).toBeVisible();
}

const GLOBAL_ADMIN_SCREENS = [
	"/politicians",
	"/politicians/new",
	"/political-organizations",
	"/political-organizations/new",
	"/users",
	"/data-sync",
	"/sync-export",
	"/sync-import",
	"/research-fund-sync-export",
	"/research-fund-sync-import",
	"/public-receipt-regeneration",
];

async function expectAskedToSelectTarget(page: Page, path: string) {
	await page.goto(path);
	await expect(page).toHaveURL("/");
	await expect(page.getByRole("heading", { name: "対象を選んでください" })).toBeVisible();
}

test.describe("political_fund だけのユーザー", () => {
	test.beforeEach(async ({ page }) => {
		await loginAs(page, "bar@example.com");
	});

	test("ログインすると対象を選ぶよう促され、選ぶとその帳簿が開く。全体の管理は出ない", async ({ page }) => {
		const sidebar = page.getByRole("complementary");
		await expect(page.getByRole("heading", { name: "対象を選んでください" })).toBeVisible();
		await expect(sidebar.getByRole("link")).toHaveCount(0);

		const list = page.getByRole("dialog", { name: "対象を選ぶ" });
		await clickUntil(
			page.getByRole("main").getByRole("button", { name: "対象を切り替え" }),
			(options) => expect(list).toBeVisible(options),
		);
		await list.getByRole("button", { name: "サンプル党", exact: true }).click();
		await expect(page).toHaveURL("/transactions");
		await expect(sidebar.getByRole("link", { name: "取引一覧" })).toBeVisible();
		await expect(sidebar.getByRole("link", { name: "全体の管理" })).toHaveCount(0);

		await page.goto("/");
		await expect(page).toHaveURL("/transactions");
	});

	test("対象切り替えに議員室が出ない", async ({ page }) => {
		const list = await openTargetList(page);

		await expect(list.getByRole("button", { name: "サンプル党", exact: true })).toBeVisible();
		await expect(list.getByRole("button", { name: /サンプル 太郎/ })).toHaveCount(0);
		await expect(list.getByRole("heading", { name: /議員室/ })).toHaveCount(0);
		await expect(list.getByRole("searchbox", { name: "政治団体を検索", exact: true })).toBeVisible();
	});

	test("担当が先頭に、担当でない団体は閲覧のみとして出て、選んでいる間は切り替え欄にも閲覧のみと出る", async ({ page }) => {
		const switcher = page.getByRole("region", { name: "現在の対象" });
		await selectTarget(page, "サンプル党");
		await expect(switcher).toContainText("サンプル党");
		await expect(switcher.getByText("閲覧のみ")).toHaveCount(0);

		const list = await openTargetList(page);
		await expect(list.getByRole("heading").first()).toHaveText("担当");
		await expect(
			list.getByRole("region", { name: "担当" }).getByRole("button", { name: "サンプル党", exact: true }),
		).toBeVisible();
		await expect(
			list
				.getByRole("region", { name: "ほかの政治団体（閲覧のみ）" })
				.getByRole("button", { name: "E2Eテスト団体", exact: true }),
		).toBeVisible();
		await page.keyboard.press("Escape");

		await selectTarget(page, "E2Eテスト団体");
		await expect(switcher.getByText("閲覧のみ")).toBeVisible();
	});

	test("調査研究費・admin 限定の画面に入れない", async ({ page }) => {
		for (const path of [
			...GLOBAL_ADMIN_SCREENS,
			"/politicians/1/books",
			"/politicians/1/books/1/entries",
		])
			await expectAskedToSelectTarget(page, path);
	});

	test("調査研究費の Route Handler は 403 で拒否される", async ({ page }) => {
		const response = await page.request.get(
			"/api/research-fund/books/1/submission-ledger?politicianId=1&house=representatives",
		);
		expect(response.status()).toBe(403);
	});

	test("政治資金の画面は開ける", async ({ page }) => {
		await page.goto("/political-organizations/1");
		await expect(page).toHaveURL("/political-organizations/1");
	});

	test("担当の政治団体には書き込める（#2249）", async ({ page }) => {
		await selectOrganization(page, "サンプル党");
		await openOrganizationSettings(page);
		await expect(page.getByLabel(/表示名/)).toBeEnabled();
		await expect(page.getByRole("button", { name: "更新" })).toBeEnabled();
		await expect(page.getByText("担当外のため閲覧のみ")).toHaveCount(0);

		await page.goto("/balance-snapshots");
		await expect(page.getByLabel(/残高日付/)).toBeEnabled();
		await expect(page.getByText("担当外のため閲覧のみ")).toHaveCount(0);
	});

	test("担当外の政治団体は閲覧できるが、書き込み用のボタン・フォームは無効になる（#2249）", async ({ page }) => {
		await selectOrganization(page, "E2Eテスト団体");
		const notice = page.getByText("担当外のため閲覧のみ");

		await openOrganizationSettings(page);
		await expect(notice).toBeVisible();
		await expect(page.getByLabel(/表示名/)).toBeDisabled();
		await expect(page.getByRole("button", { name: "更新" })).toBeDisabled();
		await expect(page.getByRole("button", { name: /^写真を/ }).first()).toBeDisabled();

		await page.getByRole("main").getByRole("link", { name: "報告書プロフィール" }).click();
		await expect(page.getByRole("heading", { name: /の報告書プロフィール/ })).toBeVisible();
		await expect(notice).toBeVisible();
		await expect(page.getByRole("button", { name: "保存" })).toBeDisabled();

		await page.goto("/balance-snapshots");
		await expect(notice).toBeVisible();
		await expect(page.getByLabel(/残高日付/)).toBeDisabled();

		for (const path of ["/upload-csv", "/import-donors"]) {
			await page.goto(path);
			await expect(notice).toBeVisible();
			await expect(page.getByRole("button", { name: "ファイルを選択" })).toBeDisabled();
		}
	});
});

const YEAR_USED_ONLY_BY_THIS_SPEC = 2017;
const DONATION = { no: "7001", description: "E2E担当 個人寄附" };
const RENT = { no: "7002", description: "E2E担当 事務所家賃" };
const TRANSACTION_NOS = [DONATION.no, RENT.no];
const COUNTERPART = "不動産管理株式会社";

function transactionRow(page: Page, description: string) {
	return page.getByRole("row", { name: new RegExp(description) });
}

async function targetOrganization(page: Page, name: string) {
	await selectOrganization(page, name);
	await switchTargetYear(page.context(), YEAR_USED_ONLY_BY_THIS_SPEC);
}

async function prepareTransactions(page: Page, organizationName: string) {
	const year = YEAR_USED_ONLY_BY_THIS_SPEC;
	await deleteTransactions(page, year, TRANSACTION_NOS, organizationName);
	await previewCsv(
		page,
		year,
		"roles.csv",
		mfCsv([
			`${DONATION.no},${year}/04/10,普通預金,,,,対象外,,30000,個人からの寄附,,,,対象外,,30000,${DONATION.description},寄附,`,
			`${RENT.no},${year}/05/20,事務所費,,,,対象外,,60000,普通預金,,,,対象外,,60000,${RENT.description},家賃,`,
		]),
		organizationName,
	);
	await saveCsv(page, TRANSACTION_NOS.length);

	await page.goto("/assign/counterparts?unassigned=false");
	const row = transactionRow(page, RENT.description);
	await assignFromDialog(page, row, {
		button: "紐付け",
		searchLabel: "取引先を検索",
		candidate: COUNTERPART,
		submit: /紐付け \(1件\)/,
	});
	await expect(row).toContainText(COUNTERPART);
}

async function selectTransaction(page: Page, description: string) {
	const checkbox = transactionRow(page, description).getByRole("checkbox", {
		name: "この取引を選択",
	});
	await clickUntil(checkbox, (options) => expect(checkbox).toBeChecked(options));
}

async function expectWritable(page: Page, writable: boolean) {
	const notice = page.getByText("担当外のため閲覧のみ");
	const expectNotice = () => expect(notice).toHaveCount(writable ? 0 : 1);
	const expectButton = (name: string) =>
		expect(page.getByRole("button", { name, exact: true })).toBeEnabled({ enabled: writable });

	await page.goto("/transactions");
	const row = transactionRow(page, DONATION.description);
	await expect(row).toBeVisible();
	await expectNotice();
	await expectButton("全件削除");
	await expect(row.getByRole("button", { name: "取引を削除" })).toBeEnabled({ enabled: writable });

	await page.goto("/assign/donors?unassigned=false");
	await selectTransaction(page, DONATION.description);
	await expectNotice();
	await expectButton("一括紐付け");
	await expect(
		transactionRow(page, DONATION.description).getByRole("button", { name: "紐付け", exact: true }),
	).toBeEnabled({ enabled: writable });

	await page.goto("/assign/counterparts?unassigned=false");
	await selectTransaction(page, RENT.description);
	await expectNotice();
	await expectButton("一括紐付け");
	const rent = transactionRow(page, RENT.description);
	await expect(rent.getByRole("button", { name: "変更", exact: true })).toBeEnabled({
		enabled: writable,
	});
	await expect(rent.getByRole("switch", { name: "交付金フラグ" })).toBeEnabled({
		enabled: writable,
	});

	await page.goto(`/counterparts?q=${encodeURIComponent(COUNTERPART)}`);
	await page.getByRole("link", { name: COUNTERPART }).click();
	await expect(page.getByRole("heading", { name: "取引先詳細" })).toBeVisible();
	await selectTransaction(page, RENT.description);
	await expectNotice();
	await expectButton("一括紐付け変更");
	await expectButton("一括紐付け解除");
	await expect(page.getByRole("button", { name: "編集", exact: true })).toBeEnabled();

	await page.goto("/export-report");
	await expect(page.getByRole("heading", { name: "報告書エクスポート", level: 1 })).toBeVisible();
	await expectNotice();
}

test.describe("担当による取引の操作の可否（#2249）", () => {
	test.describe.configure({ timeout: 120_000 });

	test("担当の政治団体では、取引の取り込み・紐付け・削除ができる", async ({ page }) => {
		await loginAs(page, "bar@example.com");
		await targetOrganization(page, "サンプル党");
		await prepareTransactions(page, "サンプル党");

		await expectWritable(page, true);

		await deleteTransactions(page, YEAR_USED_ONLY_BY_THIS_SPEC, TRANSACTION_NOS);
		await searchTransactionsToDelete(page, YEAR_USED_ONLY_BY_THIS_SPEC, TRANSACTION_NOS);
		await expect(page.getByRole("heading", { name: "該当なし (2件)" })).toBeVisible();
	});

	test("担当外の政治団体では、取引を検索・選択できるが、書き込みの操作は無効になる", async ({
		page,
		browser,
	}) => {
		const adminContext = await browser.newContext();
		const adminPage = await adminContext.newPage();
		await loginAs(adminPage, "foo@example.com");
		await targetOrganization(adminPage, "E2Eテスト団体");
		await prepareTransactions(adminPage, "E2Eテスト団体");

		await loginAs(page, "bar@example.com");
		await targetOrganization(page, "E2Eテスト団体");
		await expectWritable(page, false);

		await searchTransactionsToDelete(
			page,
			YEAR_USED_ONLY_BY_THIS_SPEC,
			TRANSACTION_NOS,
			"E2Eテスト団体",
		);
		await expect(page.getByText("担当外のため閲覧のみ")).toBeVisible();
		await expect(page.getByRole("heading", { name: "削除対象 (2件)" })).toBeVisible();
		await expect(page.getByRole("button", { name: "削除", exact: true })).toBeDisabled();

		await deleteTransactions(
			adminPage,
			YEAR_USED_ONLY_BY_THIS_SPEC,
			TRANSACTION_NOS,
			"E2Eテスト団体",
		);
		await adminContext.close();
	});
});

test.describe("research_fund だけのユーザー", () => {
	test.beforeEach(async ({ page }) => {
		await loginAs(page, "baz@example.com");
	});

	test("担当が無ければログイン後に対象を選ぶよう促され、全体の管理は出ない", async ({ page }) => {
		const sidebar = page.getByRole("complementary");
		await expect(page.getByRole("heading", { name: "対象を選んでください" })).toBeVisible();
		await expect(sidebar.getByRole("link")).toHaveCount(0);

		await selectTarget(page, "サンプル 太郎");
		await expect(page).toHaveURL(/\/politicians\/\d+\/books\/\d+\/entries$/);
		await expect(sidebar.getByRole("link", { name: "全体の管理" })).toHaveCount(0);
	});

	test("対象切り替えに政治団体が出ない", async ({ page }) => {
		const list = await openTargetList(page);

		await expect(
			list
				.getByRole("region", { name: "ほかの議員室（閲覧のみ）" })
				.getByRole("button", { name: "サンプル 太郎", exact: true }),
		).toBeVisible();
		await expect(list.getByRole("button", { name: "サンプル党", exact: true })).toHaveCount(0);
		await expect(list.getByRole("heading", { name: /政治団体/ })).toHaveCount(0);
		await expect(list.getByRole("searchbox", { name: "議員室を検索", exact: true })).toBeVisible();
	});

	test("政治資金・admin 限定の画面に入れない", async ({ page }) => {
		for (const path of [
			...GLOBAL_ADMIN_SCREENS,
			"/transactions",
			"/upload-csv",
			"/export-report",
		])
			await expectAskedToSelectTarget(page, path);
	});

	test("政治資金の Route Handler は 403 で拒否される", async ({ page }) => {
		const response = await page.request.get("/api/transactions");
		expect(response.status()).toBe(403);
	});

	test("調研費の同期用エクスポートの Route Handler は 403 で拒否される", async ({ page }) => {
		const response = await page.request.get("/api/export-research-fund-sync?politicianId=1");
		expect(response.status()).toBe(403);
	});

	test("担当外の議員のプロフィールは閲覧のみで開け、公開の設定は変えられない（#2333）", async ({ page }) => {
		await page.goto("/politicians/1/edit");
		await expect(page.getByRole("heading", { name: "サンプル 太郎 のプロフィール" })).toBeVisible();
		await expect(page.getByText("担当外のため閲覧のみ")).toBeVisible();
		await expect(page.getByRole("heading", { name: "調研費の公開" })).toBeVisible();
		await expect(page.getByText(/^(公開|プレビュー) URL$/)).toBeVisible();
		await expect(page.getByRole("switch")).toHaveCount(0);
		await expect(page.getByLabel("ふりがな")).toBeDisabled();
		await expect(page.getByRole("button", { name: "更新", exact: true })).toBeDisabled();
		await expect(page.getByRole("button", { name: /^写真を/ }).first()).toBeDisabled();
	});

	test("担当外の議員室は閲覧できるが、書き込み用のボタン・フォームは無効になる（#1773）", async ({ page }) => {
		await page.goto("/politicians/1/books");
		await expect(page.getByRole("heading", { name: "年度帳簿" })).toBeVisible();
		await expect(page.getByText("担当外のため閲覧のみ")).toBeVisible();
		await expect(page.getByRole("button", { name: "帳簿を作成" })).toBeDisabled();
	});
});

test.describe("担当の議員室がある research_fund のユーザー", () => {
	test.beforeEach(async ({ page }) => {
		await loginAs(page, "qux@example.com");
	});

	test("担当の議員室が 1 つなら、ログインするとその帳簿が開く。全体の管理は出ない", async ({ page }) => {
		const sidebar = page.getByRole("complementary");

		await expect(page).toHaveURL(/\/politicians\/\d+\/books\/\d+\/entries$/);
		await expect(sidebar.getByRole("region", { name: "調査研究費" })).toBeVisible();
		await expect(sidebar.getByRole("link", { name: "全体の管理" })).toHaveCount(0);
	});

	test("担当の議員室のプロフィールを設定のメニューから編集でき、保存しても同じ画面に残る", async ({ page }) => {
		await page.getByRole("complementary").getByRole("link", { name: "プロフィール" }).click();
		await expect(page.getByRole("heading", { name: /のプロフィールを編集$/ })).toBeVisible();
		const editUrl = page.url();
		await expect(page.getByRole("heading", { name: "調研費の公開" })).toBeVisible();
		await page.getByRole("button", { name: "更新", exact: true }).click();
		await expect(page.getByText("プロフィールを更新しました")).toBeVisible();
		await expect(page).toHaveURL(editUrl);

		await page.getByRole("complementary").getByRole("link", { name: "年度帳簿" }).click();
		await expect(page.getByRole("button", { name: "帳簿を作成" })).toBeEnabled();
	});
});
