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
