import { test, expect, type Page } from "@playwright/test";
import { clickUntil } from "../helpers/interactions";
import { targetRow } from "../helpers/target";

// why: App Router の遷移では URL が先に変わり、フォームが前の年度のまま残る瞬間がある
async function expectFormForYear(page: Page, year: string) {
	await expect(page.locator(`form[data-financial-year="${year}"]`)).toBeVisible();
}

test.describe("報告書プロフィール", () => {
	test.describe("年度切り替え", () => {
		test("年度を切り替えてもフォームが正しく同期し、他の年度を上書きしない", async ({ page }) => {
			const uniqueSlug = `report-profile-year-${Date.now()}`;
			const orgName = `年度切替テスト団体 ${Date.now()}`;

			await page.goto("/political-organizations/new");
			await page.getByLabel(/表示名/).fill(orgName);
			await page.getByLabel(/スラッグ/).fill(uniqueSlug);
			await page.getByRole("button", { name: "作成" }).click();
			await expect(page).toHaveURL("/political-organizations");

			const profileLink = page
				.getByRole("main")
				.getByRole("link", { name: "報告書プロフィール" });
			await clickUntil(
				targetRow(page, orgName).getByRole("button", { name: "設定" }),
				(options) => expect(profileLink).toBeVisible(options),
			);
			await profileLink.click();

			await expect(
				page.getByRole("heading", { name: new RegExp(`${orgName}.*報告書プロフィール`) }),
			).toBeVisible();

			const yearSelect = page.getByLabel("報告年");

			const options = await yearSelect.locator("option").all();
			const yearA = await options[1].getAttribute("value");
			const yearB = await options[2].getAttribute("value");
			expect(yearA).toBeTruthy();
			expect(yearB).toBeTruthy();

			const officialNameInput = page.getByPlaceholder("政治団体の正式名称");
			const saveButton = page.getByRole("button", { name: /^保存/ });

			await yearSelect.selectOption(yearA!);
			await expect(page).toHaveURL(new RegExp(`year=${yearA}`));
			await expectFormForYear(page, yearA!);
			await expect(officialNameInput).toHaveValue("");

			const yearAName = `${yearA}年の団体名 ${Date.now()}`;
			await officialNameInput.fill(yearAName);
			await saveButton.click();
			await expect(page.getByText("保存しました")).toBeVisible();

			await yearSelect.selectOption(yearB!);
			await expect(page).toHaveURL(new RegExp(`year=${yearB}`));
			await expectFormForYear(page, yearB!);
			await expect(officialNameInput).toHaveValue("");

			const yearBName = `${yearB}年の団体名 ${Date.now()}`;
			await officialNameInput.fill(yearBName);
			await saveButton.click();
			await expect(page.getByText("保存しました")).toBeVisible();

			await yearSelect.selectOption(yearA!);
			await expect(page).toHaveURL(new RegExp(`year=${yearA}`));
			await expectFormForYear(page, yearA!);
			await expect(officialNameInput).toHaveValue(yearAName);

			await yearSelect.selectOption(yearB!);
			await expect(page).toHaveURL(new RegExp(`year=${yearB}`));
			await expectFormForYear(page, yearB!);
			await expect(officialNameInput).toHaveValue(yearBName);
		});
	});

	test.describe("報告年セレクト", () => {
		test("URL で範囲外の年を指定してもセレクトにその年が選択された状態で表示される", async ({ page }) => {
			const uniqueSlug = `report-profile-out-of-range-${Date.now()}`;
			const orgName = `範囲外年度テスト団体 ${Date.now()}`;

			await page.goto("/political-organizations/new");
			await page.getByLabel(/表示名/).fill(orgName);
			await page.getByLabel(/スラッグ/).fill(uniqueSlug);
			await page.getByRole("button", { name: "作成" }).click();
			await expect(page).toHaveURL("/political-organizations");

			const profileLink = page
				.getByRole("main")
				.getByRole("link", { name: "報告書プロフィール" });
			await clickUntil(
				targetRow(page, orgName).getByRole("button", { name: "設定" }),
				(options) => expect(profileLink).toBeVisible(options),
			);
			await profileLink.click();
			await expect(page).toHaveURL(/\/report-profile/);

			const reportProfilePath = new URL(page.url()).pathname;
			const yearSelect = page.getByLabel("報告年");
			const currentYear = Number(await yearSelect.locator("option").first().getAttribute("value"));

			for (const year of [String(currentYear - 15), String(currentYear + 2)]) {
				await page.goto(`${reportProfilePath}?year=${year}`);
				await expectFormForYear(page, year);
				await expect(yearSelect).toHaveValue(year);
			}
		});
	});
});
