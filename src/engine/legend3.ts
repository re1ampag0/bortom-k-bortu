// Runs 3, the window «Прогоны правил 3», item A (docs/rules-2/legend-ideas.md): seven variants of the team Legend, for
// bot games only (scripts/sim-rules2.ts). The charges and their thresholds are those of Redesign.legend2 (the author's
// decision of 09.12); only the effect changes. Choices the defending team makes in the enemy turn (the reserve, the split,
// the trap) are made here, as rules2.ts swordBlockCheck does: bot games have nobody to ask.
import { addFire, addPowder, dealDamage, restore } from './damage';
import { charges } from './rules2';
import { discard, useCardPlay } from './turn';
import {
  RuleError,
  aliveShips,
  getShip,
  otherSide,
  pushSteps,
  shipData,
  type Ctx,
  type GameState,
  type L3State,
  type L3Turn,
  type ShipState,
  type Step,
  type VolleyState,
} from './state';
import type { GameData, Side } from './types';

/** Numbers of the variants, [weak, full] where two; scripts/sim-rules2.ts may override them (`--l3 key=value,…`). */
export const L3_NUMBERS: Record<string, number> = {
  barrelWeak: 1, // «Пороховая бочка»: cards the team may give, weak / full
  barrelFull: 2,
  reserveWeak: 2, // «Резерв флота»: cards under the Legend
  reserveFull: 4,
  wagerBonus: 1, // «Всё или ничего»: +n to both Pirates' Volleys at the named ship
  wagerLoot: 2, // Powder if it sinks this turn; the charges start again from wagerCharges
  wagerCharges: 2,
  wagerGift: 2, // charges the Company gets if it does not sink
  ranksFull: 1, // «Сомкнуть строй» full: −n to each Volley; a lone ship: −1 / −2
  hookWeak: 1, // «Абордажный крюк»: the ally's Volley at the hooked enemy
  hookFull: 1,
  hookBack: 1, // the hooked enemy at the hooking ship until the Pirates' next turn
  lineDiag: 1, // «Линия баталии» weak: the Pirates' diagonal penalty is this much bigger
  fireWeak: 1, // «Брандер»: Fires; full also Hull damage
  fireFull: 2,
  fireHull: 1,
  frigateWeak: 3, // «Фрегат Компании»: its Hull
  frigateFull: 5,
  treasuryWeak: 3, // «Индевор»: Powder; full also +1 card play to each ship
  repairWeak: 1, // «Голландец»: Hull repaired on each ship; full also Crew
  repairCrew: 1,
  ambushWeak: 2, // «Ложный флаг» weak: −n to the first big Company Volley
  crossWeak: 1, // «Встречный огонь»: the shot back is Guns − crossWeak in the weak version, Guns + crossFull in the full one
  crossFull: 1,
  relayFull: 2, // «Свистать всех наверх» full: the extra Volley +n and no Reactions
  flagshipFull: 1, // «Флагман ведёт» full: +n more
};

export function l3n(s: GameState, key: string): number {
  return s.redesign?.legend3?.n?.[key] ?? L3_NUMBERS[key];
}

const PIRATES: Side = 'ПИРАТЫ';
const COMPANY: Side = 'КОМПАНИЯ';

function l3(s: GameState): L3State {
  return ((s.r2 ??= {}).l3 ??= {});
}

function turnL3(s: GameState): L3Turn {
  return (s.turn.l3 ??= {});
}

function volleyed(s: GameState, data: GameData, ship: ShipState): boolean {
  return (s.turn.volleys[ship.code] ?? 0) >= shipData(data, ship.code).volleysPerTurn || s.turn.dived.includes(ship.code);
}

/** The kind of the team Legend of the side in this game, or undefined. */
export function l3Kind(s: GameState, side: Side): string | undefined {
  const r = s.redesign?.legend3;
  return r ? (side === PIRATES ? r.p : r.c) : undefined;
}

/** Takes the named cards from the hands of the team's ships (afloat or not) into the discard; returns how many. */
function giveCards(ctx: Ctx, side: Side, cards: string[]): number {
  const { s } = ctx;
  if (new Set(cards).size !== cards.length) throw new RuleError('Одна карта дважды');
  for (const c of cards) {
    const holder = Object.values(s.ships).find((x) => x.side === side && x.hand.includes(c));
    if (!holder) throw new RuleError('Карты нет на руках у команды');
    holder.hand.splice(holder.hand.indexOf(c), 1);
    discard(ctx, c);
  }
  return cards.length;
}

