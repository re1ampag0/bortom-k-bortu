// «Легенда рядом» (proba «legenda-ryadom», src/engine/legendNow.ts): the first thing the window of a ship says — the charge
// of its Legend and what it would do right now; under it the place of the Legend of the team (rules under a flag).
import type { LegendNow } from '../../../engine/legendNow';
import './legend-strip.css';

export function LegendStrip({ list }: { list: LegendNow[] }) {
  if (list.length === 0) return null;
  return (
    <section className="legend-strip" aria-label="Легенда сейчас" data-testid="legend-now">
      {list.map((l) => (
        <div key={l.kind} className={l.ready ? 'ls-ready' : undefined} data-kind={l.kind}>
          <p>
            <b>{l.kind === 'team' ? l.name : `Легенда «${l.name}»`}</b>
            {l.charge && (
              <span className="ls-charge">
                {l.charge.what} {l.charge.have} из {l.charge.need}
              </span>
            )}
            <span className="ls-status">{l.charge && !l.ready ? 'пока не хватает' : l.status}</span>
          </p>
          {l.now.length > 0 && (
            <p className="ls-now">
              <i>{l.kind === 'team' ? 'Что делает:' : l.charge && !l.ready && l.now.some((x) => x.includes('→')) ? 'Когда хватит:' : 'Сейчас:'}</i> {l.now.join('. ')}
            </p>
          )}
        </div>
      ))}
    </section>
  );
}
