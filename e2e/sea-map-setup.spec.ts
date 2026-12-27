// The setup choice «Поле битвы» (docs/tasks/pole.md, 1): «Борт к борту» by default; a map chosen under «Морская карта»
// starts the game on that map — locally (GameOptions.seaMap) and in a room (RoomSettings.seaMap).
import { expect, test } from '@playwright/test';

const SERVER = 'http://localhost:8090/bortom-k-bortu/';
const SHOTS = 'e2e-shots/sea-map-setup';

test('local game: off by default, «Архипелаг» starts on the sea map', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 660 });
  await page.goto('?seed=1&speed=instant');
  await page.getByTestId('quick-duo').click();
  const pick = page.getByTestId('prep-sea-map');
  await expect(page.getByTestId('prep-sea-map-off')).toHaveAttribute('aria-checked', 'true');
  await expect(pick).toHaveCount(0);
  await page.getByTestId('prep-sea-map-on').click();
  await expect(pick).toHaveValue('open-sea');
  await pick.selectOption('archipelago');
  await page.screenshot({ path: `${SHOTS}/prep.png` });
  for (const id of ['prep-start', 'placement-done', 'curtain-ready', 'placement-done', 'curtain-ready']) await page.getByTestId(id).click();
  await expect(page.getByTestId('sea-map-open')).toBeVisible();
});

test('local game: without a map the table has no sea map', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 660 });
  await page.goto('?seed=1&speed=instant');
  for (const id of ['quick-duo', 'prep-start', 'placement-done', 'curtain-ready', 'placement-done', 'curtain-ready']) await page.getByTestId(id).click();
  await expect(page.getByTestId('game')).toBeVisible();
  await expect(page.getByTestId('sea-map-open')).toHaveCount(0);
});

test('room: the creator picks «Пролив с фортом», the game starts on it', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1366, height: 660 } });
  const a = await context.newPage();
  await a.goto(`${SERVER}?speed=instant`);
  await a.getByTestId('quick-net').click();
  await a.getByTestId('net-name').fill('Аня');
  await a.getByTestId('net-create').click();
  await expect(a.getByTestId('room')).toBeVisible();
  const pick = a.getByTestId('room-sea-map');
  await expect(pick).toHaveCount(0);
  await a.getByTestId('room-sea-map-on').click();
  await expect(pick).toHaveValue('open-sea');
  await pick.selectOption('fort-strait');
  await expect(pick).toHaveValue('fort-strait');
  await a.screenshot({ path: `${SHOTS}/room.png` });
  await a.getByTestId('sit-Ж').click();
  await a.getByTestId('sit-М').click();
  await a.getByTestId('room-start').click();
  await a.getByTestId('placement-done').click();
  await expect(a.getByTestId('game')).toBeVisible();
  await expect(a.getByTestId('sea-map-open')).toBeVisible({ timeout: 20_000 });
  await context.close();
});
