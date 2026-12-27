// «Обучение первой партией» (src/engine/tutorial.ts, src/ui/tutorial/Coach.tsx): «?tutorial=1» opens the first game
// against the bots with a hint at the place each step is about; a hint goes away when the player does it. The test
// follows the hints only (it presses what the ring points at), on a phone of 430×932, through the whole lesson, then
// plays the game to its end. «?tutorial=sea» — the short lesson of the sea map. Screenshots go to e2e-shots/tutorial/.
import { expect, test, type Locator, type Page } from '@playwright/test';

const SHOTS = 'e2e-shots/tutorial';

const coach = (page: Page) => page.getByTestId('coach');
const stepOf = async (page: Page) => (await coach(page).count()) ? await coach(page).getAttribute('data-step') : null;

/** The element under the middle of the coach's ring: what the hint points at. */
async function ringCentre(page: Page): Promise<{ x: number; y: number }> {
  // The ring glides 0.2 s from the last place. The plank of «Жемчужина» holds her button «Залп», so the ring is «around» the
  // button before it gets there, and a press in its middle would miss: wait until it stands.
  const ring = page.getByTestId('coach-ring').first();
  let box = (await ring.boundingBox())!;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(150);
    const now = (await ring.boundingBox())!;
    const still = Math.abs(now.y - box.y) < 3 && Math.abs(now.height - box.height) < 3 && Math.abs(now.x - box.x) < 3;
    box = now;
    if (still) break;
  }
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** What is wrong with the hint at the target now ('' — the ring is around it, the bubble beside it, inside the screen). */
async function pointsAt(page: Page, target: Locator): Promise<string> {
  const ring = await page.getByTestId('coach-ring').first().boundingBox();
  const t = await target.boundingBox();
  const b = await page.getByTestId('coach-bubble').boundingBox();
  if (!ring || !t || !b) return 'no ring, target or bubble';
  if (ring.x > t.x + 1 || ring.y > t.y + 1 || ring.x + ring.width < t.x + t.width - 1 || ring.y + ring.height < t.y + t.height - 1) return `ring ${JSON.stringify(ring)} not around ${JSON.stringify(t)}`;
  const overlap = Math.max(0, Math.min(b.x + b.width, t.x + t.width) - Math.max(b.x, t.x)) * Math.max(0, Math.min(b.y + b.height, t.y + t.height) - Math.max(b.y, t.y));
  if (overlap > 0) return `bubble ${JSON.stringify(b)} covers the target`;
  const vp = page.viewportSize()!;
  if (b.x < 0 || b.y < 0 || b.x + b.width > vp.width || b.y + b.height > vp.height) return `bubble ${JSON.stringify(b)} out of the screen`;
  return '';
}

/** The ring settles around the element (it glides from the last place), the bubble does not cover it. */
async function expectPointsAt(page: Page, target: Locator) {
  await expect.poll(() => pointsAt(page, target), { timeout: 5000 }).toBe('');
}

/** The bubble covers neither the ✕ of an open sheet nor the buttons at its foot (the novice, round 2). */
async function keepsClear(page: Page) {
  const b = await page.getByTestId('coach-bubble').boundingBox();
  expect(b).toBeTruthy();
  for (const e of await page.locator('.sheet .close, .sheet-foot button').all()) {
    if (!(await e.isVisible())) continue;
    const k = (await e.boundingBox())!;
    const over = Math.max(0, Math.min(b!.x + b!.width, k.x + k.width) - Math.max(b!.x, k.x)) * Math.max(0, Math.min(b!.y + b!.height, k.y + k.height) - Math.max(b!.y, k.y));
    expect(over, `the hint covers «${(await e.textContent())?.trim()}»`).toBe(0);
  }
}

/** The bubble covers no ship of either side (5 px of its frame do not count). */
async function clearOfShips(page: Page) {
  const covered = () =>
    page.evaluate(() => {
      const b = document.querySelector('[data-testid="coach-bubble"]')!.getBoundingClientRect();
      return Array.from(document.querySelectorAll('[data-testid^="plank-"]'))
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return b.left < r.right - 6 && b.right > r.left + 6 && b.top < r.bottom - 6 && b.bottom > r.top + 6;
        })
        .map((e) => e.getAttribute('data-testid'));
    });
  await expect.poll(covered, { timeout: 5000 }).toEqual([]);
}

