// The engine entry point: applyAction(state, action, data) → { state, events }.
// Pure: the input state is not changed; randomness comes from the generator state stored in the game state.
import { dive, sword, treasury, useSoul } from './abilities';
import { choose, playCard } from './cards';
import { cloneState } from './clone';
import { checkGameOver } from './damage';
import { jack, playLegend } from './legends';
import { runQueue } from './queue';
import { legend3, openFlag } from './legend3';
import { legAnswer, legendy } from './legendy';
import { aid } from './team';
import { crewMove, hold, holdShot, legend2, setStance, signal, spot, teamUlt } from './rules2';
import { closeWindow, cover, noReaction, react } from './reactions';
import { mehSettle, mehanika } from './mehaniki';
import { probyData } from './proby';
import { createRng } from './rng';
import { tortuga } from './sea';
import { RuleError, otherSide, type Action, type Ctx, type GameEvent, type GameState, type Pending } from './state';
import { endTurn, extinguish, passCard, regroup, sell } from './turn';
import type { GameData, Side } from './types';
import { volley } from './volley';
import { hookAct, isRange, move, rangeMove } from './field';
import { seaTurn, takeFort } from './seaPlay';

export { createGame, type GameOptions } from './setup';

/** Actions that answer each kind of pending decision; nothing else is allowed meanwhile. */
const ANSWERS: Record<Pending['kind'], Action['type'][]> = {
  reactions: ['react', 'cover', 'holdShot', 'openFlag', 'legendyAnswer', 'noReaction', 'closeWindow'],
  jack: ['jack'],
  tortuga: ['tortuga'],
  choice: ['choose'],
};

const WAITING_FOR: Record<Pending['kind'], string> = {
  reactions: 'противник решает, играть ли Реакции',
  jack: 'Пираты решают, играть ли «Джек ускользает»',
  tortuga: 'команды решают, сколько карт взять на «Тортуге»',
  choice: 'игрок выбирает карты',
};

/** The team gives up: the other team wins at once, whatever the engine was waiting for. */
function concede(ctx: Ctx, side: Side): void {
  if (side !== 'ПИРАТЫ' && side !== 'КОМПАНИЯ') throw new RuleError(`Нет команды «${side}»`);
  const { s } = ctx;
  s.winner = otherSide(side);
  s.pending = null;
  s.queue = [];
  ctx.events.push({ type: 'conceded', side });
  ctx.events.push({ type: 'gameOver', winner: s.winner, reason: 'concede' });
}

export function applyAction(
  state: GameState,
  action: Action,
  mainData: GameData,
): { state: GameState; events: GameEvent[] } {
  const data = probyData(mainData, state.proby);
  if (state.winner) throw new RuleError('Партия окончена');
  if (state.pending && action.type !== 'concede' && !ANSWERS[state.pending.kind].includes(action.type)) {
    throw new RuleError(`Ждём решения: ${WAITING_FOR[state.pending.kind]}`);
  }
  const s = cloneState(state);
  const rng = createRng(s.rng);
  const ctx: Ctx = { s, data, rng, events: [] };

  switch (action.type) {
    case 'volley':
      volley(ctx, action);
      break;
    case 'playCard': {
      const { type: _type, seat, card, ...params } = action;
      playCard(ctx, seat, card, params);
      break;
    }
    case 'choose':
      choose(ctx, action.seat, action.cards);
      break;
    case 'playLegend':
      playLegend(ctx, action.seat, action.target);
      break;
    case 'sell':
      sell(ctx, action.seat, action.card);
      break;
    case 'pass':
      passCard(ctx, action.seat, action.card);
      break;
    case 'regroup':
      regroup(ctx, action.side);
      break;
    case 'extinguish':
      extinguish(ctx, action.seat, action.card);
      break;
    case 'dive':
      dive(ctx, action.ship);
      break;
    case 'sword':
      sword(ctx, action.ship, action.target, action.to);
      break;
    case 'bfHook':
      hookAct(ctx, action.side, action.ship, action.target);
      break;
    case 'seaTurn':
      seaTurn(ctx, action.side, action.ship);
      break;
    case 'seaFort':
      takeFort(ctx, action.side, action.ship);
      break;
    case 'bfMove':
      if (isRange(ctx.s)) rangeMove(ctx, action.side, action.to);
      else move(ctx, action.side, action.ship, action.to, action.pearl);
      break;
    case 'treasury':
      treasury(ctx, action.ship);
      break;
    case 'souls':
      useSoul(ctx, action.ship, action.track);
      break;
    case 'endTurn':
      endTurn(ctx, action.side, action.plans);
      break;
    case 'react':
      react(ctx, action.seat, action.card);
      break;
    case 'cover':
      cover(ctx, action.seat);
      break;
    case 'signal':
      signal(ctx, action.side);
      break;
    case 'spot':
      spot(ctx, action.ship, action.target);
      break;
    case 'legend3':
      legend3(ctx, action.seat, action.full, action.target, action.cards, action.n);
      break;
    case 'legend2':
      legend2(ctx, action.seat, action.full);
      break;
    case 'teamUlt':
      teamUlt(ctx, action.side);
      break;
    case 'crewMove':
      crewMove(ctx, action.from, action.to);
      break;
    case 'hold':
      hold(ctx, action.ship);
      break;
    case 'holdShot':
      holdShot(ctx, action.seat);
      break;
    case 'openFlag':
      openFlag(ctx, action.seat);
      break;
    case 'legendy':
      legendy(ctx, action.seat, action.target, action.power);
      break;
    case 'legendyAnswer':
      legAnswer(ctx, action.seat, action.aim);
      break;
    case 'mehanika':
      mehanika(ctx, action);
      break;
    case 'aid':
      aid(ctx, action.ship);
      break;
    case 'stance':
      setStance(ctx, action.side, action.stance);
      break;
    case 'noReaction':
      noReaction(ctx, action.seat);
      break;
    case 'closeWindow':
      closeWindow(ctx);
      break;
    case 'jack':
      jack(ctx, action.play);
      break;
    case 'tortuga':
      tortuga(ctx, action.side, action.draws);
      break;
    case 'concede':
      concede(ctx, action.side);
      break;
    default:
      throw new RuleError(`Неизвестное действие ${(action as { type: string }).type}`);
  }
  // An answer in the middle of an effect («Джек ускользает» declined in «Гроза»): the rest of the effect comes first, so the
  // last ships of both teams sunk by it make a draw (RULES.md 19.2).
  if (!s.queue[0]?.same) checkGameOver(ctx);
  runQueue(ctx);
  if (s.mk) mehSettle(s);
  s.rng = rng.state;
  return { state: s, events: ctx.events };
}
