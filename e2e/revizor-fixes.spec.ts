// «Фичи онлайн 2», third wave: the findings of the Reviewer on my features (docs/review/2026-12.md, branch review/2026-12).
// Each test failed before its fix. Frames: e2e-shots/revizor-fixes/.
import { expect, test, type Page } from '@playwright/test';

const SHOTS = 'e2e-shots/revizor-fixes';

async function startDuo(page: Page, hints: boolean) {
  await page.addInitScript((on) => localStorage.setItem('bortom-k-bortu.settings', JSON.stringify({ hints: on })), hints);
  await page.goto('?seed=1&speed=instant');
  for (const id of ['quick-duo', 'prep-start', 'placement-done', 'curtain-ready', 'placement-done', 'curtain-ready']) await page.getByTestId(id).click();
  await expect(page.getByTestId('game')).toHaveAttribute('data-bottom', 'ПИРАТЫ');
}

/** The mask of an element (the fade of its edges): «none» when there is none. */
const maskOf = (page: Page, selector: string) =>
  page.locator(selector).evaluate((e) => {
    const cs = getComputedStyle(e);
    return cs.maskImage && cs.maskImage !== 'none' ? cs.maskImage : (cs.getPropertyValue('-webkit-mask-image') || 'none');
  });

for (const [width, height] of [
  [430, 932],
  [375, 548],
]) {
  test(`R-01: «Шаги хода» on ${width}×${height} — what does not fit fades at the edge, a finger brings it`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await startDuo(page, true);
    const row = page.locator('.turn-steps .ts-row');
    await expect(row).toBeVisible();
    const fits = await row.evaluate((e) => e.scrollWidth <= e.clientWidth + 1);
    if (fits) {
      // everything is seen: no fade
      expect(await maskOf(page, '.turn-steps .ts-row')).toBe('none');
      return;
    }
    // more on the right: the right edge fades
    await expect(row).toHaveAttribute('data-more', 'right');
    expect(await maskOf(page, '.turn-steps .ts-row')).not.toBe('none');
    await page.screenshot({ path: `${SHOTS}/r01-start-${width}.png` });
    // scrolled to the end: the last step is whole in the strip, the left edge fades now
    await row.evaluate((e) => e.scrollTo({ left: e.scrollWidth }));
    await expect(row).toHaveAttribute('data-more', 'left');
    const strip = (await row.boundingBox())!;
    const last = (await row.locator('.ts-chip').last().boundingBox())!;
    expect(last.x + last.width).toBeLessThanOrEqual(strip.x + strip.width + 1);
    await page.screenshot({ path: `${SHOTS}/r01-end-${width}.png` });
  });
}

// ---- R-13: «Сигнал» over the buttons of the bottom sheet (a network game on a phone) ----

const SERVER = 'http://localhost:8090/bortom-k-bortu/';

/** The visible buttons and hand cards that the button «Сигнал» covers (a box crossing by more than 4 px²). */
async function covered(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const bar = document.querySelector('[data-testid="signal-open"]');
    if (!bar) return [];
    const b = bar.getBoundingClientRect();
    if (b.width === 0 || getComputedStyle(bar).visibility === 'hidden') return [];
    const out: string[] = [];
    for (const e of Array.from(document.querySelectorAll<HTMLElement>('button, [data-testid="hand-card"]'))) {
      if (e.closest('.signal-bar')) continue;
      const r = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      if (r.width < 2 || r.height < 2 || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
      const w = Math.min(r.right, b.right) - Math.max(r.left, b.left);
      const h = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top);
      if (w > 2 && h > 2) out.push((e.dataset.testid ?? e.textContent ?? '').trim().slice(0, 30));
    }
    return out;
  });
}

for (const [width, height] of [
  [430, 932],
  [375, 548],
]) {
  test(`R-13: «Сигнал» on a ${width}×${height} phone covers no button and no card, steps aside for a bottom sheet, says «Отправлено»`, async ({ browser }) => {
    const ctxA = await browser.newContext({ viewport: { width: 1366, height: 660 } });
    const ctxB = await browser.newContext({ viewport: { width, height }, hasTouch: true });
    try {
      const a = await ctxA.newPage();
      await a.goto(`${SERVER}?speed=instant`);
      await a.getByTestId('quick-net').click();
      await a.getByTestId('net-name').fill('Аня');
      await a.getByTestId('net-create').click();
      const code = (await a.getByTestId('room-code').textContent())!.trim();
      // a fixed game: a random one may open with «Море · Тортуга», whose sheet rightly hides the button at the start
      await a.getByText('Ещё', { exact: true }).click();
      await a.getByTestId('room-seed').fill('2');
      const b = await ctxB.newPage();
      await b.goto(`${SERVER}?room=${code}&speed=instant`);
      await b.getByTestId('net-name').fill('Боря');
      await b.getByTestId('net-join').click();
      await expect(b.getByTestId('room')).toBeVisible();
      // Боря (the phone) plays the Pirates: his turn first
      await b.getByTestId('sit-Ж').click();
      await b.getByTestId('sit-М').click();
      await a.getByTestId('sit-И').click();
      await a.getByTestId('sit-Г').click();
      await a.getByTestId('room-start').click();
      await a.getByTestId('placement-done').click();
      await b.getByTestId('placement-done').click();
      await expect(b.getByTestId('game')).toHaveAttribute('data-bottom', 'ПИРАТЫ');
      await expect(b.getByTestId('signal-open')).toBeVisible();
      // the table of his turn: the hand, the planks with «Залп», «Ход окончен»
      expect(await covered(b)).toEqual([]);
      await b.screenshot({ path: `${SHOTS}/r13-table-${width}.png` });
      // a Volley aimed: the sheet «Заряд» with «Огонь!» at the bottom
      await b.locator('[data-testid="volley-Ж"]:visible').click();
      await b.getByTestId('plate-И').click();
      await expect(b.locator('.charge-sheet')).toBeVisible();
      expect(await covered(b)).toEqual([]);
      await b.screenshot({ path: `${SHOTS}/r13-sheet-${width}.png` });
      await b.getByTestId('cancel-volley').click();
      // a signal sent says so on the button
      await b.getByTestId('signal-open').click();
      await b.getByTestId('signal-wait').click();
      await expect(b.getByTestId('signal-open')).toHaveText('Отправлено');
      await expect(a.getByTestId('signal-feed')).toContainText('Подожди, думаю');
      await expect(b.getByTestId('signal-open')).toHaveText('Сигнал', { timeout: 5000 });
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });
}
