// «Обучение первой партией» (src/engine/tutorial.ts): the coach shows one short hint at a time, in the order of a first
// turn (sea card → Powder and the Hold → ship → Volley → target → «Огонь!» → second Volley → «Ход окончен»), a hint of an action goes
// away when the action is done, and the lesson ends with «Дальше — сам». The sea lesson: «Плыть по карте» → a zone →
// reef, current, fort → the Volley.
import { describe, expect, it } from 'vitest';
import { botTurn, newBotMemory } from '../src/engine/ai/bot';
import { applyAction } from '../src/engine/engine';
import { movableShips } from '../src/engine/movePreview';
import { cardByCode, type GameState } from '../src/engine/state';
import {
  coachAck,
  coachOver,
  coachSeen,
  coachStep,
  coachUpdate,
  lessonSteps,
  newMemory,
  NO_FACTS,
  type CoachFacts,
  type CoachMemory,
  type Lesson,
} from '../src/engine/tutorial';
import { tryAction, unfiredShips } from '../src/engine/hints';
import { viewFor } from '../src/engine/view';
import { MARGIN, place, type Box } from '../src/ui/tutorial/place';
import { actDecline, data, declineAll, newGame } from './helpers';

const P = 'ПИРАТЫ' as const;

/** The coach of one lesson: the memory and the hint after each change, as the interface does it. */
function coach(lesson: Lesson) {
  let mem: CoachMemory = newMemory();
  const at = (s: GameState, f: Partial<CoachFacts> = {}) => {
    const facts = { ...NO_FACTS, ...f };
    const view = viewFor(s, ['Ж', 'М']);
    mem = coachUpdate(lesson, view, data, P, facts, mem);
    const step = coachStep(lesson, view, data, P, facts, mem);
    if (step) mem = coachSeen(mem, step.id);
    return step;
  };
  return {
    at,
    ack: (id: string) => (mem = coachAck(mem, id)),
    get mem() {
      return mem;
    },
  };
}

/** Plays the Company's turn with the base bot, declining nothing it asks of the Pirates (no Reactions). */
function companyTurn(s: GameState): GameState {
  const gen = botTurn(s, data, newBotMemory(7).rng);
  let r = gen.next();
  while (!r.done && s.active === 'КОМПАНИЯ' && !s.winner) {
    let error: string | undefined;
    try {
      s = declineAll(applyAction(s, r.value, data).state);
    } catch (e) {
      error = (e as Error).message;
    }
    r = gen.next({ state: s, error });
  }
  return s;
}

