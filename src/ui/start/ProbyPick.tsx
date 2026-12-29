// The block «Пробы» of the game setup: new rules and features the author tries before saying «да» or «нет»
// (src/engine/proby.ts). It is drawn only with «?proby» or «?nabor» in the address; «?nabor» gives every mechanic its own tick.
import { useState } from 'react';
import { PROBY } from '../../engine/proby';
import { LEGENDY, LEGENDY_POWERS, LEGENDY_TEXT, legKindOf } from '../../engine/legendy';
import type { GameOptions } from '../../engine/engine';
import type { Side } from '../../engine/types';
import { urlNabor } from '../seed';
import './proby-pick.css';

type Pick = NonNullable<GameOptions['legendy']>;

/** Proba «Командные Легенды»: each team openly takes one Legend of three. */
function LegendyPick({ value, onChange, disabled, testid }: { value: Pick; onChange: (v: Pick) => void; disabled?: boolean; testid: string }) {
  return (
    <div className="legendy-pick" data-testid={`${testid}-legends`}>
      {(['ПИРАТЫ', 'КОМПАНИЯ'] as Side[]).map((side) => (
        <fieldset key={side} disabled={disabled}>
          <legend>{side === 'ПИРАТЫ' ? 'Легенда Пиратов' : 'Легенда Компании'}</legend>
          {LEGENDY[side].map((kind) => (
            <label key={kind} className="proby-row">
              <input type="radio" name={`${testid}-${side}`} data-testid={`${testid}-${kind}`} checked={legKindOf(side, value[side]) === kind} onChange={() => onChange({ ...value, [side]: kind })} />
              <span><b>{LEGENDY_TEXT[kind].name}</b> <small>{LEGENDY_POWERS[kind].map((x) => `${x.name}: ${x.big.toLowerCase()}`).join('. ')}.</small></span>
            </label>
          ))}
        </fieldset>
      ))}
    </div>
  );
}

export function ProbyPick({ value, onChange, disabled, testid, legendy, onLegendy }: { value: string[]; onChange: (v: string[]) => void; disabled?: boolean; testid: string; legendy: Pick; onLegendy: (v: Pick) => void }) {
  const nabor = urlNabor();
  // A set of single mechanics (the address, or a room made with one): their ticks stay when taken off.
  const [single] = useState(() => !!nabor || PROBY.some((p) => p.part && value.includes(p.id)));
  const rows = PROBY.filter((p) => value.includes(p.id) || (single ? !p.parts : !p.part));
  return (
    <section className="proby-pick" data-testid={testid}>
      <h2 className="menu-kicker">Пробы</h2>
      {rows.length === 0 && <p className="proby-empty">Проб пока нет.</p>}
      {nabor && nabor.unknown.length > 0 && <p className="proby-empty" data-testid={`${testid}-unknown`}>В адресе есть незнакомые слова, они пропущены: {nabor.unknown.join(', ')}.</p>}
      {rows.map((p) => (
        <label key={p.id} className="proby-row">
          <input
            type="checkbox"
            data-testid={`${testid}-${p.id}`}
            disabled={disabled}
            checked={value.includes(p.id)}
            onChange={(e) => onChange(e.target.checked ? [...value, p.id] : value.filter((x) => x !== p.id))}
          />
          <span><b>{p.name}</b> <small>{p.note}</small></span>
        </label>
      ))}
      {value.includes('legendy') && <LegendyPick testid={testid} disabled={disabled} value={legendy} onChange={onLegendy} />}
    </section>
  );
}
