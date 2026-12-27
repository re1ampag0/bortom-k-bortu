// The proba «Баланс» (docs/rules-2/balans-27-12.md, «Карты»): the weakest cards of the four decks, changed one by one so
// that scripts/balans.ts can measure each of them alone. Numbers and texts over data/game-data.json, which stays as it is.
import type { DataPatch } from './proby';
import type { Card } from './types';

export const BALANS_CARDS: Record<string, { ship: string; card: string; to: Partial<Card> }> = {
  // New numbers.
  guns: {
    ship: 'М',
    card: 'Огонь по орудиям',
    to: { big: 'по Пушкам, +1', text: 'Этот Залп бьёт по <b>Пушкам</b> цели, а не по Корпусу, и наносит <b>+1 урон</b>.', fx: { track: 'guns', dmg: 1 }, v: 1.8 },
  },
  grapeM: {
    ship: 'М',
    card: 'Картечь',
    to: { big: 'по Команде, +1', text: 'Этот Залп бьёт по <b>Команде</b> цели, а не по Корпусу, и наносит <b>+1 урон</b>.', fx: { track: 'crew', dmg: 1 }, v: 1.6 },
  },
  terror: { ship: 'М', card: 'Ужас Карибского моря', to: { cost: 1 } },
  answer: {
    ship: 'Г',
    card: 'Ответ из пучины',
    to: { text: 'Сыграйте после Залпа по вашей команде. Нанесите стрелявшему кораблю <b>2 урона по Команде</b>. Это не Залп.', fx: { r: 'counter', counter: ['crew', 2] } },
  },
  whirl: { ship: 'Г', card: 'Водоворот', to: { cost: 0 } },
  // New decisions.
  chain: {
    ship: 'Ж',
    card: 'Книппели',
    to: {
      big: 'по Парусам, +1',
      text: 'Этот Залп бьёт по <b>Парусам</b> цели, а не по Корпусу, и наносит <b>+1 урон</b>.<br/><b>План:</b> и на этот Залп нельзя отвечать Реакциями.',
      fx: { track: 'sails', dmg: 1, plan: { no_react: true } },
      v: 1.5,
    },
  },
  grapeI: {
    ship: 'И',
    card: 'Картечь',
    to: { big: 'по Команде, за Порох', text: 'Потратьте до 3 Пороха. Этот Залп бьёт по <b>Команде</b> цели и наносит <b>+1 урон за каждый</b> потраченный Порох.', fx: { track: 'crew', paid: true } },
  },
  grapeG: {
    ship: 'Г',
    card: 'Картечь',
    to: { big: 'по Команде, вторым +1', text: 'Этот Залп бьёт по <b>Команде</b> цели, а не по Корпусу. Если цель в этот ход уже получила урон, Залп наносит <b>+1 урон</b>.', fx: { track: 'crew', if_damaged: 1 }, v: 1.7 },
  },
  burst: {
    ship: 'М',
    card: 'Калёные ядра',
    to: { big: '+1 за каждый Пожар', text: 'Этот Залп наносит <b>+1 урон</b> и ещё <b>+1 за каждый Пожар</b> на цели. После Залпа её Пожары гаснут.', fx: { dmg: 1, burst: 1 }, v: 1.6 },
  },
  zombie: {
    ship: 'М',
    card: 'Зомби-офицеры',
    to: { big: 'удар примет Команда', text: 'Залп по Корпусу «Мести» бьёт по её <b>Команде</b>, урон <b>−1</b>.', fx: { r: 'absorb', n: 1, self_only: true }, v: 2 },
  },
};

/** The patch of some of these cards. */
export function balansCards(keys: readonly string[]): DataPatch {
  const decks: NonNullable<DataPatch['decks']> = {};
  for (const key of keys) {
    const c = BALANS_CARDS[key];
    if (!c) throw new Error(`No card «${key}» in BALANS_CARDS`);
    (decks[c.ship] ??= {})[c.card] = c.to;
  }
  return { decks };
}
