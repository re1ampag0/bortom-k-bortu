// Window «Поле и мир 2», wave 4: «что даст зона» — the plaque texts on the zones a picked ship may go to.
import { describe, expect, it } from 'vitest';
import { mapOf } from '../src/engine/seaMap';
import { seaMapFile } from '../src/engine/seaMaps';
import { zoneGain } from '../src/ui/seamap/texts';

const map = mapOf(seaMapFile('open-sea'));
const idx = (id: string) => map.cells.findIndex((c) => c.id === id);

describe('zoneGain', () => {
  it('names the wreck, the current and the fog with the numbers of the rules', () => {
    const r = { map: 'open-sea' };
    const west = idx('e'); // a current with a wreck
    expect(zoneGain(map, r, west, [west], false).map((g) => g.text)).toEqual(['+2 Пороха', 'снос']);
    expect(zoneGain(map, { ...r, loot: 3 }, west, [west], false)[0].text).toBe('+3 Пороха');
    // The token is gone: no Powder promised.
    expect(zoneGain(map, r, west, [], false).map((g) => g.text)).toEqual(['снос']);
    expect(zoneGain(map, r, idx('m'), [], false).map((g) => g.text)).toEqual(['туман']);
  });

  it('puts «Залп» first and warm when an enemy is in reach from the zone; at most two words', () => {
    const west = idx('e');
    const g = zoneGain(map, { map: 'open-sea' }, west, [west], true);
    expect(g.map((x) => x.text)).toEqual(['Залп', '+2 Пороха']);
    expect(zoneGain(map, { map: 'open-sea' }, west, [], ['И', 'Г'])[0].text).toBe('Залп по И, Г');
    expect(g[0].warm).toBe(true);
  });

  it('marks a reef as harm with its damage, and a shelter only with the mechanic on', () => {
    const arch = mapOf(seaMapFile('fort-strait'));
    const reef = arch.cells.findIndex((c) => c.type === 'reef');
    const g = zoneGain(arch, { map: 'fort-strait', reefDamage: 2 }, reef, [], false);
    expect(g[0]).toMatchObject({ text: '−2 Корпус', harm: true });
    const sh = arch.mech.shelter![0];
    expect(zoneGain(arch, { map: 'fort-strait' }, sh, [], false).some((x) => x.text === 'укрытие')).toBe(false);
    expect(zoneGain(arch, { map: 'fort-strait', mech: ['shelter'] }, sh, [], false).some((x) => x.text === 'укрытие')).toBe(true);
  });
});
