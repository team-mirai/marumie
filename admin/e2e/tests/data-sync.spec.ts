import { readFile } from "node:fs/promises";
import { type Page, test, expect } from "@playwright/test";
import { clickUntil } from "../helpers/interactions";
import { targetSwitcher } from "../helpers/target";

const directionTab = (page: Page, name: string) =>
	page.getByRole("tablist", { name: "書き出しと取り込み" }).getByRole("tab", { name, exact: true });
const kindRadio = (page: Page, name: string) =>
	page.getByRole("group", { name: "データの種類" }).getByRole("radio", { name, exact: true });

test.describe("環境間の同期", () => {
	test("全体の管理のメニューから開け、調査研究費の書き出しが最初に出る", async ({ page }) => {
		await page.goto("/politicians");
		await page.getByRole("complementary").getByRole("link", { name: "環境間の同期" }).click();
		await expect(page).toHaveURL("/data-sync");
		await expect(page.getByRole("heading", { name: "環境間の同期" })).toBeVisible();
		await expect(directionTab(page, "書き出し")).toHaveAttribute("aria-selected", "true");
		await expect(kindRadio(page, "調査研究費")).toBeChecked();
	});

	test("選んだ議員室の調査研究費を 1 つの JSON にまとめてダウンロードできる", async ({ page }) => {
		await page.goto("/data-sync?direction=export&kind=research-fund");

		const download = page.getByRole("button", { name: "JSONを書き出す" });
		await expect(download).toBeDisabled();

		const taro = page.getByRole("checkbox", { name: /サンプル 太郎/ });
		await clickUntil(taro, (options) => expect(taro).toBeChecked(options));
		const hanako = page.getByRole("checkbox", { name: /サンプル 花子/ });
		await hanako.click();
		await expect(hanako).toBeChecked();
		await expect(page.getByText("2件選択中")).toBeVisible();

		const downloadPromise = page.waitForEvent("download");
		await download.click();
		const file = await downloadPromise;

		expect(file.suggestedFilename()).toMatch(/^marumie-research-fund-sync_\d{8}T\d{6}\.json$/);

		const json = JSON.parse(await readFile(await file.path(), "utf-8"));
		expect(json.meta.formatVersion).toBe(1);
		expect(json.meta.politicians.map((p: { slug: string }) => p.slug)).toEqual([
			"sample-hanako",
			"sample-taro",
		]);
		const taroData = json.politicians.find(
			(p: { profile: { slug: string } }) => p.profile.slug === "sample-taro",
		);
		expect(taroData.memberships[0].organizationSlug).toBe("sample-party");
		expect(taroData.profile).not.toHaveProperty("photoPath");
		expect(JSON.stringify(json)).not.toMatch(
			/"(id|documentId|storageKey|maskedKey|createdById|updatedById)"/,
		);
	});

	test("政治資金は、サイドバーで選んでいる団体に関係なく、画面で選んだ団体を書き出す", async ({
		page,
	}) => {
		await page.goto("/transactions");
		await expect(targetSwitcher(page)).toContainText("サンプル党");

		await page.goto("/data-sync");
		const kind = kindRadio(page, "政治資金");
		await clickUntil(kind, (options) => expect(page).toHaveURL(/kind=political-fund/, options));

		const download = page.getByRole("button", { name: "JSONを書き出す" });
		await expect(download).toBeDisabled();
		await page.getByLabel("政治団体", { exact: true }).selectOption({ label: "E2Eテスト団体（e2e-test-org）" });
		await expect(download).toBeEnabled();

		const downloadPromise = page.waitForEvent("download");
		await download.click();
		const file = await downloadPromise;

		expect(file.suggestedFilename()).toMatch(/^marumie-sync_e2e-test-org_\d{8}T\d{6}\.json$/);
		const json = JSON.parse(await readFile(await file.path(), "utf-8"));
		expect(json.meta.organizationSlug).toBe("e2e-test-org");
	});

	test("取り込みを使えない環境では、取り込みを選ぶと理由と使える環境が出て、操作はできない", async ({
		page,
	}) => {
		await page.goto("/data-sync?kind=political-fund");
		const direction = directionTab(page, "取り込み");
		await clickUntil(direction, (options) => expect(page).toHaveURL(/direction=import/, options));

		await expect(
			page.getByText(
				"この環境では取り込めません。取り込みは、DATA_SYNC_IMPORT_ENABLED を true にした開発・ステージング環境で行います。",
			),
		).toBeVisible();
		await expect(page.locator("input[type=file]")).toHaveCount(0);
		await expect(page).toHaveURL(/kind=political-fund/);
		await directionTab(page, "書き出し").click();
		await expect(kindRadio(page, "政治資金")).toBeChecked();
	});

	for (const [path, direction, kind] of [
		["/sync-export", "書き出し", "political-fund"],
		["/sync-import", "取り込み", "political-fund"],
		["/research-fund-sync-export", "書き出し", "research-fund"],
		["/research-fund-sync-import", "取り込み", "research-fund"],
	])
		test(`前の画面の URL ${path} を開くと、${kind} の${direction}に移る`, async ({ page }) => {
			await page.goto(path);
			await expect(page).toHaveURL(new RegExp(`/data-sync\\?.*kind=${kind}`));
			await expect(directionTab(page, direction)).toHaveAttribute("aria-selected", "true");
		});
});
