// «Помощник за столом» (src/ui/helper/TableHelper.tsx, «?helper»): the phone on the table leads 2 rounds of a cardboard
// game step by step — the sea card of each round, the Hold of each turn, the Volleys paid, «Не забыли?», the end of a
// round. A phone of 430×932. Screenshots go to e2e-shots/helper/.
import { expect, test, type Page } from '@playwright/test';

const SHOTS = 'e2e-shots/helper';

async function fresh(page: Page) {
  await page.goto('?helper&seed=5');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId('helper-setup')).toBeVisible();
}

const powder = async (page: Page, side: string) => Number(await page.getByTestId(`helper-hold-${side}`).getAttribute('data-powder'));

test.describe('table helper', () => {
  test.use({ viewport: { width: 430, height: 932 } });

  test('leads two rounds by the steps of the turn', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await fresh(page);
    await page.getByTestId('helper-start').click();
    let taps = 1;

    // round 1: the sea card, big, to be read aloud
    await expect(page.getByTestId('helper-round-window')).toContainText('Раунд 1');
    await page.screenshot({ path: `${SHOTS}/1-round.png` });
    await page.getByTestId('helper-round-ok').click();
    taps++;
    const helper = page.getByTestId('helper');
    await expect(helper).toHaveAttribute('data-round', '1');
    await expect(helper).toHaveAttribute('data-active', 'ПИРАТЫ');
    // the Hold of the first turn is put by the phone: 2 Powder for the Pirates, 4 for the Company (second start)
    expect(await powder(page, 'ПИРАТЫ')).toBe(2);
    expect(await powder(page, 'КОМПАНИЯ')).toBe(4);
    const firstSea = await page.getByTestId('helper-sea').getAttribute('data-sea');

    const seen: string[] = [];
    for (let turn = 0; turn < 4; turn++) {
      const side = (await helper.getAttribute('data-active'))!;
      for (let i = 0; i < 12; i++) {
        const step = (await helper.getAttribute('data-step'))!;
        if (step === 'volleys') {
          // one Volley paid at the table
          const before = await powder(page, side);
          await page.getByTestId('helper-pay').click();
          taps++;
          expect(await powder(page, side)).toBe(before - 1);
        }
        if (turn === 0 && step === 'volleys') await page.screenshot({ path: `${SHOTS}/2-volleys.png` });
        seen.push(`${turn}:${step}`);
        await page.getByTestId('helper-next').click();
        taps++;
        if (step === 'end') break;
      }
      if (turn === 1) {
        // the end of round 1: the next sea card
        await expect(page.getByTestId('helper-round-window')).toContainText('Конец раунда 1');
        await expect(page.getByTestId('helper-round-window')).toContainText('Раунд 2');
        await page.getByTestId('helper-round-ok').click();
        taps++;
        expect(await page.getByTestId('helper-sea').getAttribute('data-sea')).not.toBe(firstSea);
      }
      if (turn < 3) await expect(helper).toHaveAttribute('data-active', side === 'ПИРАТЫ' ? 'КОМПАНИЯ' : 'ПИРАТЫ');
    }
    // after 2 rounds: round 3 begins with its sea card
    await expect(page.getByTestId('helper-round-window')).toContainText('Раунд 3');
    await page.screenshot({ path: `${SHOTS}/3-round-3.png` });
    // every turn walked the same steps; the Pirates also had «Планы» (the Pearl)
    expect(seen.filter((x) => x.startsWith('0:'))).toEqual(['0:draw', '0:cards', '0:volleys', '0:regroup', '0:legend', '0:plans', '0:end']);
    expect(seen.filter((x) => x.startsWith('1:'))).toEqual(['1:draw', '1:cards', '1:volleys', '1:regroup', '1:legend', '1:end']);
    // the Holds: Pirates 2 − 1 + 3 − 1 + 3 (round 3) = 6; Company 4 + 3 − 1, then 6 + 3 burns down to the cap 8, − 1 = 7
    expect(await powder(page, 'ПИРАТЫ')).toBe(3 + 3);
    expect(await powder(page, 'КОМПАНИЯ')).toBe(7);
    // minimum: start, 3 round windows less the last, 7 + 6 steps a round, 4 Volleys paid
    expect(taps).toBe(1 + 2 + 2 * (7 + 6) + 4);
    expect(errors).toEqual([]);
  });

  test('«Не забыли?» before ending a turn early, undo, and the game survives a reload', async ({ page }) => {
    await fresh(page);
    await page.getByTestId('helper-start').click();
    await page.getByTestId('helper-round-ok').click();
    await page.getByTestId('helper-chip-end').click();
    const forgot = page.getByTestId('helper-forgot');
    await expect(forgot).toContainText('Залпы дали?');
    await page.screenshot({ path: `${SHOTS}/4-forgot.png` });
    await page.getByTestId('helper-forgot-back').click();
    await expect(forgot).toHaveCount(0);
    await page.getByTestId('helper-plus-ПИРАТЫ').click();
    expect(await powder(page, 'ПИРАТЫ')).toBe(3);
    await page.getByTestId('helper-undo').click();
    expect(await powder(page, 'ПИРАТЫ')).toBe(2);
    await page.getByTestId('helper-chip-end').click();
    await page.getByTestId('helper-forgot-end').click();
    await expect(page.getByTestId('helper')).toHaveAttribute('data-active', 'КОМПАНИЯ');
    await page.reload();
    await expect(page.getByTestId('helper')).toHaveAttribute('data-active', 'КОМПАНИЯ');
    expect(await powder(page, 'КОМПАНИЯ')).toBe(7);
  });

  test('the show of the exam: round 3 by its own sea cards, and the steps of the turn never run off the edge', async ({ page }) => {
    for (const [width, height] of [[390, 844], [360, 640]]) {
      await page.setViewportSize({ width, height });
      await fresh(page);
      await page.getByTestId('helper-exam').click();
      await expect(page.getByTestId('helper-round-window')).toContainText('Раунд 3');
      await expect(page.getByTestId('helper-round-window')).toContainText('Туман');
      await page.getByTestId('helper-round-ok').click();
      expect(await powder(page, 'ПИРАТЫ')).toBe(4);
      expect(await powder(page, 'КОМПАНИЯ')).toBe(1);
      for (let i = 0; i < 7; i++) {
        const boxes = await page.locator('.th-ribbon .th-chip').evaluateAll((all) => all.map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.right]));
        expect(Math.min(...boxes.map((b) => b[0]))).toBeGreaterThanOrEqual(0);
        expect(Math.max(...boxes.map((b) => b[1]))).toBeLessThanOrEqual(width);
        if (i === 3) await page.screenshot({ path: `${SHOTS}/5-exam-${width}.png` });
        await page.getByTestId('helper-next').click();
      }
      await expect(page.getByTestId('helper')).toHaveAttribute('data-active', 'КОМПАНИЯ');
      expect(await powder(page, 'КОМПАНИЯ')).toBe(4);
    }
  });
});