/**
 * The team Legend of the variant, played by the seat's ship in its own turn: a card play of that ship, the charges go
 * back to 0 (as legend2 of rules2.ts).
 */
export function legend3(ctx: Ctx, seat: string, full: boolean, target?: string, cards: string[] = []): void {
  const { s, data } = ctx;
  const rule = s.redesign?.legend2;
  const kinds = s.redesign?.legend3;
  if (!rule || !kinds) throw new RuleError('В этом варианте нет командной Легенды');
  const ship = getShip(s, seat);
  const side = ship.side;
  if (side !== s.active || ship.sunk) throw new RuleError('Командную Легенду играет корабль на плаву в свой ход');
  const need = full ? rule.full : rule.weak;
  if (charges(s, side) < need) throw new RuleError(`Нужно ${need} зарядов`);
  const kind = side === PIRATES ? kinds.p : kinds.c;
  const ally = aliveShips(s, side).find((x) => x.code !== seat);
  const enemy = (code?: string) => {
    if (!code) throw new RuleError('Назовите вражеский корабль');
    const t = getShip(s, code);
    if (t.side === side || t.sunk || t.submerged) throw new RuleError('Нужен вражеский корабль на плаву');
    return t;
  };
  const max = (weak: string, strong: string) => l3n(s, full ? strong : weak);
  let given = 0;
  // Checks first: nothing changes when the engine refuses.
  switch (kind) {
    case 'barrel':
      if (volleyed(s, data, ship)) throw new RuleError('Пороховая бочка — до Залпа этого корабля');
      if (cards.length < 1 || cards.length > max('barrelWeak', 'barrelFull')) throw new RuleError('Столько карт в бочку не положить');
      break;
    case 'reserve':
      if (cards.length < 1 || cards.length > max('reserveWeak', 'reserveFull')) throw new RuleError('Столько карт в резерв не положить');
      break;
    case 'wager':
    case 'fireship':
      enemy(target);
      break;
    case 'hook': {
      const t = enemy(target);
      if (t.pos !== ship.pos) throw new RuleError('Крюк — только на корабль напротив');
      break;
    }
    case 'frigate': {
      const t = getShip(s, target ?? seat);
      if (t.side !== side || t.sunk) throw new RuleError('Фрегат встаёт рядом со своим кораблём на плаву');
      break;
    }
    case 'relay':
    case 'flagship':
      if (volleyed(s, data, ship)) throw new RuleError('Корабль уже дал Залп');
      if (ally && volleyed(s, data, ally) && kind === 'flagship') throw new RuleError('Союзник уже дал Залп');
      break;
  }
  const steps = useCardPlay(ctx, seat, seat);
  s.r2!.charges![side] = 0;
  const t = turnL3(s);
  const st = l3(s);
  switch (kind) {
    case 'barrel':
      given = giveCards(ctx, side, cards);
      s.turn.boost = { ship: seat, n: given };
      break;
    case 'reserve':
      given = giveCards(ctx, side, cards);
      st.reserve = given;
      break;
    case 'wager':
      t.wager = { target: target!, full };
      break;
    case 'ranks':
      st.ranks = { full };
      break;
    case 'hook': {
      t.hook = { target: target!, ship: ally ? seat : '', n: max('hookWeak', 'hookFull') };
      if (!s.turn.noReact.includes(target!)) s.turn.noReact.push(target!);
      // The weak version is the risky one: the hooked enemy hits back +1 at the hooking ship until the Pirates' turn.
      if (!full) st.hookBack = { from: target!, to: seat };
      break;
    }
    case 'line':
      st.line = { full };
      break;
    case 'fireship': {
      // The crew of the fireship: one card from the ally's hand (a lone ship gives its own).
      const giver = ally && ally.hand.length > 0 ? ally : ship;
      const card = cards.find((c) => giver.hand.includes(c)) ?? giver.hand[0];
      if (card) given = giveCards(ctx, side, [card]);
      addFire(ctx, target!, max('fireWeak', 'fireFull'));
      if (full) steps.push({ k: 'damage', ship: target!, track: 'hull', n: l3n(s, 'fireHull'), src: seat });
      break;
    }
    case 'frigate':
      st.frigate = { ship: target ?? seat, hull: max('frigateWeak', 'frigateFull') };
      break;
    case 'byShip':
      byShip(ctx, ship, full);
      break;
    case 'ambush':
    case 'crossfire':
      st.trap = { side, full };
      break;
    case 'relay':
      // The ship gives its Volley to the ally: the ally fires once more (a lone ship fires twice itself).
      s.turn.volleys[seat] = shipData(data, seat).volleysPerTurn;
      if (ally) {
        s.turn.volleys[ally.code] = (s.turn.volleys[ally.code] ?? 0) - 1;
        if (full) s.turn.boost = { ship: ally.code, n: l3n(s, 'relayFull') };
      } else {
        s.turn.volleys[seat] -= 1;
        if (full) s.turn.boost = { ship: seat, n: l3n(s, 'relayFull') };
      }
      break;
    case 'flagship':
      if (ally) {
        s.turn.volleys[seat] = shipData(data, seat).volleysPerTurn;
        t.relay = { ship: ally.code, n: ship.tracks.guns + (full ? l3n(s, 'flagshipFull') : 0), noReact: full };
      } else t.relay = { ship: seat, n: 1, noReact: full };
      break;
  }
  ctx.events.push({ type: 'legend3', side, ship: seat, kind, full, round: s.round, cards: given, target: target ?? null });
  if (steps.length > 0) pushSteps(s, ...steps);
}