describe('the coach of the first game', () => {
  it('the first turn: one hint at a time, in order, each gone when done', () => {
    const c = coach('table');
    let s = newGame({ sea: true });
    // The sea card of the round comes first: it is what the player sees when the game opens.
    const sea = c.at(s)!;
    expect(sea.id).toBe('sea');
    expect(sea.text).toMatch(/^«.+»: /);
    expect(sea.ack).toBe('Понятно');
    // The big card on the table: «нажми на карту», no button; gone when the card is closed.
    const pop = c.at(s, { seaPop: true })!;
    expect(pop.id).toBe('sea');
    expect(pop.text).toContain('Нажми на карту');
    expect(pop.ack).toBeUndefined();
    // Opening the sheet of the sea card does it, as well as the button.
    // Then Powder and the Hold, before anything that has a price.
    expect(c.at(s, { seaSheet: true })?.id).toBe('hold');
    const hold = c.at(s)!;
    expect(hold.title).toBe('Порох и Трюм');
    expect(hold.text).toContain(`до ${data.econ.cap}`);
    expect(hold.text).toContain(`Сейчас ${s.teams[P].powder}`);
    c.ack('hold');
    expect(c.at(s)?.id).toBe('ship');
    expect(c.at(s)?.anchor).toEqual({ kind: 'ship', ship: 'Ж' });
    c.ack('ship');
    expect(c.at(s)?.id).toBe('volley');
    expect(c.at(s)?.anchor).toEqual({ kind: 'volley', ship: 'Ж' });
    // The Volley panel opens: choose a target, then «Огонь!».
    expect(c.at(s, { aiming: true })?.id).toBe('aim');
    expect(c.at(s, { aiming: true })?.anchor.kind).toBe('enemies');
    expect(c.at(s, { aiming: true, targetChosen: true })?.id).toBe('fire');
    s = actDecline(s, { type: 'volley', ship: 'Ж', target: 'И' });
    // The first turn brings 2 Powder: one Volley paid, the second ship may still fire.
    expect(s.teams[P].powder).toBe(data.econ.first_income - 1);
    expect(c.at(s)?.id).toBe('volley2');
    expect(c.at(s)?.anchor).toEqual({ kind: 'volley', ship: 'М' });
    // The second ship aims the same way: the target and «Огонь!» are shown again.
    expect(c.at(s, { aiming: true })?.id).toBe('aim');
    expect(c.at(s, { aiming: true, targetChosen: true })?.id).toBe('fire');
    s = actDecline(s, { type: 'volley', ship: 'М', target: 'Г' });
    expect(c.at(s)?.id).toBe('end');
    expect(c.at(s)?.ack).toBeUndefined();
    // Not while «Ход окончен» cannot be pressed (the shot is still shown).
    expect(c.at(s, { endReady: false })?.id).not.toBe('end');
    // Any other sheet open («Не забыли?», a card being played): the coach keeps silent.
    expect(c.at(s, { sheet: true })).toBeNull();
    // «Ход окончен» of the Pirates asks for the Plans: the hint points at «Без Планов», and is gone with the sheet.
    const plans = c.at(s, { plans: true })!;
    expect(plans.id).toBe('plans');
    expect(plans.text).toContain(String(data.rules.plansMax));
    s = actDecline(s, { type: 'endTurn', side: P });
    // The enemy's turn: «Ход врага» at the bottom button, unless a window of the player is open.
    expect(c.at(s)?.id).toBe('wait');
    expect(c.at(s)?.ack).toBeUndefined();
    // A choice asked by an enemy card: its hint alone, once.
    expect(c.at(s, { choice: true })?.id).toBe('choice');
    expect(c.at(s)?.id).toBe('wait');
    expect(c.at(s, { alarm: true })?.id).toBe('reaction');
    expect(c.at(s)?.id).toBe('wait');
    expect(c.mem.done).toContain('reaction');
    expect(c.mem.turnsEnded).toBe(1);
    s = companyTurn(s);
    expect(s.active).toBe(P);
    expect(c.at(s)?.id).toBe('cards');
    c.ack('cards');
    const last = c.at(s)!;
    expect(last.id).toBe('free');
    expect(last.last).toBe(true);
    c.ack('free');
    expect(coachOver('table', c.mem)).toBe(true);
    expect(c.at(s)).toBeNull();
    // The lesson is over: the rare windows not met yet still speak once (here the Plans, seen already: silent).
    expect(c.at(s, { plans: true })).toBeNull();
    // Every step of the lesson came to the player once; «Колокол» was not played in this game (the next test).
    expect(lessonSteps('table').filter((id) => !c.mem.seen.includes(id))).toEqual(['bell']);
  });

  it('«Колокол «Голландца»»: its own hint says that a card is to be discarded, once', () => {
    const c = coach('table');
    let s = actDecline(newGame({ sea: true }), { type: 'endTurn', side: P });
    c.at(s);
    const seat = 'Г';
    const card = [...s.ships[seat].hand, ...s.ships[seat].deck].find((x) => cardByCode(data, x).name.startsWith('Колокол'))!;
    s = { ...s, teams: { ...s.teams, КОМПАНИЯ: { ...s.teams.КОМПАНИЯ, powder: 3 } }, ships: { ...s.ships, [seat]: { ...s.ships[seat], hand: [card] } } };
    s = applyAction(s, { type: 'playCard', seat, card }, data).state;
    while (s.pending?.kind === 'reactions') s = applyAction(s, { type: 'noReaction', seat: s.pending.waiting[0] }, data).state;
    expect(s.pending?.kind).toBe('choice');
    const step = c.at(s, { choice: true })!;
    expect(step.id).toBe('bell');
    expect(step.text).toContain('сбрасывает карту');
    // The window closes, the window of the second ship opens: no hint twice, and not the general «Твой выбор».
    c.at(s);
    expect(c.at(s, { choice: true })).toBeNull();
  });

  it('the big sea card and its choice at once («Тортуга»): the card first, then the choice', () => {
    const c = coach('table');
    const s = newGame({ sea: true });
    expect(c.at(s, { seaPop: true, choice: true })?.id).toBe('sea');
    // The card is closed: the hint of the sea card goes away, the choice speaks.
    expect(c.at(s, { choice: true })?.id).toBe('choice');
  });

  it('after the lesson: a choice window still has its hint in the first two rounds', () => {
    const c = coach('table');
    const s = newGame();
    for (const id of lessonSteps('table').filter((x) => x !== 'choice')) c.ack(id);
    expect(coachOver('table', c.mem)).toBe(true);
    expect(c.at(s)).toBeNull();
    expect(c.at(s, { choice: true })?.id).toBe('choice');
    expect(c.at(s)).toBeNull();
    // Another choice window in the first two rounds (Tortuga, then «Колокол»): the hint again (the novice, round 3).
    expect(c.at(s, { choice: true })?.id).toBe('choice');
    // From round 3 on: once seen, no more.
    const late = { ...s, round: 3 };
    c.at(late);
    expect(c.at(late, { choice: true })).toBeNull();
  });

  it('a player who fires before reading: the reading hints go away with the Volley', () => {
    const c = coach('table');
    let s = newGame({ sea: true });
    expect(c.at(s)?.id).toBe('sea');
    s = actDecline(s, { type: 'volley', ship: 'М', target: 'Г' });
    const step = c.at(s);
    expect(c.mem.done).toEqual(expect.arrayContaining(['ship', 'hold', 'sea', 'volley']));
    expect(step?.id).toBe('volley2');
  });

  it('no Powder left: the coach asks to end the turn, not to fire', () => {
    const c = coach('table');
    let s = newGame({ sea: true });
    s = { ...s, teams: { ...s.teams, [P]: { ...s.teams[P], powder: 1 } } };
    ['sea', 'ship', 'hold'].forEach(c.ack);
    s = actDecline(s, { type: 'volley', ship: 'Ж', target: 'И' });
    expect(s.teams[P].powder).toBe(0);
    expect(c.at(s)?.id).toBe('end');
  });

  it('a whole game against the bots: the coach never throws and says nothing once the game is won', () => {
    const c = coach('table');
    let s = newGame({ sea: true, variant: 'first', legends: false });
    const mem = newBotMemory(3);
    for (let guard = 0; guard < 400 && !s.winner; guard++) {
      const step = c.at(s);
      if (step?.ack) c.ack(step.id);
      const gen = botTurn(s, data, mem.rng);
      let r = gen.next();
      const side = s.active;
      while (!r.done && s.active === side && !s.winner) {
        let error: string | undefined;
        try {
          s = declineAll(applyAction(s, r.value, data).state);
        } catch (e) {
          error = (e as Error).message;
        }
        c.at(s);
        r = gen.next({ state: s, error });
      }
    }
    expect(s.winner).toBeTruthy();
    expect(c.at(s)).toBeNull();
  });
});

