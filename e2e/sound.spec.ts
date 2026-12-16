// Window «Звук»: the sound never breaks the page. Off by default — nothing is loaded; on (?sound=on) — the sounds
// load after the first touch, the cues of a bot match play, and a missing file changes nothing.
import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 1366, height: 660 } });

async function botMatch(page: Page, query: string) {
  await page.goto(query);
  await page.getByTestId('quick-bots').click();
  await page.getByTestId('pick-company').click();
  await page.getByTestId('prep-start').click();
  await page.getByTestId('placement-done').click();
  await expect(page.getByTestId('game')).toBeVisible();
}

test('off by default: no sound file is asked for, the match plays', async ({ page }) => {
  const sfx: string[] = [];
  const errors: string[] = [];
  page.on('request', (r) => r.url().includes('/sfx/') && sfx.push(r.url()));
  page.on('pageerror', (e) => errors.push(e.message));
  await botMatch(page, '?seed=3&speed=fast');
  await expect(page.locator('.fx-layer .plate')).toBeVisible({ timeout: 60_000 });
  expect(sfx).toEqual([]);
  expect(errors).toEqual([]);
});

test('on: the sounds load after the touch and a Volley of the bots sounds with its clip', async ({ page }) => {
  const errors: string[] = [];
  const bad: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.url().includes('/sfx/') && r.status() !== 200 && bad.push(`${r.status()} ${r.url()}`));
  await botMatch(page, '?seed=3&speed=fast&sound=on&soundLog=1');
  await expect(page.locator('.fx-layer .plate')).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => page.evaluate(() => ((window as unknown as { __soundLog: [string][] }).__soundLog ?? []).map((x) => x[0]).filter((x) => x.startsWith('volley')).length), { timeout: 60_000 }).toBeGreaterThan(0);
  const log = await page.evaluate(() => (window as unknown as { __soundLog: [string, number, number, boolean][] }).__soundLog);
  // with the animations on, no sound is cut short
  expect(log.every((x) => !x[3])).toBe(true);
  expect(bad).toEqual([]);
  expect(errors).toEqual([]);
  // the setting stays: a reload keeps the sound on
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bkb-sound') ?? '{}').on)).toBe(true);
});

test('on, every sound file missing: nothing breaks', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/sfx/**', (r) => r.fulfill({ status: 404, body: '' }));
  await botMatch(page, '?seed=3&speed=fast&sound=on');
  await expect(page.locator('.fx-layer .plate')).toBeVisible({ timeout: 60_000 });
  await page.getByTestId('game').click({ position: { x: 5, y: 5 } }).catch(() => {});
  expect(errors).toEqual([]);
});

test('wave 4, ?look=d1: the direction’s own background and interface sounds load; the common ones they replace do not', async ({ page }) => {
  const sfx: string[] = [];
  const errors: string[] = [];
  page.on('request', (r) => r.url().includes('/sfx/') && sfx.push(r.url().replace(/^.*\/sfx\//, '')));
  page.on('pageerror', (e) => errors.push(e.message));
  await botMatch(page, '?seed=3&speed=fast&sound=on&look=d1');
  // the game sounds load two at a time in the order of the catalog: the direction's own come last
  await expect.poll(() => sfx.includes('d1-creak-1.mp3'), { timeout: 60_000 }).toBe(true);
  expect(sfx).toContain('volley-1.mp3');
  expect(sfx).toContain('d1-amb-1.mp3');
  expect(sfx).toContain('d1-tap-1.mp3');
  expect(sfx).toContain('d1-play-1.mp3');
  // replaced: the common interface sounds and the seas; other directions: never
  expect(sfx.filter((f) => /^(ui-tap|ui-open|ui-close|card-draw|card-play|turn-end|amb-menu|amb-table)-/.test(f))).toEqual([]);
  expect(sfx.filter((f) => /^d[23]-/.test(f))).toEqual([]);
  expect(errors).toEqual([]);
});
