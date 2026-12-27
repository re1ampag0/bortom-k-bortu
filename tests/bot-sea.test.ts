// Stream «Боты», docs/tasks/boty.md, item 6: the bots on the sea map. What the logs of the games showed (27.12): one
// Volley of twenty did nothing at all, and the reasons spoke of ships «напротив», which the sea map does not have.
import { describe, expect, it } from 'vitest';
import type { BotLevel } from '../src/engine/ai/levels';
import { cardByCode } from '../src/engine/state';
import { LocalGame } from '../src/net/local';
import { data } from './helpers';

function played(seaMap: string, bots: BotLevel, proby: string[], games: number) {
  const empty: string[] = [];
  const reasons: string[] = [];
  let volleys = 0;
  for (let seed = 1; seed <= games; seed++) {
    const g = new LocalGame(data, { game: { seed, seaMap, proby }, players: { ПИРАТЫ: 'bot', КОМПАНИЯ: 'bot' }, openHands: true, bots });
    for (let i = 0; i < 3000 && !g.state.winner; i++) {
      const n = g.actions.length;
      g.botStep();
      const last = g.last;
      if (g.actions.length === n || last?.action.type !== 'volley') continue;
      const e = last.events.find((x) => x.type === 'volley');
      if (e?.type !== 'volley') continue;
      volleys++;
      // A Charge of fire is worth its Volley without damage.
      if (e.damage <= 0 && !(last.action.charge && cardByCode(data, last.action.charge).fx.fire)) empty.push(`seed ${seed}: ${last.action.ship} → ${last.action.target}`);
    }
    expect(g.state.winner).toBeTruthy();
    reasons.push(...g.log.flatMap((x) => x.why ?? []));
  }
  return { empty, reasons, volleys };
}

describe('the bots on the sea map', () => {
  it.each([
    ['open-sea', 'normal', ['pole']],
    ['fort-strait', 'normal', []],
    ['fort-strait', 'skilled', ['pole']],
  ] as const)('%s, «%s», proby %j: no Volley for nothing, no «напротив» in the reasons', (map, level, proby) => {
    const { empty, reasons, volleys } = played(map, level, [...proby], 12);
    expect(volleys).toBeGreaterThan(80);
    expect(empty).toEqual([]);
    expect(reasons.length).toBeGreaterThan(50);
    expect(reasons.filter((x) => x.includes('напротив'))).toEqual([]);
  });
});
