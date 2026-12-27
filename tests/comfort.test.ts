// «Фичи онлайн 2», item 7: the conveniences № 28, 29, 33, 34 (src/engine/comfort.ts, src/net/comfort.ts).
import { afterEach, describe, expect, it } from 'vitest';
import { burnReminder, lastPowderWarning, reactionFate } from '../src/engine/comfort';
import { damageResult } from '../src/engine/hints';
import { shipData } from '../src/engine/state';
import { forgotten } from '../src/engine/turnSteps';
import { viewFor } from '../src/engine/view';
import { COMFORT_DEFAULTS, COMFORT_FIELDS, loadComfort, rememberPlacement, rememberedPlacement, saveComfort } from '../src/net/comfort';
import { act, cardIn, data, turnOf } from './helpers';

const nick = (code: string) => `«${shipData(data, code).nick}»`;

describe('№ 29 «Сгорит Порох»', () => {
  it('warns when the Hold of the next turn passes the cap, with the numbers of data', () => {
    const s = turnOf('ПИРАТЫ');
    const { income, cap } = data.econ;
    s.teams['ПИРАТЫ'].powder = cap - income; // exactly the cap next turn
    expect(burnReminder(s, data, 'ПИРАТЫ')).toBeNull();
    s.teams['ПИРАТЫ'].powder = cap - income + 2;
    const r = burnReminder(s, data, 'ПИРАТЫ')!;
    expect(r.key).toBe('burn');
    expect(r.text).toBe(`В начале следующего хода сгорит до 2 Пороха: в Трюме ${cap - income + 2}, придёт ${income}, предел ${cap}. Потратьте сейчас`);
    // not in the other team's turn
    expect(burnReminder(s, data, 'КОМПАНИЯ')).toBeNull();
  });

  it('goes into «Не забыли?» and the switch turns it off', () => {
    const s = turnOf('ПИРАТЫ');
    s.teams['ПИРАТЫ'].powder = data.econ.cap;
    expect(forgotten(s, data, 'ПИРАТЫ').some((r) => r.key === 'burn')).toBe(true);
    expect(forgotten(s, data, 'ПИРАТЫ', { burn: false }).some((r) => r.key === 'burn')).toBe(false);
    // the same on the team's own view
    expect(forgotten(viewFor(s, ['Ж', 'М']), data, 'ПИРАТЫ').find((r) => r.key === 'burn')).toEqual(burnReminder(s, data, 'ПИРАТЫ'));
  });
});

describe('№ 28 «Последний Порох»', () => {
  it('a Volley that leaves the ally without Powder for its own', () => {
    const s = turnOf('ПИРАТЫ');
    const cost = shipData(data, 'Ж').volleyCost;
    s.teams['ПИРАТЫ'].powder = cost;
    expect(lastPowderWarning(s, data, 'ПИРАТЫ', { type: 'volley', ship: 'Ж', target: 'И' })).toBe(
      `После этого в Трюме 0: ${nick('М')} не хватит Пороха на Залп`,
    );
    // enough for both — nothing
    s.teams['ПИРАТЫ'].powder = cost + shipData(data, 'М').volleyCost;
    expect(lastPowderWarning(s, data, 'ПИРАТЫ', { type: 'volley', ship: 'Ж', target: 'И' })).toBeNull();
  });

  it('nothing when the ally has fired already or the action is refused', () => {
    let s = turnOf('ПИРАТЫ');
    s.teams['ПИРАТЫ'].powder = 2;
    s = act(s, { type: 'volley', ship: 'М', target: 'Г' }).state;
    expect(s.pending).toBeNull();
    expect(lastPowderWarning(s, data, 'ПИРАТЫ', { type: 'volley', ship: 'Ж', target: 'И' })).toBeNull();
    const t = turnOf('ПИРАТЫ');
    t.teams['ПИРАТЫ'].powder = 0;
    expect(lastPowderWarning(t, data, 'ПИРАТЫ', { type: 'volley', ship: 'Ж', target: 'И' })).toBeNull();
  });
});

