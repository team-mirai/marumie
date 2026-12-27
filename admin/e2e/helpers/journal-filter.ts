import { expect, type Locator, type Page } from "@playwright/test";

type FilterName = "月" | "公開領収書" | "支払先" | "立替" | "科目";

export function filterTrigger(page: Page, name: FilterName): Locator {
  return page
    .getByRole("region", { name: "絞り込み" })
    .getByRole("button", { name: new RegExp(`^${name}(：|$)`) });
}

export function filterOption(page: Page, name: string | RegExp): Locator {
  return page.getByRole("menuitemcheckbox", { name });
}

export async function openFilter(page: Page, name: FilterName): Promise<void> {
  await filterTrigger(page, name).click();
  await expect(page.getByRole("menu")).toBeVisible();
}

export async function closeFilter(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
}

export async function clearFilter(page: Page, name: FilterName): Promise<void> {
  await page.getByRole("button", { name: `${name}の条件を外す` }).click();
  await expect(filterTrigger(page, name)).toHaveText(name);
}

export async function expectFilterOption(
  page: Page,
  name: FilterName,
  option: RegExp,
  text: string | null,
): Promise<void> {
  await openFilter(page, name);
  if (text === null) await expect(filterOption(page, option)).toHaveCount(0);
  else await expect(filterOption(page, option)).toHaveText(text);
  await closeFilter(page);
}
