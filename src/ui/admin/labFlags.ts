// «Админка → Лаборатория → Флаги правил» (window «Фичи онлайн 2», item 3): the rule flags of the redesign proposals as
// toggles of a set, turned into the Redesign of the bot games. The flags are those of the console runs, from the same
// constants, so a set of flags here plays the same games as its console config:
//   набор 09.12 + Легенда команды + «Последний бой» = `npm run sim:rules2 -- --config full`;
//   all three + морская карта = `npx vite-node scripts/sea-map-sim.ts --variant zK --map <id>` (the field of the setup
//   option «Морская карта», seaGameRedesign).
import { SET_0912 } from '../../engine/rules2';
import { SEA_MAPS, seaMapFile } from '../../engine/seaMaps';
import { seaGameRedesign } from '../../engine/seaPlay';
import type { Redesign } from '../../engine/state';
import { FULL } from '../../../scripts/battlefield-configs';

export interface LabFlags {
  /** «Командная Легенда», free manoeuvre, «Месть» answers; the bots skip the regroup trick (TRICK of the configs). */
  set0912: boolean;
  /** Legend 4 of the window «Поле боя»: «На абордаж всей командой» / «Удар из глубины» (needs the team Legend). */
  legend: boolean;
  /** «Последний бой» (+1, by Guns) of FULL. */
  lastStand: boolean;
  /** The id of the sea map; '' — the usual table. */
  sea: string;
}

export const NO_FLAGS: LabFlags = { set0912: false, legend: false, lastStand: false, sea: '' };

export const FLAG_INFO: { id: 'set0912' | 'legend' | 'lastStand'; name: string; note: string }[] = [
  { id: 'set0912', name: 'Набор 09.12', note: 'Командная Легенда, свободный Манёвр, ответ «Мести»' },
  { id: 'legend', name: 'Легенда команды', note: '«На абордаж всей командой» / «Удар из глубины»; без набора 09.12 включает его Командную Легенду' },
  { id: 'lastStand', name: '«Последний бой»', note: 'при Корпусе 0 корабль воюет до конца хода своей команды, Залпы +1' },
];

export interface LabMap {
  id: string;
  name: string;
  /** Only zone maps are played (seaStartsOf); cell grids come with «Поле и мир 2». */
  playable: boolean;
}

/** The built-in maps in the order of the setup screen. */
export function labMaps(): LabMap[] {
  return Object.keys(SEA_MAPS).map((id) => {
    const f = seaMapFile(id);
    return { id, name: f.name, playable: f.grid === 'zones' };
  });
}

/** The Redesign and the skipped bot choices of a set of flags; no flags — the main game (undefined). */
export function flagsRedesign(f: LabFlags): { redesign?: Redesign; botOff: string[] } {
  const r: Redesign = {};
  const botOff: string[] = [];
  if (f.set0912) {
    Object.assign(r, SET_0912);
    botOff.push('trick:regroup');
  }
  if (f.legend) {
    r.legend2 ??= SET_0912.legend2;
    r.legend3 = FULL.legend3;
  }
  if (f.lastStand) r.survival = FULL.survival;
  if (f.sea) r.field = seaGameRedesign(f.sea).field;
  return Object.keys(r).length > 0 ? { redesign: r, botOff } : { botOff };
}

/** The flags in words for the results: «набор 09.12, Легенда команды, карта «Архипелаг»». */
export function flagsText(f: LabFlags): string {
  const on = FLAG_INFO.filter((x) => f[x.id]).map((x) => x.name);
  if (f.sea) on.push(`морская карта «${seaMapFile(f.sea).name}»`);
  return on.join(', ');
}

/** The console command that plays the same games (for the check «совпадает с консолью»), or null. */
export function consoleCommand(f: LabFlags, games: number, seed: number): string | null {
  const tail = `--games ${games} --seed ${seed}`;
  if (f.set0912 && f.legend && f.lastStand) return f.sea ? `npx vite-node scripts/sea-map-sim.ts --variant zK --map ${f.sea} ${tail}` : `npm run sim:rules2 -- --config full ${tail}`;
  if (!f.sea && !f.set0912 && !f.legend && !f.lastStand) return `npm run sim:rules2 -- --config main ${tail}`;
  return null;
}
