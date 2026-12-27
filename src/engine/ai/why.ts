// Stream «Боты» (docs/tasks/boty.md, item 3): «почему бот так сходил» — one line for an important move of a bot, said in
// the event `botWhy` and shown under the move in the log (LogLine.why). It is not a trace of the bot's search but the reason a
// person at the table would see: it is made only of what everybody sees (viewFor with no seats: no hands, no Plans, no
// decks), so it cannot tell a hidden card, whatever level the bot is. Moves whose reason would tell one (a card passed,
// sold, put into a Plan, «без Реакции») have no line. No React, no Node API, no DOM.
import { TRACK_DATIVE } from '../hints';
import { createRng } from '../rng';
import { isSea, seaReach } from '../seaPlay';
import { TRACK_MIN, aliveShips, cardByCode, otherSide, planFx, shipData, startValue, type Action, type Ctx, type GameEvent, type GameState } from '../state';
import type { GameData, Op, Track } from '../types';
import { viewFor } from '../view';
import { volleyDamage } from '../volley';

/** What a lost track costs its ship, for a reader who does not know the rules by heart. */
const TRACK_WHY: Record<Exclude<Track, 'hull'>, string> = {
  crew: 'меньше Команды — меньше карт за ход',
  guns: 'меньше Пушек — слабее его Залпы',
  sails: 'меньше Парусов — меньше Реакций',
};

