// ⚙ «Настройки» of the site: every switch does what its line promises (the task «Фишки сайта», 27.12). The table is the
// laid-out one of ?vitrina: a real position at once. Elsewhere: «Разбор урона» — settings-damage.spec.ts, «Быстрый конец
// хода» — clarity.spec.ts, «Что даст Реакция» — comfort.spec.ts, «Только главное» — only-main.spec.ts, the sounds
// themselves — sound.spec.ts, «Пройти обучение заново» — tutorial.spec.ts.
import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 1366, height: 768 } });

const table = (page: Page, query = 'speed=fast') => page.goto(`?vitrina&${query}`);
async function settings(page: Page, change: () => Promise<unknown>) {
  await page.getByTestId('settings-btn').click();
  await change();
  await page.getByTestId('settings').getByRole('button', { name: 'Закрыть' }).click();
  await expect(page.getByTestId('settings')).toHaveCount(0);
}
const press = (page: Page, group: string, name: string) => page.getByRole('group', { name: group }).getByRole('button', { name, exact: true }).click();
/** «Не забыли?» → «Закончить ход», the Plans of the Pearl → «Без Планов». */
const steps = (page: Page) => [page.locator('.play-sheet').getByRole('button', { name: 'Закончить ход' }), page.getByTestId('no-plans')];
/** «Ход окончен» to the end, through «Не забыли?», the Plans and the hand-over. */
async function endTurn(page: Page) {
  const who = await page.locator('.turn-plate .sr-only').textContent();
  await page.locator('[data-testid="end-turn"]:visible').click();
  await expect(async () => {
    for (const b of steps(page)) {
      if (await b.count()) await b.first().click({ timeout: 1000 });
    }
    expect(await page.locator('.turn-plate .sr-only').textContent({ timeout: 1000 })).not.toBe(who);
  }).toPass({ timeout: 40_000 });
}

test('nothing in the sheet waits for «скоро» and the rejected look is gone', async ({ page }) => {
  for (const look of ['', '?look=v3']) {
    await page.goto(look || './');
    await page.getByTestId('start-settings').click();
    await expect(page.getByTestId('settings')).not.toContainText('скоро');
    await expect(page.getByTestId('look-v3')).toHaveCount(0);
  }
  // a device that kept the rejected look from the time of the switch opens the ordinary one
  await page.evaluate(() => localStorage.setItem('bortom-k-bortu.settings', JSON.stringify({ lookV3: true })));
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('data-look', 'classic');
});

test('«Подсказки»: the steps of the turn and «Не забыли?»', async ({ page }) => {
  await table(page);
  await expect(page.getByTestId('turn-steps')).toBeVisible();
  await settings(page, () => page.getByTestId('set-hints').uncheck());
  await expect(page.getByTestId('turn-steps')).toHaveCount(0);
  await settings(page, () => page.getByTestId('set-hints').check());
  await expect(page.getByTestId('turn-steps')).toBeVisible();
});

test('«Вид стола»: the Guns, the background, the frame, the place of a played card', async ({ page }) => {
  await table(page);
  const game = page.getByTestId('game');
  await expect(game).toHaveClass(/view-guns-icons.*view-hand-deck/);
  await expect(game).toHaveClass(/frame-bulwark/);
  await settings(page, async () => {
    for (const id of ['view-guns-ports', 'view-hand-table', 'view-frame-brass', 'view-play-scroll']) await page.getByTestId(id).click();
  });
  await expect(game).toHaveClass(/view-guns-ports.*view-hand-table/);
  await expect(game).not.toHaveClass(/frame-bulwark/);
  await expect(game).toHaveAttribute('data-play-layout', 'scroll');
  // kept for the next game
  await page.reload();
  await expect(game).toHaveClass(/view-guns-ports.*view-hand-table/);
  await expect(game).toHaveAttribute('data-play-layout', 'scroll');
});

test('«Спецэффекты»: «Простые» take the smoke and the sparks off', async ({ page }) => {
  await table(page);
  await expect(page.getByTestId('game')).not.toHaveClass(/fx-simple/);
  await settings(page, () => press(page, 'Спецэффекты', 'Простые'));
  await expect(page.getByTestId('game')).toHaveClass(/fx-simple/);
});

