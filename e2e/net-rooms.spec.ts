// Whole games by network in 2, 3 and 4 browsers (docs/tasks/2912-2-set.md): from the room to the victory and «Реванш», a
// bot on a free seat; a reload, a loss of the network, a player who is gone, the same player on another device, a button
// pressed twice. An autopilot in each page presses the buttons a person would. Every message of the server is read:
// no enemy card may come. Frames: e2e-shots/net-rooms/.
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

const SERVER = 'http://localhost:8090/bortom-k-bortu/';
const SHOTS = 'e2e-shots/net-rooms';

const opened: BrowserContext[] = [];
/** What went wrong in any page: exceptions, errors in the console, hidden cards in the messages. */
let problems: string[] = [];
test.beforeEach(() => {
  problems = [];
});
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((c) => c.close()));
});

/** A message of the server: nothing of the enemy's hands, Plans and decks. */
function checkFrame(name: string, text: string, seats: { now: string[] }): void {
  const msg = JSON.parse(text);
  if (msg.t === 'room') seats.now = msg.room.you.seats;
  if (msg.t !== 'game') return;
  const v = msg.game.view;
  const side = seats.now.length > 0 ? v.ships[seats.now[0]].side : null;
  const open = (cards: string[]) => cards.some((c) => c !== '?');
  for (const x of Object.values<{ code: string; side: string; hand: string[]; plans: string[]; deck: string[] }>(v.ships)) {
    if (open(x.deck)) problems.push(`${name}: колода ${x.code}`);
    if (x.side !== side && (open(x.hand) || open(x.plans))) problems.push(`${name}: рука или Планы ${x.code}`);
  }
  if (v.seed !== 0 || v.rng !== 0) problems.push(`${name}: номер партии`);
  for (const r of msg.game.recent) if (r.action.type === 'noReaction' && v.ships[r.action.seat].side !== side) problems.push(`${name}: у ${r.action.seat} была Реакция`);
}

async function tab(browser: Browser, name: string, url: string, width = 1366, height = 660): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height } });
  opened.push(context);
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  // A lost connection writes to the console by itself: only the errors of the page count.
  page.on('console', (m) => m.type() === 'error' && !/WebSocket|ERR_|Failed to load resource/.test(m.text()) && problems.push(`${name}: ${m.text().slice(0, 300)}`));
  page.on('websocket', (ws) => {
    const seats = { now: [] as string[] };
    ws.on('framereceived', (f) => checkFrame(name, String(f.payload), seats));
  });
  await page.addInitScript(autopilot);
  await page.goto(url);
  return page;
}

/** Presses what a person would: answers, fires with every ship, ends the turn. On while localStorage.auto is set. */
function autopilot(): void {
  let fired = '';
  let aimed = 0;
  const seen = (e: Element | null): e is HTMLElement => !!e && (e as HTMLElement).offsetParent !== null && e.getAttribute('aria-disabled') !== 'true' && !(e as HTMLButtonElement).disabled;
  const list = (root: ParentNode, q: string) => Array.from(root.querySelectorAll(q)).filter(seen);
  const all = (q: string) => list(document, q);
  const press = (q: string) => {
    const e = all(q)[0];
    e?.click();
    return !!e;
  };
  setInterval(() => {
    if (!localStorage.getItem('auto') || document.querySelector('[data-testid="end-screen"]')) return;
    if (press('[data-testid="missed"] .btn.primary') || press('[data-testid="friend-wait"]')) return;
    if (press('[data-testid="skip-reaction"]')) return;
    if (press('[data-testid="jack-panel"] .btn.primary, [data-testid="jack-panel"] .primary')) return;
    const no = all('[data-testid="tortuga-panel"] button').find((x) => x.textContent === 'Не брать');
    if (no) return no.click();
    const choice = document.querySelector('[data-testid="choice-panel"]');
    if (choice) {
      const done = list(choice, 'button, [role="button"]').find((x) => /Готово|Пустой/.test(x.textContent ?? ''));
      if (done) return done.click();
      const cards = list(choice, '.hcard, .sopt');
      return cards.find((x) => !x.matches('.on, .chosen, [aria-pressed="true"]'))?.click();
    }
    if (press('[data-testid="confirm-yes"]') || press('[data-testid="no-plans"]')) return;
    if (press('[data-testid="fire"]')) return;
    if (!document.title.startsWith('●')) return;
    const turn = document.querySelector('.status')?.textContent ?? '';
    if (document.querySelector('[data-testid="volley-panel"]')) {
      // No target takes the press (the ship has fired meanwhile): back, as a person would.
      if (++aimed > 12 && press('[data-testid="cancel-volley"]')) return void (aimed = 0);
      return all('[data-testid^="plate-"]')[Math.floor(Math.random() * 2)]?.click();
    }
    aimed = 0;
    const gun = all('.plank-buttons button[data-testid^="volley-"]').find((x) => !fired.includes(`${turn}${x.dataset.testid};`));
    if (gun && all('[data-testid="end-turn"]').length > 0) {
      fired += `${turn}${gun.dataset.testid};`;
      return gun.click();
    }
    press('[data-testid="end-turn"]');
  }, 120);
}

