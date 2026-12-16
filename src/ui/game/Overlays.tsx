import { PrintCard, printCardsOn } from '../print-card/PrintCard';
import { PrintBoard } from '../print-board/PrintBoard';
/** `?board=print`: the window of a ship shows its printed board (wave 4; the directions place it themselves). */
const printBoardInUrl = () => typeof location !== 'undefined' && new URLSearchParams(location.search).get('board') === 'print';
import {logText} from './logText';
import {ShipPending} from './ship-window/ShipPending';
import {CardArt} from '../CardArt';
import {lookV3Now} from './v3/lookV3';
import {d3Now} from '../look-d3/d3';
import {D3ShipStats} from '../look-d3/D3ShipStats';
import {STILL_DISCARD} from './v3/stillLife';
import {uiWords} from '../uiWords';
import {WeatherWindow} from './weather-window/WeatherWindow';
// Things that appear when needed and go away after (docs/TZ.md, «Принципы стола», п. 1, 8): a card in full,
// a ship, the sea card, a discard, the log, the rules, the settings menu and the end of the game.
import { memo as reactMemo, lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {Icon} from '../menus/Menus';
import type { LogLine } from '../../engine/log';
import { cardByCode, seaCardByCode, shipData, type GameState } from '../../engine/state';
import type { GameData } from '../../engine/types';
import { HIDDEN } from '../../engine/view';
import { RichText } from '../RichText';
import { cardClass, CostBadge, HandCard } from './Hand';
import { type Btn } from './Table';
import { CELLS } from './art/cells';
import { logMarks } from './logBook';
import { roman } from './text';
import {loadShipWindow} from './scene-window/loadWindows';
const ShipWindow=lazy(()=>loadShipWindow().then(module=>({default:module.ShipWindow})));
import type {FxStore} from './fx/FxLayer';

/** The windows open now, the last on top: Esc closes the top one only (fix-ui). */
const ESC: { current: () => void }[] = [];
let escOn = false;
function onEsc(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !ESC.length || e.defaultPrevented) return;
  e.preventDefault();
  ESC[ESC.length - 1].current();
}
/** fix-ui: Esc closes this window (a sheet, the book of the log). */
export function useEscape(onClose: () => void) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    ESC.push(ref);
    if (!escOn) addEventListener('keydown', onEsc), (escOn = true);
    return () => {
      ESC.splice(ESC.indexOf(ref), 1);
      if (!ESC.length) removeEventListener('keydown', onEsc), (escOn = false);
    };
  }, []);
}