describe('the coach of the sea map', () => {
  /** The first legal move of a Pirate ship on the open chart. */
  function firstMove(s: GameState) {
    const ship = movableShips(s, data, P)[0];
    const to = Array.from({ length: 40 }, (_, i) => i).find((z) => z !== s.ships[ship].pos && tryAction(s, { type: 'bfMove', side: P, ship, to: z }, data).ok)!;
    return { type: 'bfMove' as const, side: P, ship, to };
  }

  /** A legal move after which some Pirate ship has an enemy in reach (the chart of the lesson has one). */
  function reachMove(s: GameState) {
    for (const ship of movableShips(s, data, P))
      for (let to = 0; to < 40; to++) {
        if (to === s.ships[ship].pos) continue;
        const r = tryAction(s, { type: 'bfMove', side: P, ship, to }, data);
        if (r.ok && unfiredShips(actDecline(s, { type: 'bfMove', side: P, ship, to }), data, P).length > 0) return { type: 'bfMove' as const, side: P, ship, to };
      }
    throw new Error('no move brings an enemy in reach');
  }

  it('«Плыть по карте» → reef, current, fort → a zone → reach → the Volley', () => {
    const c = coach('sea');
    // Seed 1 brings nobody in reach this turn (see the next test); seed 3 does, from some zones.
    let s = newGame({ seaMap: 'fort-strait', sea: true, seed: 3 });
    c.ack('sea');
    const open = c.at(s)!;
    expect(open.id).toBe('sea-open');
    expect(open.anchor.kind).toBe('seaMove');
    const facts = { seaChart: true };
    // The dangerous zones first, before the move (the novice, round 2, went under the fort's guns unwarned).
    const kinds = c.at(s, facts)!;
    expect(kinds.id).toBe('sea-kinds');
    expect(kinds.anchor.kind).toBe('kinds');
    c.ack('sea-kinds');
    const zones = c.at(s, facts)!;
    expect(zones.id).toBe('sea-zones');
    // Only the zones from which an enemy is in reach are outlined (the novice, round 2).
    const move = reachMove(s);
    expect(zones.anchor.zones).toContain(move.to);
    expect(zones.anchor.zones!.length).toBeLessThan(8);
    s = actDecline(s, move);
    // «Кого достаёшь» goes away by itself: with the Volley panel, or when the chart is closed.
    expect(c.at(s, facts)?.id).toBe('sea-reach');
    expect(c.at(s, facts)?.ack).toBeUndefined();
    expect(c.at(s, { seaChart: true, aiming: true })?.id).not.toBe('sea-reach');
    // The chart is closed: now the Volley (or the end of the turn, when nobody is in reach).
    expect(['volley', 'end']).toContain(c.at(s)?.id);
  });

  it('nobody in reach (no Powder): not «Кого достаёшь» but «Враги далеко» → ✕, then the end of the turn', () => {
    const c = coach('sea');
    let s = newGame({ seaMap: 'fort-strait', sea: true });
    c.ack('sea');
    s = actDecline(s, firstMove(s));
    s = { ...s, teams: { ...s.teams, [P]: { ...s.teams[P], powder: 0 } } };
    c.ack('sea-kinds');
    const back = c.at(s, { seaChart: true })!;
    expect(back.id).toBe('sea-back');
    expect(back.anchor.kind).toBe('back');
    expect(c.mem.seen).not.toContain('sea-reach');
    // The chart is closed: the hint is gone, «Закончи ход» speaks.
    expect(c.at(s)?.id).toBe('end');
  });

  it('the sea lesson ends with «Дальше — сам» after the first own turn', () => {
    const c = coach('sea');
    let s = newGame({ seaMap: 'fort-strait', sea: true });
    c.ack('sea');
    c.at(s);
    s = actDecline(s, { type: 'endTurn', side: P });
    c.at(s);
    s = companyTurn(s);
    for (let i = 0; i < 12 && !coachOver('sea', c.mem); i++) {
      const step = c.at(s);
      if (!step) break;
      if (step.ack) c.ack(step.id);
      else if (step.id === 'sea-open') c.at(s, { seaChart: true });
      else break;
    }
    // The reading hints of the open chart wait for the chart; the last one does not.
    const step = c.at(s);
    expect(step === null || ['sea-open', 'volley', 'end', 'free'].includes(step.id)).toBe(true);
  });
});

