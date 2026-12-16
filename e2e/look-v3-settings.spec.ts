// ⚙ «Настройки» of the new look (window «Вид: экраны», item 4): every setting that works today is switched from the
// main menu, the page is reloaded, and the sheet shows the same choice again. Then «Сбросить настройки» brings the
// defaults back and keeps the name. Shots — e2e-shots/look-v3/settings.
import { mkdirSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';

const SHOTS = 'e2e-shots/look-v3/settings';

/** Two-way and three-way choices: section → the button id prefix and the value to pick (never the default). */
const CHOICES: [section: string, id: string, value: string][] = [
  ['game', 'set-speed', 'slow'],
  ['game', 'set-effects', 'simple'],
  ['game', 'set-fast-end', 'fast'],
  ['game', 'set-bot-level', 'strong'],
  ['look', 'set-text', 'lg'],
  ['look', 'set-contrast', 'high'],
  ['look', 'view-guns', 'ports'],
  ['look', 'view-hand', 'table'],
  ['look', 'view-frame', 'brass'],
  ['look', 'view-damage', 'hide'],
  ['look', 'view-play', 'scroll'],
];
/** Switches: section → test id; each starts off and is turned on. */
const TOGGLES: [section: string, id: string][] = [
  ['game', 'tap-skip'],
  ['game', 'set-hints'],
  ['look', 'look-v3'],
  ['look', 'set-less-motion'],
  ['sound', 'sound'],
];
const VOLUMES = ['set-vol-effects', 'set-vol-ambient', 'set-vol-music'];

async function open(page: Page, section: string) {
  if (!(await page.getByTestId('settings').isVisible())) await page.getByTestId('start-settings').click();
  await page.getByTestId(`settings-tab-${section}`).click();
  await expect(page.getByTestId(`settings-tab-${section}`)).toHaveAttribute('aria-pressed', 'true');
}

async function setAll(page: Page) {
  for (const [section, id, value] of CHOICES) {
    await open(page, section);
    await page.getByTestId(`${id}-${value}`).click();
    await expect(page.getByTestId(`${id}-${value}`)).toHaveAttribute('aria-pressed', 'true');
  }
  for (const [section, id] of TOGGLES) {
    await open(page, section);
    await expect(page.getByTestId(id)).not.toBeChecked();
    await page.getByTestId(id).click();
    await expect(page.getByTestId(id)).toBeChecked();
  }
  await open(page, 'sound');
  // «Звук» is off by default (window «Звук»): the volumes and the night mode wait for it
  await expect(page.getByTestId('set-sound-on')).not.toBeChecked();
  await expect(page.getByTestId('set-vol-music')).toBeDisabled();
  await page.getByTestId('set-sound-on').click();
  for (const [k, id] of VOLUMES.entries()) await page.getByTestId(id).fill(String(15 + k * 30));
  await page.getByTestId('set-night').click();
  await open(page, 'rules');
  await page.getByTestId('set-sea-map').selectOption('archipelago');
  await open(page, 'net');
  await page.getByTestId('set-name').fill('Тест');
}

async function expectAll(page: Page) {
  for (const [section, id, value] of CHOICES) {
    await open(page, section);
    await expect(page.getByTestId(`${id}-${value}`), `${id} kept after reload`).toHaveAttribute('aria-pressed', 'true');
  }
  for (const [section, id] of TOGGLES) {
    await open(page, section);
    await expect(page.getByTestId(id), `${id} kept after reload`).toBeChecked();
  }
  await open(page, 'sound');
  await expect(page.getByTestId('set-sound-on')).toBeChecked();
  for (const [k, id] of VOLUMES.entries()) await expect(page.getByTestId(id)).toHaveValue(String(15 + k * 30));
  await expect(page.getByTestId('set-night')).toBeChecked();
  // the sound keeps its own key — what the sound engine reads
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bkb-sound') ?? '{}'))).toMatchObject({ on: true, fx: 15, amb: 45, music: 75, night: true });
  await open(page, 'rules');
  await expect(page.getByTestId('set-sea-map')).toHaveValue('archipelago');
  await open(page, 'net');
  await expect(page.getByTestId('set-name')).toHaveValue('Тест');
  // what the page does with them: the <html> marks of the new look
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-v3-text', 'lg');
  await expect(html).toHaveAttribute('data-v3-contrast', 'high');
  await expect(html).toHaveAttribute('data-v3-motion', 'less');
}

for (const [name, viewport] of [
  ['phone 430×932', { width: 430, height: 932 }],
  ['laptop 1366×660', { width: 1366, height: 660 }],
] as const) {
  test.describe(`new look settings, ${name}`, () => {
    test.use({ viewport, hasTouch: viewport.width < 700 });
    test('every setting survives a reload; reset brings defaults back', async ({ page }) => {
      mkdirSync(SHOTS, { recursive: true });
      await page.goto('?look=v3');
      await setAll(page);
      await page.screenshot({ path: `${SHOTS}/set-${viewport.width}.png` });
      await page.reload();
      await expectAll(page);
      await open(page, 'look');
      await page.screenshot({ path: `${SHOTS}/kept-${viewport.width}.png` });

      await open(page, 'data');
      await page.getByTestId('set-reset').click();
      await page.getByTestId('set-reset-yes').click();
      await page.reload();
      await open(page, 'game');
      await expect(page.getByTestId('set-speed-normal')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('tap-skip')).not.toBeChecked();
      await open(page, 'look');
      await expect(page.getByTestId('set-text-md')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('html')).not.toHaveAttribute('data-v3-motion', 'less');
      await open(page, 'sound');
      await expect(page.getByTestId('set-sound-on'), 'reset turns the sound off').not.toBeChecked();
      await open(page, 'net');
      await expect(page.getByTestId('set-name'), 'reset keeps the name').toHaveValue('Тест');
    });
  });
}

test('the sea map chosen in settings is the default of the game setup', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bortom-k-bortu.settings', JSON.stringify({ trialSeaMap: 'fort-strait' })));
  await page.goto('?look=v3');
  await page.getByTestId('quick-bots').click();
  await page.getByTestId('pick-pirates').click();
  await page.locator('.menu-prep-bottom .menu-link[aria-expanded]').click();
  await expect(page.getByTestId('prep-sea-map')).toHaveValue('fort-strait');
});