test('«Скорость показа ходов»: the sea card stays on the table by the speed, «Мгновенно» goes without it', async ({ page }) => {
  const ms: Record<string, number> = {};
  for (const name of ['Медленно', 'Быстро', 'Мгновенно']) {
    await page.goto('./');
    await page.getByTestId('start-settings').click();
    await press(page, 'Скорость показа ходов', name);
    await table(page, '');
    const card = page.locator('.fx-layer .seacard');
    if (name === 'Мгновенно') {
      await expect(page.getByTestId('turn-steps')).toBeVisible();
      await page.waitForTimeout(1500);
      expect(await card.count()).toBe(0);
      break;
    }
    await expect(card).toBeVisible();
    const from = Date.now();
    await expect(card).toHaveCount(0);
    ms[name] = Date.now() - from;
  }
  expect(ms['Быстро']).toBeLessThan(ms['Медленно'] * 0.7);
});

test('«Открытые руки» off: the other team takes the device behind a curtain', async ({ page }) => {
  await table(page, 'speed=instant');
  await expect(page.getByTestId('turn-steps')).toBeVisible();
  await expect(page.getByTestId('curtain-ready')).toHaveCount(0);
  await page.getByTestId('settings-btn').click();
  await page.getByTestId('set-open-hands').click();
  await expect(page.getByTestId('curtain-ready')).toBeVisible();
});

test('«Сгорит Порох»: said before the end of the turn, and not when off', async ({ page }) => {
  await table(page, 'speed=instant');
  await endTurn(page);
  await endTurn(page);
  const confirm = steps(page)[0];
  await page.locator('[data-testid="end-turn"]:visible').click();
  await expect(confirm).toBeVisible();
  await expect(page.locator('.play-sheet')).toContainText(/сгор/i);
  await page.getByRole('button', { name: 'Вернуться' }).click();
  await settings(page, () => page.getByTestId('comfort-burn').uncheck());
  await page.locator('[data-testid="end-turn"]:visible').click();
  await expect(confirm).toBeVisible();
  await expect(page.locator('.play-sheet')).not.toContainText(/сгор/i);
});

test('«Запомнить расстановку»: the last placement of the team comes first, and not when off', async ({ page }) => {
  const board = page.getByTestId('placement');
  const open = async () => {
    await page.goto('?seed=4');
    await page.getByTestId('quick-bots').click();
    await page.getByTestId('pick-pirates').click();
    await page.getByTestId('prep-start').click();
    await expect(board).toBeVisible();
    return board.locator('.menu-own-ships h2').allTextContents();
  };
  const first = await open();
  await board.getByRole('button', { name: 'Переставить корабли' }).last().click();
  await page.getByTestId('placement-done').click();
  await expect(page.getByTestId('game')).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bortom-k-bortu.placement') ?? '{}'))).toEqual({ ПИРАТЫ: ['М', 'Ж'] });
  const again = await open();
  await page.goto('./');
  await page.getByTestId('start-settings').click();
  await page.getByTestId('comfort-rememberPlacement').uncheck();
  const off = await open();
  expect(again).toEqual([...first].reverse());
  expect(off).toEqual(first);
});

test('«Касание стола пропускает показ»: a finger skips the show only when on', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const cut = () => page.evaluate(() => (localStorage.getItem('bortom-fx-trace') ?? '').includes('показ прерван'));
  for (const on of [false, true]) {
    await page.goto('./');
    await page.evaluate((tapSkip) => {
      localStorage.removeItem('bortom-fx-trace');
      localStorage.setItem('bortom-k-bortu.settings', JSON.stringify({ tapSkip }));
    }, on);
    await page.goto('?show=29');
    await expect(page.getByTestId('game')).toBeVisible();
    await page.waitForTimeout(6000);
    // beside the sea card: a finger on the card itself puts it away with any setting
    await page.touchscreen.tap(195, 500);
    await page.waitForTimeout(1500);
    expect(await cut(), `tapSkip ${on}`).toBe(on);
  }
  await context.close();
});

test('«Звуки игры» and «ваш ход»: the volumes come with the sound, both are kept', async ({ page }) => {
  const sfx: string[] = [];
  page.on('request', (r) => r.url().includes('/sfx/') && sfx.push(r.url()));
  await table(page);
  await expect(page.getByTestId('turn-steps')).toBeVisible({ timeout: 40_000 });
  expect(sfx).toEqual([]);
  await page.getByTestId('settings-btn').click();
  await expect(page.getByTestId('set-vol-music')).toHaveCount(0);
  await page.getByTestId('set-sound-on').check();
  await page.getByTestId('set-vol-music').fill('15');
  await page.getByTestId('set-night').check();
  await page.getByTestId('sound').check();
  await page.screenshot({ path: 'e2e-shots/settings/sound-1366.png' });
  await expect.poll(() => sfx.length).toBeGreaterThan(0);
  await page.reload();
  await page.getByTestId('settings-btn').click();
  await expect(page.getByTestId('set-vol-music')).toHaveValue('15');
  await expect(page.getByTestId('sound')).toBeChecked();
});
