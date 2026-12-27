// The seeds of «Матч ботов» best to show (the demo video, the exam): plays N games of four bots exactly as the site
// does (LocalGame, the main data) and ranks them by demoScore (src/engine/teamPlay.ts). Open the site with ?seed=N and
// press «Матч ботов» to see the game.
//   npx vite-node scripts/fichi-demo-seeds.ts -- --games 300 --top 10
import raw from '../data/game-data.json';
import { loadGameData } from '../src/engine/data';
import type { MatchSetup } from '../src/engine/match';
import { demoScore, teamReport } from '../src/engine/teamPlay';
import { LocalGame } from '../src/net/local';

const data = loadGameData(raw);
const arg = (name: string, def: number) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : def;
};
const games = arg('games', 300);
const top = arg('top', 10);

const rows = [];
for (let seed = 1; seed <= games; seed++) {
  // As «Матч ботов» of the start screen (src/ui/App.tsx): both teams bots, open hands.
  const setup: MatchSetup = { game: { seed, variant: 'standard' }, players: { ПИРАТЫ: 'bot', КОМПАНИЯ: 'bot' }, openHands: true };
  const g = new LocalGame(data, setup);
  for (let i = 0; i < 10_000 && !g.state.winner; i++) if (!g.botStep()) break;
  const report = teamReport(data, setup, g.actions);
  const s = demoScore(report, g.state.round);
  rows.push({ seed, winner: g.state.winner, rounds: g.state.round, ...s, moments: report.moments.map((m) => m.text) });
}
rows.sort((a, b) => b.score - a.score || a.seed - b.seed);
console.log(`== ${games} матчей ботов, лучшие ${top} для показа (сайт: ?seed=N → «Матч ботов»)`);
for (const r of rows.slice(0, top)) {
  console.log(`\nseed ${r.seed} · очки ${r.score} · победа: ${r.winner} · раундов ${r.rounds}`);
  console.log(`  ${r.parts.join(', ')}`);
  for (const m of r.moments) console.log(`  - ${m}`);
}