/** The reason of the bot's `action` in `before`, or null. `events` — what the action brought. */
export function whyMove(data: GameData, before: GameState, action: Action, events: readonly GameEvent[]): string | null {
  // Only what everybody at the table sees, whoever asks.
  const s = viewFor(before, []);
  const nick = (code: string) => `«${shipData(data, code).nick}»`;
  const gen = (code: string) => `«${shipData(data, code).nickGenitive}»`;
  const hull = (code: string) => s.ships[code].tracks.hull;
  const hurt = (code: string) => `Корпус ${hull(code)} из ${startValue(data, code, 'hull')}`;
  switch (action.type) {
    case 'volley': {
      const e = events.find((x) => x.type === 'volley');
      if (e?.type !== 'volley') return null;
      const foes = aliveShips(s, s.ships[e.target].side).filter((x) => !x.submerged);
      if (e.track === 'hull' && e.damage >= hull(e.target)) return `${nick(e.target)} может утонуть: Корпус ${hull(e.target)}, а в Залпе ${e.damage}`;
      if (e.charge && cardByCode(data, e.charge).fx.fire) return 'Заряд подожжёт цель: Пожар жжёт Корпус каждый ход';
      if (e.joint) return `союзник уже бил по этой цели: второй Залп сильнее на ${data.rules.jointBonus}`;
      if (e.track !== 'hull') {
        // At its lowest the track passes the damage on to the Hull (RULES.md 6).
        if (s.ships[e.target].tracks[e.track] <= TRACK_MIN[e.track]) return `по ${TRACK_DATIVE[e.track]} бить уже нечего: урон уйдёт в Корпус`;
        return TRACK_WHY[e.track];
      }
      const other = foes.find((x) => x.code !== e.target);
      if (!other) return null;
      if (hull(e.target) < other.tracks.hull) return `у ${gen(e.target)} Корпуса меньше: ${hull(e.target)} против ${other.tracks.hull} у ${gen(other.code)}`;
      if (!e.diagonal && other.pos !== s.ships[e.ship].pos) return isSea(s) ? `${nick(e.target)} рядом: Залп в упор` : `${nick(e.target)} стоит напротив: урон полный`;
      return null;
    }
    case 'playCard': {
      const c = cardByCode(data, action.card);
      const from = events.find((x) => x.type === 'cardPlayed');
      const me = from?.type === 'cardPlayed' ? from.ship : action.seat;
      return cardWhy(planFx(c.fx, false).ops ?? [], me, action.target, action.ship);
    }
    case 'playLegend':
      return cardWhy(cardByCode(data, `${action.seat}-Л`).fx.ops ?? [], action.seat, action.target);
    case 'react': {
      const v = s.volley;
      const r = cardByCode(data, action.card).fx.r;
      if (!v) return null;
      const tgt = s.ships[v.target];
      const dmg = volleyDamage({ s, data, rng: createRng(1), events: [] } as Ctx, v);
      if (r === 'counter') return `отвечает «${shipData(data, v.shooter).nickDative}» за Залп`;
      if (v.track === 'hull' && dmg >= tgt.tracks.hull) return `без ответа ${nick(v.target)} утонет: Корпус ${tgt.tracks.hull}, а в Залпе ${dmg}`;
      if (r === 'cancel_charge') return 'снимает Заряд с этого Залпа';
      if (r === 'redirect') return s.ships[action.seat].tracks.hull > tgt.tracks.hull ? `у ${gen(v.target)} Корпуса меньше: удар примет другой борт` : null;
      if (dmg >= 2) return `в Залпе ${dmg} урона — стоит ответить`;
      return null;
    }
    case 'jack':
      return action.play && s.pending?.kind === 'jack' ? `иначе ${nick(s.pending.ship)} утонет` : null;
    case 'regroup': {
      // The place of the weaker ship: out of the line of the stronger Guns.
      const own = aliveShips(s, action.side);
      const foes = aliveShips(s, otherSide(action.side)).filter((x) => !x.submerged);
      if (own.length !== 2 || foes.length === 0) return null;
      const weak = own[0].tracks.hull <= own[1].tracks.hull ? own[0] : own[1];
      const facing = foes.find((x) => x.pos === weak.pos);
      const across = foes.find((x) => x.pos !== weak.pos);
      if (!facing || facing.tracks.guns <= (across?.tracks.guns ?? 0)) return null;
      return `у ${gen(weak.code)} ${hurt(weak.code)}: уходит от Пушек ${gen(facing.code)}`;
    }
    case 'sword': {
      const m = s.ships[action.ship];
      // The sea map has no «напротив»: the Sword brings a ship within the reach of the Guns.
      if (isSea(s)) return action.target && seaReach(s, m, s.ships[action.target]) === 2 ? `иначе Залп до ${gen(action.target)} не достанет` : null;
      const t = aliveShips(s, otherSide(m.side)).filter((x) => x.pos !== m.pos && !x.submerged).sort((a, b) => a.tracks.hull - b.tracks.hull)[0];
      return t ? `${nick(t.code)} (${hurt(t.code)}) теперь напротив: урон будет полным` : null;
    }
    case 'dive':
      return `прячется от Залпов: ${hurt(action.ship)}`;
    case 'souls': {
      const now = s.ships[action.ship].tracks[action.track];
      const full = startValue(data, action.ship, action.track);
      const what = action.track === 'hull' ? hurt(action.ship) : `${TRACK_LABEL[action.track]} ${now} из ${full}`;
      return now < full ? `тратит Душу на ремонт: ${what}` : null;
    }
    case 'treasury':
      return 'платит Порохом за ещё одну карту в этот ход';
    default:
      return null;
  }

  /** The first reason among the operations of an Order, a Repair or a Legend. */
  function cardWhy(ops: readonly Op[], me: string, target?: string, ship?: string): string | null {
    const side = s.ships[me].side;
    const foes = aliveShips(s, otherSide(side)).filter((x) => !x.submerged);
    const ally = aliveShips(s, side).find((x) => x.code !== me)?.code;
    const powder = s.teams[side].powder;
    const t = target && s.ships[target] ? target : undefined;
    const toHull = ops.filter((o) => o[0] === 'dmg' && o[2] === 'hull').reduce((n, o) => n + Number(o[3]), 0);
    for (const op of ops) {
      switch (op[0]) {
        case 'dmg': {
          const track = op[2] as Track;
          if (op[1] === 'all') return foes.length > 1 ? 'достаёт сразу оба вражеских корабля' : null;
          if (t && toHull >= hull(t)) return `${nick(t)} может утонуть: Корпус ${hull(t)}, а карта снимает ${toHull}`;
          if (track !== 'hull') return TRACK_WHY[track];
          return t ? `у ${gen(t)} ${hurt(t)}, карта снимает ${toHull}` : null;
        }
        case 'fire':
          return 'Пожар жжёт Корпус каждый ход, пока его не потушат';
        case 'repair_self':
          return repair(me);
        case 'repair_ally':
          return ally ? repair(ally) : null;
        case 'repair_track':
        case 'repair_named':
          return repair(me, op[1] as Track);
        case 'repair_track_any':
          return repair(ship ?? me, op[1] as Track);
        case 'powder':
          if (powder <= 3) return `Пороха мало: было ${powder}`;
          break;
        case 'rob':
          return s.teams[otherSide(side)].powder > 0 ? 'Порох врага переходит к нам' : null;
        case 'parley':
          return t ? `${nick(t)} пропустит свой Залп (Пушки: ${s.ships[t].tracks.guns})` : null;
        case 'no_repair':
          return t && hull(t) < startValue(data, t, 'hull') ? `${nick(t)} не сможет чиниться: ${hurt(t)}` : null;
        case 'voodoo':
          return 'каждая сыгранная карта будет стоить врагу Команды';
        case 'no_react_team':
          return 'чтобы враг не ответил на Залпы';
        case 'team_volley_bonus':
          return 'до Залпов: каждый ударит сильнее';
        case 'mark':
          return t ? `до Залпов: каждый Залп по цели ${nick(t)} станет сильнее` : null;
        case 'extra_volley_free':
          return 'ещё один Залп в этот ход';
        case 'extra_plays':
        case 'ally_extra_plays':
          return 'ещё карты в этот ход';
        case 'bottle':
          return t ? `${nick(t)}: Корпус ${hull(t)} — уже помещается в бутылку` : null;
      }
    }
    return null;
  }

  function repair(code: string, track: Track = 'hull'): string | null {
    const now = s.ships[code].tracks[track];
    const full = startValue(data, code, track);
    if (track === 'hull') return now < full ? `у ${gen(code)} ${hurt(code)}: пора чинить` : null;
    return now < full ? `возвращает потерянное: ${TRACK_LABEL[track]} ${now} из ${full}` : null;
  }
}

const TRACK_LABEL: Record<Exclude<Track, 'hull'>, string> = { crew: 'Команда', guns: 'Пушки', sails: 'Паруса' };

/** The events of a bot's action with the reason at the end, when there is one. A failure here never stops the game. */
export function withWhy(data: GameData, before: GameState, action: Action, events: GameEvent[]): GameEvent[] {
  let text: string | null = null;
  try {
    text = whyMove(data, before, action, events);
  } catch {
    // A rule tried by the simulations that this file does not know: the move goes without its reason.
  }
  return text ? [...events, { type: 'botWhy', text }] : events;
}
