// A network game of four people (online-fixes): «Первая партия», a person at each ship. The Company sees the Powder of
// its turn under the banner «Ваш ход»; a reload of a player opens no blocking window at the others; «Спустить флаг» in
// one's own turn is a vote the ally sees and answers. Screenshots go to e2e-shots/online/ (replaced on every run).
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

const SERVER = 'http://localhost:8090/bortom-k-bortu/';
const SHOTS = 'e2e-shots/online';

// The tabs of a test are closed after it: a tab left open goes on drawing the game (with its animations) through the
// next tests of the worker and slows them down (online-fixes: e2e/ship-window.spec.ts 20 s → 50–60 s, over its limit).
const opened: BrowserContext[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((c) => c.close()));
});

async function tab(browser: Browser, url: string, width = 1366, height = 660): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height } });
  opened.push(context);
  const page = await context.newPage();
  await page.goto(url);
  return page;
}

async function join(browser: Browser, code: string, name: string, query: string, width?: number, height?: number): Promise<Page> {
  const p = await tab(browser, `${SERVER}?room=${code}&${query}`, width, height);
  await p.getByTestId('net-name').fill(name);
  await p.getByTestId('net-join').click();
  await expect(p.getByTestId('room')).toBeVisible();
  return p;
}

/** «Ход окончен», with «Закончить ход?» (no Volley given) and «Без Планов» when they come. */
async function endTurn(page: Page) {
  await page.locator('[data-testid="end-turn"]:visible').click();
  for (const id of ['confirm-yes', 'no-plans']) {
    const x = page.locator(`[data-testid="${id}"]:visible`);
    if (await x.isVisible({ timeout: 1500 }).catch(() => false)) await x.click();
  }
}

test('four people: the Powder of the turn in words, a reload opens no window, a vote to give up in one\'s own turn', async ({ browser }) => {
  const a = await tab(browser, `${SERVER}?speed=instant`);
  await a.getByTestId('quick-net').click();
  await a.getByTestId('net-name').fill('Аня');
  await a.getByTestId('net-create').click();
  await expect(a.getByTestId('room')).toBeVisible();
  const code = (await a.getByTestId('room-code').textContent())!.trim();
  const b = await join(browser, code, 'Боря', 'speed=instant', 430, 740);
  // Вера plays at the normal speed: the clip «turn» of the animation layer draws her banner
  const c = await join(browser, code, 'Вера', '');
  const d = await join(browser, code, 'Гоша', 'speed=instant', 390, 844);
  await a.getByRole('button', { name: 'Первая', exact: true }).click();
  await a.getByText('Ещё', { exact: true }).click();
  await a.getByTestId('room-seed').fill('2');
  await a.getByTestId('sit-Ж').click();
  await b.getByTestId('sit-М').click();
  await c.getByTestId('sit-И').click();
  await d.getByTestId('sit-Г').click();
  await expect(a.getByTestId('seat-Г')).toContainText('Гоша');
  await expect(a.getByTestId('room-seed')).toHaveValue('2');
  await a.getByTestId('room-start').click();
  await a.getByTestId('placement-done').click();
  await c.getByTestId('placement-done').click();
  for (const p of [a, b, c, d]) await expect(p.getByTestId('game')).toBeVisible();

  // «Перестроение» says what it does
  await expect(a.locator('.btn.cmd.regroup:visible')).toHaveAttribute('data-tip', /местами/);

  // Гоша (390 px) waits: the oak board by «Напомнить» says «Ходят Пираты» whole, not «ХОДЯТ ПИ…»
  await expect(d.locator('.bottom-bar .end-turn')).toContainText('Ходят Пираты');
  expect(await d.locator('.bottom-bar .end-turn .oak-pan b').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);

  // The Pirates end the turn; at the start of the Company's turn Вера reads how much Powder came into her Hold
  await expect(a).toHaveTitle(/● Ваш ход/);
  // Аня's «Закрома «Жемчужины»» (1366×660): the row of cards has the width of three cards, not one and a cut
  await a.locator('[data-testid="end-turn"]:visible').click();
  const sure = a.locator('[data-testid="confirm-yes"]:visible');
  if (await sure.isVisible({ timeout: 1500 }).catch(() => false)) await sure.click();
  await expect(a.getByTestId('plans-panel')).toBeVisible();
  expect(await a.locator('[data-testid="plans-panel"] .choice-cards').evaluate((el) => el.clientWidth)).toBeGreaterThan(300);
  await a.screenshot({ path: `${SHOTS}/laptop-0-plans.png` });
  await a.getByTestId('no-plans').click();
  // Боря sails «Месть»: «Ход окончен» asks him about his Volley, never about the Plans of Аня's «Жемчужина»
  await b.locator('[data-testid="end-turn"]:visible').click();
  const yes = b.locator('[data-testid="confirm-yes"]:visible');
  if (await yes.isVisible({ timeout: 1500 }).catch(() => false)) await yes.click();
  await expect(b.getByTestId('plans-panel')).toHaveCount(0);
  await expect(c.locator('.fx-layer .tag.turn-powder')).toHaveText('+3 Пороха в ваш Трюм', { timeout: 30_000 });
  await c.screenshot({ path: `${SHOTS}/laptop-1-company-powder.png` });
  await expect(c.locator('.status')).toContainText('выберите карту или действие', { timeout: 30_000 });

  // Вера reloads the page: she is back at her seat; Аня (the creator of the room) gets no window «… вне игры»
  await c.reload();
  await expect(c.getByTestId('game')).toBeVisible();
  await expect(c.getByTestId('game')).toHaveAttribute('data-bottom', 'КОМПАНИЯ');
  await expect(c).toHaveTitle(/● Ваш ход/);
  await a.waitForTimeout(2000);
  await expect(a.getByTestId('friend-left')).toHaveCount(0);

  // Аня created the room from the main page: a reload brings her back to the table too, not to the main menu
  await a.reload();
  await expect(a.getByTestId('game')).toBeVisible();
  await expect(a.getByTestId('game')).toHaveAttribute('data-bottom', 'ПИРАТЫ');

  // Вера gives up in her own turn: she sees her vote, Гоша is asked and agrees — the Pirates win
  await c.locator('[data-testid="settings-btn"]:visible').click();
  await c.getByTestId('concede').click();
  await c.getByRole('button', { name: 'Спустить флаг', exact: true }).click();
  await expect(c.getByTestId('concede-wait')).toBeVisible();
  await expect(d.getByTestId('concede-ask')).toBeVisible();
  await c.screenshot({ path: `${SHOTS}/laptop-2-concede-wait.png` });
  await d.screenshot({ path: `${SHOTS}/phone-3-concede-ask.png` });
  await d.getByTestId('concede-ask').getByRole('button', { name: 'Сдаться', exact: true }).click();
  for (const p of [a, b, c, d]) {
    await expect(p.getByTestId('end-screen')).toBeVisible({ timeout: 15_000 });
    await expect(p.getByTestId('victory-ribbon')).toHaveText('Победа Пиратов');
  }
});

