// «Что это?» (docs/ideas/online-features.md, ideas 7 and 8): every marker and token on a ship in words — what it is,
// what it does, until when — and the terms of the rules found in any text («Пожар», «Блокада», ★). Living games showed
// that the ship tokens and the markers with stars were not understood. Every text retells a point of RULES.md and names
// it; numbers come from GameData. Only public fields of the state are read: works on any player's view.
import { ABILITY, TRACK_NAME, cardByCode, hasAbility, shipData, startValue, type GameState } from './state';
import type { GameData, Track } from './types';
import { signalText } from './balans';
import { surfaceNoReact } from './perekos';

export interface Note {
  /** fire, under, blockade… or a track. */
  key: string;
  /** «Пожар × 2», «Корпус 5 из ★7». */
  title: string;
  /** What it does, in a sentence or two. */
  text: string;
  /** Until when it lasts; absent — while it is there. */
  until?: string;
  /** The point of RULES.md: «13», «14.8». */
  rule: string;
}

const TRACKS: Track[] = ['hull', 'sails', 'guns', 'crew'];

const TRACK_TEXT: Record<Track, { text: string; rule: string }> = {
  hull: { text: 'Прочность. Корпус 0 — корабль тонет.', rule: '3.2' },
  sails: { text: 'Сколько Реакций корабль может сыграть за ход противника. Паруса 0 — нет Перестроения.', rule: '3.3, 7.2' },
  guns: { text: 'Урон Залпа. Пушки 0 — Залп невозможен.', rule: '3.4, 10.3' },
  crew: { text: 'Сколько карт корабль может сыграть в свой ход (Заряд тоже считается). Не опускается ниже 1.', rule: '3.5, 7.1' },
};

const nick = (data: GameData, code: string) => `«${shipData(data, code).nick}»`;

/** Every marker and token on the ship, in words: the four tracks with their star, the Legend, the statuses. */
export function shipNotes(s: GameState, data: GameData, code: string): Note[] {
  const ship = s.ships[code];
  const notes: Note[] = [];
  if (ship.sunk) {
    notes.push({
      key: 'sunk',
      title: 'Утонул',
      text: 'Особенности больше не действуют, неразыгранная Легенда ушла из игры. Игрок не выбывает: капитан на борту союзника играет 1 карту в ход за его корабль и 1 Реакцию сверх его Парусов.',
      rule: '17',
    });
    return notes;
  }

  for (const track of TRACKS) {
    const start = startValue(data, code, track);
    notes.push({
      key: track,
      title: `${TRACK_NAME[track]} ${ship.tracks[track]} из ★${start}`,
      text: `${TRACK_TEXT[track].text} Звезда на планшете — стартовое значение; Ремонт не поднимает выше неё.`,
      rule: `${TRACK_TEXT[track].rule}, 11.3`,
    });
  }

  if (hasAbility(data, ship, ABILITY.eternalService)) {
    notes.push({
      key: 'souls',
      title: `Души ${ship.souls} из ${shipData(data, code).souls ?? ship.souls}`,
      text: 'За каждый вражеский корабль, получивший от «Голландца» урон по Команде, — 1 Душа. В свой ход 1 Душа = 1 Корпус или 1 Команда «Голландцу» (не выше звезды); Души платят и за некоторые карты.',
      rule: '3.6, 14.7',
    });
  }

  for (const x of s.signals ?? []) {
    if (x.seat !== code) continue;
    notes.push({ key: 'signal', title: `Сигнал: «${cardByCode(data, x.card).name}»`, text: signalText(data, x), until: 'до начала следующего хода Компании', rule: 'проба' });
  }

  if (ship.legend) {
    const legend = cardByCode(data, `${code}-Л`);
    notes.push({
      key: 'legend',
      title: `★ Легенда «${legend.name}»`,
      text: `Ещё не сыграна (на телефоне это ★ у имени). ${legend.big}`,
      until: 'один раз за партию; уходит из игры, если корабль утонул',
      rule: '15',
    });
  }

  if (ship.fires > 0) {
    notes.push({
      key: 'fire',
      title: `Пожар × ${ship.fires}`,
      text: `В начале хода своей команды — ${ship.fires} урона по Корпусу (по 1 за Пожар). Потушить: сбросьте 1 карту с руки — 1 Пожар, сколько угодно раз. Больше ${data.rules.maxFires} Пожаров на корабле не бывает.`,
      until: 'пока не потушат',
      rule: '5.3, 8.4, 13',
    });
  }

  if (ship.submerged) {
    notes.push({
      key: 'under',
      title: 'Под водой',
      text: 'Корабль нельзя выбрать целью Залпа или карты противника, «каждый вражеский корабль» его тоже не задевает; он не играет Реакции и не даёт Залпов. Карты моря действуют как обычно.',
      until: 'всплывает в начале следующего хода Компании',
      rule: '14.8',
    });
  }

  if (ship.surfaced) {
    notes.push({
      key: 'surfaced',
      title: 'Всплыл',
      text: `Первый Залп в этот ход: +${data.rules.surfaceBonus} урона${surfaceNoReact(s) ? ' и без Реакций' : ', ответить на него можно'}.`,
      until: 'до конца этого хода',
      rule: '14.8',
    });
  }

  if (ship.blockaded) {
    notes.push({
      key: 'blockade',
      title: 'Блокада',
      text: 'Нельзя разыгрывать Ремонт и меняться местами: ни Перестроение команды, ни «Меч Тритона», ни другие смены мест.',
      until: 'до конца своего следующего хода',
      rule: '18.10',
    });
  }

  if (ship.parley) {
    notes.push({
      key: 'parley',
      title: 'Право на переговоры',
      text: 'Корабль не даёт никаких Залпов, в том числе дополнительных. Уйти под воду можно.',
      until: 'свой следующий ход',
      rule: '18.15',
    });
  }

  if (ship.voodoo) {
    notes.push({
      key: 'voodoo',
      title: 'Кукла вуду',
      text: `Сыграна ${nick(data, ship.voodoo)}. За каждую карту, сыгранную за этот корабль, — 1 урон по Команде, сразу при розыгрыше.`,
      until: 'свой следующий ход',
      rule: '18.19',
    });
  }

  const mark = s.turn.marks[code] ?? 0;
  if (mark > 0) {
    notes.push({
      key: 'mark',
      title: `Чёрная метка +${mark}`,
      text: `Каждый Залп по этому кораблю в этот ход наносит +${mark} урона.`,
      until: 'до конца этого хода',
      rule: '9.7',
    });
  }

  if (s.turn.noReact.includes(code) || (s.turn.noReactTeam && s.active !== ship.side)) {
    notes.push({
      key: 'noReact',
      title: 'Без Реакций',
      text: 'Корабль не может играть Реакции («Ужас Карибского моря», «Подкуп»); на «Джек ускользает» запрет не действует.',
      until: 'до конца этого хода',
      rule: '12.8',
    });
  }
  return notes;
}