describe('the place of the bubble', () => {
  const hit = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  /** The boxes of a phone of 430×932 (measured on the table, 27.12): the enemies, own ships, the Hold, a Volley. */
  const phone = { w: 430, h: 932 };
  const ships: Box[] = [
    { x: 14, y: 134, w: 199, h: 82 },
    { x: 217, y: 134, w: 199, h: 82 },
    { x: 14, y: 441, w: 199, h: 124 },
    { x: 217, y: 441, w: 199, h: 124 },
  ];
  const at = (target: Box | null, more: Partial<Parameters<typeof place>[0]> = {}) => {
    const bubble = { w: 300, h: 124 };
    const p = place({ screen: phone, bubble, target, ships, ...more });
    return { ...p, box: { x: p.left, y: p.top, ...bubble } };
  };

  it('the Hold, a Volley, a tall sheet: the bubble covers no ship and not the thing itself', () => {
    const sheet = { x: 0, y: 555, w: 430, h: 377 };
    const things: [Box, Partial<Parameters<typeof place>[0]>][] = [
      [{ x: 8, y: 572, w: 220, h: 24 }, {}],
      [{ x: 18, y: 515, w: 190, h: 42 }, {}],
      [{ x: 8, y: 862, w: 414, h: 60 }, { around: sheet, buttons: [{ x: 150, y: 820, w: 130, h: 32 }] }],
    ];
    for (const [target, more] of things) {
      const p = at(target, more);
      expect(hit(p.box, target)).toBe(false);
      expect(ships.filter((x) => hit(p.box, x))).toEqual([]);
      if (more.around) expect(hit(p.box, more.around)).toBe(false);
      expect(p.left).toBeGreaterThanOrEqual(MARGIN);
      expect(p.top + 124).toBeLessThanOrEqual(phone.h - MARGIN);
    }
  });

  it('beside the thing with an arrow when the place is free; far from it without one', () => {
    expect(at({ x: 18, y: 515, w: 190, h: 42 }).arrow).toBe('up');
    // Under the Hold there is a sheet, over it the ships: the sea between the fleets, no arrow at a ship.
    const p = at({ x: 8, y: 862, w: 414, h: 60 }, { around: { x: 0, y: 555, w: 430, h: 377 } });
    expect(p.arrow).toBeNull();
    expect(p.top).toBeGreaterThan(216);
  });

  it('no thing to point at («Ход врага»): the free sea too', () => {
    expect(ships.filter((x) => hit(at(null).box, x))).toEqual([]);
  });
});
