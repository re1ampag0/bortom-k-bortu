// The checker of the random games itself (scripts/fuzz.ts, scripts/check-games.ts): it must see what it looks for, and a
// short run of every proba keeps the invariants. The long run is `npm run check:games -- --all`.
import { describe, expect, it } from 'vitest';
import { PROBY } from '../src/engine/proby';
import { invariants, lostCards, stuck, fuzzGame } from '../scripts/fuzz';
import { applyAction, createGame } from '../src/engine/engine';
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';

const data = loadGameData(raw);
const start = () => createGame(data, { seed: 5, sea: true }).state;

describe('the checker sees', () => {
  it('a lost card and a doubled one', () => {
    const s = start();
    expect(lostCards(s)).toEqual([]);
    const card = s.ships['Ж'].hand.pop()!;
    expect(lostCards(s)).not.toEqual([]);
    s.ships['Ж'].deck.push(card, card);
    expect(lostCards(s)).not.toEqual([]);
  });

  it('a card in the discard of another ship', () => {
    const s = start();
    s.ships['М'].discard.push(s.ships['Ж'].hand.pop()!);
    expect(lostCards(s)).not.toEqual([]);
  });

  it('a lost sea card', () => {
    const s = start();
    s.sea!.deck.pop();
    expect(lostCards(s)).not.toEqual([]);
  });

  it('a track, the Powder and the Souls out of their limits', () => {
    const breaks: ((s: ReturnType<typeof start>) => void)[] = [
      (s) => (s.ships['И'].tracks.hull = 13),
      (s) => (s.ships['И'].tracks.crew = 0),
      (s) => (s.ships['Г'].souls = 6),
      (s) => (s.teams['ПИРАТЫ'].powder = 9),
      (s) => (s.teams['КОМПАНИЯ'].powder = -1),
      (s) => (s.teams['КОМПАНИЯ'].powder = 0.5),
      (s) => (s.ships['Г'].souls = NaN),
    ];
    const s = start();
    const action = { type: 'endTurn', side: 'ПИРАТЫ' } as const;
    const r = applyAction(s, action, data);
    expect(invariants(s, r.state, action, r.events)).toEqual([]);
    for (const spoil of breaks) {
      const after = structuredClone(r.state);
      spoil(after);
      expect(invariants(s, after, action, r.events), spoil.toString()).not.toEqual([]);
    }
  });

  it('a decision nobody can answer', () => {
    const s = start();
    s.pending = { kind: 'jack', ship: 'Ж' };
    s.ships['Ж'].tracks.hull = 0;
    s.teams['ПИРАТЫ'].powder = 2;
    expect(stuck(s)).toEqual([]);
    s.pending = { kind: 'tortuga', waiting: [] };
    expect(stuck(s)).not.toEqual([]);
  });
});

describe('random games of every proba', () => {
  it.each(PROBY.map((p) => p.id))('%s: 6 games keep the invariants', (id) => {
    for (let g = 1; g <= 6; g++) {
      const r = fuzzGame(g * 104729, (['standard', 'quick', 'first'] as const)[g % 3], undefined, undefined, {
        proby: [id],
        ...(id === 'pole' ? { seaMap: g % 2 ? 'open-sea' : 'hex-windward' } : {}),
      });
      expect(r.failure, `seed ${g * 104729}, действие ${r.at}`).toBeNull();
    }
  }, 60_000);
});
