// «Тревога!» (U2): the bar at the top, the arrow with the pill over the sea, the buttons of the Reaction window (a laptop)
// and its sheet (a phone). The Reaction cards are the cards of the hand (Hand.tsx, `alarm`); nothing here blocks the input.
import { useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore, type CSSProperties, type RefObject } from 'react';
import { reactionNow } from '../../engine/hints';
import { reactionFate } from '../../engine/comfort';
import { loadComfort } from '../../net/comfort';
import { cardByCode, shipData, type Action, type GameState } from '../../engine/state';
import type { GameData } from '../../engine/types';
import { alarmInfo, dodgeNow, fuseLeft, type AlarmInfo } from './alarm';
import { HandCard, type AlarmCard } from './Hand';
import { T } from './fx/timing';
import { stageK } from '../stage';
import { OakButton } from './Table';

const BELL = `<svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><path d="M17 4 C10 4 8 10 8 16 V22 L5 26 H29 L26 22 V16 C26 10 24 4 17 4 Z" fill="#e0bd62" stroke="#3a2412" stroke-width="1"/><path d="M13 27 Q17 32 21 27" fill="#e0bd62" stroke="#3a2412" stroke-width="1"/><path d="M17 1 V4" stroke="#3a2412" stroke-width="2"/><path d="M3 12 Q1 17 3 22 M31 12 Q33 17 31 22" stroke="#e0bd62" stroke-width="1.6" fill="none"/></svg>`;

const PHONE = '(max-width: 700px)';
const onPhone = (cb: () => void) => {
  const m = matchMedia(PHONE);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};
/** A phone: the Reaction window is a sheet from below; a laptop: the hand and the buttons under the log. */
export const usePhoneLayout = (): boolean =>
  useSyncExternalStore(
    onPhone,
    () => matchMedia(PHONE).matches,
    () => false,
  );

/** The durations of the window as custom properties (fx/timing.ts is the one place of the numbers). */
export const alarmVars = { ['--alarm-in' as string]: `${T.ui.alarmIn}ms`, ['--bell' as string]: `${T.ui.bell}ms` } as CSSProperties;

/** The bar in place of the line of the status: the bell, «ТРЕВОГА!», what is fired at whom. */
export function AlarmBar({ info }: { info: AlarmInfo }) {
  return (
    <div className="alarm-bar" data-testid="alarm" style={alarmVars}>
      <span className="alarm-bell" aria-hidden dangerouslySetInnerHTML={{ __html: BELL }} />
      <div className="alarm-words">
        <b className="alarm-title">ТРЕВОГА!</b>
        <span className="alarm-line">{info.line}</span>
      </div>
    </div>
  );
}

