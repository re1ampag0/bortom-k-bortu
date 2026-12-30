// «?nabor=» (docs/rules-2/nabory-29-12.md): a set of the new mechanics by one address — each has its own tick before the
// game, a slip in the list is named, the game starts with exactly these, and «Памятка» of the rules tells them.
import { expect, test } from '@playwright/test';

const SIZES = [['pc', 1366, 768], ['phone', 390, 844]] as const;

for (const [name, width, height] of SIZES) {
  test(`«?nabor»: the ticks, the slip, the game with the set (${name})`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width, height });
    await page.goto('./?seed=3&speed=instant&nabor=mesta,signal,oshibka');
    await page.getByTestId('quick-bots').click();
    // a word nobody knows opens the panel at once
    await expect(page.getByTestId('prep-proby-unknown')).toContainText('oshibka');
    for (const id of ['mesta', 'signal']) await expect(page.getByTestId(`prep-proby-${id}`)).toBeChecked();
    for (const id of ['odinokiy', 'k-kalenye', 'grabezh', 'mech']) await expect(page.getByTestId(`prep-proby-${id}`)).not.toBeChecked();
    await expect(page.getByTestId('prep-proby-balans')).toHaveCount(0); // its parts stand instead of it
    await page.getByTestId('prep-proby-mesta').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `e2e-shots/nabor/panel-${name}.png` });
    await page.getByTestId('prep-start').click();
    await page.getByTestId('placement-done').click();
    await expect(page.getByTestId('game')).toBeVisible();
    await page.screenshot({ path: `e2e-shots/nabor/game-${name}.png` });
    if (name === 'pc') {
      await page.getByRole('button', { name: 'Правила' }).first().click();
      await expect(page.getByTestId('rules-proba-mesta')).toBeVisible();
      await expect(page.getByTestId('rules-proba-signal')).toBeVisible();
      await expect(page.getByTestId('rules-proba-odinokiy')).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });
}

test('«?proby=balans» still shows one tick for the whole proba', async ({ page }) => {
  await page.goto('./?seed=3&speed=instant&proby');
  await page.getByTestId('quick-bots').click();
  await expect(page.getByTestId('prep-proby-balans')).toBeVisible();
  await expect(page.getByTestId('prep-proby-mesta')).toHaveCount(0);
});
