// «?pokaz»: the game opens at once at the table of the host's printed sheet (docs/deliverables/pokaz-yanvar.md); the saved
// game is untouched. The numbers of the sheet are checked by tests/pokaz.test.ts; «Сначала» and offline by vitrina.spec.ts.
import { expect, test } from '@playwright/test';

const SAVE = 'bortom-k-bortu.save';

for (const [name, width, height] of [['pc', 1366, 768], ['phone', 390, 844]] as const) {
  test(`the table of the printed sheet (${name})`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.setViewportSize({ width, height });
    await page.goto('./');
    await page.evaluate((k) => localStorage.setItem(k, 'my game'), SAVE);
    await page.goto('./?pokaz&speed=fast');
    await expect(page.getByTestId('exam-bar')).toBeVisible();
    const hull = (code: string) => page.getByTestId(`plank-${code}`).locator('[data-fx-track="hull"] .track-num, .t-hull .track-num').first();
    for (const [code, n] of [['Ж', '5/9'], ['М', '8/11'], ['И', '6/12'], ['Г', '7/11']]) await expect(hull(code)).toHaveText(n);
    await expect(page.locator('body')).toContainText('Ясное небо');
    await page.screenshot({ path: `e2e-shots/pokaz/${name}.png` });
    // the Pearl fires without a charge at the ship opposite: 2 and 1 for the clear sky
    await page.locator('[data-testid="volley-Ж"]:visible').click();
    await page.getByTestId('plate-И').click();
    await page.getByTestId('fire').click();
    await page.locator('[data-testid="skip-reaction"]:visible').click();
    await expect(hull('И')).toHaveText('3/12', { timeout: 20_000 });
    expect(await page.evaluate((k) => localStorage.getItem(k), SAVE)).toBe('my game');
    expect(errors).toEqual([]);
  });
}