/** The hint of the sea card: «Понятно», or a tap on the big card (it closes) — whichever the screen shows. */
async function passSeaCard(page: Page) {
  await waitStep(page, 'sea');
  await expect(page.getByTestId('coach-bubble')).toContainText('Карта моря раунда');
  for (let i = 0; i < 20 && (await stepOf(page)) === 'sea'; i++) {
    if (await page.getByTestId('coach-ack').isVisible().catch(() => false)) await page.getByTestId('coach-ack').click({ timeout: 2000 }).catch(() => undefined);
    else if (await page.locator('.seacard').isVisible().catch(() => false)) await page.locator('.seacard').click({ force: true, timeout: 2000 }).catch(() => undefined);
    await page.waitForTimeout(300);
  }
  expect(await stepOf(page)).not.toBe('sea');
}

const visibleOne = (page: Page, testid: string) => page.locator(`[data-testid="${testid}"]:visible`).first();

/** Waits until the coach shows the step (the bots and the animations take their time). */
async function waitStep(page: Page, id: string, timeout = 60_000) {
  await expect(coach(page)).toHaveAttribute('data-step', id, { timeout });
}

/** Plays on as a plain player until the game ends: Volleys at the first target, Reactions skipped, «Ход окончен». */
async function playToEnd(page: Page) {
  for (let i = 0; i < 600; i++) {
    if (await page.getByTestId('victory-title').count()) return;
    const tryClick = async (loc: Locator) => {
      if ((await loc.count()) && (await loc.first().isVisible().catch(() => false))) {
        await loc.first().click({ force: true, timeout: 3000 }).catch(() => undefined);
        return true;
      }
      return false;
    };
    if (await tryClick(page.getByTestId('coach-ack'))) continue;
    if (await tryClick(page.getByTestId('skip-reaction'))) continue;
    if (await tryClick(page.getByTestId('no-plans'))) continue;
    if (await page.getByTestId('choice-panel').isVisible().catch(() => false)) {
      if (!(await tryClick(page.locator('[data-testid="choice-panel"] .oak-btn[aria-disabled="false"]')))) await tryClick(page.locator('[data-testid="choice-panel"] .choice-cards > *:not(.picked)'));
      continue;
    }
    if (await tryClick(page.locator('[data-testid="tortuga-panel"] button', { hasText: 'Не брать' }))) continue;
    if (await tryClick(page.locator('[data-testid="fire"][aria-disabled="false"]'))) {
      await page.waitForTimeout(500);
      continue;
    }
    if (await page.getByTestId('volley-panel').isVisible().catch(() => false)) {
      if (!(await tryClick(page.locator('[data-testid^="plate-"].aimable, [data-testid^="plate-"]')))) await tryClick(page.getByTestId('cancel-volley'));
      continue;
    }
    if (await tryClick(page.locator('[data-testid="confirm-yes"]'))) continue;
    const volley = page.locator('[data-testid^="volley-"]:not([data-testid="volley-panel"]):visible:not([aria-disabled="true"]):not(:disabled)');
    const end = page.locator('[data-testid="end-turn"][aria-disabled="false"]:visible');
    if ((await volley.count()) && i % 3 !== 2) {
      await volley.first().click({ force: true }).catch(() => undefined);
      await page.waitForTimeout(300);
      if (await page.getByTestId('volley-panel').isVisible().catch(() => false)) continue;
    }
    if (await tryClick(end)) {
      await page.waitForTimeout(600);
      continue;
    }
    await page.waitForTimeout(700);
  }
}

