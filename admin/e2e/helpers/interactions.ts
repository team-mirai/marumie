import { expect, type Locator, type Page } from "@playwright/test";

const ATTEMPT_TIMEOUT = 5_000;
const TOTAL_TIMEOUT = 30_000;

// why: SSR された DOM はハイドレーションが終わる前でもクリックでき、そのクリックは握り潰される
export async function clickUntil(
  target: Locator,
  expectation: (options: { timeout: number }) => Promise<unknown>,
): Promise<void> {
  let attempt = 0;
  await expect(async () => {
    if (attempt++ > 0 && (await satisfied(expectation))) return;
    await target.click({ timeout: ATTEMPT_TIMEOUT });
    await expectation({ timeout: ATTEMPT_TIMEOUT });
  }).toPass({ timeout: TOTAL_TIMEOUT });
}

// why: React はハイドレーション前の入力を state に取り込まず、DOM には入力した値が残るので、toHaveValue では入力が失われたと分からない
export async function waitForHydration(target: Locator): Promise<void> {
  await expect
    .poll(
      () =>
        target.evaluate((element) =>
          Object.keys(element).some((key) => key.startsWith("__reactProps$")),
        ),
      { timeout: TOTAL_TIMEOUT },
    )
    .toBe(true);
}

async function satisfied(
  expectation: (options: { timeout: number }) => Promise<unknown>,
): Promise<boolean> {
  try {
    await expectation({ timeout: ATTEMPT_TIMEOUT });
    return true;
  } catch {
    return false;
  }
}

export async function clickBulkAction(page: Page, name: string): Promise<void> {
  const button = page.getByRole("button", { name, exact: true });
  const more = page.getByRole("button", { name: "ほかの操作" });
  await expect(button.or(more)).toBeVisible();
  if (await button.isVisible()) {
    await button.click();
    return;
  }
  await more.click();
  await page.getByRole("menuitem", { name, exact: true }).click();
}
