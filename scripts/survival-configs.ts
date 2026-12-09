// The window «Живучесть»: the variants of scripts/sim-survival.ts, shared with scripts/smart-bots.ts. Bot games only.
import { SET_0912 } from '../src/engine/rules2';
import type { Redesign } from '../src/engine/state';

export interface Config {
  name: string;
  off?: string[];
  rules?: Record<string, number>;
  econ?: Record<string, number>;
  redesign?: Redesign;
}

export const TRICK = ['trick:regroup'];

/** Variants of the window (src/engine/survival.ts). `set` — the author's set of 09.12 for the compatibility runs. */
export const CONFIGS: Record<string, Config> = {
  main: { name: 'Основная игра (как на сайте)' },
  set: { name: 'Набор 09.12', off: TRICK, redesign: SET_0912 },
  // ---- Variants, one at a time over the main game.
  app1: { name: 'Сближение: в 1-м раунде Залпы −1', redesign: { survival: { approach: { rounds: 1, volley: 1 } } } },
  app2: { name: 'Сближение: в 1-м раунде Залпы −1, без совместного залпа, Легенды-Приказы со 2-го раунда', redesign: { survival: { approach: { rounds: 1, volley: 1, noJoint: true, legendFrom: 2 } } } },
  app3: { name: 'Сближение: в 1-м раунде без совместного залпа, Легенды-Приказы со 2-го раунда', redesign: { survival: { approach: { rounds: 1, volley: 0, noJoint: true, legendFrom: 2 } } } },
  appL: { name: 'Сближение: только Легенды-Приказы со 2-го раунда', redesign: { survival: { approach: { rounds: 1, volley: 0, legendFrom: 2 } } } },
  tow1: { name: 'Буксир: союзник отдаёт 2 Корпуса, корабль остаётся с 2 (раз за партию на команду)', redesign: { survival: { tow: { hull: 2, allyHull: 2, powder: 0, cards: 0, per: 'team' } } } },
  tow2: { name: 'Буксир: 2 Пороха, корабль остаётся с 1 (раз за партию на команду)', redesign: { survival: { tow: { hull: 1, allyHull: 0, powder: 2, cards: 0, per: 'team' } } } },
  tow3: { name: 'Буксир: союзник сбрасывает 2 карты и 1 Порох, Корпус 2 (раз за партию на корабль)', redesign: { survival: { tow: { hull: 2, allyHull: 0, powder: 1, cards: 2, per: 'ship' } } } },
  last: { name: 'Последний бой: при Корпусе 0 корабль воюет до конца хода своей команды', redesign: { survival: { lastStand: { volley: 0 } } } },
  last1: { name: 'Последний бой, его Залпы +1', redesign: { survival: { lastStand: { volley: 1 } } } },
  wound: { name: 'Раненый зверь: Залпы по кораблю с Корпусом ≤3 −1, пока союзник на плаву', redesign: { survival: { wounded: { hull: 3, guard: 1, fury: 0 } } } },
  wound4: { name: 'Раненый зверь: Залпы по кораблю с Корпусом ≤4 −1, пока союзник на плаву', redesign: { survival: { wounded: { hull: 4, guard: 1, fury: 0 } } } },
  fury: { name: 'Раненый зверь (ярость): Залпы корабля с Корпусом ≤3 +1', redesign: { survival: { wounded: { hull: 3, guard: 0, fury: 1 } } } },
  cross: { name: 'Перекрёстный огонь: +1 второму кораблю за другую цель (вместо совместного залпа)', redesign: { survival: { crossfire: { split: 1, focus: 0 } } } },
  cross2: { name: 'Перекрёстный огонь: +1 за другую цель, −1 за ту же', redesign: { survival: { crossfire: { split: 1, focus: 1 } } } },
  prize: { name: 'Добыча: +1 Порох за каждый вражеский корабль, задетый Залпом за ход', redesign: { survival: { prize: 1 } } },
  strike4: { name: 'Спустить флаг: Корпус команды 4 и меньше — сдаётся', redesign: { survival: { strike: 4 } } },
  strike6: { name: 'Спустить флаг: Корпус команды 6 и меньше — сдаётся', redesign: { survival: { strike: 6 } } },
  // ---- Combinations.
  lastApp: { name: 'Последний бой + Сближение (−1, без совместного, Легенды со 2-го)', redesign: { survival: { lastStand: { volley: 0 }, approach: { rounds: 1, volley: 1, noJoint: true, legendFrom: 2 } } } },
  last1App: { name: 'Последний бой (+1) + Сближение', redesign: { survival: { lastStand: { volley: 1 }, approach: { rounds: 1, volley: 1, noJoint: true, legendFrom: 2 } } } },
  lastApp1: { name: 'Последний бой + Сближение (только Залпы −1)', redesign: { survival: { lastStand: { volley: 0 }, approach: { rounds: 1, volley: 1 } } } },
  towApp: { name: 'Буксир (2 Корпуса союзника) + Сближение', redesign: { survival: { tow: { hull: 2, allyHull: 2, powder: 0, cards: 0, per: 'team' }, approach: { rounds: 1, volley: 1, noJoint: true, legendFrom: 2 } } } },
  towLast: { name: 'Буксир (2 Корпуса союзника) + Последний бой', redesign: { survival: { tow: { hull: 2, allyHull: 2, powder: 0, cards: 0, per: 'team' }, lastStand: { volley: 0 } } } },
  lastWound: { name: 'Последний бой + Раненый зверь (≤4, −1)', redesign: { survival: { lastStand: { volley: 0 }, wounded: { hull: 4, guard: 1, fury: 0 } } } },
  lastCross: { name: 'Последний бой + Перекрёстный огонь', redesign: { survival: { lastStand: { volley: 0 }, crossfire: { split: 1, focus: 0 } } } },
  crossApp: { name: 'Перекрёстный огонь + Сближение', redesign: { survival: { crossfire: { split: 1, focus: 0 }, approach: { rounds: 1, volley: 1, legendFrom: 2 } } } },
  woundApp: { name: 'Раненый зверь (≤4) + Сближение', redesign: { survival: { wounded: { hull: 4, guard: 1, fury: 0 }, approach: { rounds: 1, volley: 1, noJoint: true, legendFrom: 2 } } } },
  // ---- With the set of 09.12 (team Legend, free manoeuvre, «Месть» answers): compatibility.
  setLast1: { name: 'Набор 09.12 + Последний бой (+1)', off: TRICK, redesign: { ...SET_0912, survival: { lastStand: { volley: 1 } } } },
  setLast: { name: 'Набор 09.12 + Последний бой', off: TRICK, redesign: { ...SET_0912, survival: { lastStand: { volley: 0 } } } },
  setLastWound: { name: 'Набор 09.12 + Последний бой + Раненый зверь (≤4)', off: TRICK, redesign: { ...SET_0912, survival: { lastStand: { volley: 0 }, wounded: { hull: 4, guard: 1, fury: 0 } } } },
  setLastApp1: { name: 'Набор 09.12 + Последний бой + Сближение (Залпы −1)', off: TRICK, redesign: { ...SET_0912, survival: { lastStand: { volley: 0 }, approach: { rounds: 1, volley: 1 } } } },
  setTowApp: { name: 'Набор 09.12 + Буксир + Сближение', off: TRICK, redesign: { ...SET_0912, survival: { tow: { hull: 2, allyHull: 2, powder: 0, cards: 0, per: 'team' }, approach: { rounds: 1, volley: 1, noJoint: true, legendFrom: 2 } } } },
  // ---- After the first review: the burning ship can be disarmed; the wounded ship is covered by the ally's choice.
  lastG: { name: 'Последний бой (+1), горящего можно бить только по Пушкам', redesign: { survival: { lastStand: { volley: 1, gunsOnly: true } } } },
  lastG0: { name: 'Последний бой (без +1), горящего можно бить только по Пушкам', redesign: { survival: { lastStand: { volley: 0, gunsOnly: true } } } },
  woundC: { name: 'Раненый зверь: союзник прикрывает огнём (Корпус ≤4, 1 Порох + 1 Реакция союзника, −1)', redesign: { survival: { wounded: { hull: 4, guard: 1, fury: 0, cost: 1 } } } },
  lastGWoundC: { name: 'Последний бой (+1, по Пушкам) + Раненый зверь (прикрыть огнём за 1 Порох)', redesign: { survival: { lastStand: { volley: 1, gunsOnly: true }, wounded: { hull: 4, guard: 1, fury: 0, cost: 1 } } } },
  lastGApp1: { name: 'Последний бой (+1, по Пушкам) + Сближение (Залпы −1 в 1-м раунде)', redesign: { survival: { lastStand: { volley: 1, gunsOnly: true }, approach: { rounds: 1, volley: 1 } } } },
  towApp1: { name: 'Буксир + Сближение (только Залпы −1)', redesign: { survival: { tow: { hull: 2, allyHull: 2, powder: 0, cards: 0, per: 'team' }, approach: { rounds: 1, volley: 1 } } } },
  setLastG: { name: 'Набор 09.12 + Последний бой (+1, по Пушкам)', off: TRICK, redesign: { ...SET_0912, survival: { lastStand: { volley: 1, gunsOnly: true } } } },
  setLastGWoundC: { name: 'Набор 09.12 + Последний бой (+1, по Пушкам) + прикрыть огнём', off: TRICK, redesign: { ...SET_0912, survival: { lastStand: { volley: 1, gunsOnly: true }, wounded: { hull: 4, guard: 1, fury: 0, cost: 1 } } } },
  setLastGApp1: { name: 'Набор 09.12 + Последний бой (+1, по Пушкам) + Сближение', off: TRICK, redesign: { ...SET_0912, survival: { lastStand: { volley: 1, gunsOnly: true }, approach: { rounds: 1, volley: 1 } } } },
  two: { name: 'Две команды у пушек: одинокий корабль с капитаном союзника даёт 2 Залпа', redesign: { survival: { twoCrews: { volleys: 2 } } } },
};

