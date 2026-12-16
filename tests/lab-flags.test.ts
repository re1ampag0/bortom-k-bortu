// «Админка → Лаборатория → Флаги правил» (window «Фичи онлайн 2», item 3): the flags give the Redesign of the console
// configs, and the lab plays them with the first sinking and the single-ship turns of the console runs.
import { describe, expect, it } from 'vitest';
import { SET_0912 } from '../src/engine/rules2';
import { seaGameRedesign } from '../src/engine/seaPlay';
import { runLab, stat } from '../src/engine/sim/lab';
import { NO_FLAGS, consoleCommand, flagsRedesign, flagsText, labMaps } from '../src/ui/admin/labFlags';
import { FULL } from '../scripts/battlefield-configs';
import { data } from './helpers';

describe('lab rule flags', () => {
  it('no flags — the main game; all three — FULL of «Поле боя» (sim:rules2 --config full)', () => {
    expect(flagsRedesign(NO_FLAGS)).toEqual({ botOff: [] });
    const all = flagsRedesign({ set0912: true, legend: true, lastStand: true, sea: '' });
    expect(all.redesign).toEqual(FULL);
    expect(all.botOff).toEqual(['trick:regroup']);
    expect(consoleCommand({ set0912: true, legend: true, lastStand: true, sea: '' }, 200, 1)).toBe('npm run sim:rules2 -- --config full --games 200 --seed 1');
  });

  it('the Legend alone brings the team Legend of 09.12; the sea map is the field of the setup option', () => {
    const r = flagsRedesign({ ...NO_FLAGS, legend: true, sea: 'archipelago' }).redesign!;
    expect(r.legend2).toEqual(SET_0912.legend2);
    expect(r.maneuver).toBeUndefined();
    expect(r.field).toEqual(seaGameRedesign('archipelago').field);
    expect(flagsText({ ...NO_FLAGS, legend: true, sea: 'archipelago' })).toBe('Легенда команды, морская карта «Архипелаг»');
  });

  it('only zone maps are playable', () => {
    const maps = labMaps();
    expect(maps.length).toBeGreaterThan(0);
    expect(maps.filter((m) => m.playable).map((m) => m.id)).toContain('open-sea');
  });

  it('plays the flags and counts the first sinking and the single-ship turns', () => {
    const base = { games: 50, seed: 2, variant: 'standard' as const, first: 'ПИРАТЫ' as const, off: [] };
    const main = runLab(data, base);
    const full = runLab(data, { ...base, ...flagsRedesign({ set0912: true, legend: true, lastStand: true, sea: 'open-sea' }) });
    for (const r of [main, full]) {
      const sank = r.m['sink.any']?.s ?? 0;
      expect(sank).toBeGreaterThan(0);
      expect(r.m['sink.round'].s / sank).toBeGreaterThanOrEqual(1);
      expect(r.m.lone.s).toBeLessThanOrEqual(r.m.turns.s);
      expect(stat(r, 'turns').mean).toBeGreaterThan(2);
    }
    expect(full.wins).not.toEqual(main.wins);
  }, 120_000);
});
