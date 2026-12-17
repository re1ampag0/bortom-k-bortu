// «Как играть карту» (wave 4, vid-stol): a person against the bots plays a whole game in each of the three modes —
// «Перетащить на цель», «Коснуться и выбрать цель», «С окном подтверждения» — and plays cards from the hand in it.
// The same engine actions in every mode; the frames go to e2e-shots/card-play/.
import { expect, test, type Page } from '@playwright/test';

const SHOTS = 'e2e-shots/card-play';
const byId = (page: Page, id: string) => page.locator(`[data-testid="${id}"]:visible`).first();
const visible = (page: Page, id: string) => byId(page, id).isVisible();
// the element may go between the two reads (the end of a turn, the end screen): then it is not pressable now
const enabled = async (page: Page, id: string) =>
  (await visible(page, id)) && (await byId(page, id).getAttribute('aria-disabled', { timeout: 1500 }).catch(() => 'true')) !== 'true';
type How = 'drag' | 'tap' | 'window';

/** «Колода N · Сброс M»: the discard of the hand shown (a played card goes there). */
async function discard(page: Page): Promise<number> {
  const t = (await page.locator('.hand .deck-info').first().textContent()) ?? '';
  return Number(t.match(/Сброс (\d+)/)?.[1] ?? 0);
}

/** One card of the hand, not tried this turn, played the way of the mode. false — none left to try. */
async function tryCard(page: Page, how: How, tried: Set<string>, shots: { n: number }): Promise<boolean> {
  const cards = page.locator('.hand .hand-cards > .hcard[data-card]:not(.off):not(.lift-place)');
  const n = await cards.count();
  for (let k = 0; k < n; k++) {
    const card = cards.nth(k);
    const code = await card.getAttribute('data-card');
    if (!code || tried.has(code)) continue;
    tried.add(code);
    await card.scrollIntoViewIfNeeded();
    if (how === 'window') {
      await card.click();
      if (await visible(page, 'lift-play')) await byId(page, 'lift-play').click();
      else if (await enabled(page, 'detail-play')) await byId(page, 'detail-play').click();
      else await page.keyboard.press('Escape');
      if (await visible(page, 'lift-close')) await byId(page, 'lift-close').click();
    } else if (how === 'tap') {
      await card.click();
      const plate = page.locator('[data-testid^="plate-"]:visible');
      if ((await plate.count()) > 0) {
        if (shots.n++ < 2) await page.screenshot({ path: `${SHOTS}/tap-picked-${shots.n}.png` });
        await plate.first().click();
      } else if (await visible(page, 'pick-play')) await byId(page, 'pick-play').click();
      else if (await visible(page, 'lift-play')) await byId(page, 'lift-play').click();
      else {
        await page.keyboard.press('Escape');
        if (await visible(page, 'lift-close')) await byId(page, 'lift-close').click();
      }
    } else {
      const box = (await card.boundingBox())!;
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y - 40, { steps: 6 });
      const glow = page.locator('.cp-glow:not(.cp-middle)');
      const middle = page.locator('.cp-middle');
      const to = (await glow.count()) > 0 ? glow.first() : (await middle.count()) > 0 ? middle.first() : null;
      if (to) {
        const t = (await to.boundingBox())!;
        await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 12 });
        if (shots.n++ < 2) await page.screenshot({ path: `${SHOTS}/drag-${shots.n}.png` });
      } else await page.mouse.move(x, y, { steps: 3 });
      await page.mouse.up();
      if (!to) {
        // not a card to drag now: the tap that ends the press may open its window
        await page.waitForTimeout(100);
        await page.keyboard.press('Escape');
      }
    }
    return true;
  }
  return false;
}

