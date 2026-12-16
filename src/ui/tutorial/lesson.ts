// «Обучение первой партией» (window «Фичи онлайн 2», wave 4): the address, the game of the lesson and what the device
// remembers (done or skipped). The steps themselves — src/engine/tutorial.ts; the bubble — Coach.tsx.
import type { MatchSetup } from '../../engine/match';
import type { Lesson } from '../../engine/tutorial';
import { seedFrom, urlSeedText } from '../seed';

/** «?tutorial=1» (or «?tutorial») — the first game; «?tutorial=sea» — the sea map. Null — no lesson. */
export function lessonFromUrl(search: string = typeof location === 'undefined' ? '' : location.search): Lesson | null {
  const q = new URLSearchParams(search);
  if (!q.has('tutorial')) return null;
  const v = q.get('tutorial');
  return v === 'sea' ? 'sea' : v === '0' || v === 'off' ? null : 'table';
}

/** The address of a lesson (from the settings and the menu): the same page with «?tutorial=…». */
export function lessonHref(lesson: Lesson): string {
  return `${location.pathname}?tutorial=${lesson === 'sea' ? 'sea' : '1'}`;
}

/** The map of the sea lesson: the strait with the fort has a reef, currents and a fort (docs/rules-2/sea-map.md). */
export const SEA_LESSON_MAP = 'fort-strait';

/**
 * The game of a lesson: the player is the Pirates (they move first), the bots are the Company; «Быстрый бой» (RULES.md
 * 20.2: the game ends when the first ship sinks) — a first game of ~15 minutes with every step of a turn; the sea deck
 * on (the hint «Карта моря раунда»), the Legends off (one thing less for the first time); hints on. The ships stand
 * «Жемчужина» left, «Месть» right, so the hints name them in the order the player sees.
 */
export function lessonSetup(lesson: Lesson, search: string = typeof location === 'undefined' ? '' : location.search): MatchSetup {
  const seedText = new URLSearchParams(search).get('seed') ?? urlSeedText();
  return {
    game: {
      seed: seedFrom(seedText),
      variant: 'quick',
      sea: true,
      legends: false,
      positions: { ПИРАТЫ: ['Ж', 'М'] },
      ...(lesson === 'sea' ? { seaMap: SEA_LESSON_MAP } : {}),
    },
    players: { ПИРАТЫ: 'human', КОМПАНИЯ: 'bot' },
    openHands: false,
    hints: true,
  };
}

const KEY = 'bortom-k-bortu.tutorial';
export type LessonMark = 'done' | 'skipped';

export function loadLessons(): Partial<Record<Lesson, LessonMark>> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

export function markLesson(lesson: Lesson, mark: LessonMark): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...loadLessons(), [lesson]: mark }));
  } catch {
    // Private mode: nothing is remembered, the lesson is still reachable by its address.
  }
}