// ——— Terms in a text ———

export interface TermInfo {
  /** The term as the rules write it. */
  term: string;
  text: string;
  rule: string;
}

/**
 * The term, its definition and the stems it is found by in a text (any case ending of Russian). The numbers come from
 * data/game-data.json (Ревизор R-10); the cost of a Volley and the −1 of the diagonal are not in the data (rules 10, 10.5).
 */
const terms = (data: GameData): (TermInfo & { re: string })[] => {
  const { cap, income, first_income: firstIncome } = data.econ;
  const { regroupCost, jointBonus, plansMax } = data.rules;
  const soulsMax = data.ships.find((x) => x.souls)?.souls;
  return [
    { term: 'Порох', re: 'Порох(?:а|у|ом|е)?', text: `Общий ресурс команды, лежит в Трюме (не больше ${cap}). Тратится на Залп (1), Перестроение (${regroupCost}), карты и особенности.`, rule: '6' },
    { term: 'Трюм', re: 'Трюм(?:а|у|ом|е)?', text: `Место Пороха команды. В начале своего хода команда кладёт в Трюм ${income} Пороха (в самый первый ход игры Пираты — ${firstIncome}). Больше ${cap} сгорает.`, rule: '5.2, 6.2' },
    { term: 'Залп', re: 'Залп(?:а|у|ом|е|ы|ов|ам|ами|ах)?', text: `Выстрел корабля, раз в ход за 1 Порох: урон = Пушки, −1 по диагонали, +${jointBonus} совместный, ± Заряд и карты. Без Заряда бьёт по Корпусу.`, rule: '10' },
    { term: 'Заряд', re: 'Заряд(?:а|у|ом|е|ы|ов|ам|ами|ах)?', text: 'Карта, которую играют вместе с Залпом: меняет урон или шкалу. Считается в лимит Команды.', rule: '10.1' },
    { term: 'Реакция', re: 'Реакци(?:я|и|ю|ей|ям|ями|ях)', text: 'Карта в ход противника — ответ на его Залп или карту. Каждый корабль — не больше Реакций, чем его Паруса.', rule: '12' },
    { term: 'Пожар', re: 'Пожар(?:а|у|ом|е|ы|ов|ам|ами|ах)?', text: 'В начале хода своей команды — 1 урон по Корпусу за каждый Пожар. Тушится сбросом карты с руки.', rule: '5.3, 8.4, 13' },
    { term: 'Перестроение', re: 'Перестроени(?:е|я|ю|ем)', text: `Раз в ход команда меняет свои корабли местами за ${regroupCost} Порох. Нельзя при Парусах 0, «Штиле» и «Блокаде».`, rule: '8.3' },
    { term: 'Легенда', re: 'Легенд(?:а|ы|е|у|ой|ам|ами|ах)?', text: 'Особая карта корабля, одна на партию, играется по правилам своего типа. На телефоне несыгранная Легенда — ★.', rule: '15' },
    { term: 'Планы', re: 'План(?:ы|ов|ам|ами|ах)', text: `Карты «Жемчужины», отложенные в конце хода рубашкой вверх (не больше ${plansMax}). Считаются картами в руке; у некоторых карт есть бонус «План:».`, rule: '14.1' },
    { term: 'Блокада', re: 'Блокад(?:а|ы|е|у|ой)', text: 'Корабль до конца своего следующего хода не ремонтируется и не меняется местами.', rule: '18.10' },
    { term: 'Под водой', re: 'Под водой|под воду|под водой', text: '«Голландец» вместо Залпа уходит под воду: его нельзя выбрать целью, Пожары гаснут; всплывает в начале следующего хода Компании.', rule: '14.8' },
    { term: 'Души', re: 'Душ(?:а|и|у|ой|ам|ами|ах)?', text: `Ресурс «Голландца» (до ${soulsMax}): за урон по Команде врага; 1 Душа = 1 Корпус или 1 Команда.`, rule: '3.6, 14.7' },
    { term: 'Корпус', re: 'Корпус(?:а|у|ом|е)?', text: 'Прочность корабля. Корпус 0 — корабль тонет.', rule: '3.2' },
    { term: 'Паруса', re: 'Парус(?:а|ам|ами|ах|ов)', text: 'Сколько Реакций корабль может сыграть за ход противника.', rule: '3.3' },
    { term: 'Пушки', re: 'Пуш(?:ки|ек|кам|ками|ках)', text: 'Урон Залпа. Пушки 0 — Залп невозможен.', rule: '3.4' },
    { term: 'Команда', re: 'Команд(?:а|ы|е|у|ой)', text: 'Шкала корабля: сколько карт он может сыграть в свой ход. Не ниже 1.', rule: '3.5' },
    { term: 'Ремонт', re: 'Ремонт(?:а|у|ом|е)?', text: 'Восстановление шкал. Не поднимает шкалу выше звезды — стартового значения.', rule: '11.3' },
    { term: 'Диагональ', re: 'диагонал(?:ь|и|ью)|по диагонали', text: 'Залп по кораблю не напротив: −1 урона.', rule: '10.5, 10.6' },
    { term: 'Совместный залп', re: 'совместн(?:ый|ого|ому|ым) залп(?:а|у|ом)?', text: `Второй корабль команды стреляет в этот ход по той же цели, что и первый: +${jointBonus} урона, раз в ход.`, rule: '10.7' },
    { term: 'Карта моря', re: 'карт(?:а|ы|у|ой) моря|Колод(?:а|ы|у) моря', text: 'Событие раунда: открывается в начале раунда. «Сразу» — срабатывает один раз; «Весь раунд» — действует до следующей карты моря.', rule: '4.2, 16' },
    { term: 'Это не Залп', re: 'Это не Залп', text: 'Карта сама наносит урон: на неё не действуют диагональ, совместный залп, Реакции на Залп и модификаторы Залпа.', rule: '9.6' },
    { term: '★', re: '★', text: 'На планшете звезда — стартовое значение шкалы и предел Ремонта. На телефоне ★ у имени корабля — Легенда ещё не сыграна.', rule: '2.3, 3.1, 15' },
  ];
};