/** «Исполнитель задаёт эффект»: which ship plays decides the version. */
function byShip(ctx: Ctx, ship: ShipState, full: boolean): void {
  const { s, data } = ctx;
  const t = turnL3(s);
  switch (ship.code) {
    case 'Ж': // «Лихой манёвр»: no diagonal penalty this turn; full — the joint volley +1 more.
      s.turn.noDiag = true;
      if (full) t.jointPlus = 1;
      return;
    case 'М': // «Греческий огонь»: every Volley of the team sets 1 Fire; full — and +1.
      t.fireAll = true;
      if (full) s.turn.volleyBonus += 1;
      return;
    case 'И': // «Казна флота»: Powder; full — and each ship plays one card more.
      addPowder(ctx, ship.side, l3n(s, 'treasuryWeak'), 'card');
      if (full) for (const x of aliveShips(s, ship.side)) s.turn.limit[x.code] = (s.turn.limit[x.code] ?? 0) + 1;
      return;
    case 'Г': // «Призрачная команда»: each ship repairs Hull; full — and Crew, and a Soul.
      for (const x of aliveShips(s, ship.side)) {
        restore(ctx, x.code, 'hull', l3n(s, 'repairWeak'));
        if (full) restore(ctx, x.code, 'crew', l3n(s, 'repairCrew'));
      }
      if (full) ship.souls = Math.min(shipData(data, ship.code).souls ?? 0, ship.souls + 1);
      return;
  }
}

/** At the start of a team's turn: what the team put on the table in its last turn ends. */
export function l3StartTurn(s: GameState, side: Side): void {
  const st = s.r2?.l3;
  if (!st) return;
  if (side === COMPANY) {
    st.reserve = 0;
    st.ranks = undefined;
    st.line = undefined;
  } else st.hookBack = undefined;
  if (st.trap?.side === side) st.trap = undefined;
  if (st.frigate && getShip(s, st.frigate.ship).sunk) st.frigate = undefined;
}

/**
 * What the variants add to a Volley at `target` (the engine's aim and the bots' estimate): extra damage, no diagonal
 * penalty, no Reactions, or a Volley that cannot be fired at all.
 */
