// Window «Поле и мир 2»: the anchor points of the sea map for the effects (src/ui/seamap/anchors.ts).
import { describe, expect, it } from 'vitest';
import { loadMap } from '../src/engine/seaMap';
import { SEA_MAPS } from '../src/engine/seaMaps';
import { movePath, shipAnchors, zoneAnchors } from '../src/ui/seamap/anchors';
import { mapSize, zoneCentre } from '../src/ui/seamap/geometry';
import type { ShipState } from '../src/engine/state';

const ship = (code: string, pos: number) => ({ code, pos, sunk: false }) as ShipState;

describe('sea map anchors', () => {
  for (const [id, file] of Object.entries(SEA_MAPS)) {
    it(`${id}: every water zone has a centre inside the chart, islands have none`, () => {
      const m = loadMap(file);
      const { w, h } = mapSize(m);
      zoneAnchors(m).forEach((p, z) => {
        if (m.cells[z].type === 'island') return expect(p).toBeNull();
        expect(p).not.toBeNull();
        expect(p![0]).toBeGreaterThan(0);
        expect(p![0]).toBeLessThan(w);
        expect(p![1]).toBeGreaterThan(0);
        expect(p![1]).toBeLessThan(h);
      });
    });
  }

  it('a move path goes zone by zone by water from the start to the end', () => {
    const m = loadMap(SEA_MAPS['open-sea']);
    const a = m.starts.ПИРАТЫ[0];
    const b = m.starts.КОМПАНИЯ[0];
    const path = movePath(m, a, b);
    expect(path.length).toBe(m.dist[a][b] + 1);
    expect(path[0]).toEqual(zoneCentre(m, a));
    expect(path.at(-1)).toEqual(zoneCentre(m, b));
  });

  it('ships sharing a zone get different points around its centre; a lone ship stands in the centre', () => {
    const m = loadMap(SEA_MAPS['hex-windward']);
    const z = m.starts.ПИРАТЫ[0];
    const one = shipAnchors(m, [ship('Ж', z)]);
    expect(one.Ж).toEqual(zoneCentre(m, z));
    const two = shipAnchors(m, [ship('М', z), ship('Ж', z)]);
    expect(two.Ж).not.toEqual(two.М);
    expect(Math.hypot(two.Ж[0] - two.М[0], two.Ж[1] - two.М[1])).toBeLessThan(30);
  });
});
