// d3 «Живое море», the sheet of a ship (round 2): over its printed board, the four numbers big — the icon, «9/11», the
// name of the track and a bar — so on a phone the state reads at a glance and the board under it is for the details.
import type { GameData, Track } from '../../engine/types';
import { startValue, type GameState } from '../../engine/state';

const TRACKS: Track[] = ['hull', 'sails', 'guns', 'crew'];
const LABEL: Record<Track, string> = { hull: 'Корпус', sails: 'Паруса', guns: 'Пушки', crew: 'Команда' };

export function D3ShipStats({ s, data, code }: { s: GameState; data: GameData; code: string }) {
  const ship = s.ships[code];
  if (!ship) return null;
  return (
    <div className="d3-stats" data-testid="ship-stats">
      {TRACKS.map((t) => {
        const max = startValue(data, code, t), v = ship.tracks[t];
        const low = t === 'hull' ? v * 3 <= max : v <= (t === 'crew' ? 1 : 0);
        return (
          <div key={t} className={`d3-stat t-${t}${low ? ' low' : ''}`}>
            <span className="d3-stat-ic" aria-hidden />
            <b>{v}<small>/{max}</small></b>
            <span className="d3-stat-name">{LABEL[t]}</span>
            <span className="d3-stat-bar" aria-hidden><i style={{ width: `${(100 * v) / Math.max(1, max)}%` }} /></span>
          </div>
        );
      })}
    </div>
  );
}
