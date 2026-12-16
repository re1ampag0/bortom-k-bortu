// «Админка → Лаборатория → Флаги правил» (src/ui/admin/labFlags.ts): set A — the main game, set B — набор 09.12 +
// Легенда команды + «Последний бой»; 200 games each on the Web Workers. The numbers are those of the console runs of the
// same games (`npm run sim:rules2 -- --config main|full --games 200 --seed 1`): Pirates 51,0 % and 54,0 %, the first
// sinking in round 2,2 and 3,1. Screenshots go to e2e-shots/lab/.
import { expect, test } from '@playwright/test';

test('lab: rule flags of two sets side by side, as the console runs', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('?admin');
  await page.getByTestId('admin-lab').click();
  await page.getByTestId('lab-games').fill('200');
  await page.getByTestId('lab-seed').fill('1');
  for (const f of ['set0912', 'legend', 'lastStand']) await page.getByTestId(`lab-flag-${f}-1`).check();
  await expect(page.getByTestId('lab-flag-cells-1')).toBeDisabled();
  await page.screenshot({ path: 'e2e-shots/lab/flags.png' });
  const started = Date.now();
  await page.getByTestId('lab-run').click();
  await expect(page.getByTestId('lab-results')).toBeVisible({ timeout: 90_000 });
  const seconds = (Date.now() - started) / 1000;
  console.log(`lab: 400 games in ${seconds.toFixed(1)} s`);
  await expect(page.getByTestId('lab-pirates-0')).toContainText('Пираты 51,0 %')
  await expect(page.getByTestId('lab-pirates-0')).toContainText('одним кораблём 44,3 %');
  await expect(page.getByTestId('lab-pirates-0')).toContainText('раунд 2,17');
  await expect(page.getByTestId('lab-pirates-0')).toContainText('--config main --games 200 --seed 1');
  await expect(page.getByTestId('lab-pirates-1')).toContainText('Пираты 54,0 %')
  await expect(page.getByTestId('lab-pirates-1')).toContainText('одним кораблём 26,3 %');
  await expect(page.getByTestId('lab-pirates-1')).toContainText('раунд 3,10');
  await expect(page.getByTestId('lab-pirates-1')).toContainText('--config full --games 200 --seed 1');
  await page.getByTestId('lab-results').screenshot({ path: 'e2e-shots/lab/results.png' });
});
