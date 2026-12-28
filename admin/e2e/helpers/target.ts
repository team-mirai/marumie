import { expect, type Locator, type Page } from "@playwright/test";
import { clickUntil } from "./interactions";

export function targetSwitcher(page: Page): Locator {
  return page.getByRole("button", { name: "現在の対象を切り替え" });
}

export function yearSwitcher(page: Page): Locator {
  return page.getByRole("button", { name: "年度を切り替え" });
}

export async function openTargetList(page: Page): Promise<Locator> {
  const list = page.getByRole("dialog", { name: "対象を選ぶ" });
  await clickUntil(targetSwitcher(page), (options) => expect(list).toBeVisible(options));
  return list;
}

export async function selectTarget(page: Page, name: string, year?: number): Promise<void> {
  const list = await openTargetList(page);
  const option = list.getByRole("button", { name, exact: true });
  if ((await option.getAttribute("aria-pressed")) === "true") {
    await option.click();
    await expect(list).toBeHidden();
  } else {
    await Promise.all([page.waitForNavigation({ waitUntil: "load" }), option.click()]);
  }
  await expect(targetSwitcher(page)).toContainText(name);
  if (year !== undefined) await selectYear(page, year);
}

export async function selectYear(page: Page, year: number): Promise<void> {
  const switcher = yearSwitcher(page);
  if ((await switcher.innerText()).includes(String(year))) return;
  const option = page.getByRole("menuitemradio", { name: `${year}年度` });
  await clickUntil(switcher, (options) => expect(option).toBeVisible(options));
  await Promise.all([page.waitForNavigation({ waitUntil: "load" }), option.click()]);
  await expect(switcher).toContainText(`${year}年度`);
}

export function targetRow(page: Page, name: string): Locator {
  return page
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader", { name, exact: true }) });
}
