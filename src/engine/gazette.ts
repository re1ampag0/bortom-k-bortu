// «Свежие газеты» (docs/ideas/fishki-sayta-27-12.md, idea 2; proba «sayt»): two papers about one finished game. The
// numbers, the ships and the order are the game's (the record, replayed); only the tone lies. The phrases are data
// (data/gazette.json); which variant is printed follows from the seed, so everyone at the table reads the same papers.
import { replay, type MatchSetup } from './match';
import { cardByCode, shipData, type Action } from './state';
import { teamReport } from './teamPlay';
import type { GameData, Side } from './types';

export type Voice = Record<string, string | string[]> & { name: string; motto: string };
export type GazettePhrases = Record<Side, Voice>;

export interface Paper {
  side: Side;
  name: string;
  motto: string;
  headline: string;
  items: string[];
}

type FactKind = 'sunk' | 'best' | 'legend' | 'jack' | 'miss' | 'lead';

/** Something that happened, good for `side`. */
export interface Fact {
  kind: FactKind;
  side: Side;
  action: number;
  round: number;
  /** The ship that did it; for `sunk` — the ship on the bottom. */
  ship: string;
  foe?: string;
  n?: number;
  card?: string;
}

/* The side of a fact is whose deed it is; of a miss — the ship that fired. */
const SIDES: Side[] = ['ПИРАТЫ', 'КОМПАНИЯ'];
const other = (side: Side): Side => (side === 'ПИРАТЫ' ? 'КОМПАНИЯ' : 'ПИРАТЫ');
/** News items of a paper, without the advertisement. */
export const NEWS = 6;

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX'];

/** The facts of the game both papers write about, and the Powder each Hold let burn. */
export function gazetteFacts(data: GameData, setup: MatchSetup, actions: Action[]): { facts: Fact[]; burned: Record<Side, number> } {
  const facts: Fact[] = [];
  const burned: Record<Side, number> = { ПИРАТЫ: 0, КОМПАНИЯ: 0 };
  const best: Partial<Record<Side, Fact>> = {};
  replay(data, setup, actions, ({ after, events }, action) => {
    const round = after.round;
    for (const e of events) {
      if (e.type === 'powderGained') burned[e.side] += e.burned;
      else if (e.type === 'sunk') facts.push({ kind: 'sunk', side: other(after.ships[e.ship].side), action, round, ship: e.ship });
      else if (e.type === 'jackEscaped') facts.push({ kind: 'jack', side: after.ships[e.ship].side, action, round, ship: e.ship });
      else if (e.type === 'legendPlayed') facts.push({ kind: 'legend', side: after.ships[e.seat].side, action, round, ship: e.seat, card: e.card });
      else if (e.type === 'volleyCancelled') facts.push({ kind: 'miss', side: after.ships[e.ship].side, action, round, ship: e.ship, foe: e.target });
      else if (e.type === 'hit') {
        const side = after.ships[e.ship].side;
        if (e.damage > 0 && e.damage > (best[side]?.n ?? 0)) best[side] = { kind: 'best', side, action, round, ship: e.ship, foe: e.target, n: e.damage };
      }
    }
  });
  for (const side of SIDES) if (best[side]) facts.push(best[side]);
  // The last turn of the battle only: the paper has no room for every swing.
  const lead = teamReport(data, setup, actions).moments.filter((m) => m.kind === 'lead').at(-1);
  if (lead) facts.push({ kind: 'lead', side: lead.side, action: lead.action, round: lead.round, ship: '' });
  return { facts, burned };
}

/** Within one action: the shot before the ship it sank. */
const TOLD: FactKind[] = ['legend', 'miss', 'best', 'jack', 'sunk', 'lead'];

/** What a paper prints: the losses, the best Volleys and «Джек» always; then a Legend, a miss, the turn of the battle. */
function choose(facts: Fact[]): Fact[] {
  const rank: FactKind[] = ['sunk', 'jack', 'best', 'legend', 'miss', 'lead'];
  const count: Partial<Record<FactKind, number>> = {};
  const limit: Partial<Record<FactKind, number>> = { legend: 2, miss: 2 };
  return facts
    .map((f, i) => ({ f, i }))
    .sort((a, b) => rank.indexOf(a.f.kind) - rank.indexOf(b.f.kind) || a.i - b.i)
    .filter(({ f }) => (count[f.kind] = (count[f.kind] ?? 0) + 1) <= (limit[f.kind] ?? 9))
    .slice(0, NEWS)
    .sort((a, b) => a.f.action - b.f.action || TOLD.indexOf(a.f.kind) - TOLD.indexOf(b.f.kind))
    .map(({ f }) => f);
}

const hash = (text: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h ^ (h >>> 15)) >>> 0;
};

/** Both papers of a finished game, the winner's first. */
export function gazettes(data: GameData, setup: MatchSetup, actions: Action[], phrases: GazettePhrases): Paper[] {
  const end = replay(data, setup, actions);
  const { facts, burned } = gazetteFacts(data, setup, actions);
  const nick = (code?: string) => (code ? `«${shipData(data, code).nick}»` : '');
  const afloat = (side: Side) => Object.values(end.ships).filter((x) => x.side === side && !x.sunk).length;
  const news = choose(facts);

  const paper = (side: Side): Paper => {
    const voice = phrases[side];
    const used: Record<string, number> = {};
    /** A phrase of the kind; the next one of the same kind in this paper is another one. */
    const phrase = (kind: string, fill: Record<string, string | number> = {}): string => {
      const list = voice[kind];
      if (!Array.isArray(list) || list.length === 0) throw new Error(`Газета «${voice.name}»: нет фраз «${kind}»`);
      const n = (used[kind] = (used[kind] ?? -1) + 1);
      return list[(hash(`${setup.game.seed}:${side}:${kind}`) + n) % list.length].replace(/\{(\w+)\}/g, (_, key: string) => String(fill[key] ?? ''));
    };
    const w = end.winner;
    const kind = w === side ? (afloat(side) < 2 ? 'winClose' : 'win') : w === 'НИЧЬЯ' || w === null ? 'draw' : afloat(other(side)) < 2 ? 'loseClose' : 'lose';
    const headline = phrase(kind);
    const items = news.map((f) =>
      phrase(`${f.kind}${f.side === side ? 'Our' : 'Foe'}`, {
        r: ROMAN[f.round] ?? f.round,
        n: f.n ?? '',
        ship: nick(f.ship),
        foe: nick(f.foe),
        to: f.foe ? `«${shipData(data, f.foe).nickDative}»` : '',
        card: f.card ? cardByCode(data, f.card).name : '',
      }),
    );
    if (burned[side] > 0) items.push(phrase('burned', { n: burned[side] }));
    if (items.length < 3) items.push(phrase('calm'));
    items.push(phrase('ads'));
    return { side, name: voice.name, motto: voice.motto, headline, items };
  };
  return (end.winner === 'КОМПАНИЯ' ? [...SIDES].reverse() : SIDES).map(paper);
}

/** The paper as plain text for a chat. */
export const paperText = (p: Paper): string => [`«${p.name}»`, p.headline.toUpperCase(), '', ...p.items].join('\n');
