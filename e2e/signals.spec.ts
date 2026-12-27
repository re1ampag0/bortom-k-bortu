// «Сигналы за столом» (src/net/signals.ts): in a network game a player says «Бью сюда → „Голландец“» with two taps;
// everyone at the table sees it for a few seconds, as if said aloud (RULES.md 5.1). Shots go to e2e-shots/signals/.
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

const SERVER = 'http://localhost:8090/bortom-k-bortu/';
const SHOTS = 'e2e-shots/signals';

const opened: BrowserContext[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((c) => c.close()));
});

async function tab(browser: Browser, url: string, width: number, height: number): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height } });
  opened.push(context);
  const page = await context.newPage();
  await page.goto(url);
  return page;
}

test('a signal of one player reaches the other at once; a phrase with a target asks for a ship', async ({ browser }) => {
  const a = await tab(browser, `${SERVER}?speed=instant`, 1366, 660);
  await a.getByTestId('quick-net').click();
  await a.getByTestId('net-name').fill('Аня');
  await a.getByTestId('net-create').click();
  await expect(a.getByTestId('room')).toBeVisible();
  const code = (await a.getByTestId('room-code').textContent())!.trim();

  const b = await tab(browser, `${SERVER}?room=${code}&speed=instant`, 390, 844);
  await b.getByTestId('net-name').fill('Боря');
  await b.getByTestId('net-join').click();
  await expect(b.getByTestId('room')).toBeVisible();

  await a.getByTestId('sit-Ж').click();
  await a.getByTestId('sit-М').click();
  await b.getByTestId('sit-И').click();
  await b.getByTestId('sit-Г').click();
  await expect(a.getByTestId('seat-Г')).toContainText('Боря');
  await a.getByTestId('room-start').click();
  await a.getByTestId('placement-done').click();
  await b.getByTestId('placement-done').click();
  await expect(a.getByTestId('game')).toBeVisible();
  await expect(b.getByTestId('game')).toBeVisible();

  // Аня: «Сигнал» → «Бью сюда…» → «Голландец».
  await a.getByTestId('signal-open').click();
  await expect(a.getByTestId('signal-yes')).toBeVisible();
  await a.getByTestId('signal-target').click();
  await expect(a.getByTestId('signal-target-Ж')).toHaveCount(0);
  await a.getByTestId('signal-target-Г').click();
  await expect(a.getByTestId('signal-feed')).toContainText('Бью сюда → «Голландец»');
  await expect(b.getByTestId('signal-feed')).toContainText('Бью сюда → «Голландец»');
  await a.screenshot({ path: `${SHOTS}/laptop-1-signal.png` });
  await b.screenshot({ path: `${SHOTS}/phone-1-signal.png` });

  // Боря answers with a phrase without a target.
  await b.getByTestId('signal-open').click();
  await b.screenshot({ path: `${SHOTS}/phone-2-menu.png` });
  await b.getByTestId('signal-wait').click();
  await expect(a.getByTestId('signal-feed')).toContainText('Подожди, думаю');

  // An open sheet covers the table: «Сигнал» steps aside and comes back when the sheet is closed.
  await b.getByTestId('settings-btn').click();
  await expect(b.locator('.sheet-backdrop')).toBeVisible();
  await expect(b.getByTestId('signal-open')).toBeHidden();
  await b.screenshot({ path: `${SHOTS}/phone-3-sheet.png` });
  await b.locator('.sheet-backdrop').click({ position: { x: 2, y: 2 } });
  await expect(b.getByTestId('signal-open')).toBeVisible();
});
