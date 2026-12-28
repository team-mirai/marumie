import { test, expect } from "@playwright/test";

test.describe("サイドバー", () => {
	test.beforeEach(async ({ page }) => {
		await page.goto("/");
	});

	test("対象を選んでいるときは対象の管理・データ取り込み・報告書が並ぶ", async ({ page }) => {
		const sidebar = page.getByRole("complementary");

		await expect(sidebar.getByText("対象の管理")).toBeVisible();
		await expect(sidebar.getByText("データ取り込み")).toBeVisible();
		await expect(sidebar.getByText("報告書", { exact: true })).toBeVisible();
		await expect(sidebar.getByRole("link", { name: "政治団体" })).toBeVisible();
		await expect(sidebar.getByRole("link", { name: "議員", exact: true })).toBeVisible();
	});

	test("ログインユーザーのメールアドレス・ロールとログアウトボタンが表示される", async ({ page }) => {
		const sidebar = page.getByRole("complementary");

		await expect(sidebar.getByText("foo@example.com")).toBeVisible();
		await expect(sidebar.getByRole("link", { name: "ユーザー情報" })).toHaveCount(0);
		await expect(sidebar.getByText("admin", { exact: true })).toBeVisible();
		await expect(sidebar.getByRole("button", { name: "ログアウト" })).toBeVisible();
	});

	test("折りたたみボタンでアイコンレールと展開表示を切り替えられる", async ({ page }) => {
		const sidebar = page.getByRole("complementary");
		const transactionsLink = sidebar.getByRole("link", { name: "取引一覧" });

		await expect(sidebar.getByText("ADMIN CONSOLE")).toBeVisible();
		await expect(transactionsLink).toBeVisible();

		await sidebar.getByRole("button", { name: "サイドバーを折りたたむ" }).click();
		await expect(sidebar).toHaveAttribute("data-collapsed", "true");
		await expect(sidebar.getByText("ADMIN CONSOLE")).toBeHidden();
		await expect(sidebar.getByText("データ取り込み")).toBeHidden();
		await expect(transactionsLink).toBeVisible();
		await expect(transactionsLink).toHaveAttribute("href", "/transactions");

		await sidebar.getByRole("button", { name: "サイドバーを開く" }).click();
		await expect(sidebar).toHaveAttribute("data-collapsed", "false");
		await expect(sidebar.getByText("ADMIN CONSOLE")).toBeVisible();
	});
});
test.describe("サイドバー（対象が未選択）", () => {
	test("対象の管理とデータ同期だけを出し、データ取り込み・報告書は出さない", async ({ page, context }) => {
		await context.clearCookies({ name: /^admin-target-/ });
		await page.goto("/");
		const sidebar = page.getByRole("complementary");

		await expect(sidebar.getByText("対象の管理")).toBeVisible();
		await expect(sidebar.getByText("データ取り込み")).toHaveCount(0);
		await expect(sidebar.getByText("報告書", { exact: true })).toHaveCount(0);
		await expect(sidebar.getByRole("link", { name: "取引一覧" })).toHaveCount(0);
		await expect(sidebar.getByRole("link", { name: "取引先マスタ" })).toHaveCount(0);
		await expect(sidebar.getByRole("link", { name: "報告書エクスポート" })).toHaveCount(0);

		const navLinks = sidebar.getByRole("navigation").getByRole("link");
		await expect(navLinks).toHaveText(["政治団体", "議員", "ユーザー管理", "調研費の同期用エクスポート"]);
	});
});