const auto = (on: boolean, ...pages: Page[]) => Promise.all(pages.map((p) => p.evaluate((v) => (v ? localStorage.setItem('auto', '1') : localStorage.removeItem('auto')), on)));

async function create(browser: Browser, name: string, query = ''): Promise<{ page: Page; code: string }> {
  const page = await tab(browser, name, `${SERVER}?speed=instant${query}`);
  await page.getByTestId('quick-net').click();
  await page.getByTestId('net-name').fill(name);
  await page.getByTestId('net-create').click();
  const code = (await page.getByTestId('room-code').textContent())!.trim();
  return { page, code };
}

async function join(browser: Browser, code: string, name: string, width = 430, height = 932): Promise<Page> {
  const page = await tab(browser, name, `${SERVER}?room=${code}&speed=instant`, width, height);
  await page.getByTestId('net-name').fill(name);
  await page.getByTestId('net-join').click();
  return page;
}

async function start(host: Page, placers: Page[], all: Page[]): Promise<void> {
  await host.getByTestId('room-start').click();
  for (const p of placers) await p.getByTestId('placement-done').click();
  for (const p of all) await expect(p.getByTestId('game')).toBeVisible();
}

async function toVictory(pages: Page[]): Promise<void> {
  await auto(true, ...pages);
  try {
    for (const p of pages) await expect(p.getByTestId('end-screen')).toBeVisible({ timeout: Number(process.env.GAME_MS ?? 240_000) });
  } catch (e) {
    // Where the table stands: one frame of each page.
    for (const [i, p] of pages.entries()) await p.screenshot({ path: `${SHOTS}/stuck-${i}.png` });
    throw e;
  }
  await auto(false, ...pages);
  const ribbons = await Promise.all(pages.map((p) => p.getByTestId('victory-ribbon').textContent()));
  expect(new Set(ribbons).size).toBe(1);
}

test('two browsers: from the room to the victory, «Реванш» with both votes, the second game to the victory', async ({ browser }) => {
  test.setTimeout(600_000);
  const { page: a, code } = await create(browser, 'Аня');
  const b = await join(browser, code, 'Боря');
  await a.getByRole('button', { name: 'Быстрый бой', exact: true }).click();
  for (const s of ['Ж', 'М']) await a.getByTestId(`sit-${s}`).click();
  for (const s of ['И', 'Г']) await b.getByTestId(`sit-${s}`).click();
  await start(a, [a, b], [a, b]);
  await toVictory([a, b]);
  await b.screenshot({ path: `${SHOTS}/2-victory-phone.png` });
  await a.getByTestId('rematch').click();
  await expect(b.getByTestId('rematch')).toContainText('согласны 1 из 2');
  await b.getByTestId('rematch').click();
  for (const p of [a, b]) await p.getByTestId('placement-done').click();
  for (const p of [a, b]) await expect(p.getByTestId('game')).toBeVisible();
  await toVictory([a, b]);
  expect(problems).toEqual([]);
});

