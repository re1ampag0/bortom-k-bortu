// «Фичи онлайн 2», item 5: «Матч ботов» for a show (the exam, the demo video). The seeds come from demoScore over 300
// bot matches (scripts/fichi-demo-seeds.ts): 29, 224, 271 — Legends, «Джек ускользает», turns of the battle, a ship
// lost by each team. The captions are the key moments of teamPlay.ts, each shown once its action has been played.
import type { MatchSetup } from './match';
import type { Moment, TeamReport } from './teamPlay';

export const SHOW_SEEDS = [29, 224, 271] as const;

/** The match of the show: as «Матч ботов» of the start screen — four bots, open hands, without hints. */
export function showSetup(seed: number): MatchSetup {
  return { game: { seed, variant: 'standard' }, players: { ПИРАТЫ: 'bot', КОМПАНИЯ: 'bot' }, openHands: true, hints: false };
}

/** «?show» — the first seed, «?show=224» — that one (any number), anything else — not a show. */
export function showSeedOf(search: string): number | null {
  const p = new URLSearchParams(search);
  if (!p.has('show')) return null;
  const v = p.get('show') ?? '';
  if (v === '') return SHOW_SEEDS[0];
  return /^\d{1,9}$/.test(v) ? Number(v) : null;
}

/** The moments already played by the first `played` actions of the record, in the order of the game. */
export function momentsPlayed(report: TeamReport, played: number): Moment[] {
  return report.moments.filter((m) => m.action < played);
}
