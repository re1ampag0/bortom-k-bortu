// Wave 2 of the animations: the sea map, «Последний бой», the team Legend (docs/mockups/anim/level1/scenes-wave2.js,
// made by build-wave2.ts from real bot games) played on the table of the game through ?fxScene, and «Живое море в меню»
// (?fxScene=menu-sea). Each scene: plays to its end without errors, never takes a press, shows no service word of the
// engine in the middle of the table (the old fallback clip), ends on the real result; frames go to e2e-shots/wave2.
import { mkdirSync, readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, test } from '@playwright/test';
import { loadGameData } from '../src/engine/data';
import type { GameEvent } from '../src/engine/state';
import { applyVisible, displayRules, type Display } from '../src/ui/game/fx/display';
import { clickMisses, open, playing, TRACKS, waitDone } from './fx-scene';

const SHOTS = 'e2e-shots/wave2';
const data = loadGameData(JSON.parse(readFileSync('data/game-data.json', 'utf8')));
const win: { SCENES?: { id: string; start: Display; actions: { ev: GameEvent[] }[] }[] } = {};
runInNewContext(readFileSync('docs/mockups/anim/level1/scenes-wave2.js', 'utf8'), { window: win });

/** The real result of a scene: its start and every event of it (finalState of page.js). */
function finalOf(id: string): Display {
  const sc = win.SCENES!.find((s) => s.id === id)!;
  const d = structuredClone(sc.start);
  for (const a of sc.actions) for (const e of a.ev) applyVisible(d, e, displayRules(data));
  return d;
}

const SCENES = ['sm-move', 'sm-reef', 'sm-shoal', 'sm-current', 'sm-fog', 'sm-flag', 'sm-fort', 'sm-loot', 'stand-burn', 'l3-board', 'l3-depth'];
const SIZES = [{ width: 1366, height: 660 }, { width: 430, height: 932 }];