describe('№ 33 «Что даст Реакция»', () => {
  it('without a Reaction and with a reducing one: the hull of the target before and after', () => {
    let s = turnOf('ПИРАТЫ', { И: ['Двойная обшивка'] });
    s = act(s, { type: 'volley', ship: 'Ж', target: 'И' }).state;
    expect(s.pending).toMatchObject({ kind: 'reactions', waiting: ['И'] });
    const guns = s.ships['Ж'].tracks.guns;
    const hull = s.ships['И'].tracks.hull;
    const line = (dmg: number) => {
      const ch = damageResult(s.ships['И'], 'hull', dmg);
      return ch.hullTo <= 0 ? `${nick('И')} утонет` : `${nick('И')} уцелеет: Корпус ${hull} → ${ch.hullTo}`;
    };
    expect(reactionFate(s, data, 'И', null)).toBe(line(guns));
    expect(reactionFate(s, data, 'И', cardIn(s, 'И', 'Двойная обшивка'))).toBe(line(Math.max(0, guns - 2)));
    // the same on the Company's own view: it reads nothing hidden
    expect(reactionFate(viewFor(s, ['И', 'Г']), data, 'И', null)).toBe(line(guns));
  });

  it('a low hull: «утонет»; a cancelling Reaction: «Залп отменён»', () => {
    let s = turnOf('ПИРАТЫ', { Г: ['Уйти на глубину'] });
    s.ships['Г'].tracks.hull = 1;
    s = act(s, { type: 'volley', ship: 'М', target: 'Г' }).state;
    expect(reactionFate(s, data, 'Г', null)).toBe(`${nick('Г')} утонет`);
    expect(reactionFate(s, data, 'Г', cardIn(s, 'Г', 'Уйти на глубину'))).toBe(`Залп отменён: ${nick('Г')} цел`);
  });

  it('nothing outside a Volley window', () => {
    const s = turnOf('ПИРАТЫ');
    expect(reactionFate(s, data, 'И', null)).toBeNull();
  });
});

describe('switches and the remembered placement (№ 34)', () => {
  const store = new Map<string, string>();
  const fake = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  afterEach(() => {
    store.clear();
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it('all on by default, also without storage; each has a name and a line for the settings screen', () => {
    expect(loadComfort()).toEqual(COMFORT_DEFAULTS);
    // the four conveniences on, «Только главное» (ЗАПАС) off
    expect(Object.entries(COMFORT_DEFAULTS).filter(([, v]) => !v).map(([k]) => k)).toEqual(['onlyMain']);
    expect(COMFORT_FIELDS.map((f) => f.key).sort()).toEqual(Object.keys(COMFORT_DEFAULTS).sort());
    for (const f of COMFORT_FIELDS) expect(f.name.length * f.line.length).toBeGreaterThan(0);
  });

  it('a switch is kept; the placement of a side comes back only for the same ships', () => {
    (globalThis as { localStorage?: unknown }).localStorage = fake;
    saveComfort({ ...COMFORT_DEFAULTS, burn: false });
    expect(loadComfort().burn).toBe(false);
    expect(rememberedPlacement('ПИРАТЫ', ['Ж', 'М'])).toBeNull();
    rememberPlacement('ПИРАТЫ', ['М', 'Ж']);
    expect(rememberedPlacement('ПИРАТЫ', ['Ж', 'М'])).toEqual(['М', 'Ж']);
    expect(rememberedPlacement('КОМПАНИЯ', ['И', 'Г'])).toBeNull();
    expect(rememberedPlacement('ПИРАТЫ', ['Ж', 'Х'])).toBeNull();
    saveComfort({ ...COMFORT_DEFAULTS, rememberPlacement: false });
    expect(rememberedPlacement('ПИРАТЫ', ['Ж', 'М'])).toBeNull();
  });
});
