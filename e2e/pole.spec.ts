// «Поле» (docs/tasks/pole.md): the sea map as a second mode. The choice in the open; the damage before the move; a move
// planned, taken back, made; a whole game on every map, on a computer and on a phone, with the ships sailing.
// POLE_FULL=1 plays every map at both sizes with and without the proba «pole»; CI plays each map once at each size.
import { expect, test, type Page } from '@playwright/test';

const SHOTS = 'e2e-shots/pole';
const SIZES = { pc: { width: 1366, height: 660 }, phone: { width: 390, height: 844 } } as const;
type Size = keyof typeof SIZES;

const byId = (page: Page, id: string) => page.locator(`[data-testid="${id}"]:visible`).first();
const visible = (page: Page, id: string) => byId(page, id).isVisible();
const enabled = async (page: Page, id: string) => (await visible(page, id)) && (await byId(page, id).getAttribute('aria-disabled')) !== 'true';

async function start(page: Page, size: Size, map: string, proby: boolean, seed = 1) {
  await page.setViewportSize(SIZES[size]);
  await page.goto(`?seed=${seed}&speed=instant${proby ? '&proby=pole' : ''}`);
  await page.getByTestId('quick-bots').click();
  await page.getByTestId('pick-pirates').click();
  await expect(page.getByTestId('prep-sea-map')).toHaveCount(0); // «Борт к борту» is the default
  await page.getByTestId('prep-sea-map-on').click();
  await page.getByTestId('prep-sea-map').selectOption(map);
  await page.getByTestId('prep-start').click();
  await page.getByTestId('placement-done').click();
  await expect(page.getByTestId('game')).toBeVisible();
}

const zoneOf = (page: Page, cls: string) => page.locator(`.sm-chart > .sm-hex.${cls}`);
/** A zone of several hexes: a tap on its first hex, not on the middle of its box (another zone or a ship may lie there). */
const tapZone = async (page: Page, z: string) => {
  await page.locator(`.sm-chart > .sm-hex[data-zone="${z}"]`).first().dispatchEvent('click');
};

/** One ship sails: `near` — to a zone from which it reaches an enemy, else it keeps off (the first zone without a shot). */
async function sail(page: Page, code: string, near: boolean) {
  await page.getByTestId(`sea-move-${code}`).first().click();
  await expect(page.locator('.sm-chart')).toBeVisible();
  const aim = zoneOf(page, 'sm-aim');
  const off = zoneOf(page, 'sm-can:not(.sm-aim)');
  const pick = (near && (await aim.count()) > 0) || (await off.count()) === 0 ? aim.first() : off.first();
  if ((await pick.count()) > 0) {
    await tapZone(page, (await pick.getAttribute('data-zone'))!);
    await page.getByTestId('sea-plan-go').click();
  }
  const flag = page.locator('[data-testid^="sea-fort-"]');
  if (!near && (await flag.count()) > 0) await flag.first().click();
  await page.locator('.sm-sheet-actions .btn.primary').click();
  await expect(page.locator('.sm-chart')).toHaveCount(0);
}

/** The person sails, fires when a Volley is open, skips Reactions and offers, ends the turn. */
async function playToEnd(page: Page) {
  let sailed = 0;
  for (let i = 0; i < 4000; i++) {
    if (await visible(page, 'end-screen')) return sailed;
    if (await visible(page, 'skip-reaction')) await byId(page, 'skip-reaction').click();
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
      const move = page.locator('[data-testid^="sea-move-"]:visible');
      const volley = page.locator('.plank-buttons [data-testid^="volley-"]:not([data-testid$="-tag"]):not([aria-disabled="true"]):visible');
      const plate = page.locator('[data-testid^="plate-"]');
      if ((await move.count()) > 0) {
        await sail(page, (await move.first().getAttribute('data-testid'))!.slice(-1), sailed % 2 === 1);
        sailed++;
      } else if ((await volley.count()) > 0) {
        await volley.first().click();
        if ((await plate.count()) > 0) await plate.first().click();
      } else await byId(page, 'end-turn').click();
    } else await page.waitForTimeout(30);
  }
  throw new Error('the game did not end');
}

for (const size of ['pc', 'phone'] as const) {
  test(`${size}: the damage before the move; «Отмена» leaves the ship, «Плыть сюда» moves it`, async ({ page }) => {
    await start(page, size, 'open-sea', true, 3);
    await page.getByTestId('sea-move-Ж').first().click();
    await expect(page.locator('.sm-gain')).not.toHaveCount(0);
    await expect(page.locator('.sm-gain-warm').first()).toContainText('Урон: ');
    const ship = page.locator('.sm-chart > [data-ship="Ж"]');
    const home = await ship.getAttribute('style');
    const z = (await zoneOf(page, 'sm-aim').first().getAttribute('data-zone'))!;
    await tapZone(page, z);
    await expect(page.locator('.sm-way')).toBeVisible();
    await expect(page.locator('.sm-sheet-info')).toContainText('Ещё не сделано');
    expect(await ship.getAttribute('style')).not.toBe(home);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOTS}/${size}-planned.png` });
    for (const id of ['sea-plan-cancel', 'sea-plan-go']) expect((await page.getByTestId(id).boundingBox())!.height).toBeGreaterThanOrEqual(40);
    await page.getByTestId('sea-plan-cancel').click();
    expect(await ship.getAttribute('style')).toBe(home);
    await expect(page.getByTestId('sea-turn')).toBeVisible();
    // the second tap on the same zone is «Плыть сюда» too
    await tapZone(page, z);
    await tapZone(page, z);
    await expect(page.locator('.sm-way')).toHaveCount(0);
    expect(await ship.getAttribute('style')).not.toBe(home);
    await expect(page.locator('.sm-sheet-info')).toContainText('уже ходил');
  });
}

const MAPS = ['open-sea', 'archipelago', 'fort-strait', 'hex-windward', 'random'];
for (const [i, map] of MAPS.entries()) {
  for (const size of ['pc', 'phone'] as const) {
    for (const proby of [false, true]) {
      if (!process.env.POLE_FULL && proby !== ((i % 2 === 0) === (size === 'pc'))) continue;
      test(`${map}, ${size}${proby ? ', the proba' : ''}: a game to the end without errors`, async ({ page }) => {
        test.setTimeout(240_000);
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
        await start(page, size, map, proby);
        const sailed = await playToEnd(page);
        expect(sailed, 'both ships sailed').toBeGreaterThanOrEqual(2);
        await page.screenshot({ path: `${SHOTS}/${map}-${size}${proby ? '-proba' : ''}-end.png` });
        expect(errors).toEqual([]);
      });
    }
  }
}
