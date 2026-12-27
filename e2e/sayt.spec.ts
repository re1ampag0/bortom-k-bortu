// The site's proby behind ?proby (docs/ideas/fishki-sayta-27-12.md): «Чую, куда ударит», «Две газеты», «А если бы?»,
// «Журнал одной строкой», «Легенда рядом». Without the key none of them is on the table.
import { expect, test, type Page } from '@playwright/test';

const SAVE = 'bortom-k-bortu.save';
const SIZES = [['pc', 1366, 768], ['phone', 390, 844]] as const;

async function againstBots(page: Page, proby: string, speed: string) {
  // seed 3: the person has the Company, the Pirates of the bots go first
  await page.goto(`./?seed=3&speed=${speed}&proby=${proby}`);
  await page.getByTestId('quick-bots').click();
  await page.getByTestId('prep-start').click();
  await page.getByTestId('placement-done').click();
  await expect(page.getByTestId('game')).toBeVisible();
}

/** A match of the bots to its victory sheet. */
async function botsMatch(page: Page, proby: string) {
  await page.goto(`./?seed=29&speed=instant&proby=${proby}`);
  await page.getByTestId('quick-match').click();
  await expect(page.getByTestId('end-screen')).toBeVisible({ timeout: 60_000 });
}

for (const [name, width, height] of SIZES) {
  test(`«Чую, куда ударит»: a guess, its answer (${name})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await againstBots(page, 'sayt', 'normal');
    await page.getByTestId('instinct-И').click();
    await expect(page.getByTestId('instinct-И')).toHaveAttribute('aria-pressed', 'true');
    const answer = page.getByTestId('instinct-answer');
    const skip = page.locator('[data-testid="skip-reaction"]:visible').first();
    // the answer comes after the window of the Reaction, not instead of it
    await expect(async () => {
      if (await skip.isVisible()) await skip.click({ timeout: 1000 });
      await expect(answer).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 45_000 });
    await expect(answer).toHaveText(/(Чуяли верно|Не угадали):.*Верно [01] из 1/);
    await page.screenshot({ path: `e2e-shots/sayt/instinct-${name}.png` });
  });

  test(`«Две газеты», «А если бы?»: from the replay to a table and a friend's link (${name})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await botsMatch(page, 'sayt');
    await page.getByTestId('gazette-open').click();
    await expect(page.getByTestId('gazette-pirates')).toBeVisible();
    await expect(page.getByTestId('gazette-company')).toHaveCount(1);
    await page.screenshot({ path: `e2e-shots/sayt/gazette-${name}.png` });
    await page.keyboard.press('Escape');
    await page.getByTestId('replay-open').click();
    for (let i = 0; i < 4; i++) await page.getByTestId('replay-next-turn').click();
    await page.getByTestId('replay-fork').click();
    await expect(page.getByTestId('fork-copy')).toHaveAttribute('data-url', /#razvilka=/);
    const url = (await page.getByTestId('fork-copy').getAttribute('data-url'))!;
    await page.screenshot({ path: `e2e-shots/sayt/fork-${name}.png` });
    await page.getByTestId('fork-seat-both').click();
    await page.getByTestId('curtain-ready').click(); // two people at one device: the usual curtain
    await expect(page.getByTestId('game')).toBeVisible();
    await expect(page.getByTestId('end-screen')).toHaveCount(0);

    // a friend opens the link: their own saved game stays as it is till they choose
    await page.goto('about:blank');
    await page.goto('./');
    await page.evaluate((k) => localStorage.setItem(k, 'my game'), SAVE);
    await page.goto('about:blank');
    await page.goto(url);
    await expect(page.getByTestId('fork-open')).toBeVisible();
    await page.getByTestId('fork-seat-pirates').click();
    await expect(page.getByTestId('game')).toBeVisible();
    expect(await page.evaluate((k) => localStorage.getItem(k), SAVE)).toBe('my game');
  });

  test(`«Журнал» and «Легенда рядом» (${name})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await againstBots(page, 'zhurnal,legenda-ryadom', 'fast');
    await page.getByTestId('plank-И').locator('.plank-head').click({ position: { x: 60, y: 12 } });
    await expect(page.getByTestId('legend-now').first()).toBeVisible();
    await page.screenshot({ path: `e2e-shots/sayt/legend-${name}.png` });
  });
}

test('a spoiled link says so and lets one go on', async ({ page }) => {
  await page.goto('./#razvilka=abc');
  await expect(page.getByTestId('fork-error')).toBeVisible();
});

test('without the key nothing new is on the table', async ({ page }) => {
  await botsMatch(page, '');
  await expect(page.getByTestId('gazette-open')).toHaveCount(0);
  await expect(page.getByTestId('victory-instinct')).toHaveCount(0);
  await page.getByTestId('replay-open').click();
  await expect(page.getByTestId('replay-next')).toBeVisible();
  await expect(page.getByTestId('replay-fork')).toHaveCount(0);
});
