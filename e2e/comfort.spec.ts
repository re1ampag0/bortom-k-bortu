// «Фичи онлайн 2», item 7, № 33 «Что даст Реакция»: under each Reaction and under «Пропустить» — the target «уцелеет /
// утонет»; the switch (src/net/comfort.ts) turns it off. The numbers themselves are checked in tests/comfort.test.ts.
import { expect, test, type Page } from '@playwright/test';

const SHOTS = 'e2e-shots/comfort';

async function reactionWindow(page: Page, comfort?: Record<string, boolean>) {
  if (comfort) await page.addInitScript((c) => localStorage.setItem('bortom-k-bortu.comfort', JSON.stringify(c)), comfort);
  await page.goto('?seed=1&speed=instant&hints=0');
  await page.getByTestId('quick-duo').click();
  await page.getByTestId('prep-start').click();
  await page.getByTestId('placement-done').click();
  await page.getByTestId('curtain-ready').click();
  await page.getByTestId('placement-done').click();
  await page.getByTestId('curtain-ready').click();
  await page.locator('[data-testid="volley-Ж"]:visible').click();
  await page.getByTestId('plate-И').click();
  await page.getByTestId('fire').click();
  await page.getByTestId('curtain-ready').click();
  await expect(page.getByTestId('reaction-panel')).toBeVisible();
}

for (const vp of [
  { width: 1366, height: 660 },
  { width: 430, height: 932 },
]) {
  test.describe(`${vp.width}×${vp.height}`, () => {
    test.use({ viewport: vp });

    test('the Reaction window says whether the target survives, with each Reaction and without one', async ({ page }) => {
      await reactionWindow(page);
      const panel = page.getByTestId('reaction-panel');
      await expect(panel.getByTestId('reaction-fate-skip')).toHaveText(/^без Реакции: (Корпус \d+ → \d+|утонет)$/);
      const fates = panel.getByTestId('reaction-fate');
      expect(await fates.count()).toBeGreaterThan(0);
      await expect(fates.first()).toHaveText(/^(«.+» (уцелеет: Корпус \d+ → \d+|утонет)|Залп отменён: «.+» цел)$/);
      await expect(fates.first()).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/reaction-fate-${vp.width}.png` });
    });

    test('the switch turns it off', async ({ page }) => {
      await reactionWindow(page, { burn: true, lastPowder: true, reactionFate: false, rememberPlacement: true });
      await expect(page.getByTestId('skip-reaction')).toBeVisible();
      await expect(page.getByTestId('reaction-fate-skip')).toHaveCount(0);
      await expect(page.getByTestId('reaction-fate')).toHaveCount(0);
    });
  });
}
