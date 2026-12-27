// The proba «Баланс» (docs/rules-2/balans-27-12.md, «Карты»): the cards neither bot plays, changed one by one so that
// scripts/balans.ts can measure each of them alone. Numbers and texts over data/game-data.json, which stays as it is.
import type { DataPatch } from './proby';
import type { Card } from './types';

export const BALANS_CARDS: Record<string, { ship: string; card: string; to: Partial<Card> }> = {
  // New numbers.
  guns: {
    ship: 'М',
    card: 'Огонь по орудиям',
    to: { big: 'и −1 Пушка', text: 'Этот Залп бьёт по Корпусу, как обычно, и ещё наносит <b>1 урон по Пушкам</b>.', fx: { also: ['guns', 1] }, v: 1.8 },
  },
  grapeM: {
    ship: 'М',
    card: 'Картечь',
    to: { big: 'и −2 Команды', text: 'Этот Залп бьёт по Корпусу, как обычно, и ещё наносит <b>2 урона по Команде</b>.', fx: { also: ['crew', 2] }, v: 1.8 },
  },
  coverM: {
    ship: 'М',
    card: 'Прикрыть бортом',
    to: { text: 'Сыграйте, когда противник объявил Залп по союзнику. Залп попадает в ваш корабль, урон <b>−2</b>.', fx: { r: 'redirect', n: 2 }, v: 2 },
  },
  both: { ship: 'Ж', card: 'Залп с обоих бортов', to: { cost: 0 } },
  marines: {
    ship: 'И',
    card: 'Морская пехота',
    to: {
      big: 'Залп −1, Команда цела',
      text: 'Залп по любому вашему кораблю слабее на <b>1</b>. Урон по <b>Команде</b> от этого Залпа или карты отмените целиком. Если это был абордаж, нападавший корабль теряет <b>1 Команду</b>.',
      fx: { r: 'cancel_crew', cards: true, boarding: ['crew', 1], n: 1 },
    },
  },
  // New decisions.
  chain: {
    ship: 'Ж',
    card: 'Книппели',
    to: { big: 'и −2 Паруса', text: 'Этот Залп бьёт по Корпусу, как обычно, и ещё наносит <b>2 урона по Парусам</b>.', fx: { also: ['sails', 2] }, v: 1.6 },
  },
  burst: {
    ship: 'М',
    card: 'Калёные ядра',
    to: { big: '+1 за каждый Пожар', text: 'Этот Залп наносит <b>+1 урон</b> и ещё <b>+1 за каждый Пожар</b> на цели. После Залпа её Пожары гаснут.', fx: { dmg: 1, burst: 1 }, v: 1.6 },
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