export function l3VolleyMod(s: GameState, shooter: ShipState, target: ShipState): { n: number; noDiag: boolean; noReact: boolean; forbidden: boolean } {
  const out = { n: 0, noDiag: false, noReact: false, forbidden: false };
  if (!s.redesign?.legend3) return out;
  const t = s.turn.l3;
  const st = s.r2?.l3;
  const diagonal = shooter.pos !== target.pos;
  if (t?.wager && t.wager.target === target.code && shooter.side === PIRATES) {
    out.n += l3n(s, 'wagerBonus');
    if (t.wager.full) out.noReact = true;
  }
  if (t?.hook && t.hook.target === target.code && t.hook.ship !== shooter.code) out.n += t.hook.n;
  if (st?.hookBack && st.hookBack.from === shooter.code && st.hookBack.to === target.code) out.n += l3n(s, 'hookBack');
  if (st?.line && shooter.side === PIRATES && diagonal) {
    if (st.line.full) out.forbidden = true;
    else out.n -= l3n(s, 'lineDiag');
  }
  if (st?.ranks && target.side === COMPANY && aliveShips(s, COMPANY).length === 1) out.n -= st.ranks.full ? 2 : 1;
  else if (st?.ranks?.full && target.side === COMPANY) out.n -= l3n(s, 'ranksFull');
  if (t?.relay && t.relay.ship === shooter.code && !t.relay.used) {
    out.n += t.relay.n;
    out.noDiag = true;
    if (t.relay.noReact) out.noReact = true;
  }
  return out;
}

/** The engine's aim (volley.ts): adds the terms of the variants to the declared Volley. */
export function l3Aim(ctx: Ctx, v: VolleyState): void {
  const { s } = ctx;
  if (!s.redesign?.legend3) return;
  const shooter = getShip(s, v.shooter);
  const target = getShip(s, v.target);
  const m = l3VolleyMod(s, shooter, target);
  if (m.n) v.adjust.push({ what: 'Командная Легенда', n: m.n, src: { kind: 'flags' } });
  if (m.noDiag) v.lineNoDiag = true;
  if (m.noReact) v.noReact = true;
  const t = s.turn.l3;
  if (t?.relay && t.relay.ship === shooter.code && !t.relay.used) t.relay.used = true;
  if (t?.jointPlus && v.joint) v.adjust.push({ what: 'Лихой манёвр', n: t.jointPlus, src: { kind: 'flags' } });
}

/** «Линия баталии» in full: why the Pirates cannot fire at this ship now, or null. */
export function l3TargetRefusal(s: GameState, shooter: ShipState, target: ShipState): string | null {
  if (!s.redesign?.legend3) return null;
  return l3VolleyMod(s, shooter, target).forbidden ? 'Линия баталии: по диагонали не стрелять' : null;
}

/** «Линия баталии»: the Pirates do not change places (Regroup, «Меч Тритона») until the Company's next turn. */
export function l3SwapRefusal(s: GameState, side: Side): string | null {
  return side === PIRATES && s.r2?.l3?.line ? 'Линия баталии: Пираты не меняются местами' : null;
}

/**
 * When an enemy Volley is declared at the armed team: «Ложный флаг» (Pirates) — weak: −n to the first big Volley; full:
 * the Volley is cancelled and the target's ally fires back. «Встречный огонь» (Company) — the other ship fires at the
 * shooter before the damage (a sunk shooter does not fire). Returns the steps to put before the Volley's own.
 */
export function l3Declare(ctx: Ctx, v: VolleyState, damage: number): Step[] {
  const { s, data } = ctx;
  const trap = s.r2?.l3?.trap;
  const target = getShip(s, v.target);
  if (!trap || trap.side !== target.side || trap.side === s.active) return [];
  const shooter = getShip(s, v.shooter);
  const ours = aliveShips(s, trap.side).filter((x) => !x.submerged && !x.adrift);
  const answer = ours.find((x) => x.code !== target.code) ?? (ours.includes(target) ? target : undefined);
  if (trap.side === PIRATES) {
    if (!trap.full) {
      // In bot games: spend it on a Volley of 3 or more, or one that would sink.
      if (damage < 3 && damage < target.tracks.hull) return [];
      s.r2!.l3!.trap = undefined;
      v.adjust.push({ what: 'Ложный флаг', n: -l3n(s, 'ambushWeak'), src: { kind: 'reaction', card: 'shield' } });
      ctx.events.push({ type: 'legend3fx', side: trap.side, what: 'ambush', n: l3n(s, 'ambushWeak') });
      return [];
    }
    s.r2!.l3!.trap = undefined;
    v.cancelled = true;
    ctx.events.push({ type: 'legend3fx', side: trap.side, what: 'ambushFull', n: 0 });
    if (!answer || answer.tracks.guns <= 0) return [];
    return [{ k: 'damage', ship: shooter.code, track: shipData(data, answer.code).defaultTrack, n: answer.tracks.guns, src: answer.code }];
  }
  s.r2!.l3!.trap = undefined;
  if (!answer || answer.tracks.guns <= 0 || answer.parley) return [];
  const n = Math.max(0, answer.tracks.guns + (trap.full ? l3n(s, 'crossFull') : -l3n(s, 'crossWeak')));
  ctx.events.push({ type: 'legend3fx', side: trap.side, what: 'crossfire', n });
  return [{ k: 'damage', ship: shooter.code, track: shipData(data, answer.code).defaultTrack, n, src: answer.code }, { k: 'volleyPaid' }];
}