test('the bot level chosen in settings is the default of the game setup', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('bortom-k-bortu.settings', JSON.stringify({ botLevel: 'strong' })));
  await page.goto('?look=v3');
  await page.getByTestId('quick-bots').click();
  await page.getByTestId('pick-pirates').click();
  await page.locator('.menu-prep-bottom .menu-link[aria-expanded]').click();
  await expect(page.getByTestId('prep-bots-strong')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('prep-bots-normal').click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('bortom-k-bortu.settings') ?? '{}').botLevel)).toBe('normal');
});

test('the conveniences of «Фичи» switch and survive a reload (new and old sheet)', async ({ page }) => {
  const keys = ['reactionFate', 'lastPowder', 'burn', 'rememberPlacement', 'onlyMain'];
  for (const look of ['v3', 'classic']) {
    await page.goto(`?look=${look}`);
    await page.evaluate(() => localStorage.removeItem('bortom-k-bortu.comfort'));
    await page.reload();
    await page.getByTestId('start-settings').click();
    const before: Record<string, boolean> = {};
    for (const k of keys) {
      const box = page.getByTestId(`comfort-${k}`);
      before[k] = await box.isChecked();
      await box.click();
    }
    expect(before.onlyMain, '«Только главное» is off by default').toBe(false);
    await page.reload();
    await page.getByTestId('start-settings').click();
    for (const k of keys) await expect(page.getByTestId(`comfort-${k}`), `${look}: ${k} kept`).toBeChecked({ checked: !before[k] });
  }
});

test('the menu leads to «Помощник за столом» and «Показ» (both looks)', async ({ page }) => {
  for (const look of ['v3', 'classic']) {
    await page.goto(`?look=${look}`);
    await page.getByTestId('start-helper').click();
    await expect(page).toHaveURL(/\?helper$/);
    await page.goto(`?look=${look}`);
    await page.getByTestId('start-show').click();
    await expect(page).toHaveURL(/\?show/);
  }
});
