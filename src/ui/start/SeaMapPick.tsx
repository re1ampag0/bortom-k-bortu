// The setup choice «Морская карта» (hand-off of the window «Удобство и красота», section 4; option names from the
// window «Поле и мир»): off by default — the main game; a map turns on the sea-map rules for the game
// (GameOptions.seaMap locally, RoomSettings.seaMap in a room). A trial of rules, so it lives under «Ещё».
import { SEA_MAPS } from '../../engine/seaMaps';

const MAPS = ['open-sea', 'archipelago', 'fort-strait'] as const;

export function SeaMapPick({ value, onChange, disabled, testid }: { value: string | null; onChange: (v: string | null) => void; disabled?: boolean; testid: string }) {
  const custom = value !== null && !(MAPS as readonly string[]).includes(value);
  return (
    <label className="row">
      <span>Морская карта (проба правил)</span>
      <select data-testid={testid} disabled={disabled} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
        <option value="">Выключена — обычная игра</option>
        {MAPS.map((id) => <option key={id} value={id}>{SEA_MAPS[id].name}</option>)}
        {custom && <option value={value}>{value}</option>}
      </select>
    </label>
  );
}
