// Window «Поле и мир»: the planks of a team in their order on the table. On the ordinary table `pos` is the place
// (0 — left, 1 — right) and a sunk ship keeps a free place; on the sea map `pos` is a zone of the map, so the planks
// keep the order of the ships in the data (the map shows where they are).
import type { GameState, ShipState } from '../../engine/state';

export const onSeaMap = (s: Pick<GameState, 'redesign'>): boolean => s.redesign?.field?.kind === 'sea';

export function teamColumns<T extends Pick<ShipState, 'pos' | 'sunk'>>(s: Pick<GameState, 'redesign'>, ships: T[]): T[] {
  if (onSeaMap(s)) return ships;
  const cols: (T | null)[] = [null, null];
  for (const x of ships.filter((y) => !y.sunk)) cols[x.pos] = x;
  for (const x of ships.filter((y) => y.sunk)) cols[cols[x.pos] ? 1 - x.pos : x.pos] = x;
  return cols.filter((x): x is T => !!x);
}
