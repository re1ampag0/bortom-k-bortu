// d2 «Морская карта» (?look=d2, window «Свод рисунка»): the printed Battle Scheme in the middle of the table (idea Б of the
// author's amendment №2): four nests, four ship tokens, ink arrows «напротив» and «по диагонали −1». The boards around do not
// move; on a regroup only the tokens change places (CSS transition of their column). The tokens carry the anchors of the
// effects (CONTRACTS §8.3: data-fx-boat, data-fx-part) — the Volley, the hits and the sinking play on them.
// A press on a token does what a press on its board does (choose a target, pick one's own ship).
import { memo, useRef } from 'react';
import { shipData, seaCardByCode, type GameState } from '../../../engine/state';
import type { GameData } from '../../../engine/types';
import type { Side } from '../../../engine/types';
import { teamColumns } from '../../game/seaTable';
import { D2_SHIP } from './art';
import { WRECK_SVG } from './wreck';
import { TARGET_SEAL } from '../../game/art/seal';

export interface SchemeMarks { target?: string[]; chosen?: string | null; shooter?: string | null; selected?: string | null; aim?: boolean }

const KIND: Record<string, keyof typeof D2_SHIP> = { Ж: 'pearl', М: 'revenge', И: 'endeavour', Г: 'dutch' };
/** The proportions of the pictures (src/ui/art/d2/ship-*.webp, 420 px wide). */
const AR: Record<keyof typeof D2_SHIP, string> = { pearl: '420 / 281', revenge: '420 / 264', endeavour: '420 / 285', dutch: '420 / 226' };
const SIDE_WORD: Record<string, string> = { ПИРАТЫ: 'Пираты', КОМПАНИЯ: 'Компания' };