test('three browsers and a bot, every proba: a player is gone for good, a bot sails on; the same player comes back from another device', async ({ browser }) => {
  test.setTimeout(600_000);
  const { page: a, code } = await create(browser, 'Аня', '&proby=legendy,eskadra,zavtra,bezbiletnik,kapitany,soyuznik,sayt,zhurnal,legenda-ryadom,balans');
  const b = await join(browser, code, 'Боря');
  const c = await join(browser, code, 'Вера', 1366, 660);
  await a.getByTestId('sit-Ж').click();
  await b.getByTestId('sit-И').click();
  await c.getByTestId('sit-Г').click();
  await expect(a.getByTestId('seat-Г')).toContainText('Вера');
  await start(a, [a, b], [a, b, c]);
  await auto(true, a, b, c);
  await expect(a.locator('.status')).toContainText('Раунд 2', { timeout: 120_000 });
  // Боря's phone dies. After the grace the creator is told; a bot takes the seat, the game goes on.
  await b.context().close();
  await auto(false, a);
  await expect(a.getByTestId('friend-left')).toContainText('Боря вне игры', { timeout: 20_000 });
  await a.screenshot({ path: `${SHOTS}/3-gone.png` });
  await a.getByTestId('replace-И').click();
  // Боря opens the link on another device: his ally Вера lets him in, he sails again.
  const b2 = await join(browser, code, 'Боря');
  await expect(b2.getByTestId('game')).toBeVisible();
  await b2.screenshot({ path: `${SHOTS}/3-claim-phone.png` });
  await b2.getByTestId('claim-И').click();
  await expect(a.getByTestId('claim-ask')).toHaveCount(0);
  await expect(c.getByTestId('claim-ask')).toContainText('Боря');
  await c.screenshot({ path: `${SHOTS}/3-claim-ally.png` });
  await c.getByTestId('claim-yes').click();
  await expect(b2.getByTestId('game')).toHaveAttribute('data-bottom', 'КОМПАНИЯ');
  await expect(b2.getByTestId('claim-И')).toHaveCount(0);
  await toVictory([a, b2, c]);
  expect(problems).toEqual([]);
});

test('four browsers: a reload, 5 seconds and longer without the network, a second click, the way out — the game reaches the victory', async ({ browser }) => {
  test.setTimeout(600_000);
  const { page: a, code } = await create(browser, 'Аня');
  const b = await join(browser, code, 'Боря');
  const c = await join(browser, code, 'Вера', 1366, 660);
  const d = await join(browser, code, 'Гоша', 390, 844);
  const all = [a, b, c, d];
  for (const [i, s] of ['Ж', 'М', 'И', 'Г'].entries()) await all[i].getByTestId(`sit-${s}`).click();
  await expect(a.getByTestId('seat-Г')).toContainText('Гоша');
  await start(a, [a, c], all);

  // «Огонь!» twice in one moment: one Volley, no refusal on the screen.
  await a.locator('[data-testid="volley-Ж"]:visible').click();
  await a.getByTestId('plate-И').click();
  await a.getByTestId('fire').evaluate((e: HTMLElement) => (e.click(), e.click()));
  await auto(true, c, d);
  await expect(a).toHaveTitle(/● Ваш ход/, { timeout: 30_000 });

  await auto(true, a, b);
  await d.context().setOffline(true);
  await d.waitForTimeout(5_000);
  await d.context().setOffline(false);
  await b.reload();
  await expect(b.getByTestId('game')).toHaveAttribute('data-bottom', 'ПИРАТЫ');
  await c.context().setOffline(true);
  await expect(c.getByTestId('net-offline')).toBeVisible({ timeout: 30_000 });
  await c.waitForTimeout(Number(process.env.OFFLINE_MS ?? 15_000));
  await c.context().setOffline(false);
  await expect(c.getByTestId('net-offline')).toBeHidden({ timeout: 20_000 });
  await toVictory(all);

  // «Выйти»: the player really leaves and is not brought back by the code in the address.
  await d.getByTestId('end-screen').getByRole('button', { name: 'Выйти из комнаты' }).click();
  await expect(d.getByTestId('net-entry')).toBeVisible();
  await d.waitForTimeout(1500);
  await expect(d.getByTestId('net-entry')).toBeVisible();
  expect(problems).toEqual([]);
});
