// «Шаги хода» and «Не забыли?» on the real table (hand-off of the window «Удобство и красота», 15.12): the strip over
// the open sea shows only on the player's own turn with the hints on; a chip opens its line; with the hints off the
// table is as before.
import { expect, test, type Page } from '@playwright/test';

async function startDuo(page: Page, hints: boolean) {
  await page.addInitScript((on) => localStorage.setItem('bortom-k-bortu.settings', JSON.stringify({ hints: on })), hints);
  await page.goto('?seed=1&speed=instant');
  for (const id of ['quick-duo', 'prep-start', 'placement-done', 'curtain-ready', 'placement-done', 'curtain-ready']) await page.getByTestId(id).click();
  await expect(page.getByTestId('game')).toHaveAttribute('data-bottom', 'ПИРАТЫ');
}

for (const [width, height] of [[1366, 660], [430, 932]]) {
  test(`turn steps at ${width}×${height} with the hints on: a chip opens its line`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await startDuo(page, true);
    const strip = page.getByTestId('turn-steps');
    await expect(strip).toBeVisible();
    await expect(strip.locator('.ts-chip[data-step="sea"]')).toHaveClass(/ts-done/);
    await expect(page.getByTestId('turn-forgot')).toContainText('Залп не дан');
    await strip.locator('.ts-chip').first().click();
    await expect(page.getByTestId('turn-step-detail')).toBeVisible();
    // The strip lies inside the open sea and over nothing the player has to press.
    const sea = (await page.locator('.middle').boundingBox())!;
    const box = (await strip.locator('.ts-row').boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(sea.y - 1);
    expect(box.y + box.height).toBeLessThanOrEqual(sea.y + sea.height + 1);
  });
}

test('turn steps: none with the hints off', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 660 });
  await startDuo(page, false);
  await expect(page.getByTestId('game')).toBeVisible();
  await expect(page.getByTestId('turn-steps')).toHaveCount(0);
});