test.describe('wave 2 through ?fxScene', () => {
  test.beforeAll(() => mkdirSync(SHOTS, { recursive: true }));

  for (const id of SCENES) {
    for (const s of SIZES) {
      test(`${id} ${s.width}×${s.height}: plays to the end, never takes a press, no service word, the result`, async ({ browser }) => {
        test.skip(s.width < 700 && !['sm-move', 'sm-fort', 'sm-flag', 'stand-burn', 'l3-board'].includes(id), 'the phone: one scene of each kind');
        const page = await browser.newPage({ viewport: s });
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
        await open(page, id);
        await playing(page);
        // the layer never takes a press: the planks and the cards of the hand get it while the clip plays
        await page.waitForTimeout(900);
        const misses = await clickMisses(page);
        expect(misses.layer, 'the clip is on screen').toBeGreaterThan(0);
        // on a phone the hand scrolls sideways: a card whose middle is past the edge of the screen has nothing there
        const offScreen = await page.evaluate(() => Array.from(document.querySelectorAll('[data-fx-hand] [data-fx-card]')).filter((el) => { const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; return x < 0 || x > innerWidth || y < 0 || y > innerHeight; }).map((el) => `card ${el.getAttribute('data-fx-card')}: nothing`));
        expect(misses.out.filter((m) => !offScreen.includes(m))).toEqual([]);
        await page.screenshot({ path: `${SHOTS}/${id}-${s.width}x${s.height}.png` });
        // no word of the engine (seaMoved, burning, legend3fx…) as a label: the labels are Russian
        const latin = await page.evaluate(() => Array.from(document.querySelectorAll('.fx-layer .tag, .fx-layer .banner')).map((e) => e.textContent ?? '').filter((t) => /[A-Za-z]{4,}/.test(t)));
        expect(latin).toEqual([]);
        await waitDone(page, id, 60_000);
        // the planks end on the real result of the scene; the layer is empty
        const want = finalOf(id);
        const shown = await page.evaluate(() => Array.from(document.querySelectorAll('[data-fx-ship]')).map((p) => ({ code: p.getAttribute('data-fx-ship')!, values: Object.fromEntries(Array.from(p.querySelectorAll('[data-fx-track]')).map((t) => [t.getAttribute('data-fx-track'), t.querySelector('[data-fx-value]')!.textContent!.split('/')[0]])) })));
        expect(shown.length).toBe(4);
        for (const { code, values } of shown) for (const t of TRACKS) expect(`${code} ${t} ${values[t]}`).toBe(`${code} ${t} ${want.ships[code].tracks[t]}`);
        expect(await page.locator('.fx-layer > *').count()).toBe(0);
        expect(errors).toEqual([]);
        await page.close();
      });
    }
  }

  // wave 3: in the set 09.12 and on the field the regroup is «Манёвр» (engine's manoeuvreName), elsewhere «Перестроение»
  for (const [extra, word] of [['&manoeuvre=1', 'Манёвр'], ['', 'Перестроение']] as const) {
    test(`regroup${extra}: the banner says «${word}»`, async ({ browser }) => {
      const page = await browser.newPage({ viewport: { width: 430, height: 932 } });
      await open(page, 'regroup', 'normal', extra);
      await playing(page);
      await expect(page.locator('.fx-layer .banner')).toHaveText(word);
      if (word === 'Манёвр') await page.screenshot({ path: `${SHOTS}/manoeuvre-430x932.png` });
      await waitDone(page, 'regroup', 30_000);
      await page.close();
    });
  }

  // wave 3: the signals to the ally — outside the queue of clips, their own layer (.fx-signals)
  test('signals: a flag at the speaker, a mark on the target, never takes a press, cues for the sound, still with «Меньше движения»', async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 430, height: 932 } });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await open(page, 'signals', 'normal', '&cueLog=1');
    await expect(page.locator('.fx-signals .sigflag').first()).toBeVisible();
    await page.waitForTimeout(1400);
    expect(await page.locator('.fx-signals .sigmark').count()).toBeGreaterThan(0);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('.fx-signals')!).pointerEvents)).toBe('none');
    // a press on a plank under the flag reaches the plank
    const hit = await page.evaluate(() => { const f = document.querySelector('.fx-signals .sigflag')!.getBoundingClientRect(); const el = document.elementFromPoint(f.left + f.width / 2, f.top + f.height / 2); return !!el && !el.closest('.fx-signals'); });
    expect(hit).toBe(true);
    await page.screenshot({ path: `${SHOTS}/signals-430x932.png` });
    await waitDone(page, 'signals', 30_000);
    expect(await page.locator('.fx-signals > *').count()).toBe(0);
    const cues = await page.evaluate(() => (window as unknown as { __fxCues: [string, number][] }).__fxCues.map(([n]) => n));
    expect(cues).toEqual(['signal:target', 'signal:yes', 'signal:save', 'signal:powder']);
    expect(errors).toEqual([]);
    // «Меньше движения»: nothing is drawn, the scene still ends
    const still = await browser.newPage({ viewport: { width: 430, height: 932 } });
    await still.addInitScript(() => document.addEventListener('DOMContentLoaded', () => document.documentElement.setAttribute('data-v3-motion', 'less')));
    await open(still, 'signals');
    await still.waitForTimeout(1500);
    expect(await still.locator('.fx-signals .sigflag').count(), 'no flag mid-scene with «Меньше движения»').toBe(0);
    await waitDone(still, 'signals', 30_000);
    expect(await still.locator('.fx-signals > *').count()).toBe(0);
    await page.close();
    await still.close();
  });

  // wave 3, reserve: the transitions between the screens (fx/screens/ScreenTurn.tsx)
  for (const kind of ['page', 'scroll'] as const) {
    test(`screen turn «${kind}»: plays over the new screen, never takes a press, gone after; none with «Меньше движения»`, async ({ browser }) => {
      const page = await browser.newPage({ viewport: { width: 430, height: 932 } });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`?fxScene=screen-turn&kind=${kind}&look=v3`);
      await expect(page.getByTestId('screen-turn')).toBeVisible();
      expect(await page.evaluate(() => getComputedStyle(document.querySelector('.sturn')!).pointerEvents)).toBe('none');
      await page.screenshot({ path: `${SHOTS}/screen-turn-${kind}-430x932.png` });
      await page.waitForFunction(() => document.body.dataset.fxDone === '1', null, { timeout: 10_000 });
      await expect(page.getByTestId('screen-turn')).toHaveCount(0);
      expect(errors).toEqual([]);
      const still = await browser.newPage({ viewport: { width: 430, height: 932 } });
      await still.addInitScript(() => document.addEventListener('DOMContentLoaded', () => document.documentElement.setAttribute('data-v3-motion', 'less')));
      await still.goto(`?fxScene=screen-turn&kind=${kind}`);
      await still.waitForFunction(() => document.body.dataset.fxStart === '1');
      await still.waitForTimeout(150);
      await expect(still.getByTestId('screen-turn')).toHaveCount(0);
      await page.close();
      await still.close();
    });
  }

  test('the live sea of the menu: it moves, never takes a press, stands still with «Меньше движения»', async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width: 430, height: 932 } });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('?fxScene=menu-sea&look=v3');
    await expect(page.locator('[data-fx-scene="menu-sea"] .lsea')).toBeVisible();
    const running = () => page.evaluate(() => document.querySelector('.lsea')!.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length);
    expect(await running()).toBeGreaterThan(5);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('.lsea')!).pointerEvents)).toBe('none');
    await page.screenshot({ path: `${SHOTS}/menu-sea-430x932.png` });
    // ⚙ «Меньше движения» puts data-v3-motion="less" on <html> (look.ts): nothing moves
    await page.evaluate(() => document.documentElement.setAttribute('data-v3-motion', 'less'));
    await expect.poll(running).toBe(0);
    expect(errors).toEqual([]);
    await page.close();
  });
});

// Wave 3 (inbox, round 3): the sea card stands over the middle of the table for ~3 s; a newcomer on a phone had nothing
// to close it with. A finger on the card closes it (the show ends) even with «Пропуск анимации касанием» off; a finger
// beside it does not, as before.
test.describe('the sea card closes with a tap on it (phone 430×932)', () => {
  test.use({ viewport: { width: 430, height: 932 }, hasTouch: true, isMobile: true });
  const CARD_UP = () => { const c = document.querySelector('.fx-layer > .seacard'); return !!c && Number(getComputedStyle(c).opacity) > 0.98; };

  test('a tap beside the card does not end the show; a tap on it does, and it shows a cross', async ({ page }) => {
    await open(page, 'sea-fog', 'slow');
    await playing(page);
    await page.waitForFunction(CARD_UP, null, { polling: 'raf' });
    await expect(page.locator('.fx-layer > .seacard .sc-x')).toBeVisible();
    const box = (await page.locator('.fx-layer > .seacard').boundingBox())!;
    await page.touchscreen.tap(Math.max(4, box.x - 4 - 1), box.y + box.height + 30);
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => !document.body.dataset.fxDone)).toBe(true);
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForFunction(() => document.body.dataset.fxDone === '1', null, { timeout: 3000 });
  });
});
