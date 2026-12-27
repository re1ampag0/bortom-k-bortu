// The flow «Баланс», 27.12 (docs/rules-2/balans-27-12.md): the variants of the sides, for scripts/balans.ts.
import { BALANS_CARDS, balansCards } from '../src/engine/balansCards';
import type { DataPatch } from '../src/engine/proby';
import type { Redesign } from '../src/engine/state';

export interface BalansConfig {
  name: string;
  redesign?: Redesign;
  data?: DataPatch;
  /** What the bots skip (BotOff). */
  off?: string[];
}

const TRICK = ['trick:regroup'];
/** «Подставить борт» of the Pirates only: in the Company's turn, free with the Pearl afloat, no Sails limit. */
const DODGE: Redesign = { sideCover: { cost: 1, pearlFree: true, lone: 1, side: 'ПИРАТЫ', free: true } };
/** The author's set as the task names it: no Regroup but the manoeuvre between the Volleys, «Месть» answers, the Powder with the sea card. */
const SET4: Redesign = { maneuver: 'free', revengeShot: true, balans: { lateRegroup: true, roundPowder: true } };

export const BALANS: Record<string, BalansConfig> = {
  main: { name: 'Сейчас (правила 0.3)' },
  p7: { name: '1. Р7: Легенды-Приказы не раньше 2-го раунда', redesign: { perekos: { legendFrom: 2 } } },
  p2b7: { name: '2. П2б + Р7: и на Залп после всплытия можно ответить', redesign: { perekos: { surfaceReact: true, legendFrom: 2 } } },
  sig1: { name: '3. «Сигнал»: в 1-м раунде Легенды Компании объявляют за ход', redesign: { balans: { signal: 'first' } } },
  sigA: { name: '3а. «Сигнал» всегда', redesign: { balans: { signal: 'always' } } },
  set4: { name: '4. Набор 09.12: манёвр между Залпами, ответ «Мести», Порох вместе с морем', redesign: SET4, off: TRICK },
  set4np: { name: '4а. Он же без «Порох вместе с морем»', redesign: { ...SET4, balans: { lateRegroup: true } }, off: TRICK },
  dodge: { name: '5. Пираты перестраиваются в чужой ход: подставить другой борт', redesign: DODGE },
  dodgeSig1: { name: '5 + 3', redesign: { ...DODGE, balans: { signal: 'first' } } },
  dodgeSigA: { name: '5 + 3а', redesign: { ...DODGE, balans: { signal: 'always' } } },
  dodgeP2b: { name: '5 + 3а + П2б', redesign: { ...DODGE, perekos: { surfaceReact: true }, balans: { signal: 'always' } } },
  dodgeP2b7: { name: '5 + 3а + П2б + Р7', redesign: { ...DODGE, perekos: { surfaceReact: true, legendFrom: 2 }, balans: { signal: 'always' } } },
  dodge0SigA: { name: '5 + 3а, одинокий корабль уходит из-под борта бесплатно', redesign: { sideCover: { ...DODGE.sideCover!, lone: 0 }, balans: { signal: 'always' } } },
  dodge0P2b: { name: '5 + 3а + П2б, одинокий корабль уходит из-под борта бесплатно', redesign: { sideCover: { ...DODGE.sideCover!, lone: 0 }, perekos: { surfaceReact: true }, balans: { signal: 'always' } } },
  ram1: { name: 'Меч: столкнуть, по 1 Корпусу', redesign: { balans: { swordRam: 1 } } },
  ram2: { name: 'Меч: столкнуть, по 2 Корпуса', redesign: { balans: { swordRam: 2 } } },
  swordShot: { name: 'Меч: «Месть» отвечает выстрелом на Перестроение', redesign: { revengeShot: true } },
};

// «c-<card>»: one card of the proba alone on the main rules.
for (const key of Object.keys(BALANS_CARDS)) BALANS[`c-${key}`] = { name: `Карта: ${BALANS_CARDS[key].card}`, data: balansCards([key]) };

// The sides with every changed card: the candidates of the proba.
const ALL = balansCards(Object.keys(BALANS_CARDS));
BALANS.allCards = { name: 'Все правки карт на правилах 0.3', data: ALL };
for (const key of ['dodgeSigA', 'dodge0SigA', 'dodgeP2b', 'dodge0P2b']) BALANS[`${key}Cards`] = { ...BALANS[key], name: `${BALANS[key].name} + карты`, data: ALL };
