import { expect, type Page, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

async function loginAs(page: Page, email: string) {
	await page.goto("/login");
	await page.getByLabel("Email").fill(email);
	await page.getByLabel("Password").fill(email);
	await page.getByRole("button", { name: "ログイン" }).click();
	await expect(page).toHaveURL("/");
}

async function selectOrganization(page: Page, name: string) {
	await page.getByRole("button", { name: "現在の対象を切り替え" }).click();
	await page
		.getByRole("dialog")
		.getByRole("button", { name: new RegExp(`^${name}／`) })
		.first()
		.click();
	await expect(page).toHaveURL("/political-organizations");
}

function organizationCard(page: Page, name: string) {
	return page
		.getByRole("heading", { name, exact: true })
		.locator("xpath=ancestor::div[contains(@class, 'border')][1]");
}

async function expectRedirectedToDashboard(page: Page, path: string) {
	await page.goto(path);
	await expect(page).toHaveURL("/");
	await expect(page.getByRole("heading", { name: "ダッシュボード" })).toBeVisible();
}

test.describe("political_fund だけのユーザー", () => {
	test.beforeEach(async ({ page }) => {
		await loginAs(page, "bar@example.com");
	});

	test("メニューに政治団体は出るが、議員（調査研究費）とユーザー管理は出ない", async ({ page }) => {
		const sidebar = page.getByRole("complementary");

		await expect(sidebar.getByRole("link", { name: "政治団体" })).toBeVisible();
		await expect(sidebar.getByRole("link", { name: "議員", exact: true })).toHaveCount(0);
		await expect(sidebar.getByRole("link", { name: "ユーザー管理" })).toHaveCount(0);
		await expect(sidebar.getByText("政治資金", { exact: true })).toBeVisible();
	});

	test("対象切り替えに議員室が出ない", async ({ page }) => {
		await page.getByRole("button", { name: "現在の対象を切り替え" }).click();
		const dialog = page.getByRole("dialog");

		await expect(dialog.getByRole("button", { name: /^サンプル党／/ }).first()).toBeVisible();
		await expect(dialog.getByRole("button", { name: /サンプル 太郎/ })).toHaveCount(0);
	});

	test("調査研究費・admin 限定の画面に入れない", async ({ page }) => {
		await expectRedirectedToDashboard(page, "/politicians");
		await expectRedirectedToDashboard(page, "/politicians/1/books");
		await expectRedirectedToDashboard(page, "/politicians/1/books/1/entries");
		await expectRedirectedToDashboard(page, "/users");
		await expectRedirectedToDashboard(page, "/sync-export");
		await expectRedirectedToDashboard(page, "/research-fund-sync-export");
		await expectRedirectedToDashboard(page, "/research-fund-sync-import");
	});

	test("調査研究費の Route Handler は 403 で拒否される", async ({ page }) => {
		const response = await page.request.get(
			"/api/research-fund/books/1/submission-ledger?politicianId=1&house=representatives",
		);
		expect(response.status()).toBe(403);
	});

	test("政治資金の画面は開ける", async ({ page }) => {
		await page.goto("/political-organizations");
		await expect(page).toHaveURL("/political-organizations");
	});

	test("政治団体の新規作成と削除はできない（#2249）", async ({ page }) => {
		await page.goto("/political-organizations");
		await expect(page.getByRole("heading", { name: "政治団体一覧" })).toBeVisible();
		await expect(page.getByRole("link", { name: "新規作成" })).toHaveCount(0);
		await expect(page.getByRole("button", { name: "削除" })).toHaveCount(0);
		await expectRedirectedToDashboard(page, "/political-organizations/new");
	});

	test("担当の政治団体には書き込める（#2249）", async ({ page }) => {
		await selectOrganization(page, "サンプル党");
		await organizationCard(page, "サンプル党").getByRole("link", { name: "編集" }).click();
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

		await organizationCard(page, "E2Eテスト団体").getByRole("link", { name: "閲覧" }).click();
		await expect(notice).toBeVisible();
		await expect(page.getByLabel(/表示名/)).toBeDisabled();
		await expect(page.getByRole("button", { name: "更新" })).toBeDisabled();
		await expect(page.getByRole("button", { name: /^写真を/ }).first()).toBeDisabled();

		await page.getByRole("link", { name: "報告書プロフィール" }).click();
		await expect(page.getByRole("heading", { name: /の報告書プロフィール/ })).toBeVisible();
		await expect(notice).toBeVisible();
		await expect(page.getByRole("button", { name: "保存" })).toBeDisabled();

		await page.goto("/transactions");
		await expect(notice).toBeVisible();
		await expect(page.getByRole("button", { name: "全件削除" })).toBeDisabled();

		await page.goto("/balance-snapshots");
		await expect(notice).toBeVisible();
		await expect(page.getByLabel(/残高日付/)).toBeDisabled();

		for (const path of ["/upload-csv", "/import-donors"]) {
			await page.goto(path);
			await expect(notice).toBeVisible();
			await expect(page.getByRole("button", { name: "ファイルを選択" })).toBeDisabled();
		}

		for (const path of ["/assign/counterparts", "/assign/donors"]) {
			await page.goto(path);
			await expect(notice).toBeVisible();
			await expect(page.getByRole("button", { name: "一括紐付け" })).toBeDisabled();
		}
	});
});

test.describe("research_fund だけのユーザー", () => {
	test.beforeEach(async ({ page }) => {
		await loginAs(page, "baz@example.com");
	});

	test("メニューに議員は出るが、政治団体とユーザー管理は出ない", async ({ page }) => {
		const sidebar = page.getByRole("complementary");

		await expect(sidebar.getByRole("link", { name: "議員", exact: true })).toBeVisible();
		await expect(sidebar.getByRole("link", { name: "政治団体" })).toHaveCount(0);
		await expect(sidebar.getByRole("link", { name: "ユーザー管理" })).toHaveCount(0);
		await expect(sidebar.getByText("調査研究費", { exact: true })).toBeVisible();
	});

	test("対象切り替えに政治団体が出ない", async ({ page }) => {
		await page.getByRole("button", { name: "現在の対象を切り替え" }).click();
		const dialog = page.getByRole("dialog");

		await expect(dialog.getByRole("button", { name: /サンプル 太郎/ }).first()).toBeVisible();
		await expect(dialog.getByRole("button", { name: /^サンプル党／/ })).toHaveCount(0);
	});

	test("政治資金・admin 限定の画面に入れない", async ({ page }) => {
		await expectRedirectedToDashboard(page, "/political-organizations");
		await expectRedirectedToDashboard(page, "/transactions");
		await expectRedirectedToDashboard(page, "/upload-csv");
		await expectRedirectedToDashboard(page, "/export-report");
		await expectRedirectedToDashboard(page, "/users");
		await expectRedirectedToDashboard(page, "/politicians/new");
		await expectRedirectedToDashboard(page, "/research-fund-sync-export");
		await expectRedirectedToDashboard(page, "/research-fund-sync-import");
	});

	test("政治資金の Route Handler は 403 で拒否される", async ({ page }) => {
		const response = await page.request.get("/api/transactions");
		expect(response.status()).toBe(403);
	});

	test("調研費の同期用エクスポートの Route Handler は 403 で拒否される", async ({ page }) => {
		const response = await page.request.get("/api/export-research-fund-sync?politicianId=1");
		expect(response.status()).toBe(403);
	});

	test("議員一覧は開けるが、議員の追加・編集・削除はできない", async ({ page }) => {
		await page.goto("/politicians");
		await expect(page.getByRole("heading", { name: "議員一覧" })).toBeVisible();
		await expect(page.getByRole("link", { name: "年度帳簿" }).first()).toBeVisible();
		await expect(page.getByRole("link", { name: "議員を追加" })).toHaveCount(0);
		await expect(page.getByRole("link", { name: "編集" })).toHaveCount(0);
		await expect(page.getByRole("button", { name: "削除" })).toHaveCount(0);
	});

	test("担当外の議員のプロフィール編集画面は開けない（#2031）", async ({ page }) => {
		const response = await page.goto("/politicians/1/edit");
		expect(response?.status()).toBe(404);
	});

	test("担当外の議員室は閲覧できるが、書き込み用のボタン・フォームは無効になる（#1773）", async ({ page }) => {
		await page.goto("/politicians/1/books");
		await expect(page.getByRole("heading", { name: "年度帳簿" })).toBeVisible();
		await expect(page.getByText("担当外のため閲覧のみ")).toBeVisible();
		await expect(page.getByRole("button", { name: "帳簿を作成" })).toBeDisabled();

		await page.goto("/politicians");
		await expect(page.getByRole("heading", { name: "調研費の公開" }).first()).toBeVisible();
		await expect(page.getByRole("switch")).toHaveCount(0);
	});
});
