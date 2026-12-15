// Window «Механики и командная игра» (docs/rules-2/team-ideas.md, false-flag-3.md): the variants of the window, shared by
// scripts/sim-rules2.ts («--config <name>») and scripts/smart-bots-2.ts («--config mh:<name>»). Bot games only.
import type { Redesign } from '../src/engine/state';
import { FULL, L4_NUMBERS } from './battlefield-configs';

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
};