interface Geo {
  w: number;
  h: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** The dashed arrow from the attacker to the target over the sea, a red pill «4 по Корпусу» on it. */
export function AlarmArrow({ box, from, to, label }: { box: RefObject<HTMLElement | null>; from: string; to: string; label: string | null }) {
  const [g, setG] = useState<Geo | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      // in the px of the stage (stage.ts)
      const sk = stageK();
      const inStage = (r: DOMRect) => ({ left: r.left / sk, top: r.top / sk, right: r.right / sk, bottom: r.bottom / sk, width: r.width / sk, height: r.height / sk });
      const b = inStage(el.getBoundingClientRect());
      const a0 = el.querySelector(`[data-ship="${from}"]`)?.getBoundingClientRect();
      const t0 = el.querySelector(`[data-ship="${to}"]`)?.getBoundingClientRect();
      const a = a0 && inStage(a0),
        t = t0 && inStage(t0);
      if (!a || !t) return;
      const down = a.top < t.top;
      const next: Geo = {
        w: Math.round(b.width),
        h: Math.round(b.height),
        x1: Math.round(a.left + a.width / 2 - b.left),
        y1: Math.round((down ? a.bottom : a.top) - b.top + (down ? 4 : -4)),
        x2: Math.round(t.left + t.width / 2 - b.left),
        y2: Math.round((down ? t.top : t.bottom) - b.top + (down ? -6 : 6)),
      };
      setG((o) => (o && o.w === next.w && o.h === next.h && o.x1 === next.x1 && o.y1 === next.y1 && o.x2 === next.x2 && o.y2 === next.y2 ? o : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      removeEventListener('resize', measure);
    };
  });
  if (!g) return null;
  const ang = Math.atan2(g.y2 - g.y1, g.x2 - g.x1);
  const head = (da: number) => `${(g.x2 - 14 * Math.cos(ang + da)).toFixed(1)} ${(g.y2 - 14 * Math.sin(ang + da)).toFixed(1)}`;
  const mx = (g.x1 + g.x2) / 2;
  const my = (g.y1 + g.y2) / 2;
  const pw = label ? Math.max(96, label.length * 9.2 + 30) : 0;
  return (
    <svg className="alarm-arrow" data-testid="alarm-arrow" width={g.w} height={g.h} viewBox={`0 0 ${g.w} ${g.h}`} aria-hidden>
      <path d={`M${g.x1} ${g.y1} L${g.x2} ${g.y2}`} stroke="#ffb35c" strokeWidth="7" opacity=".25" strokeLinecap="round" />
      <path d={`M${g.x1} ${g.y1} L${g.x2} ${g.y2}`} stroke="#ffd18a" strokeWidth="2" strokeDasharray="7 5" strokeLinecap="round" />
      <path d={`M${head(0.5)} L${g.x2} ${g.y2} L${head(-0.5)}`} fill="none" stroke="#ffd18a" strokeWidth="2.2" strokeLinejoin="round" />
      {label && (
        <g className="alarm-pill" data-testid="alarm-pill" transform={`translate(${mx.toFixed(1)} ${my.toFixed(1)})`}>
          <rect x={-pw / 2} y="-17" width={pw} height="34" rx="17" fill="#a3271d" stroke="#f4ead6" strokeWidth="1.5" />
          <text x="0" y="6" textAnchor="middle" fontFamily="Old Standard TT, serif" fontWeight="700" fontSize="16" fill="#fff">
            {label}
          </text>
        </g>
      )}
    </svg>
  );
}

/** The burning fuse above «Пропустить»: only when the window has a real timer; the length is the time left. */
export function Fuse({ seconds, k }: { seconds: number; k: string }) {
  const [left, setLeft] = useState(1);
  useEffect(() => {
    const t0 = Date.now();
    setLeft(1);
    const id = setInterval(() => setLeft(fuseLeft(seconds * 1000, Date.now() - t0)), 200);
    return () => clearInterval(id);
  }, [seconds, k]);
  return (
    <div
      className="alarm-fuse"
      data-testid="alarm-fuse"
      role="timer"
      aria-label={`Осталось ${Math.ceil(left * seconds)} с`}
      style={{ ['--left' as string]: left } as CSSProperties}
    >
      <i className="wick" />
      <i className="burnt" />
      <svg className="spark" width="18" height="18" viewBox="-9 -9 18 18" aria-hidden>
        <circle r="8" fill="#ff9a3c" opacity=".35" />
        <circle r="4.6" fill="#ffcf6b" />
        <path d="M0 0 l-6 -6 M0 0 l7 -5 M0 0 l2 -8" stroke="#ffcf6b" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    </div>
  );
}

const MEMO = 'Реакция: карта, которую играют в ход противника в ответ на его Залп. Можно пропустить.';


