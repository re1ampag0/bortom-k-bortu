// «Сложность ботов: Сильный» (src/net/strongBot.ts): the strong bot thinks in a Web Worker. A match of strong bots
// plays on; against a human the strong Company makes its turn and gives the table back, and the table answers while
// it thinks. «?bots=strong» stands in for the setup field until «Вид: экраны» draws it.
import { expect, test } from '@playwright/test';

test.describe('strong bots', () => {
  test.use({ viewport: { width: 430, height: 932 } });

  test('a match of strong bots plays in a worker, without errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    const workers: string[] = [];
    page.on('worker', (w) => workers.push(w.url()));
    await page.goto('?seed=4&bots=strong&speed=instant');
    await page.getByTestId('quick-match').click();
    await expect(page.getByTestId('game')).toBeVisible();
    await expect.poll(() => workers.some((x) => x.includes('strongBot')), { timeout: 20_000 }).toBe(true);
    // the bots play past the first round
    await expect(page.locator('.status').first()).toContainText(/Раунд [2-9]|Партия окончена/, { timeout: 90_000 });
    expect(errors).toEqual([]);
  });

  test('while strong bots think, the log opens and closes, and the game goes on to the Company', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto('?seed=3&bots=strong&speed=fast');
    await page.getByTestId('quick-match').click();
    await expect(page.getByTestId('game')).toBeVisible();
    for (let i = 0; i < 3; i++) {
      await page.waitForTimeout(1200);
      await page.locator('button:visible', { hasText: 'Журнал' }).first().click();
      await expect(page.locator('.lbook:visible, [data-testid="log-sheet"]:visible').first()).toBeVisible({ timeout: 3000 });
      await page.locator('.sheet .close:visible, .lbook .close:visible').first().click();
    }
    await expect(page.locator('.status').first()).toContainText(/Ход Компании|Раунд [2-9]|Партия окончена/, { timeout: 150_000 });
    expect(errors).toEqual([]);
  });
});