/**
 * A Volley hits a ship of the Company under «Резерв флота», «Фрегат Компании» or «Сомкнуть строй»: the damage is
 * lowered, taken by the frigate or split. Returns true when the damage has been dealt here.
 */
export function l3Hit(ctx: Ctx, v: VolleyState, damage: number): boolean {
  const { s } = ctx;
  const st = s.r2?.l3;
  if (!st || damage <= 0) return false;
  const target = getShip(s, v.target);
  if (target.side !== COMPANY) return false;
  if (st.reserve) {
    // In bot games: the reserve is spent greedily — it burns at the Company's turn anyway.
    const use = Math.min(st.reserve, damage);
    st.reserve -= use;
    damage -= use;
    ctx.events.push({ type: 'legend3fx', side: COMPANY, what: 'reserve', n: use });
  }
  if (st.frigate && st.frigate.ship === target.code && st.frigate.hull > 0) {
    const take = Math.min(st.frigate.hull, damage);
    st.frigate.hull -= take;
    damage -= take;
    ctx.events.push({ type: 'legend3fx', side: COMPANY, what: 'frigate', n: take });
    if (st.frigate.hull <= 0) st.frigate = undefined;
  }
  const ally = aliveShips(s, COMPANY).find((x) => x.code !== target.code && !x.adrift);
  if (st.ranks && ally && v.track === 'hull' && damage > 0) {
    // In bot games: each point goes to the ship with more Hull left (the target first on a tie).
    let a = 0;
    let b = 0;
    for (let i = 0; i < damage; i++) {
      if (ally.tracks.hull - b > target.tracks.hull - a) b++;
      else a++;
    }
    if (b > 0) ctx.events.push({ type: 'legend3fx', side: COMPANY, what: 'ranks', n: b });
    dealDamage(ctx, ally.code, 'hull', b, v.shooter);
    dealDamage(ctx, target.code, 'hull', a, v.shooter);
    return true;
  }
  if (damage <= 0) return true;
  dealDamage(ctx, target.code, v.track, damage, v.shooter);
  return true;
}

/** «Греческий огонь»: every Volley of the team this turn sets 1 Fire on the ship hit. */
export function l3Fire(ctx: Ctx, v: VolleyState): void {
  if (ctx.s.turn.l3?.fireAll && !v.cancelled) addFire(ctx, v.target, 1);
}

/** «Всё или ничего» at the end of the Pirates' turn: the named ship sank — the loot; it did not — the Company's charges. */
export function l3EndTurn(ctx: Ctx, side: Side): void {
  const { s } = ctx;
  const w = s.turn.l3?.wager;
  if (!w || !s.redesign?.legend2) return;
  const ch = (s.r2!.charges ??= {});
  if (getShip(s, w.target).sunk) {
    addPowder(ctx, side, l3n(s, 'wagerLoot'), 'card');
    ch[side] = Math.max(ch[side] ?? 0, l3n(s, 'wagerCharges'));
    ctx.events.push({ type: 'legend3fx', side, what: 'wagerWon', n: l3n(s, 'wagerLoot') });
  } else {
    const other = otherSide(side);
    ch[other] = Math.min(s.redesign.legend2.full, (ch[other] ?? 0) + l3n(s, 'wagerGift'));
    ctx.events.push({ type: 'legend3fx', side, what: 'wagerLost', n: l3n(s, 'wagerGift') });
  }
}