/** A phone: the sheet from below — only the Reactions as cards, «Пропустить», the fuse. */
export function ReactionSheet({
  s,
  data,
  desktop=false,
  seats,
  hints,
  memo,
  pick,
  folded,
  fuse,
  alarmOf,
  onPick,
  onAct,
  onInfo,
  onFold,
  legend,
}: {
  s: GameState;
  data: GameData;
  desktop?: boolean;
  seats: string[];
  hints: boolean;
  memo: boolean;
  pick: { seat: string; card: string } | null;
  folded: boolean;
  fuse: { seconds: number; k: string } | null;
  alarmOf: (seat: string, code: string) => AlarmCard | null;
  onPick: (pick: { seat: string; card: string } | null) => void;
  onAct: (a: Action[]) => void;
  onInfo: (seat: string, card: string) => void;
  onFold: (folded: boolean) => void;
  /** Proba «Командные Легенды»: the team Legend answers this Volley. */
  legend?: { label: string; action: Action }[];
}) {
  const items: { seat: string; card: string; plan: boolean }[] = [];
  for (const seat of seats) {
    const h = s.ships[seat];
    for (const card of [...h.hand, ...h.plans]) {
      if (card === '?' || cardByCode(data, card).type !== 'РЕАКЦИЯ') continue;
      items.push({ seat, card, plan: h.plans.includes(card) });
    }
  }
  items.sort((a, b) => Number(!!alarmOf(a.seat, a.card)?.why) - Number(!!alarmOf(b.seat, b.card)?.why));
  const side = s.ships[seats[0]]?.side;
  const threat=desktop?alarmInfo(s,data):null;
  const heading=threat?.shooter&&threat.target?`«${shipData(data,threat.shooter).nick}»${threat.kind==='after'?': попадание':' даёт Залп'} по «${shipData(data,threat.target).nickDative}»`:threat?.line.replace(/\. Ответите Реакцией\?$/,'');
  const allowed = items.filter(it => alarmOf(it.seat, it.card)?.kind === 'ok');
  const validPick = allowed.find(it => it.seat === pick?.seat && it.card === pick.card);
  const sole = allowed.length === 1 ? allowed[0] : null;
  const selected = validPick ?? sole;
  const soleSeat = sole?.seat, soleCard = sole?.card;
  useEffect(() => {
    if (!folded && !validPick && soleSeat && soleCard) onPick({ seat: soleSeat, card: soleCard });
  }, [folded, !!validPick, soleSeat, soleCard, onPick]);
  const picked = (it: { seat: string; card: string }) => selected?.seat === it.seat && selected.card === it.card;
  // «what happens now» of each Reaction: one dry run per state, not on every render of the sheet (ui-press)
  const nows = useMemo(() => new Map<string, ReturnType<typeof reactionNow>>(), [s, data]);
  const nowOf = (seat: string, card: string) => {
    const k = `${seat}:${card}`;
    let v = nows.get(k);
    if (!v) nows.set(k, (v = reactionNow(s, data, seat, card)));
    return v;
  };
  // «Фичи онлайн 2» № 33 «Что даст Реакция»: the target «уцелеет / утонет» with each Reaction and without one
  const fates = useMemo(() => new Map<string, string | null>(), [s, data]);
  const showFate = useMemo(() => loadComfort().reactionFate, []);
  const fateOf = (seat: string, card: string | null) => {
    if (!showFate) return null;
    const k = `${seat}:${card ?? '-'}`;
    if (!fates.has(k)) fates.set(k, reactionFate(s, data, seat, card));
    return fates.get(k) ?? null;
  };
  // The proba «Баланс»: the Pirates change places under a declared Volley (src/engine/rules2.ts, «Подставить борт»)
  const dodge = useMemo(() => dodgeNow(s, data, seats), [s, data, seats]);
  // the target is named in the head of the sheet: under «Пропустить» only what happens to it
  const skipFate = seats.length > 0 ? fateOf(seats[0], null)?.replace(/^«[^»]+» (уцелеет: )?/, '') ?? null : null;
  if (folded) {
    return (
      <section className="panel alarm-sheet folded" data-testid="reaction-panel">
        <button className="alarm-back" data-testid="alarm-expand" onClick={() => onFold(false)}>
          Вернуться к Тревоге
        </button>
      </section>
    );
  }
  return (
    <section className={`panel alarm-sheet ${desktop?'reaction-desktop':''} ${hints && memo ? 'with-memo' : ''}`} data-testid="reaction-panel" style={alarmVars}>
      <div className="as-head">
        <span className="as-title">{desktop?'РЕАКЦИЯ':'Ответить Реакцией'}</span>
        {desktop&&<div className="rx-heading"><h2>{heading}</h2>{threat?.hit&&<p>Ожидается {threat.hit.pill}</p>}</div>}
        <span className="as-count">
          {side ? `Порох ${s.teams[side].powder} из ${data.econ.cap}` : ''}
        </span>
        <button className="alarm-fold as-collapse" data-testid="alarm-collapse" aria-label="Свернуть, посмотреть стол" title="Свернуть, посмотреть стол" onClick={() => onFold(true)}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 5 L8 10 L13 5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
        </button>
      </div>
      <div className="as-mid">
        {hints && memo && (
          <p className="reaction-memo" data-testid="reaction-memo">
            {MEMO}
          </p>
        )}
        <div className="as-cards">
          {items.map((it) => {
            const a = alarmOf(it.seat, it.card);
            const now = nowOf(it.seat, it.card);
            const key = `${it.seat}-${it.card}`;
            const cardAlarm = a?.kind === 'ok' && now.ok
              ? { ...a, strip: a.strip ?? { top: now.text, bottom: '' } }
              : a?.kind === 'no' ? { ...a, kind: 'dim' as const } : a;
            return (
              <div key={key} className={`as-card ${a?.why ? 'off' : ''} ${picked(it) ? 'on' : ''}`} data-card={it.card}>
                <HandCard
                  data={data}
                  code={it.card}
                  plan={it.plan}
                  off={a?.why ?? null}
                  chosen={picked(it)}
                  alarm={cardAlarm ?? undefined}
                  onClick={() => !a?.why && onPick(picked(it) ? null : { seat: it.seat, card: it.card })}
                />
                <button
                  className="info"
                  data-testid="reaction-info"
                  aria-label={`Карта «${cardByCode(data, it.card).name}» целиком`}
                  onClick={() => onInfo(it.seat, it.card)}
                >
                  i
                </button>
                {/* ui-fixes: faded, without the strip over it; the reason in short under it, in full behind «i» */}
                {a?.why && <span className="as-why" data-testid="reaction-why">сейчас нельзя</span>}
                {!a?.why && now.ok && fateOf(it.seat, it.card) && (
                  <span className="as-fate-card" data-testid="reaction-fate">
                    {fateOf(it.seat, it.card)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {fuse && <Fuse {...fuse} />}
      {dodge && (
        <button className="alarm-skip as-dodge" data-testid="dodge" onClick={() => onAct([{ type: 'cover', seat: dodge.seat }])}>
          {dodge.label}
          <small className="as-fate">{dodge.what}</small>
        </button>
      )}
      <div className="as-btns">
        {legend?.map((x, i) => <OakButton key={x.label} b={{ key: `legendy${i}`, label: x.label, primary: true, testid: i === 0 ? 'legendy-answer' : `legendy-answer-${i + 1}`, onClick: () => onAct([x.action]) }} className="reaction-play legendy-answer" />)}
        <OakButton b={{ key: 'reaction', label: selected ? `Сыграть «${cardByCode(data, selected.card).name}»` : 'Сыграть Реакцию',
          disabled: selected ? null : 'Выберите доступную Реакцию', testid: 'play-reaction',
          onClick: () => selected && onAct([{ type: 'react', seat: selected.seat, card: selected.card }]) }} sign="muzzle" className="reaction-play" />
        <button className="alarm-skip" data-testid="skip-reaction" onClick={() => onAct(seats.map((seat) => ({ type: 'noReaction', seat })))}>
          Пропустить
          {skipFate && <small className="as-fate" data-testid="reaction-fate-skip">{`без Реакции: ${skipFate}`}</small>}
        </button>
      </div>
    </section>
  );
}
