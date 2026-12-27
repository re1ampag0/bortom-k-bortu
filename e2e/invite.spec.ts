// «Фичи онлайн 2», item 4: the invitation to a room. The link is taken from the room screen itself (the text of the
// link, the QR code says the same), not built by the test; the phone opens it: the network screen with the code filled
// in, a name, «Войти» — and it is in the lobby of that room; with a name remembered from before — straight in, without
// a press; a link to a room that is not there — a clear refusal. Frames: e2e-shots/invite/.
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';

const SERVER = 'http://localhost:8090/bortom-k-bortu/';
const SHOTS = 'e2e-shots/invite';

const opened: BrowserContext[] = [];
test.afterEach(async () => {
  await Promise.all(opened.splice(0).map((c) => c.close()));
});

async function tab(browser: Browser, url: string, width: number, height: number, name?: string): Promise<Page> {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 700 });
  opened.push(context);
  if (name) await context.addInitScript((n) => localStorage.setItem('bortom-k-bortu.net.name', n), name);
  const page = await context.newPage();
  await page.goto(url);
  return page;
}

/** Аня creates a room on a laptop; the link and the code as the room screen shows them. */
async function createRoom(browser: Browser) {
  const a = await tab(browser, `${SERVER}?speed=instant`, 1366, 660);
  await a.getByTestId('quick-net').click();
  await a.getByTestId('net-name').fill('Аня');
  await a.getByTestId('net-create').click();
  await expect(a.getByTestId('room')).toBeVisible();
  const code = (await a.getByTestId('room-code').textContent())!.trim();
  // The QR code carries the same link. The link first reads localhost and turns into the Wi-Fi address (/lan) a moment
  // later: read the link and the QR together until they agree, not the link once (it raced 1 run in 6, Вид: экраны).
  let link = '';
  await expect(async () => {
    link = (await a.getByTestId('room-link').textContent())!.trim();
    await expect(a.getByTestId('room-qr')).toHaveAttribute('aria-label', `QR-код: ${link}`, { timeout: 500 });
  }).toPass({ timeout: 10_000 });
  return { a, code, link };
}

/**
 * The link as the phone would open it: its own path and «?room=» — on a laptop at localhost the link names the address
 * of the computer in the Wi-Fi network (/lan), which the test server (127.0.0.1) does not listen on.
 */
function sameRoom(link: string, code: string): string {
  const url = new URL(link);
  expect(url.pathname).toBe('/bortom-k-bortu/');
  expect(url.searchParams.get('room')).toBe(code);
  return `${SERVER}${url.search}`;
}

test('a phone opens the link of the room: the code is filled in, a name, «Войти» — the lobby of that room', async ({ browser }) => {
  const { a, code, link } = await createRoom(browser);
  const b = await tab(browser, sameRoom(link, code), 430, 932);
  // The network screen at once, with the code of the room in the field; only the name is asked.
  await expect(b.getByTestId('net-entry')).toBeVisible();
  await expect(b.getByTestId('net-code')).toHaveValue(code);
  await expect(b.getByTestId('net-join')).toBeDisabled();
  // By a link «Войти» comes before «Создать комнату», the cursor is in the name.
  const joinTop = (await b.getByTestId('net-join').boundingBox())!.y;
  const createTop = (await b.getByTestId('net-create').boundingBox())!.y;
  expect(joinTop).toBeLessThan(createTop);
  await expect(b.getByTestId('net-name')).toBeFocused();
  await b.screenshot({ path: `${SHOTS}/phone-1-link.png` });
  await b.getByTestId('net-name').fill('Боря');
  await b.getByTestId('net-join').click();
  await expect(b.getByTestId('room')).toBeVisible();
  await expect(b.getByTestId('room-code')).toHaveText(code);
  // The QR code on a phone hides behind its button and shows the same link.
  await b.getByRole('button', { name: 'Показать QR-код' }).click();
  await expect(b.getByTestId('room-qr')).toBeVisible();
  await expect(b.getByTestId('room-qr')).toHaveAttribute('aria-label', /\?room=/);
  await b.getByRole('button', { name: 'Показать QR-код' }).click();
  // Both see each other: Боря takes «Индевор», Аня sees him there.
  await b.getByTestId('sit-И').click();
  await expect(a.getByTestId('seat-И')).toContainText('Боря');
  await expect(b.getByTestId('seat-И')).toContainText('Боря (вы)');
  await b.screenshot({ path: `${SHOTS}/phone-2-lobby.png` });
  // The address of the phone keeps the room: a reload brings it back into the same lobby.
  expect(new URL(b.url()).searchParams.get('room')).toBe(code);
  await b.reload();
  await expect(b.getByTestId('room')).toBeVisible();
  await expect(b.getByTestId('seat-И')).toContainText('Боря (вы)');
});

test('a phone with a name remembered from before goes straight into the room, without a press', async ({ browser }) => {
  const { a, code, link } = await createRoom(browser);
  const b = await tab(browser, sameRoom(link, code), 390, 844, 'Вика');
  await expect(b.getByTestId('room')).toBeVisible();
  await expect(b.getByTestId('room-code')).toHaveText(code);
  await a.getByTestId('sit-Ж').click();
  await b.getByTestId('sit-Г').click();
  await expect(a.getByTestId('seat-Г')).toContainText('Вика');
});

test('a link to a room that is not there: a clear refusal, the code can be corrected', async ({ browser }) => {
  const b = await tab(browser, `${SERVER}?room=ZZZZZ`, 430, 932, 'Гоша');
  await expect(b.getByRole('alert')).toContainText('Комнаты с кодом ZZZZZ нет: проверьте код');
  await expect(b.getByTestId('net-entry')).toBeVisible();
  await expect(b.getByTestId('net-code')).toBeEditable();
  await b.screenshot({ path: `${SHOTS}/phone-3-no-room.png` });
});