const LETTER = '\\p{L}';
const termRes = (data: GameData) =>
  terms(data).map((t) => ({ info: { term: t.term, text: t.text, rule: t.rule }, re: new RegExp(`(?<!${LETTER})(?:${t.re})(?!${LETTER})`, 'gu') }));

/** All the terms the site explains, with the numbers of these data. */
export function termList(data: GameData): TermInfo[] {
  return terms(data).map((t) => ({ term: t.term, text: t.text, rule: t.rule }));
}

export interface TermSpan {
  /** Index of the first character in the text and the length. */
  start: number;
  length: number;
  info: TermInfo;
}

/**
 * The terms found in a text, in the order of the text, without overlaps (the longer match wins: «совместный залп»
 * over «залп»). The interface underlines them and shows `info` on a tap.
 */
export function findTerms(text: string, data: GameData): TermSpan[] {
  const found: TermSpan[] = [];
  for (const { info, re } of termRes(data)) {
    re.lastIndex = 0;
    for (let m = re.exec(text); m; m = re.exec(text)) found.push({ start: m.index, length: m[0].length, info });
  }
  found.sort((a, b) => a.start - b.start || b.length - a.length);
  const out: TermSpan[] = [];
  let end = 0;
  for (const span of found) {
    if (span.start < end) continue;
    out.push(span);
    end = span.start + span.length;
  }
  return out;
}
