import { test, expect } from "@playwright/test";

test.describe("サイドバー", () => {
	test.beforeEach(async ({ page }) => {
		await page.goto("/");
	});

	test("対象を選んでいるときは、その対象の項目だけが並ぶ", async ({ page }) => {
		const sidebar = page.getByRole("complementary");

		await expect(sidebar.getByRole("region")).toHaveCount(4);
		for (const name of ["現在の対象", "データ取り込み", "報告書", "この政治団体の設定"])
			await expect(sidebar.getByRole("region", { name, exact: true })).toBeVisible();
	});

	test("ログインユーザーのメールアドレス・ロールとログアウトボタンが表示される", async ({ page }) => {
		const sidebar = page.getByRole("complementary");

		await expect(sidebar.getByText("foo@example.com")).toBeVisible();
		await expect(sidebar.getByRole("link", { name: "ユーザー情報" })).toHaveCount(0);
		await expect(sidebar.getByText("admin", { exact: true })).toBeVisible();
		await expect(sidebar.getByRole("button", { name: "ログアウト" })).toBeVisible();
	});

	test("画面が低くても、切り替え欄と下部は動かず、メニューだけがスクロールする", async ({ page }) => {
		await page.setViewportSize({ width: 1440, height: 480 });
		const sidebar = page.getByRole("complementary");
		const switcher = sidebar.getByRole("region", { name: "現在の対象" });
		const logout = sidebar.getByRole("button", { name: "ログアウト" });
		const lastLink = sidebar.getByRole("navigation").getByRole("link").last();
		const switcherBox = await switcher.boundingBox();
		const logoutBox = await logout.boundingBox();

		await expect(logout).toBeInViewport({ ratio: 1 });
		await expect(lastLink).not.toBeInViewport();
		await lastLink.scrollIntoViewIfNeeded();
		await expect(lastLink).toBeInViewport({ ratio: 1 });
		expect(await switcher.boundingBox()).toEqual(switcherBox);
		expect(await logout.boundingBox()).toEqual(logoutBox);
		expect(await sidebar.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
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
		await expect(sidebar.getByRole("button", { name: "ログアウト" })).toBeVisible();
		await expect(transactionsLink).toBeVisible();
		await expect(transactionsLink).toHaveAttribute("href", "/transactions");

		await sidebar.getByRole("button", { name: "サイドバーを開く" }).click();
		await expect(sidebar).toHaveAttribute("data-collapsed", "false");
		await expect(sidebar.getByText("ADMIN CONSOLE")).toBeVisible();
	});
});
test.describe("サイドバー（対象が未選択）", () => {
	test("対象の項目は出さず、全体の管理へだけ移れる", async ({ page, context }) => {
		await context.clearCookies({ name: /^admin-target-/ });
		await page.goto("/transactions");
		const sidebar = page.getByRole("complementary");

		await expect(sidebar.getByRole("region", { name: "現在の対象" })).toBeVisible();
		await expect(sidebar.getByRole("navigation").getByRole("link")).toHaveCount(0);
		await expect(sidebar.getByRole("link")).toHaveText(["全体の管理"]);
	});
});
