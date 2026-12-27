// Window «Поле и мир», wave 2: the variant «Клетки» (docs/rules-2/sea-map-concepts/6-cells.md). «?seaGame=hex-windward»
// starts the games of this device on the hex map; a person plays the Pirates against the bots to the end screen.
import { expect, test, type Page } from '@playwright/test';

const SHOTS = 'e2e-shots/sea-hex';

const byId = (page: Page, id: string) => page.locator(`[data-testid="${id}"]:visible`).first();
const visible = (page: Page, id: string) => byId(page, id).isVisible();
const enabled = async (page: Page, id: string) => (await visible(page, id)) && (await byId(page, id).getAttribute('aria-disabled')) !== 'true';

/** The person fires when a Volley is open, skips Reactions and offers, ends the turn; the bots come to fight. */
async function playToEnd(page: Page) {
  for (let i = 0; i < 4000; i++) {
    if (await visible(page, 'end-screen')) return;
    if (await visible(page, 'curtain-ready')) await byId(page, 'curtain-ready').click();
    else if (await visible(page, 'skip-reaction')) await byId(page, 'skip-reaction').click();
    else if (await visible(page, 'jack-panel')) await page.getByTestId('jack-panel').getByRole('button', { name: /Нет/ }).click();
    else if (await visible(page, 'tortuga-panel')) await page.getByTestId('tortuga-panel').getByRole('button', { name: 'Не брать' }).click();
    else if (await visible(page, 'choice-panel')) {
      const panel = page.getByTestId('choice-panel');
      const done = panel.getByRole('button', { name: /Готово/ });
      const need = Number((await done.textContent())!.match(/из (\d+)/)![1]);
      const options = panel.locator('.choice-cards > *, .tia-opts > .sopt');
      for (let k = 0; k < need; k++) await options.nth(k).click();
      await done.click();
    } else if (await visible(page, 'plans-panel')) await page.getByTestId('no-plans').click();
    else if (await visible(page, 'confirm-end')) await page.getByTestId('confirm-yes').click();
    else if (await visible(page, 'volley-panel')) {
      const fire = page.getByTestId('fire');
      if ((await fire.getAttribute('aria-disabled')) !== 'true') await fire.click();
      else await page.getByTestId('cancel-volley').click();
    } else if (await enabled(page, 'end-turn')) {
      const volley = page.locator('.plank-buttons [data-testid^="volley-"]:not([data-testid$="-tag"]):not([aria-disabled="true"]):visible');
      const plate = page.locator('[data-testid^="plate-"]');
      if ((await volley.count()) > 0) {
        await volley.first().click();
        if ((await plate.count()) > 0) await plate.first().click();
      } else await byId(page, 'end-turn').click();
    } else await page.waitForTimeout(30);
  }
  throw new Error('the game did not end');
}

test('«Клетки»: ?seaGame=hex-windward, the Pirates against the bots to the end screen', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1366, height: 660 });
  await page.goto('?seaGame=hex-windward&seed=1&speed=instant');
  for (const id of ['quick-bots', 'prep-start', 'placement-done']) await page.getByTestId(id).click();
  await expect(page.getByTestId('game')).toBeVisible();
  // The sea map of the game is the hex map: 38 cells of water.
  await page.getByTestId('sea-map-open').click();
  await expect(page.locator('.sm-chart')).toBeVisible();
  await expect(page.locator('.sm-chart .sm-hex')).toHaveCount(38);
  await page.screenshot({ path: `${SHOTS}/1-map.png` });
  await page.keyboard.press('Escape');
  await playToEnd(page);
  await expect(page.getByTestId('end-screen')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/2-end.png` });
  expect(errors).toEqual([]);
});