/** Plays the person's side to the end; tries each card of the hand once a turn by the mode, fires, ends the turn. */
async function playToEnd(page: Page, how: How): Promise<number> {
  let played = 0,
    tried = new Set<string>(),
    turn = '',
    pending: number | null = null; // the discard before the last try: a card with parameters ends in its window
  const shots = { n: 0 };
  for (let i = 0; i < 5000; i++) {
    if (await visible(page, 'end-screen')) return played;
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
    else if (await visible(page, 'card-panel')) {
      // a card with more to choose (the window mode, or «Сыграть» of a card with parameters): its target, then «Сыграть»
      const plate = page.locator('[data-testid^="plate-"]:visible');
      if ((await plate.count()) > 0 && !(await enabled(page, 'play-card'))) await plate.first().click();
      else if (await enabled(page, 'play-card')) await byId(page, 'play-card').click();
      else await page.getByTestId('card-panel').getByRole('button', { name: 'Отмена' }).click();
    } else if (await visible(page, 'volley-panel')) {
      const fire = page.getByTestId('fire');
      const plate = page.locator('[data-testid^="plate-"]:visible');
      if ((await fire.getAttribute('aria-disabled')) !== 'true') await fire.click();
      else if ((await plate.count()) > 0 && !(await page.locator('.plank.chosen').count())) await plate.first().click();
      else await page.getByTestId('cancel-volley').click();
    } else if (await enabled(page, 'end-turn')) {
      const now = (await page.locator('.turn-plate').first().textContent()) ?? '';
      if (now !== turn) {
        turn = now;
        tried = new Set();
      }
      if (pending !== null && (await discard(page)) > pending) played++;
      pending = null;
      const before = await discard(page);
      if (await tryCard(page, how, tried, shots)) {
        // the card is played when its flight lands, or in its window of parameters: counted at the next step
        for (let w = 0; w < 25 && (await discard(page)) <= before; w++) await page.waitForTimeout(60);
        pending = before;
        continue;
      }
      const volley = page.locator('.plank-buttons [data-testid^="volley-"]:not([data-testid$="-tag"]):not([aria-disabled="true"]):visible');
      if ((await volley.count()) > 0) {
        await volley.first().click();
        const plate = page.locator('[data-testid^="plate-"]');
        if ((await plate.count()) > 0) await plate.first().click();
      } else await byId(page, 'end-turn').click();
    } else await page.waitForTimeout(30);
  }
  throw new Error('the game did not end');
}

for (const v of [
  { how: 'drag' as const, w: 1366, h: 660, seed: 5 },
  { how: 'tap' as const, w: 1366, h: 660, seed: 5 },
  { how: 'window' as const, w: 1366, h: 660, seed: 5 },
  { how: 'tap' as const, w: 430, h: 932, seed: 11 },
]) {
  test(`«Как играть карту» = ${v.how}, ${v.w}×${v.h}: a person plays cards and the game to the end`, async ({ page }) => {
    test.setTimeout(420_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: v.w, height: v.h });
    await page.goto(`?seed=${v.seed}&speed=instant&play=${v.how}`);
    await page.getByTestId('quick-bots').click();
    await page.getByTestId('prep-start').click();
    await page.getByTestId('placement-done').click();
    await expect(page.getByTestId('hand')).toHaveAttribute('data-play-how', v.how);
    const played = await playToEnd(page, v.how);
    await page.screenshot({ path: `${SHOTS}/${v.how}-${v.w}-end.png` });
    await expect(page.getByTestId('end-screen')).toContainText(/Победа|Ничья/);
    console.log(`[card-play] ${v.how} ${v.w}×${v.h}: cards played from the hand ${played}`);
    expect(played).toBeGreaterThanOrEqual(3);
    expect(errors).toEqual([]);
  });
}

test('«Коснуться»: a tap picks the card, a tap again puts it back; Esc too; a long press shows the card big', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 660 });
  await page.goto('?seed=1&speed=instant&hints=0&play=tap');
  for (const id of ['quick-duo', 'prep-start', 'placement-done', 'curtain-ready', 'placement-done', 'curtain-ready']) await page.getByTestId(id).click();
  const card = page.locator('.hand .hand-cards > .hcard[data-card="Ж-09"]');
  await card.click();
  await expect(card).toHaveClass(/cp-picked/);
  await expect(page.locator('[data-testid^="plate-"]')).toHaveCount(2);
  // the planks; a look that draws the ship apart from its plank (d2 chart) lights it too, as `.cp-boat`
  await expect(page.locator('.cp-glow:not(.cp-boat)')).toHaveCount(2);
  await card.click();
  await expect(card).not.toHaveClass(/cp-picked/);
  await expect(page.locator('[data-testid^="plate-"]')).toHaveCount(0);
  await card.click();
  await page.keyboard.press('Escape');
  await expect(card).not.toHaveClass(/cp-picked/);
  // the keyboard: Enter on the card picks it, Enter on a target plays it
  await card.focus();
  await page.keyboard.press('Enter');
  await expect(card).toHaveClass(/cp-picked/);
  await page.getByTestId('plate-И').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.hand .hand-cards > .hcard[data-card="Ж-09"]')).toHaveCount(0);
  // the long press: the card big, with the switch of the mode
  const other = page.locator('.hand .hand-cards > .hcard[data-card]').first();
  const b = (await other.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(600);
  await page.mouse.up();
  await expect(page.getByTestId('card-detail')).toBeVisible();
  await expect(page.getByTestId('play-how-tap')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('play-how-drag').click();
  await expect(page.getByTestId('hand')).toHaveAttribute('data-play-how', 'drag');
});