test('a person and three bots: after «Жемчужина» sank, the badge of her captain is on the ally «Месть»', async ({ browser }) => {
  test.setTimeout(300_000);
  const a = await tab(browser, `${SERVER}?speed=instant`);
  await a.getByTestId('quick-net').click();
  await a.getByTestId('net-name').fill('Аня');
  await a.getByTestId('net-create').click();
  await expect(a.getByTestId('room')).toBeVisible();
  await a.getByText('Ещё', { exact: true }).click();
  await a.getByTestId('room-seed').fill('3');
  await a.getByTestId('sit-Ж').click();
  await expect(a.getByTestId('room-seed')).toHaveValue('3');
  await a.getByTestId('room-start').click();
  await a.getByTestId('placement-done').click();
  await expect(a.getByTestId('game')).toBeVisible();
  await expect(a.getByTestId('captain-Ж')).toContainText('Капитан «Жемчужины» на борту');
  // Аня only ends her turns and skips Reactions: the bots of the Company sink «Жемчужина»
  const deadline = Date.now() + 240_000;
  for (;;) {
    expect(Date.now(), '«Жемчужина» did not sink').toBeLessThan(deadline);
    const drown = a.getByRole('button', { name: 'Нет: утонуть' });
    if (await drown.isVisible().catch(() => false)) await drown.click().catch(() => {});
    if (await a.locator('[data-testid="plank-Ж"][data-sunk], [data-fx-ship="Ж"].sunk').count()) break;
    const skip = a.locator('[data-testid="skip-reaction"]:visible');
    if (await skip.isVisible().catch(() => false)) await skip.click().catch(() => {});
    const end = a.locator('[data-testid="end-turn"]:visible:not([aria-disabled="true"])');
    if (await end.isVisible().catch(() => false)) {
      await end.click().catch(() => {});
      for (const id of ['confirm-yes', 'no-plans']) {
        const x = a.locator(`[data-testid="${id}"]:visible`);
        if (await x.isVisible({ timeout: 500 }).catch(() => false)) await x.click().catch(() => {});
      }
    }
    await a.waitForTimeout(200);
  }
  await expect(a.getByTestId('captain-М')).toContainText('Капитан «Жемчужины» на борту');
  await expect(a.getByTestId('captain-Ж')).toHaveCount(0);
  await a.screenshot({ path: `${SHOTS}/laptop-4-captain-on-ally.png` });
});
