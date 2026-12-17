// The printed ship board in the game (wave 4, «планшеты как печатные»): the board of the print set v2 «стол капитана»
// (tools/print/parts/boards/v2.ts, PR #100) is the picture, exported with its empty cells (scripts/board-portraits.mjs);
// the game lays live tokens on it as players do at the table: a brass marker on the cell of each track, «Залп дан» marks,
// fire tokens, the Legend card in its nest; a sunk ship shows the back «Затонул». Places — plates.json, in millimetres.
// Directions place the board (its width); its face is not theirs to change (CONTRACTS §8.2).
import { memo, useMemo } from 'react';
import type { GameData } from '../../engine/types';
import type { GameState } from '../../engine/state';
import { cardByCode } from '../../engine/state';
import { DECK_KEY, type DeckCode } from '../../shared/print/colors';
import { PrintCard } from '../print-card/PrintCard';
import PLATES from './plates.json';
import './print-board.css';

const PICS = import.meta.glob<string>('../art/boards-print/*.webp', { eager: true, query: '?url', import: 'default' });
type Box = [number, number, number, number];
const plates = PLATES as unknown as Record<string, Record<string, Box>>;
/** Board size, mm (A4 landscape). */
export const BOARD_MM = { w: 297, h: 210 };
const TRACKS = ['sails', 'crew', 'guns', 'hull'] as const;
const MARKER = 11, FIRE = 20;

/** The board picture of a ship: front (alive) or back («Затонул»). */
export const boardPicture = (code: string, side: 'front' | 'back', x2 = false) => PICS[`../art/boards-print/${DECK_KEY[code as DeckCode]}-${side}${x2 ? '@2x' : ''}.webp`];

interface Token { key: string; cls: string; x: number; y: number; w: number; h: number; label?: string; title: string }

/** The tokens on a board for a ship's state (pure: tests and the fx layer can use it). */
export function boardTokens(s: GameState, code: string): Token[] {
  const ship = s.ships[code], P = plates[DECK_KEY[code as DeckCode]];
  if (!ship || !P || ship.sunk) return [];
  const out: Token[] = [];
  const at = (k: string, w: number, h: number) => { const b = P[k]; return b ? { x: b[0] + b[2] / 2 - w / 2, y: b[1] + b[3] / 2 - h / 2 } : null; };
  const NAMES: Record<string, string> = { sails: 'Паруса', crew: 'Команда', guns: 'Пушки', hull: 'Корпус' };
  for (const t of TRACKS) {
    const v = ship.tracks[t], p = at(`row-${t}-c${v}`, MARKER, MARKER) ?? at(`row-${t}-c${Math.max(0, v)}`, MARKER, MARKER);
    if (p) out.push({ key: t, cls: 'pb-marker', ...p, w: MARKER, h: MARKER, label: code, title: `${NAMES[t]}: ${v}` });
  }
  if (P['row-souls-c0']) { const p = at(`row-souls-c${ship.souls}`, MARKER, MARKER); if (p) out.push({ key: 'souls', cls: 'pb-marker pb-soul', ...p, w: MARKER, h: MARKER, label: code, title: `Души: ${ship.souls}` }); }
  const shot = s.turn?.volleys?.[code] ?? 0;
  for (let i = 0; i < shot; i++) { const p = at(`row-guns-v${i}`, MARKER, MARKER); if (p) out.push({ key: 'v' + i, cls: 'pb-mark', ...p, w: MARKER, h: MARKER, title: 'Залп дан' }); }
  for (let i = 0; i < Math.min(3, ship.fires); i++) { const p = at(`fires-${i}`, FIRE, FIRE); if (p) out.push({ key: 'f' + i, cls: 'pb-fire', ...p, w: FIRE, h: FIRE, title: 'Пожар' }); }
  if (ship.submerged) { const p = at('dutch-0-icon', MARKER, MARKER); if (p) out.push({ key: 'dive', cls: 'pb-marker pb-dive', ...p, w: MARKER, h: MARKER, label: code, title: 'Под водой' }); }
  return out;
}

const FIRE_SVG = '<svg viewBox="0 0 40 40" aria-hidden="true"><defs><radialGradient id="pbf1" cx=".5" cy=".62" r=".6"><stop offset="0" stop-color="#fff6c8"/><stop offset=".28" stop-color="#ffd24a"/><stop offset=".6" stop-color="#ef6a1c"/><stop offset="1" stop-color="#8e1f0c"/></radialGradient></defs><path d="M20 4c2 6 9 9 9 18a9 9 0 0 1-18 0c0-5 3-7 4-11 1 4 3 5 4 6 1-5 0-9 1-13z" fill="url(#pbf1)" stroke="#4a1004" stroke-width="1.2" stroke-linejoin="round"/><path d="M20 20c1.5 3 4 4 4 8a4 4 0 0 1-8 0c0-2 1-3 2-5 .5 1.5 1.2 2 2 2.6z" fill="#fff4c2" opacity=".85"/></svg>';

/** One printed board with the live tokens. Its width comes from the parent; the height follows 297 : 210. */
export const PrintBoard = memo(function PrintBoard({ s, data, code, className }: { s: GameState; data: GameData; code: string; className?: string }) {
  const ship = s.ships[code], P = plates[DECK_KEY[code as DeckCode]];
  const tokens = useMemo(() => boardTokens(s, code), [s, code]);
  if (!ship || !P) return null;
  const nest = P.nest;
  const side = ship.sunk ? 'back' : 'front';
  const legend = !ship.sunk && ship.legend ? cardByCode(data, `${code}-Л`) : null;
  return (
    <div className={`pb${ship.sunk ? ' pb-sunk' : ''}${className ? ' ' + className : ''}`} data-print-board={code} data-fx-portrait={code}>
      <div className="pb-in">
        <img
          className="pb-pic"
          src={boardPicture(code, side)}
          // the sharp one (2800 px) for a big window and a phone's DPR: the print's lines and small text stay crisp
          srcSet={`${boardPicture(code, side)} 1400w, ${boardPicture(code, side, true)} 2800w`}
          sizes="(max-width: 700px) 95vh, 70vw"
          alt=""
          draggable={false}
          decoding="async"
        />
        {legend && nest && (
          <div className="pb-nest" style={{ ['--x' as string]: nest[0] + (nest[2] - 63) / 2, ['--y' as string]: nest[1] + (nest[3] - 88) / 2 }}>
            <PrintCard data={data} card={legend} mode="full" />
          </div>
        )}
        {tokens.map((t) => (
          <span key={t.key} className={t.cls} title={t.title} aria-label={t.title}
            style={{ ['--x' as string]: t.x, ['--y' as string]: t.y, ['--w' as string]: t.w, ['--h' as string]: t.h }}
            {...(t.cls === 'pb-fire' ? { dangerouslySetInnerHTML: { __html: FIRE_SVG } } : {})}>
            {t.cls !== 'pb-fire' && t.label ? <b>{t.label}</b> : null}
          </span>
        ))}
      </div>
    </div>
  );
});
