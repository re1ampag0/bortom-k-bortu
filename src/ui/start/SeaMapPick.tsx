// The setup choice «Поле битвы» (docs/tasks/pole.md, 1): «Борт к борту» — the ordinary game, the default — or «Морская
// карта», a trial of rules, with its map (GameOptions.seaMap locally, RoomSettings.seaMap in a room). `FieldPick` stands in
// the open on the setup screens; `SeaMapPick` is the plain list of the settings window (the default of this device).
import { GOOD_RANDOM, SEA_MAPS } from '../../engine/seaMaps';
import { newSeed } from '../seed';
import './field-pick.css';

const MAPS = ['open-sea', 'archipelago', 'fort-strait', 'hex-windward'] as const;
const RANDOM = 'random';

/** What a map is about, in two or three words (docs/rules-2/pole-zamysel.md). */
const MAP_NOTE: Record<(typeof MAPS)[number], string> = {
  'open-sea': 'простор и течения',
  archipelago: 'острова посередине',
  'fort-strait': 'форт стреляет сам',
  'hex-windward': 'мелкие клетки',
};

const isRandom = (id: string) => /^(hex)?random-\d+$/.test(id);
const randomName = (id: string) => `Случайная карта № ${id.replace(/\D/g, '')}`;

/** One of the checked random maps (GOOD_RANDOM: they hold the balance), not the one that is chosen already. */
function anyRandom(not: string | null): string {
  const list = GOOD_RANDOM.map((n) => `random-${n}`).filter((id) => id !== not);
  return list[newSeed() % list.length];
}

function MapSelect({ value, onChange, disabled, testid, off }: { value: string | null; onChange: (v: string | null) => void; disabled?: boolean; testid: string; off?: string }) {
  const known = value === null || (MAPS as readonly string[]).includes(value);
  return (
    <select data-testid={testid} disabled={disabled} value={value ?? ''} aria-label="Карта" onChange={(e) => onChange(e.target.value === RANDOM ? anyRandom(value) : e.target.value || null)}>
      {off !== undefined && <option value="">{off}</option>}
      {MAPS.map((id) => <option key={id} value={id}>{SEA_MAPS[id].name}: {MAP_NOTE[id]}</option>)}
      {!known && <option value={value!}>{isRandom(value!) ? randomName(value!) : value}</option>}
      <option value={RANDOM}>{value !== null && isRandom(value) ? 'Другая случайная' : 'Случайная карта'}</option>
    </select>
  );
}

export function SeaMapPick({ value, onChange, disabled, testid }: { value: string | null; onChange: (v: string | null) => void; disabled?: boolean; testid: string }) {
  return (
    <label className="row">
      <span>Морская карта (проба правил)</span>
      <MapSelect testid={testid} disabled={disabled} value={value} onChange={onChange} off="Выключена — обычная игра" />
    </label>
  );
}

/** The name of the field for a summary line: null — the ordinary game. */
export function seaMapName(id: string | null | undefined): string | null {
  if (!id) return null;
  return (SEA_MAPS[id]?.name ?? (isRandom(id) ? randomName(id) : id));
}

export function FieldPick({ value, onChange, disabled, testid }: { value: string | null; onChange: (v: string | null) => void; disabled?: boolean; testid: string }) {
  const on = value !== null;
  return (
    <section className="field-pick" data-testid={`${testid}-field`}>
      <div className="menu-kicker">Поле битвы</div>
      <div className="menu-variants" role="radiogroup" aria-label="Поле битвы">
        <button type="button" role="radio" aria-checked={!on} className={on ? '' : 'on'} disabled={disabled} data-testid={`${testid}-off`} onClick={() => onChange(null)}>
          Борт к борту
        </button>
        <button type="button" role="radio" aria-checked={on} className={on ? 'on' : ''} disabled={disabled} data-testid={`${testid}-on`} onClick={() => !on && onChange(MAPS[0])}>
          <span>Морская карта <small className="field-pick-trial">проба</small></span>
        </button>
      </div>
      {on ? <MapSelect testid={testid} disabled={disabled} value={value} onChange={onChange} /> : <p>Обычная игра: корабли стоят друг против друга.</p>}
    </section>
  );
}
