import { describe, expect, it } from 'vitest';
import { shipDamageSvg } from '../src/ui/game/v3/shipDamage';

const whole = { hull: 9, hullMax: 9, sails: 3, sailsMax: 3, guns: 2, gunsMax: 2, burning: false };
const count = (svg: string, what: string) => svg.split(what).length - 1;

describe('ship window damage marks (new look)', () => {
  it('a whole ship that does not burn gets no marks', () => {
    expect(shipDamageSvg(whole)).toBe('');
  });
  it('one hole for each lost Hull, at most 7', () => {
    expect(count(shipDamageSvg({ ...whole, hull: 7 }), '<polygon')).toBe(2);
    expect(count(shipDamageSvg({ ...whole, hull: 0 }), '<polygon')).toBe(7);
  });
  it('fire only while the ship burns; the same numbers give the same picture', () => {
    expect(shipDamageSvg({ ...whole, burning: true })).toContain('url(#swDmgFire)');
    expect(shipDamageSvg({ ...whole, hull: 4 })).not.toContain('url(#swDmgFire)');
    expect(shipDamageSvg({ ...whole, hull: 4, sails: 1 })).toBe(shipDamageSvg({ ...whole, hull: 4, sails: 1 }));
  });
});
