// The new screen: a ready folder public/novyy-boy/ beside the old site (docs/tasks/novyy-boy.md says what it must do).
// While there is no folder the test is skipped. It opens as on GitHub Pages, the bots play a match to the victory, and
// nothing is broken on the way: no errors in the console, no missing files.
import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const FOLDER = 'novyy-boy';

test.skip(!existsSync(`public/${FOLDER}/index.html`), `нет папки public/${FOLDER}/: новый экран ещё не приехал`);

test('the new screen opens, a match of bots reaches the victory, the console is clean', async ({ page }) => {
  test.setTimeout(240_000);
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(`консоль: ${m.text()}`));
  page.on('pageerror', (e) => problems.push(`ошибка: ${e.message}`));
  page.on('requestfailed', (r) => r.failure()?.errorText !== 'net::ERR_ABORTED' && problems.push(`не загрузился: ${r.url()}`));
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(`${r.status()}: ${r.url()}`);
    // `vite preview` answers a missing file with the old menu; GitHub Pages would say 404
    else if (r.request().resourceType() !== 'document' && r.headers()['content-type']?.startsWith('text/html')) problems.push(`нет файла: ${r.url()}`);
  });
  await page.setViewportSize({ width: 1366, height: 768 });

  await page.goto(`${FOLDER}/?show=29&speed=instant`);
  expect(new URL(page.url()).pathname).toMatch(new RegExp(`/${FOLDER}/$`));
  await expect(page.getByTestId('end-screen')).toBeVisible({ timeout: 200_000 });
  await page.screenshot({ path: `e2e-shots/${FOLDER}/victory-1366.png` });
  expect(problems).toEqual([]);
});

test('the old menu and the table beside it take nothing from the folder', async ({ page }) => {
  const taken: string[] = [];
  page.on('request', (r) => r.url().includes(`/${FOLDER}/`) && taken.push(r.url()));
  await page.goto('?show=29&speed=fast');
  await expect(page.getByTestId('game')).toBeVisible();
  await page.goto('./');
  await expect(page.locator('#root')).not.toBeEmpty();
  await page.waitForLoadState('networkidle');
  expect(taken).toEqual([]);
});
