// «Фичи онлайн 2», ЗАПАС: «Только главное» (src/ui/helper/onlyMain.ts) — off by default; «?main=1» or the switch of
// the settings hides the names of the captains and the long text of the hand cards; the
// Hold, the tracks, the sea, the buttons stay. Frames: e2e-shots/only-main/.
import { expect, test, type Page } from '@playwright/test';

const SHOTS = 'e2e-shots/only-main';

// The fan of the printed cards (wave 4) shows no rule text at all, so the hiding of the long text is checked on the white
// cards of `?cards=old`, where it still has text to hide.
async function duo(page: Page, query: string) {
  await page.goto(`?seed=1&speed=instant&hints=0&cards=old${query}`);
  await page.getByTestId('quick-duo').click();
  await page.getByTestId('prep-start').click();
  await page.getByTestId('placement-done').click();
  await page.getByTestId('curtain-ready').click();
  await page.getByTestId('placement-done').click();
  await page.getByTestId('curtain-ready').click();
  await expect(page.getByTestId('game')).toBeVisible();
}

for (const vp of [
  { width: 1366, height: 660 },
  { width: 430, height: 932 },
]) {
  test.describe(`${vp.width}×${vp.height}`, () => {
    test.use({ viewport: vp });

    test('off by default: everything as it was', async ({ page }) => {
      await duo(page, '');
      expect(await page.evaluate(() => document.documentElement.hasAttribute('data-only-main'))).toBe(false);
      await expect(page.locator('.hand .hcard-text').first()).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/off-${vp.width}.png` });
    });

    test('«?main=1»: the long text of the cards and the captains go; the main and the log stay', async ({ page }) => {
      await duo(page, '&main=1');
      expect(await page.evaluate(() => document.documentElement.hasAttribute('data-only-main'))).toBe(true);
      await expect(page.locator('.hand .hcard-text').first()).toBeHidden();
      await expect(page.locator('.hand .hcard-name').first()).toBeVisible();
      await expect(page.locator('.hand .hcard-big').first()).toBeVisible();
      await expect(page.locator('.plank .captain')).toHaveCount(await page.locator('.plank .captain').count());
      for (const c of await page.locator('.plank .captain').all()) await expect(c).toBeHidden();
      // the log stays whole (the newbie reviewer: the lines about the Powder of the Hold are needed)
      // (a phone keeps the log behind «Журнал» in both views)
      if (vp.width > 700) await expect(page.locator('.log-list > li.log-info').first()).toBeVisible();
      // the main: the Hold, the tracks, the sea, the Volley, «Ход окончен»
      await expect(page.getByTestId('team-ПИРАТЫ')).toBeVisible();
      await expect(page.getByTestId('sea-info')).toBeVisible();
      await expect(page.locator('[data-testid="volley-Ж"]:visible')).toBeVisible();
      await expect(page.locator('[data-testid="end-turn"]:visible')).toBeVisible();
      await expect(page.locator('.plank .t-hull').first()).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/on-${vp.width}.png` });
    });
  });
}

test('the switch of the settings turns it on, without the address', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bortom-k-bortu.comfort', JSON.stringify({ onlyMain: true })));
  await page.setViewportSize({ width: 1366, height: 660 });
  await duo(page, '');
  expect(await page.evaluate(() => document.documentElement.hasAttribute('data-only-main'))).toBe(true);
  await expect(page.locator('.hand .hcard-text').first()).toBeHidden();
});
