// Window «Поле и мир 2», wave 4: the sheet «Морская карта» of a real game holds still. A picked ship used to lift the chart
// (the text under it grew, the sheet grew upwards: the novice missed a zone), and with «Флаг над фортом: …» in the row
// «К столу» stood past the right edge of a phone.
import { expect, test, type Page } from '@playwright/test';

async function openSheet(page: Page) {
  await page.goto('./?seaGame=open-sea&seed=1');
  for (const id of ['quick-bots', 'prep-start', 'placement-done']) await page.getByTestId(id).first().click();
  await expect(page.getByTestId('game')).toBeVisible();
  await page.getByTestId('sea-map-open').first().click();
  await expect(page.locator('.sm-sheet .sm-chart')).toBeVisible();
}

for (const [w, h] of [
  [430, 932],
  [375, 548],
  [1366, 660],
] as const) {
  test(`${w}×${h}: picking a ship does not move the chart; «К столу» stays on screen`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await openSheet(page);
    const chart = page.locator('.sm-sheet .sm-chart');
    await page.locator('.sm-sheet .sm-chart [data-ship]').last().click(); // an enemy: its lines are short
    await page.waitForTimeout(350);
    const top0 = (await chart.boundingBox())!.y;
    await page.locator('.sm-sheet .sm-chart [data-ship="Ж"]').first().click(); // own ship: the Volley lines come
    await page.waitForTimeout(350);
    expect(Math.abs((await chart.boundingBox())!.y - top0), 'the chart stays where it was').toBeLessThanOrEqual(1);
    // The long button of the fort (tutorial «sea», seed 3), copied in before «К столу».
    await page.evaluate(() => {
      const row = document.querySelector('.sm-sheet-actions')!;
      const b = row.querySelector('.btn:not(.primary)')!.cloneNode(true) as HTMLElement;
      b.textContent = 'Флаг над фортом: «Жемчужина»';
      row.insertBefore(b, row.querySelector('.btn.primary'));
    });
    const hit = await page.evaluate(() => {
      const r = document.querySelector('.sm-sheet-actions .btn.primary')!.getBoundingClientRect();
      return { right: r.right, under: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.textContent?.trim() };
    });
    expect(hit.right, '«К столу» inside the window').toBeLessThanOrEqual(w);
    expect(hit.under, '«К столу» is what a finger presses there').toBe('К столу');
  });
}
