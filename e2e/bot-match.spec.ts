// «Фичи онлайн 2», item 5: «Матч ботов» for a show — ?show=29. Bots play at the slow speed unless the address names
// another; over the table the key moments (src/engine/teamPlay.ts) appear as they are played; the victory sheet comes
// with the moments and the team lines. Frames: e2e-shots/bot-match/.
import { expect, test } from '@playwright/test';

const SHOTS = 'e2e-shots/bot-match';

test.describe('1366×660', () => {
  test.use({ viewport: { width: 1366, height: 660 } });

  test('«?show» without a speed: seed 29, the slow speed, the head of the show', async ({ page }) => {
    await page.goto('?show');
    await expect(page.getByTestId('show-match')).toHaveAttribute('data-seed', '29');
    await expect(page.getByTestId('game')).toBeVisible();
    expect(new URL(page.url()).searchParams.get('speed')).toBe('slow');
    await expect(page.getByTestId('show-intro')).toContainText('Показ · матч ботов · партия 29');
  });

  test('seed 29 at «быстро»: the captions of the key moments appear during the game, the ribbon takes no press', async ({ page }) => {
    await page.goto('?show=29&speed=fast');
    const caption = page.getByTestId('show-caption');
    await expect(caption).toBeVisible({ timeout: 60_000 });
    await expect(caption.getByTestId('show-text')).toHaveText(/^Раунд \d+: /);
    expect(await page.getByTestId('show-captions').evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
    const top = await page.locator('[data-testid^="plank-"], [data-testid^="plate-"]').evaluateAll((els) => Math.min(...els.map((e) => e.getBoundingClientRect().bottom)));
    expect((await caption.boundingBox())!.y).toBeGreaterThanOrEqual(top - 4);
    await page.screenshot({ path: `${SHOTS}/caption-1366.png` });
  });

  test('seed 29 reaches the victory sheet with the moments; every moment had its caption', async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('?show=29&speed=instant');
    await expect(page.getByTestId('end-screen')).toBeVisible({ timeout: 150_000 });
    const moments = page.getByTestId('victory-moments').locator('li');
    expect(await moments.count()).toBeGreaterThan(0);
    await expect(moments.first()).toHaveText(/^Раунд \d+: /);
    await expect(page.getByTestId('victory-team')).toContainText('Командная игра');
    // The seed 29 has 9 key moments (tests/show-match.test.ts checks ≥ 8): all of them went through the ribbon.
    await expect(page.getByTestId('show-captions')).toHaveAttribute('data-count', /^(9|[1-9]\d)$/);
    await expect(page.getByTestId('show-captions')).toBeHidden();
    await page.screenshot({ path: `${SHOTS}/victory-1366.png` });
  });
});

test.describe('430×932', () => {
  test.use({ viewport: { width: 430, height: 932 } });

  test('a phone: the caption fits the screen, under the enemy ships', async ({ page }) => {
    await page.goto('?show=29&speed=fast');
    const caption = page.getByTestId('show-caption');
    await expect(caption).toBeVisible({ timeout: 60_000 });
    const box = (await caption.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(430);
    // under the plates of the enemy ships (the top row of the sea), not over their names
    const enemy = await page.locator('[data-testid^="plank-"], [data-testid^="plate-"]').evaluateAll((els) => Math.min(...els.map((e) => e.getBoundingClientRect().bottom)));
    expect(box.y).toBeGreaterThanOrEqual(enemy - 4);
    await page.screenshot({ path: `${SHOTS}/caption-430.png` });
  });
});
