// The block «Пробы» of the game setup: new rules and features the author tries before saying «да» or «нет»
// (src/engine/proby.ts). It is drawn only with «?proby» in the address.
import { PROBY } from '../../engine/proby';
import './proby-pick.css';

export function ProbyPick({ value, onChange, disabled, testid }: { value: string[]; onChange: (v: string[]) => void; disabled?: boolean; testid: string }) {
  return (
    <section className="proby-pick" data-testid={testid}>
      <h2 className="menu-kicker">Пробы</h2>
      {PROBY.length === 0 && <p className="proby-empty">Проб пока нет.</p>}
      {PROBY.map((p) => (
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
    </section>
  );
}