/** A window over the table: on a laptop in the middle, on a phone a bottom sheet. Closed by the cross, outside or Esc. */
export function Sheet({ title, onClose, children, wide, testid, foot, className='' }: { title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean; testid?: string; foot?: ReactNode; className?:string }) {
  useEscape(onClose);
  return (
    <div className={`sheet-backdrop${testid==='friend-left'?' polish-top-backdrop':''}`} onClick={onClose}>
      <section className={`sheet ${wide ? 'sheet-wide' : ''} ${foot ? 'with-foot' : ''} ${className}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={typeof title==='string'?title:testid==='settings'?'Настройки':undefined} data-testid={testid}>
        <header className="sheet-head">
          <b>{testid==='confirm-sheet'&&<Icon name="wheel" size={30}/>} {title}</b>
          <button className="btn small close" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </header>
        <div className="sheet-body">{children}</div>
        {/* fix-ui: the buttons at the bottom stay in sight, the middle scrolls */}
        {foot && <footer className="sheet-foot">{foot}</footer>}
      </section>
    </div>
  );
}

/**
 * ui-fixes: «Начать новую партию?», «Сдаться?», «Выйти из комнаты?» — asked from «Настройки», so they open as a window of the
 * same kind (the backdrop, in the middle on a laptop, a sheet from the bottom on a phone), not as a panel over the sea.
 */
export function ConfirmSheet({ title, sub, yes, onYes, onNo }: { title: string; sub: string; yes: string; onYes: () => void; onNo: () => void }) {
  return (
    <Sheet
      title={title}
      onClose={onNo}
      testid="confirm-sheet"
      foot={
        <div className="row buttons">
          <button className="btn" onClick={onNo}>
            Отмена
          </button>
          <button className="btn primary" data-testid="confirm-yes" onClick={onYes}>
            {yes}
          </button>
        </div>
      }
    >
      <p className="confirm-sub">{sub}</p>
    </Sheet>
  );
}

export function CardDetail({
  data,
  code,
  status,
  buttons,
  onClose,
}: {
  data: GameData;
  code: string;
  /** «Сыграть: ✓» or the reason why not. */
  status: string | null;
  buttons: Btn[];
  onClose: () => void;
}) {
  if (code === HIDDEN) return null;
  const c = cardByCode(data, code);
  const unavailable=!!status&&!status.startsWith('Можно');
  const when=status?.includes('Реакцию играют в ход противника')?'Когда можно: в ответ на Залп или карту противника.':status?.includes('Сейчас ход другой команды')?'Когда можно: в свой ход.':status;
  return (
    <Sheet className={unavailable?'card-unavailable':''} title={c.name} onClose={onClose} testid="card-detail" foot={<>
      {status && <p className={`why ${status.startsWith('Можно') ? 'ok' : ''}`}>{uiWords(when??status)}</p>}
      {buttons.length > 0 && (
        <div className="panel-actions wrap">
          {buttons.map((b) => (
            <button
              key={b.key}
              className={`btn ${b.primary ? 'primary' : ''}`}
              aria-disabled={!!b.disabled}
              title={b.disabled ?? undefined}
              data-testid={b.testid}
              onClick={() => !b.disabled && b.onClick()}
            >
              {b.label}
              {b.disabled && <span className="btn-why">{b.disabled}</span>}
            </button>
          ))}
        </div>
      )}
      </>}>
      {printCardsOn() ? <><div className={`card-full pc-detail ${cardClass(c)}`}><PrintCard data={data} card={c} mode="full" /></div>
        <p className="muted small pc-detail-note">Цена: {c.cost} <span aria-label="Порох" dangerouslySetInnerHTML={{__html:CELLS.KEG_S}}/>{c.soul ? `, ${c.soul} Души` : ''} · {shipData(data, c.deck).nick}</p></> :
      <article className={`card-full ${cardClass(c)}`}>
        <header className="card-full-head">
          <span>{c.legend ? `Легенда, одна на партию` : c.type}</span>
          <CostBadge c={c} />
        </header>
        {!c.legend&&<><CardArt name={c.name} full/><h3 className="card-name">{c.name}</h3></>}
        <div className="card-big">{uiWords(c.big)}</div>
        <p>
          <RichText html={c.text} />
        </p>
        <p className="card-flavor">{uiWords(c.flavor)}</p>
        <p className="muted small">
          Цена: {c.cost} <span aria-label="Порох" dangerouslySetInnerHTML={{__html:CELLS.KEG_S}}/>{c.soul ? `, ${c.soul} Души` : ''} · {shipData(data, c.deck).nick}
        </p>
      </article>}

    </Sheet>
  );
}

export function ShipSheet({s,data,code,store,onClose,onDiscard,log=[]}:{s:GameState;data:GameData;code:string;store:FxStore;onClose:()=>void;onDiscard:()=>void;log?:readonly LogLine[]}) {
  useEscape(onClose);
  const [showFull,setShowFull]=useState(false);
  useEffect(()=>{setShowFull(false);let frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>setShowFull(true));});return()=>cancelAnimationFrame(frame);},[code]);
  const [more,setMore]=useState(false);
  useEffect(()=>setMore(false),[code]);
  // d3 «Живое море»: a press on a ship opens its printed board as a sheet; the rest of the window (the features, the
  // Legend, the discard) is a press further
  if(printBoardInUrl()||(d3Now()&&!more))return <Sheet title={shipData(data,code).name} onClose={onClose} wide testid="ship-board" className={d3Now()?'d3-ship-sheet':''}>{d3Now()&&<D3ShipStats s={s} data={data} code={code}/>}<div className={`pb-sheet${d3Now()?' d3-board-pan':''}`} data-testid="print-board-scroll"><PrintBoard s={s} data={data} code={code}/></div>{d3Now()&&<button type="button" className="d3-more" data-testid="ship-more" onClick={()=>setMore(true)}>Особенности, Легенда, сброс</button>}</Sheet>;
  if(!showFull)return <ShipPending s={s} data={data} code={code} onClose={onClose}/>;
  return <Suspense fallback={<ShipPending s={s} data={data} code={code} onClose={onClose}/>}><ShipWindow log={log} s={s} data={data} code={code} store={store} onClose={onClose} onDiscard={onDiscard}/></Suspense>;
}

/** The sea: the current card or, by `code`, any sea card (from the log, from «Тиа Дальма»). */
export function SeaSheet({s,data,code,log=[],store,onClose}:{s:GameState;data:GameData;code?:string;store?:FxStore;log?:readonly LogLine[];onClose:()=>void}){
 useEscape(onClose);return <WeatherWindow store={store} s={s} data={data} code={code} log={log} onClose={onClose}/>;
}

export function DiscardSheet({ s, data, seat, onClose }: { s: GameState; data: GameData; seat: string; onClose: () => void }) {
  const ship = s.ships[seat];
  return (
    <Sheet title={`Сброс «${({Ж:'Жемчужины',М:'Мести',И:'Индевора',Г:'Голландца'} as Record<string,string>)[seat]??shipData(data, seat).nick}» · ${ship.discard.length}`} onClose={onClose} wide testid="discard">
      <div className="choice-cards">
        {ship.discard.length === 0 && <div className="discard-empty">{lookV3Now() ? <span className="v3-still" aria-hidden dangerouslySetInnerHTML={{__html:STILL_DISCARD}}/> : <span className="discard-placeholder" aria-hidden="true"/>}<p>Сброс пуст: сыгранные карты лягут сюда</p></div>}
        {[...ship.discard].reverse().map((code, i) => (
          <HandCard key={`${code}-${i}`} data={data} code={code} off={null} />
        ))}
      </div>
    </Sheet>
  );
}

/** A piece of a log line: plain text, or the name of a card or a sea card that opens it. */
export type LogPart = string | { card: string; text: string } | { sea: string; text: string };

/**
 * A log line cut into text and names. Each card of `line.cards` is found as «Название» by an exact search from the
 * end of the previous one (names may hold quotes: «Колокол «Голландца»»); the sea card by its name. A name not found
 * stays plain text.
 */
export function logParts(data: GameData, line: LogLine): LogPart[] {
  const marks: { at: number; part: Exclude<LogPart, string> }[] = [];
  let from = 0;
  for (const code of line.cards) {
    const name=cardByCode(data,code).name;
    const text=`«${name}»`;
    const at = line.text.indexOf(text, from);
    if (at < 0) continue;
    marks.push({ at, part: { card: code, text } });
    from = at + text.length;
  }
  if (line.sea) {
    const text = seaCardByCode(data, line.sea).name;
    const at = line.text.indexOf(text);
    if (at >= 0 && !marks.some((m) => at < m.at + m.part.text.length && m.at < at + text.length)) marks.push({ at, part: { sea: line.sea, text } });
  }
  marks.sort((a, b) => a.at - b.at);
  const parts: LogPart[] = [];
  let pos = 0;
  for (const m of marks) {
    if (m.at > pos) parts.push(line.text.slice(pos, m.at));
    parts.push(m.part);
    pos = m.at + m.part.text.length;
  }
  if (pos < line.text.length) parts.push(line.text.slice(pos));
  return parts;
}

/** The icons of the lines of «Судовой журнал» (A5, LOGICON of docs/mockups/a5/fx/src/template.html). */
const LOG_ICON = {
  volley: ['Залп', CELLS.GUN.replace('width="22" height="14"', 'width="20" height="13"')],
  card: ['Сыгранная карта', '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2.5 H11.5 Q13 2.5 13 4 V12 Q13 13.5 11.5 13.5 H4.5 Q3 13.5 3 12 Z" fill="#efe3c8" stroke="#8e2b22" stroke-width="1"/><path d="M5 5.5 H11 M5 7.8 H11 M5 10.1 H9" stroke="#8e2b22" stroke-width=".9"/><path d="M2 3.5 Q2 2 3.5 2 H5 V4 H2 Z" fill="#8e2b22"/></svg>'],
  powder: ['Порох', CELLS.KEG.replace('width="22" height="28"', 'width="12" height="15"')],
  reaction: ['Реакция', '<svg width="15" height="16" viewBox="0 0 15 16" aria-hidden="true"><path d="M7.5 1.2 L13.4 3.2 V7.6 Q13.4 12.2 7.5 14.8 Q1.6 12.2 1.6 7.6 V3.2 Z" fill="#efe3c8" stroke="#8e2b22" stroke-width="1.1"/><path d="M7.5 3.6 V12.4 M3.8 6.6 H11.2" stroke="#8e2b22" stroke-width="1"/></svg>'],
  sea: ['Море', '<svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true"><path d="M5 6.5 Q2.4 6.5 2.4 4.6 Q2.4 2.8 4.6 2.9 Q5.3 .9 7.8 1 Q10.1 1.1 10.7 3 Q13.6 2.8 13.8 4.9 Q14 6.5 12 6.5 Z" fill="#4a4d52" stroke="#1f2226" stroke-width=".6"/><path d="M1 10 Q3 8.4 5 10 T9 10 T13 10 T17 10 M1 13 Q3 11.4 5 13 T9 13 T13 13 T17 13" fill="none" stroke="#2f4f66" stroke-width="1.2" stroke-linecap="round"/></svg>'],
  repair: ['Ремонт', '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 14 L9 7" stroke="#6b4a24" stroke-width="2.4" stroke-linecap="round"/><path d="M8 3.6 L12.4 2 L14 6.4 L11.4 7.4 Z" fill="#555" stroke="#2a2521" stroke-width=".8"/></svg>'],
  legend: ['Легенда', '<svg width="17" height="15" viewBox="0 0 17 15" aria-hidden="true"><path d="M1.6 4.4 L5 8 L8.5 1.6 L12 8 L15.4 4.4 L14 12 H3 Z" fill="#e0bd62" stroke="#6e4c14" stroke-width=".9" stroke-linejoin="round"/><path d="M3 12 H14 V13.8 H3 Z" fill="#c9a048" stroke="#6e4c14" stroke-width=".8"/><circle cx="8.5" cy="1.6" r="1.1" fill="#a3271d"/><circle cx="1.6" cy="4.4" r=".9" fill="#a3271d"/><circle cx="15.4" cy="4.4" r=".9" fill="#a3271d"/></svg>'],
  other: ['Запись', '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1 L9 5 L5 9 L1 5 Z" fill="#b9a27a" stroke="#6b5a40" stroke-width=".8"/></svg>'],
} as const;
export type LogIcon = keyof typeof LOG_ICON;

/**
 * The icon of a line of the log, by what the log already tells apart: the sea card of the line, a Legend or a Reaction
 * among its cards, a Repair (the hammer, PH 5), any other card, a Volley or a hit (the words the log itself writes), Powder; the rest — neutral.
 */
export function logIcon(data: GameData, line: LogLine): LogIcon {
  if (line.sea) return 'sea';
  if (/(^|: )Залп |^Попадание |^Залп /.test(line.text)) return 'volley';
  if (line.cards.some((c) => c.endsWith('-Л'))) return 'legend';
  if (line.cards.some((c) => cardByCode(data, c).type === 'РЕАКЦИЯ')) return 'reaction';
  if (line.cards.some((c) => cardByCode(data, c).type === 'РЕМОНТ')) return 'repair';
  if (line.cards.length) return 'card';
  if (/Порох/.test(line.text)) return 'powder';
  return 'other';
}

// memo (ui-press): the column of the log is drawn on every render of the table, also where it is hidden (a phone)
export const LogList = reactMemo(function LogList({
  data,
  log,
  full,
  chrono,
  fresh,
  onCard,
  onSea,
}: {
  data: GameData;
  log: LogLine[];
  /** The whole log the lines come from (a part of it, «Что было за ход»): the turns of «раунд·ход» are counted on it. */
  full?: LogLine[];
  /** The book (LogBook): the oldest line first, as written; otherwise the newest first. */
  chrono?: boolean;
  fresh: number;
  onCard: (code: string) => void;
  onSea: (code: string) => void;
}) {
  const all = full ?? log;
  // the log grows in place (the same array): its length is a dependency too
  const marks = useMemo(() => {
    const m = logMarks(all);
    return new Map(all.map((l, i) => [l, m[i]]));
  }, [all, all.length]);
  const lines = chrono ? log : [...log].reverse();
  // PH 5: a page of the ship's book — on the margin the icon of the line and «раунд·ход», the line in ink, the cards
  // underlined in bordeaux, a vignette between the rounds, the lines shown now under a yellow marker
  return (
    <ol className="log-list" data-testid="log">
      {lines.map((l, i) => (
        <li key={chrono ? i : log.length - i} className={`log-${l.kind} ${l.kind === 'round' && /^Раунд \d+\.?$/.test(l.text) ? 'log-sep' : ''} ${l.action >= fresh ? 'fresh' : ''}`}>
          {l.kind === 'round' && /^Раунд \d+\.?$/.test(l.text) ? (
            <span className="log-round-line">
              <i className="lr-orn" aria-hidden />
              <span className="lr-dash" aria-hidden />
              {l.text.replace(/\.$/, '').replace(/\d+/, (n) => roman(Number(n)))}
              <span className="lr-dash" aria-hidden />
              <i className="lr-orn flip" aria-hidden />
            </span>
          ) : (
            <>
              <span className="log-mark">
                <i className="log-ico" title={LOG_ICON[logIcon(data, l)][0]} aria-label={LOG_ICON[logIcon(data, l)][0]} dangerouslySetInnerHTML={{ __html: LOG_ICON[logIcon(data, l)][1] }} />
                <span className="log-rt">{marks.get(l) ?? ''}</span>
              </span>
              <span className="log-text">
                {logParts(data, {...l,text:logText(data,l)}).map((p, j) =>
                  typeof p === 'string' ? (
                    uiWords(p)
                  ) : 'card' in p ? (
                    <button key={j} className="cref" data-card={p.card} onClick={() => onCard(p.card)}>
                      {p.text}
                    </button>
                  ) : (
                    <button key={j} className="cref" data-sea={p.sea} onClick={() => onSea(p.sea)}>
                      {p.text}
                    </button>
                  ),
                )}
              </span>
            </>
          )}
        </li>
      ))}
    </ol>
  );
});

export { RulesSheet, SettingsSheet } from '../settings';
