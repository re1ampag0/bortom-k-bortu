// «Что это?» in the ship window (hand-off of the window «Удобство и красота», 15.12): the fields, tokens and stars in
// words. On a phone it lies in the scrolling column; on a PC the window does not scroll, so it sits in the footer and
// its list opens upwards — the summary must take the click there, not the footer.
import { expect, test } from '@playwright/test';

for (const [width, height] of [[1440, 900], [1366, 660], [430, 932]]) {
  test(`ship notes at ${width}×${height}: the summary opens the list`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('?seed=1&speed=instant');
    for (const id of ['quick-duo', 'prep-start', 'placement-done', 'curtain-ready', 'placement-done', 'curtain-ready']) await page.getByTestId(id).click();
    await page.getByTestId('plank-Г').locator('.plank-head').click({ position: { x: 8, y: 8 } });
    const notes = page.getByTestId('ship-notes');
    await expect(notes).toHaveCount(1);
    await notes.locator('summary').click();
    await expect(notes.locator('dt').first()).toBeVisible();
    await expect(notes.locator('dt')).toContainText(['Корпус 11 из ★11']);
  });
}
