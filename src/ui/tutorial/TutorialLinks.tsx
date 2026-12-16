// «Пройти обучение заново» in the settings (window «Фичи онлайн 2», wave 4): two buttons that open a lesson. The row
// around them belongs to the settings (window «Вид: экраны»); here — only what the buttons do and say.
import type { Lesson } from '../../engine/tutorial';
import { lessonHref, loadLessons } from './lesson';

const LESSONS: { lesson: Lesson; label: string; testid: string }[] = [
  { lesson: 'table', label: 'Первая партия', testid: 'tutorial-table' },
  { lesson: 'sea', label: 'Морская карта', testid: 'tutorial-sea' },
];

/** The buttons of the lessons; a lesson done or skipped is marked (✓ / «пропущено» in the title). */
export function TutorialLinks({ className = '' }: { className?: string }) {
  const marks = loadLessons();
  return (
    <span className={`tutorial-links ${className}`.trim()}>
      {LESSONS.map((x) => (
        <button
          key={x.lesson}
          type="button"
          data-testid={x.testid}
          data-mark={marks[x.lesson]}
          title={marks[x.lesson] === 'done' ? 'Пройдено — можно ещё раз' : marks[x.lesson] === 'skipped' ? 'Пропущено' : undefined}
          onClick={() => location.assign(lessonHref(x.lesson))}
        >
          {x.label}
        </button>
      ))}
    </span>
  );
}
