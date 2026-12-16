// Window «Механики и командная игра» (docs/rules-2/team-ideas.md, false-flag-3.md): the variants of the window, shared by
// scripts/sim-rules2.ts («--config <name>») and scripts/smart-bots-2.ts («--config mh:<name>»). Bot games only.
import { SET_0912 } from '../src/engine/rules2';
import type { Redesign } from '../src/engine/state';
import { FULL, L4_NUMBERS } from './battlefield-configs';
import { seaRedesign } from './pole-mir-configs';

export interface MehConfig {
  name: string;
  off?: string[];
  redesign?: Redesign;
}

const OFF = ['trick:regroup'];
/** «Ложный флаг» 3: the flag at any Company Volley at its ship (the author's edit of 09.12). */
export const FF3_NUMBERS: Record<string, number> = { ...L4_NUMBERS, ambushAsk: 1, ambushOpenAt: 4 };

export const MEH_CONFIGS: Record<string, MehConfig> = {
  mhFull: { name: 'FULL: набор 09.12 + абордаж / удар из глубины + Последний бой', off: OFF, redesign: FULL },
  // ---- Task 2: who dives.
  mhDutch: { name: 'FULL, «Удар из глубины» только «Голландцем»', off: OFF, redesign: { ...FULL, legend3: { ...FULL.legend3!, n: { ...L4_NUMBERS, depthDutch: 1 } } } },
  // ---- Task 1: «Ложный флаг» 3 instead of the boarding.
  mhFlag: { name: 'FULL, у Пиратов «Ложный флаг» 3', off: OFF, redesign: { ...FULL, legend3: { p: 'ambush', c: 'depth', n: FF3_NUMBERS } } },
  // ---- Task 4: team mechanics over FULL (docs/rules-2/team-ideas.md).
  mhAid: { name: 'FULL + И1 «Плотники союзнику» (вместо Залпа +2 Корпуса союзнику)', off: OFF, redesign: { ...FULL, team: { aid: 2 } } },
  mhAid1: { name: 'FULL + И1 «Плотники союзнику» +1 Корпус', off: OFF, redesign: { ...FULL, team: { aid: 1 } } },
  mhAidP: { name: 'FULL + И1 «Плотники союзнику» +2 Корпуса за 1 Порох', off: OFF, redesign: { ...FULL, team: { aid: 2, aidCost: 1 } } },
  mhAidOnlyP: { name: 'И1, но плотников зовут только Пираты (замер, кому выгодно)', off: [...OFF, 'aid:КОМПАНИЯ'], redesign: { ...FULL, team: { aid: 2 } } },
  mhAidOnlyC: { name: 'И1, но плотников зовёт только Компания (замер)', off: [...OFF, 'aid:ПИРАТЫ'], redesign: { ...FULL, team: { aid: 2 } } },
  mhAidC: { name: 'FULL + И1 «Плотники союзнику» +2 Корпуса, помогающий −1 Команда', off: OFF, redesign: { ...FULL, team: { aid: 2, aidCrew: 1 } } },
  mhAid1C: { name: 'FULL + И1 +1 Корпус, помогающий −1 Команда', off: OFF, redesign: { ...FULL, team: { aid: 1, aidCrew: 1 } } },
  // ---- After the critic of 15.12 (docs/rules-2/legend4-reviews/team-kritik.md).
  mhAidG: { name: 'И1 после Критика: плотники чинят на Пушки помогающего − 1, только корабль, который может стрелять', off: OFF, redesign: { ...FULL, team: { aid: 2, aidByGuns: true } } },
  mhCrewCap: { name: 'И3 после Критика: общий лимит, но один корабль — не больше своей Команды + 1', off: OFF, redesign: { ...FULL, team: { sharedCrew: true, sharedCap: 1 } } },
  mhSignal: { name: 'FULL + И2 «Сигнал цели» (каждый следующий Залп по первой цели +1)', off: OFF, redesign: { ...FULL, team: { signal: true } } },
  mhCrew: { name: 'FULL + И3 «Одна команда на двоих» (общий лимит карт)', off: OFF, redesign: { ...FULL, team: { sharedCrew: true } } },
  mhSquad: { name: 'FULL + И4 «Залп эскадры» (два корабля одним Залпом, 1 Порох)', off: OFF, redesign: { ...FULL, team: { squadron: true } } },
  mhFree: { name: 'FULL + И5 «Подносчики» (второй Залп по первой цели — без Пороха вместо +1)', off: OFF, redesign: { ...FULL, team: { freeSecond: true } } },
  // ---- Round 2 (board, 15.12): FULL «both strong» 33,5 — candidates in numbers that remove rules (docs/rules-2/full-strong.md).
  mhK1: { name: 'FULL, «Последний бой» без +1 к Залпам горящего', off: OFF, redesign: { ...FULL, survival: { lastStand: { volley: 0, gunsOnly: true } } } },
  mhK2: { name: 'FULL, «Последний бой» без «бить по Пушкам» (горящий — не цель)', off: OFF, redesign: { ...FULL, survival: { lastStand: { volley: 1 } } } },
  mhK3: { name: 'FULL, «Удар из глубины» полная — 2 вместо 3', off: OFF, redesign: { ...FULL, legend3: { ...FULL.legend3!, n: { ...L4_NUMBERS, depthFull: 2 } } } },
  // ---- Wave 3 (docs/rules-2/perekos-pravki.md): edits of «Погружение» 14.8 over the MAIN game (no set 09.12, no Legend).
  mhMain: { name: 'Основная игра (опора 46,5 %)', off: [], redesign: {} },
  mhP1: { name: 'П1: Погружение стоит 1 Порох', off: [], redesign: { perekos: { diveCost: 1 } } },
  mhP1b: { name: 'П1′: Погружение стоит 2 Пороха', off: [], redesign: { perekos: { diveCost: 2 } } },
  mhP2: { name: 'П2: первый Залп после Всплытия — обычный', off: [], redesign: { perekos: { surfaceFlat: true } } },
  mhP2a: { name: 'П2а: после Всплытия без +1 (Реакций по-прежнему нет)', off: [], redesign: { perekos: { surfaceNoBonus: true } } },
  mhP2b: { name: 'П2б: после Всплытия +1, но на него можно ответить Реакцией', off: [], redesign: { perekos: { surfaceReact: true } } },
  mhP3: { name: 'П3: под водой Пожары не гаснут', off: [], redesign: { perekos: { diveKeepsFires: true } } },
  mhP12: { name: 'П1 + П2', off: [], redesign: { perekos: { diveCost: 1, surfaceFlat: true } } },
  mhNoDive: { name: 'Замер: основная игра, боты не ныряют', off: ['dive'], redesign: {} },
  // ---- Wave 4 (docs/rules-2/perekos-pravki.md, «Второй рычаг»): what else gives the strong Company its edge, with no dive.
  // Each switches one Company trick off for the base bot (and so for the rollouts); the strong bot is banned it by «^<kind>».
  mhND_Heart: { name: 'Замер без нырка: и без «Сердца Дейви Джонса»', off: ['dive', 'heart'], redesign: {} },
  mhND_Treas: { name: 'Замер без нырка: и без «Казны Компании»', off: ['dive', 'treasury'], redesign: {} },
  mhND_Leg: { name: 'Замер без нырка: и без Легенд Компании («Армада», «Кракен»)', off: ['dive', 'legend:И', 'legend:Г'], redesign: {} },
  // Candidate second-lever edits, each with П2б (the wave-3 recommendation) and alone.
  mhR1: { name: 'Р1 + П2б: в Трюме Компании на старте 2 Пороха (вместо 4)', off: [], redesign: { perekos: { surfaceReact: true, secondStart: 2 } } },
  mhR1x: { name: 'Р1′ + П2б: в Трюме Компании на старте 3 Пороха', off: [], redesign: { perekos: { surfaceReact: true, secondStart: 3 } } },
  mhR2: { name: 'Р2 + П2б: Залп по «Сердцу Дейви Джонса» стоит 2 Пороха', off: [], redesign: { perekos: { surfaceReact: true, heartCost: 2 } } },
  mhR2a: { name: 'Р2а + П2б: на Залп по «Сердцу Дейви Джонса» Заряд не играют', off: [], redesign: { perekos: { surfaceReact: true, heartNoCharge: true } } },
  mhR2b: { name: 'Р2б + П2б: за «Сердце Дейви Джонса» «Голландец» теряет 2 Команды', off: [], redesign: { perekos: { surfaceReact: true, heartCrew: 2 } } },
  mhR3: { name: 'Р3 + П2б: «Казна Компании» стоит 3 Пороха', off: [], redesign: { perekos: { surfaceReact: true, treasuryCost: 3 } } },
  mhR4: { name: 'Р4 + П2б: в первый ход Пираты кладут 3 Пороха, как все (уходит исключение 5.2)', off: [], redesign: { perekos: { surfaceReact: true, firstIncome: 3 } } },
  mhR4only: { name: 'Р4 без П2б (замер)', off: [], redesign: { perekos: { firstIncome: 3 } } },
  mhR23: { name: 'Р2а + Р3 + П2б: Сердце без Заряда, Казна за 3 Пороха', off: [], redesign: { perekos: { surfaceReact: true, heartNoCharge: true, treasuryCost: 3 } } },
  mhND_Start3: { name: 'Замер без нырка: Компания начинает с 3 Порохами (вместо 4)', off: ['dive'], redesign: { perekos: { secondStart: 3 } } },
  mhS1: { name: 'Р6 + П2б: продать карту — раз в ход на команду (флаг Ботов holes.sellPerTeam)', off: [], redesign: { perekos: { surfaceReact: true }, holes: { sellPerTeam: true } } },
  mhS2: { name: 'Р5 + П2б: продать карту можно, только если в Трюме меньше 4 Пороха', off: [], redesign: { perekos: { surfaceReact: true, sellBelow: 4 } } },
  mhL1: { name: 'Р7 + П2б: Легенду-Приказ можно разыграть не раньше 2-го раунда', off: [], redesign: { perekos: { surfaceReact: true, legendFrom: 2 } } },
  mhL1x: { name: 'Р7′ + П2б: Легенду-Приказ — не раньше 3-го раунда', off: [], redesign: { perekos: { surfaceReact: true, legendFrom: 3 } } },
  mhL2: { name: 'Р8 + П2б: «Армада Компании» стоит 3 Пороха', off: [], redesign: { perekos: { surfaceReact: true, legendExtra: { И: 1 } } } },
  mhL3: { name: 'Р8′ + П2б: «Кракен» стоит 4 Души', off: [], redesign: { perekos: { surfaceReact: true, legendExtra: { Г: 1 } } } },
  mhSo: { name: 'Р9 + П2б: Души восстанавливают только Команду «Голландца», не Корпус', off: [], redesign: { perekos: { surfaceReact: true, soulsCrewOnly: true } } },
  mhL1So: { name: 'Р7 + Р9 + П2б: Легенды со 2-го раунда, Души — только Команда', off: [], redesign: { perekos: { surfaceReact: true, legendFrom: 2, soulsCrewOnly: true } } },
  mhL1S2: { name: 'Р7 + Р5 + П2б: Легенды со 2-го раунда, продают, если в Трюме < 4', off: [], redesign: { perekos: { surfaceReact: true, legendFrom: 2, sellBelow: 4 } } },
  mhL1only: { name: 'Р7 без П2б (замер)', off: [], redesign: { perekos: { legendFrom: 2 } } },
  mhR1only: { name: 'Р1 без П2б (замер)', off: [], redesign: { perekos: { secondStart: 2 } } },
  mhR2only: { name: 'Р2 без П2б (замер)', off: [], redesign: { perekos: { heartCost: 2 } } },
  // ---- Task 5: the recommended set of the window.
  mhRec: { name: 'Набор окна: FULL, «Ложный флаг» 3 + «Удар из глубины» («Голландец»), «Залп эскадры»', off: OFF, redesign: { ...FULL, legend3: { p: 'ambush', c: 'depth', n: { ...FF3_NUMBERS, depthDutch: 1 } }, team: { squadron: true } } },
  mhRecNoLb: { name: 'Набор окна без «Последнего боя» (для мерки 58,0 / 44,2)', off: OFF, redesign: { ...SET_0912, legend3: { p: 'ambush', c: 'depth', n: { ...FF3_NUMBERS, depthDutch: 1 } }, team: { squadron: true } } },
  mhPairNoLb: { name: '«Ложный флаг» 3 + «Удар из глубины» («Голландец») без «Последнего боя»', off: OFF, redesign: { ...SET_0912, legend3: { p: 'ambush', c: 'depth', n: { ...FF3_NUMBERS, depthDutch: 1 } } } },
  // ---- Task 3: the mechanics on the sea map of «Поле и мир» (zones, variant zJ), base FULL.
  ...seaConfigs(),
};

/** The window's sets on the sea map: FULL (as «Поле и мир» measures it) and the recommended set of the window. */
function seaConfigs(): Record<string, MehConfig> {
  const pair = { ...FULL, legend3: { p: 'ambush' as const, c: 'depth' as const, n: { ...FF3_NUMBERS, depthDutch: 1, depthReach: 1 } } };
  const out: Record<string, MehConfig> = {};
  for (const map of ['open-sea', 'fort-strait']) {
    const tag = map === 'open-sea' ? 'Open' : 'Fort';
    out[`mhSea${tag}`] = { name: `Зоны zK, ${map}: FULL`, off: OFF, redesign: seaRedesign('zK', map, FULL) };
    out[`mhSea${tag}Pair`] = { name: `Зоны zK, ${map}: флаг 3 + удар из глубины («Голландец», в выстреле)`, off: OFF, redesign: seaRedesign('zK', map, pair) };
    out[`mhSea${tag}Squad`] = { name: `Зоны zK, ${map}: флаг 3 + «Голландец» + «Залп эскадры»`, off: OFF, redesign: seaRedesign('zK', map, { ...pair, team: { squadron: true } }) };
  }
  return out;
}