export const Scheme = memo(function Scheme({ s, data, top, bottom, marks, onToken }: {
  s: GameState; data: GameData; top: Side; bottom: Side; marks: SchemeMarks; onToken: (code: string) => void;
}) {
  // ships already sunk when the table opened: their wreck lies there without the sinking show
  const sunkAtStart = useRef<Set<string> | null>(null);
  if (!sunkAtStart.current) sunkAtStart.current = new Set(Object.values(s.ships).filter((x) => x.sunk).map((x) => x.code));
  const row = (side: Side) => teamColumns(s, Object.values(s.ships).filter((x) => x.side === side));
  const wx = s.sea?.current ? seaCardByCode(data, s.sea.current)?.key ?? '' : '';
  const fog = wx === 'fog';
  // the weather printed on the sheet itself: storm (rain, a grey-green wash, the ships pitch), the Ninth wave (they heave),
  // the moonlit night (a dark wash, the moon road, lanterns at the sterns) — d2.css, by the class
  const wxLayer = wx === 'storm' || wx === 'wave' || wx === 'moon';
  const token = (code: string, col: number, up: boolean) => {
    const ship = s.ships[code], d = shipData(data, code), kind = KIND[code];
    const target = marks.target?.includes(code), off = marks.aim && !target && marks.shooter !== code;
    const cls = ['d2-nest', up ? 'up' : 'down', `c${col}`, ship.sunk ? 'sunk' : '', sunkAtStart.current!.has(code) ? 'was-sunk' : '', ship.submerged ? 'under' : '', target ? 'target' : '',
      marks.chosen === code ? 'chosen' : '', marks.shooter === code ? 'shooter' : '', marks.selected === code ? 'selected' : '', off ? 'off' : ''].join(' ');
    return (
      <button key={code} type="button" className={cls} style={{ ['--ship' as string]: d.color }} data-testid={`d2-token-${code}`}
        aria-label={`«${d.nick}»${ship.sunk ? ', затонул' : ''}${target ? ': выбрать целью' : ''}`} onClick={() => onToken(code)}>
        <span className="d2-cartouche" aria-hidden><span className="d2-letter">{code}</span></span>
        <span className={`d2-token${ship.sunk ? ' wreck' : ''}`} aria-hidden>
          <span className="d2-shadow" />
          <span className="d2-base" />
          {ship.sunk && <span className="d2-wreck" dangerouslySetInnerHTML={{ __html: WRECK_SVG }} />}
          {/* the picture box of the ship (CONTRACTS §8.3): the effects aim at its places; the sinking: it heels and goes down
              under the waterline of its base, bubbles and foam, the wreck stays */}
          <span className={`d2-pic${ship.sunk ? ' wreck' : ''}`} style={{ ['--ar' as string]: AR[kind] }} data-fx-boat={code} data-fx-bow={up ? 'left' : 'right'} data-art-overlap-ok>
            <img className={`d2-ship${ship.sunk ? ' d2-sinking' : ''}`} src={D2_SHIP[kind]} alt="" draggable={false} decoding="async" />
            <span data-fx-part="sails" className="d2-part sails" />
            <span data-fx-part="deck" className="d2-part deck" />
            <span data-fx-part="hull" className="d2-part hull" />
            <span data-fx-part="ports" className="d2-part ports" />
            <span data-fx-part="waterline" className="d2-part waterline" />
          </span>
          {ship.sunk && <span className="d2-bubbles">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} />)}</span>}
          {(ship.fires > 0 || ship.burning) && !ship.sunk && <span className="d2-fire" />}
        </span>
        <span className="d2-name">{d.nick}</span>
        {/* «Под огнём»: the gunner's seal pressed on the cartouche of the chosen target */}
        {marks.chosen === code && !ship.sunk && <span className="d2-seal" aria-hidden dangerouslySetInnerHTML={{ __html: TARGET_SEAL }} />}
      </button>
    );
  };
  const topRow = row(top), botRow = row(bottom);
  return (
    <section className={`d2-scheme${fog ? ' fog' : ''}${wx ? ` wx-${wx}` : ''}`} data-testid="d2-scheme" data-art-overlap-ok aria-label="Схема боя">
      <svg className="d2-arrows" viewBox="0 0 400 260" preserveAspectRatio="none" aria-hidden>
        <defs>
          <marker id="d2-head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 1 L9 5 L0 9 L2.5 5 Z" fill="#b5321f" />
          </marker>
          <marker id="d2-head-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 1 L9 5 L0 9 L2.5 5 Z" fill="#1f2f45" />
          </marker>
        </defs>
        <g className="d2-straight">
          <path d="M100 104 L100 156" markerStart="url(#d2-head)" markerEnd="url(#d2-head)" />
          <path d="M300 104 L300 156" markerStart="url(#d2-head)" markerEnd="url(#d2-head)" />
        </g>
        <g className="d2-diag">
          <path d="M150 106 C185 122 215 138 250 154" markerStart="url(#d2-head-ink)" markerEnd="url(#d2-head-ink)" />
          <path d="M250 106 C215 122 185 138 150 154" markerStart="url(#d2-head-ink)" markerEnd="url(#d2-head-ink)" />
        </g>
      </svg>
      <span className="d2-ribbon r-top" aria-hidden>{SIDE_WORD[top] ?? top}</span>
      <span className="d2-ribbon r-bot" aria-hidden>{SIDE_WORD[bottom] ?? bottom}</span>
      {/* one legend in the middle (the side labels covered the ship letters): the cinnabar arrows — «напротив», the ink ones — «по диагонали −1» */}
      <span className="d2-tag t-mid" aria-hidden>{fog ? 'Туман: только напротив' : <><b className="d2-key-red">━</b> напротив · <b className="d2-key-ink">┅</b> по диагонали −1</>}</span>
      {wxLayer && <span className="d2-wx" aria-hidden><i /></span>}
      {/* a fixed DOM order (by code): on Перестроение only the class of the column changes and both tokens slide —
          a re-ordered node would jump (moving it in the DOM drops its transition) */}
      {[...topRow.map((x, i) => [x.code, topRow.length === 1 ? x.pos : i, true] as const),
        ...botRow.map((x, i) => [x.code, botRow.length === 1 ? x.pos : i, false] as const)]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([code, col, up]) => token(code, col, up))}
      {fog && <span className="d2-fog" aria-hidden />}
    </section>
  );
});