test.describe('tutorial', () => {
  test.use({ viewport: { width: 430, height: 932 } });

  test('the first game: every hint at its place, gone when done, then the game to the end @tutorial', async ({ page }) => {
    test.setTimeout(600_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    // «Быстро» (⚙ «Скорость показа ходов»): the same hints, the bots' turns shown quicker.
    await page.goto('?tutorial=1&seed=3&speed=fast');
    await page.evaluate(() => localStorage.removeItem('bortom-k-bortu.tutorial'));
    await expect(page.getByTestId('game')).toBeVisible();

    // 1. The sea card of the round: read, «Понятно» (or a tap on the big card).
    await waitStep(page, 'sea');
    await page.screenshot({ path: `${SHOTS}/1-sea.png` });
    await passSeaCard(page);

    // 2. «Порох и Трюм» at the Hold of the Pirates, before anything that has a price.
    await waitStep(page, 'hold');
    await expectPointsAt(page, page.locator('[data-testid="team-ПИРАТЫ"] .hold-label'));
    await clearOfShips(page);
    await page.screenshot({ path: `${SHOTS}/2-hold.png` });
    await page.getByTestId('coach-ack').click();

    // 3. «Твой корабль» at «Жемчужина».
    await waitStep(page, 'ship');
    await expectPointsAt(page, page.getByTestId('plank-Ж'));
    await clearOfShips(page);
    await page.screenshot({ path: `${SHOTS}/2-ship.png` });
    await page.getByTestId('coach-ack').click();

    // 4. «Залп — сюда»: the ring is on the Volley of «Жемчужина»; pressing it moves the hint to the targets.
    await waitStep(page, 'volley');
    await expectPointsAt(page, visibleOne(page, 'volley-Ж'));
    await clearOfShips(page);
    await page.screenshot({ path: `${SHOTS}/3-volley.png` });
    await page.mouse.click(...Object.values(await ringCentre(page)) as [number, number]);
    await waitStep(page, 'aim');
    await page.screenshot({ path: `${SHOTS}/4-aim.png` });
    await page.getByTestId('plate-И').click({ force: true });
    await waitStep(page, 'fire');
    await expectPointsAt(page, page.getByTestId('fire'));
    await clearOfShips(page);
    await page.getByTestId('fire').click();

    // 5. The second Volley: «Месть», the same way.
    await waitStep(page, 'volley2');
    await expectPointsAt(page, visibleOne(page, 'volley-М'));
    await clearOfShips(page);
    await visibleOne(page, 'volley-М').click({ force: true });
    await waitStep(page, 'aim');
    await page.getByTestId('plate-И').click({ force: true });
    await waitStep(page, 'fire');
    await page.getByTestId('fire').click();

    // 6. «Закончи ход» at «Ход окончен»; the Plans of «Жемчужина» — «Без Планов».
    await waitStep(page, 'end');
    await expectPointsAt(page, visibleOne(page, 'end-turn'));
    await clearOfShips(page);
    await page.screenshot({ path: `${SHOTS}/5-end.png` });
    await visibleOne(page, 'end-turn').click();
    await waitStep(page, 'plans');
    await clearOfShips(page);
    await page.screenshot({ path: `${SHOTS}/6-plans.png` });
    await page.getByTestId('no-plans').click();

    // 7. The enemy's turn; then the second turn: «Карты», and «Дальше — сам» ends the lesson.
    for (let i = 0; i < 200 && (await stepOf(page)) !== 'cards'; i++) {
      if (await page.getByTestId('choice-panel').isVisible().catch(() => false)) {
        const done = page.locator('[data-testid="choice-panel"] .oak-btn[aria-disabled="false"]');
        if (await done.count()) await done.first().click({ force: true });
        else await page.locator('[data-testid="choice-panel"] .choice-cards > *').first().click({ force: true });
      }
      const tortuga = page.locator('[data-testid="tortuga-panel"] button', { hasText: 'Не брать' });
      if (await tortuga.isVisible().catch(() => false)) await tortuga.click({ force: true });
      if (await page.getByTestId('skip-reaction').isVisible().catch(() => false)) {
        if ((await stepOf(page)) === 'reaction') await page.screenshot({ path: `${SHOTS}/7-reaction.png` });
        await page.getByTestId('skip-reaction').click({ force: true }).catch(() => undefined);
      }
      await page.waitForTimeout(500);
    }
    await waitStep(page, 'cards');
    await page.getByTestId('coach-ack').click();
    await waitStep(page, 'free');
    await page.screenshot({ path: `${SHOTS}/8-free.png` });
    await page.getByTestId('coach-ack').click();
    await expect(coach(page)).toHaveCount(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bortom-k-bortu.tutorial') ?? '{}').table)).toBe('done');

    // 8. The game to its end: the results screen. The lesson is over, so the bots' turns are shown «Мгновенно» (⚙).
    await page.getByTestId('settings-btn').click();
    await page.getByRole('button', { name: 'Мгновенно' }).click();
    await page.locator('[data-testid="settings"] .close').click();
    await playToEnd(page);
    await expect(page.getByTestId('victory-title').first()).toBeVisible({ timeout: 60_000 });
    await page.screenshot({ path: `${SHOTS}/9-victory.png` });
    expect(errors).toEqual([]);
  });

  test('the lesson can be skipped and opened again from the settings', async ({ page }) => {
    await page.goto('?tutorial=1&seed=3');
    await page.evaluate(() => localStorage.removeItem('bortom-k-bortu.tutorial'));
    await waitStep(page, 'sea');
    await page.getByTestId('coach-skip').click();
    await expect(coach(page)).toHaveCount(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bortom-k-bortu.tutorial') ?? '{}').table)).toBe('skipped');
    // The settings of the start screen: «Пройти обучение заново» → the lesson again.
    await page.goto('');
    await page.getByTestId('start-settings').click();
    await page.getByTestId('tutorial-table').click();
    await expect(page).toHaveURL(/\?tutorial=1/);
    await waitStep(page, 'sea');
  });

  test('the sea map: «Плыть по карте» → reef, current, fort → a zone → whom you reach', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('?tutorial=sea&seed=3');
    await page.evaluate(() => localStorage.removeItem('bortom-k-bortu.tutorial'));
    await passSeaCard(page);
    await waitStep(page, 'sea-open');
    await expectPointsAt(page, visibleOne(page, 'sea-move-Ж'));
    await page.screenshot({ path: `${SHOTS}/sea-1-open.png` });
    await visibleOne(page, 'sea-move-Ж').click();
    // One hint for reef, current and fort, before the move: the hexes of each such zone are outlined in the colour of their kind.
    await waitStep(page, 'sea-kinds');
    for (const kind of ['reef', 'current', 'fort']) await expect(page.locator(`[data-testid="coach-zones"] .coach-zone[data-kind="${kind}"]`).first()).toBeAttached();
    await page.screenshot({ path: `${SHOTS}/sea-2-kinds.png` });
    await page.getByTestId('coach-ack').click();
    await waitStep(page, 'sea-zones');
    // Only the zones from which an enemy is in reach are outlined, in one colour: one of them.
    await expect.poll(async () => (await page.locator('[data-testid="coach-zones"] .coach-zone').count()) < (await page.locator('[data-testid="sea-map"] .sm-hex.sm-can').count())).toBe(true);
    await expect(page.locator('[data-testid="coach-zones"] .coach-zone:not([data-kind="can"])')).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/sea-3-zones.png` });
    const zone = await page.locator('[data-testid="coach-zones"] .coach-zone').first().getAttribute('data-zone');
    const all = await page.locator('[data-testid="sea-map"] .sm-hex.sm-can').count();
    expect(await page.locator('[data-testid="coach-zones"] .coach-zone').count()).toBeLessThan(all);
    await page.locator(`[data-testid="sea-map"] .sm-hex.sm-can[data-zone="${zone}"]`).first().click({ force: true });
    // The move is shown first; the coach points at «Плыть сюда».
    await expectPointsAt(page, page.getByTestId('sea-plan-go'));
    await page.getByTestId('sea-plan-go').click();
    // «Кого достаёшь» goes away with the Volley panel (or the chart closed).
    await waitStep(page, 'sea-reach');
    await page.screenshot({ path: `${SHOTS}/sea-4-reach.png` });
    await keepsClear(page);
    expect(errors).toEqual([]);
  });

  test('the sea map: a zone with nobody in reach → «Враги далеко» → ✕ → «Закончи ход»', async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('?tutorial=sea&seed=3');
    await page.evaluate(() => localStorage.removeItem('bortom-k-bortu.tutorial'));
    await passSeaCard(page);
    await waitStep(page, 'sea-open');
    await visibleOne(page, 'sea-move-Ж').click();
    await waitStep(page, 'sea-kinds');
    await page.getByTestId('coach-ack').click();
    await waitStep(page, 'sea-zones');
    // A legal zone the coach did not outline: from it nobody is in reach (the novice's way, round 2).
    const outlined = page.locator('[data-testid="coach-zones"] .coach-zone');
    await expect.poll(async () => (await outlined.count()) > 0 && (await outlined.count()) < (await page.locator('[data-testid="sea-map"] .sm-hex.sm-can').count())).toBe(true);
    const meant = new Set(await page.locator('[data-testid="coach-zones"] .coach-zone').evaluateAll((es) => es.map((e) => e.getAttribute('data-zone'))));
    const legal = await page.locator('[data-testid="sea-map"] .sm-hex.sm-can').evaluateAll((es) => es.map((e) => e.getAttribute('data-zone')));
    const far = legal.find((z) => !meant.has(z));
    expect(far).toBeTruthy();
    await page.locator(`[data-testid="sea-map"] .sm-hex.sm-can[data-zone="${far}"]`).first().click({ force: true });
    // The move is shown first; the coach points at «Плыть сюда».
    await expectPointsAt(page, page.getByTestId('sea-plan-go'));
    await page.getByTestId('sea-plan-go').click();
    await waitStep(page, 'sea-back');
    // «К столу» when it is whole on the screen, else the ✕ (with «Флаг над фортом» «К столу» could stand off a phone's screen).
    const toTable = page.locator('[data-testid="sea-map"] .sheet-foot .btn.primary');
    const tb = await toTable.boundingBox();
    const vp = page.viewportSize()!;
    const whole = !!tb && tb.x >= 0 && tb.y >= 0 && tb.x + tb.width <= vp.width && tb.y + tb.height <= vp.height;
    const back = whole ? toTable : page.locator('[data-testid="sea-map"] .close');
    await expectPointsAt(page, back);
    await keepsClear(page);
    await page.screenshot({ path: `${SHOTS}/sea-5-far.png` });
    await back.click();
    await waitStep(page, 'end');
    expect(errors).toEqual([]);
  });
});
