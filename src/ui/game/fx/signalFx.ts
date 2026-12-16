// Window «Анимации», wave 3: the signals to the ally on the table. A port of signalFx / PLAY.ui_signal of
// docs/mockups/anim/level1/play-misc.js (see PORTING.md): the code is the reference's; what changed is how the table is
// found (the board of the animation layer, the data-fx-* DOM contract) and that the effect is its own layer.
// A signal is not an event of the engine (src/net/signals.ts): the network brings it, Signals.tsx writes it in words, and
// `playSignal` raises a flag with the glyph of the signal and its short phrase at the ship that speaks; a signal with a
// target draws a dotted course to the target and puts its mark on it (a sight — «Бью сюда», a lifebuoy — «Спасаем»).
// The flag of the own team is green, of the other — bordo. Only transform and opacity; it never takes a press
// (.fx-signals, pointer-events: none); with «Меньше движения» or prefers-reduced-motion it draws nothing (the line of
// Signals.tsx stays). Outside the queue of clips: a signal does not wait for the show and the show does not wait for it.
import { SIGNALS, type SignalKind } from '../../../net/signals';
import { cueOutside } from './cue';

export interface SignalShown { from: string; kind: SignalKind; target: string | null }

const SIGNAL_GLYPH: Record<SignalKind, string> = {
  target: '<circle r="4.4" fill="none" stroke="#fff" stroke-width="1.5"/><path d="M-7 0H-2.6M2.6 0H7M0 -7V-2.6M0 2.6V7" stroke="#fff" stroke-width="1.5"/>',
  save: '<circle r="4.8" fill="none" stroke="#fff" stroke-width="2.6"/><circle r="4.8" fill="none" stroke="#c94a3a" stroke-width="2.6" stroke-dasharray="3.8 3.8"/>',
  first: '<path d="M-1.5 -5 L1.6 -6.4 V6" stroke="#fff" stroke-width="2" fill="none" stroke-linejoin="round"/>',
  powder: '<rect x="-4.2" y="-5" width="8.4" height="10" rx="3" fill="#b9814a" stroke="#fff" stroke-width="1.1"/><path d="M-4.2 -1.6H4.2M-4.2 1.6H4.2" stroke="#fff" stroke-width=".9"/>',
  regroup: '<path d="M-5.2 -1.6 A5.2 5.2 0 0 1 4.2 -3.2 M4.2 -3.2 L4.8 -6.6 M4.2 -3.2 L0.8 -3.8 M5.2 1.6 A5.2 5.2 0 0 1 -4.2 3.2 M-4.2 3.2 L-4.8 6.6 M-4.2 3.2 L-0.8 3.8" stroke="#fff" stroke-width="1.4" fill="none" stroke-linecap="round"/>',
  reaction: '<path d="M0 -6 L5.2 -3.8 V0.6 C5.2 3.6 2.6 5.2 0 6.4 C-2.6 5.2 -5.2 3.6 -5.2 0.6 V-3.8Z" fill="none" stroke="#fff" stroke-width="1.4"/>',
  wait: '<path d="M-3.8 -5.4 H3.8 M-3.8 5.4 H3.8 M-3.2 -5.4 C-3.2 -1.2 3.2 1.2 3.2 5.4 M3.2 -5.4 C3.2 -1.2 -3.2 1.2 -3.2 5.4" stroke="#fff" stroke-width="1.3" fill="none"/>',
  yes: '<path d="M-5 0 L-1.4 3.8 L5.4 -4.4" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  no: '<path d="M-4.4 -4.4 L4.4 4.4 M4.4 -4.4 L-4.4 4.4" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>',
};
/** The signal flag: a mast with a swallowtail cloth, the glyph of the signal on it (own team — green, the other — bordo). */
function signalFlagSvg(kind: SignalKind, own: boolean): string {
  return `<svg viewBox="-3 -42 42 46" width="42" height="46" aria-hidden="true"><path d="M0 4 V-39" stroke="#3a2a1a" stroke-width="2.4" stroke-linecap="round"/><circle cx="0" cy="-39.5" r="2.2" fill="#d8b25a" stroke="#5a4020" stroke-width=".6"/><g class="sgf-cloth"><path d="M1.2 -37 H35 L29 -28 L35 -19 H1.2Z" class="${own ? 'own' : 'enemy'}" stroke="#20160c" stroke-width="1"/><path d="M1.2 -35 H32" stroke="rgba(255,255,255,.28)" stroke-width="1"/><path d="M1.2 -21 H31" stroke="rgba(0,0,0,.22)" stroke-width="1"/><g transform="translate(15.5 -28)">${SIGNAL_GLYPH[kind] || ''}</g></g></svg>`;
}
const SIGNAL_MARK: Partial<Record<SignalKind, string>> = {
  target: '<svg viewBox="-22 -22 44 44" width="44" height="44" aria-hidden="true"><circle r="15" fill="none" stroke="#8e2a24" stroke-width="2.6"/><circle r="15" fill="none" stroke="#fff3d6" stroke-width=".8"/><path d="M-21 0H-9M9 0H21M0 -21V-9M0 9V21" stroke="#8e2a24" stroke-width="2.6" stroke-linecap="round"/><circle r="2.4" fill="#8e2a24"/></svg>',
  save: '<svg viewBox="-22 -22 44 44" width="44" height="44" aria-hidden="true"><circle r="13" fill="none" stroke="#f6efe0" stroke-width="7"/><circle r="13" fill="none" stroke="#c94a3a" stroke-width="7" stroke-dasharray="10.2 10.2" transform="rotate(-20)"/><circle r="16.5" fill="none" stroke="#3a2a1a" stroke-width=".9"/><circle r="9.5" fill="none" stroke="#3a2a1a" stroke-width=".9"/></svg>',
};

interface Pt { x: number; y: number }
interface SigCtx { board: HTMLElement; layer: HTMLElement }

/** The board of the animation layer (FxLayer puts .fx-layer as a last child of the board) and the layer of the signals. */
function sigCtx(doc: Document): SigCtx | null {
  const board = doc.querySelector('.fx-layer')?.parentElement;
  if (!board) return null;
  let layer = board.querySelector<HTMLElement>(':scope > .fx-signals');
  if (!layer) {
    layer = doc.createElement('div');
    layer.className = 'fx-signals';
    layer.setAttribute('aria-hidden', 'true');
    board.appendChild(layer);
  }
  return { board, layer };
}
const box = (c: SigCtx, el: Element) => {
  const r = el.getBoundingClientRect(), b = c.board.getBoundingClientRect();
  return { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height, cx: r.left - b.left + r.width / 2, cy: r.top - b.top + r.height / 2, b: r.bottom - b.top };
};
const shown = (el: Element | null): el is HTMLElement => !!el && el.getClientRects().length > 0 && (el as HTMLElement).offsetWidth > 0;
function mk(c: SigCtx, cls: string, html = ''): HTMLElement {
  const d = c.board.ownerDocument.createElement('div');
  d.className = cls;
  d.innerHTML = html;
  c.layer.appendChild(d);
  return d;
}
function A(el: Element, kf: Keyframe[], d: number, delay = 0, easing = 'ease-out', fill: FillMode = 'both'): Animation {
  return el.animate(kf, { duration: Math.max(1, d), delay, easing, fill });
}
function curve(p0: Pt, p1: Pt, bend: number, n = 18): Pt[] {
  const dx = p1.x - p0.x, dy = p1.y - p0.y;
  const q = { x: (p0.x + p1.x) / 2 - dy * bend, y: (p0.y + p1.y) / 2 + dx * bend };
  return Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return { x: (1 - t) * (1 - t) * p0.x + 2 * (1 - t) * t * q.x + t * t * p1.x, y: (1 - t) * (1 - t) * p0.y + 2 * (1 - t) * t * q.y + t * t * p1.y }; });
}
function tag(c: SigCtx, x: number, y: number, text: string, delay: number, cls: string, dur: number): HTMLElement {
  const t = mk(c, 'tag ' + cls);
  t.textContent = text;
  t.style.left = x + 'px';
  t.style.top = y + 'px';
  A(t, [{ opacity: 0, translate: '0 4px' }, { opacity: 1, translate: '0 0', offset: 0.12 }, { opacity: 1, offset: 0.82 }, { opacity: 0 }], dur, delay);
  return t;
}
/** Where a ship stands: its boat on the water (the new table) or its plank (the flag in the sea between the rows). */
function signalAnchor(c: SigCtx, code: string, mast: boolean): Pt & { under?: boolean } {
  const boat = c.board.querySelector(`[data-fx-boat="${code}"]:not(.wreck)`);
  if (shown(boat)) { const b = box(c, boat); return mast ? { x: b.cx - 4, y: b.y + b.h * 0.25 } : { x: b.cx, y: b.cy }; }
  const pl = c.board.querySelector(`[data-fx-ship="${code}"]`);
  if (!pl) return { x: c.board.clientWidth / 2, y: c.board.clientHeight / 2 };
  const b = box(c, pl), top = b.cy < c.board.clientHeight / 2;
  // the flag stands in the sea between the rows: over a plank of the bottom row, under a plank of the top row
  return mast ? { x: b.x + 30, y: top ? b.b + 50 : b.y + 6, under: top } : { x: b.cx, y: b.cy };
}
/** One signal on the table (t0 — its delay); returns its end (ms). */
function signalFx(c: SigCtx, s: SignalShown, own: boolean, t0 = 0, nick?: string): number {
  const D0 = 2600, p = signalAnchor(c, s.from, true);
  const f = mk(c, 'sigflag', signalFlagSvg(s.kind, own));
  A(f, [{ opacity: 0, transform: `translate(${p.x - 3}px,${p.y - 46 + 20}px) scaleY(.3)` }, { opacity: 1, transform: `translate(${p.x - 3}px,${p.y - 46}px) scaleY(1)`, offset: 0.16 }, { opacity: 1, transform: `translate(${p.x - 3}px,${p.y - 46}px) scaleY(1)`, offset: 0.86 }, { opacity: 0, transform: `translate(${p.x - 3}px,${p.y - 46 + 6}px) scaleY(1)` }], D0, t0, 'cubic-bezier(.2,.8,.3,1)');
  A(f.querySelector('.sgf-cloth')!, [{ transform: 'skewY(0deg) scaleX(1)' }, { transform: 'skewY(-7deg) scaleX(.94)' }, { transform: 'skewY(4deg) scaleX(1)' }, { transform: 'skewY(-3deg) scaleX(.97)' }, { transform: 'skewY(2deg) scaleX(1)' }, { transform: 'skewY(0deg) scaleX(1)' }], 1500, t0 + 300, 'ease-in-out', 'none');
  const say = tag(c, p.x + 22, p.under ? p.y + 12 : p.y - 52, nick ? `«${nick}»: ${SIGNALS[s.kind].text}` : SIGNALS[s.kind].text, t0 + 260, 'sm sig ' + (own ? 'own' : 'enemy'), D0 - 300);
  say.style.left = Math.max(say.offsetWidth / 2 + 4, Math.min(c.board.clientWidth - say.offsetWidth / 2 - 4, p.x + 22)) + 'px'; // the speaker's name keeps the slip inside the table
  if (s.target) {
    const q = signalAnchor(c, s.target, false), from = { x: p.x + 14, y: p.y - 30 };
    const pts = curve(from, q, 0.18, 24), W = c.board.clientWidth, H = c.board.clientHeight;
    const line = mk(c, 'sigline', `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="M${pts.map((o) => `${o.x.toFixed(1)} ${o.y.toFixed(1)}`).join(' L')}" fill="none" stroke="${own ? '#2f6b4f' : '#8e2a24'}" stroke-width="2" stroke-dasharray="2 6" stroke-linecap="round"/></svg>`);
    A(line, [{ opacity: 0 }, { opacity: 0.95, offset: 0.12 }, { opacity: 0.95, offset: 0.8 }, { opacity: 0 }], D0 - 400, t0 + 380);
    const dot = mk(c, 'sigdot ' + (own ? 'own' : 'enemy'));
    const n = pts.length - 1;
    A(dot, pts.map((o, i) => ({ offset: i / n, opacity: i === n ? 0 : 1, transform: `translate(${o.x}px,${o.y}px)` })), 620, t0 + 380, 'cubic-bezier(.3,0,.75,1)', 'forwards');
    const mark = SIGNAL_MARK[s.kind];
    if (mark) {
      const m = mk(c, 'sigmark', mark);
      const at = (k: number, r = 0) => `translate(${q.x}px,${q.y}px) scale(${k}) rotate(${r}deg)`;
      A(m, [{ opacity: 0, transform: at(1.8, -30) }, { opacity: 1, transform: at(1), offset: 0.2 }, { transform: at(1.12), offset: 0.42 }, { transform: at(1), offset: 0.6 }, { opacity: 1, transform: at(1), offset: 0.85 }, { opacity: 0, transform: at(0.9) }], D0 - 600, t0 + 900, 'cubic-bezier(.2,.8,.3,1)');
    }
  }
  return t0 + D0;
}

/** Whether the table moves at all: «Меньше движения» of the new look and the system's reduced motion draw nothing. */
function still(doc: Document): boolean {
  return doc.documentElement.dataset.v3Motion === 'less' || !!doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/**
 * A signal of a player on the table (Signals.tsx calls it for each fresh signal): `own` — the signal is of the viewer's
 * team, `nick` — the name of the speaking ship for its slip («Жемчужина: Бью сюда»). Gives the sound its cue `signal:<kind>` (onOutsideCue). Returns when the drawing is gone (at once when nothing is
 * drawn); never throws into the caller.
 */
export function playSignal(s: SignalShown, own: boolean, opt: { delay?: number; nick?: string; doc?: Document } = {}): Promise<void> {
  const { delay = 0, nick, doc = document } = opt;
  try {
    setTimeout(() => cueOutside(`signal:${s.kind}`), delay);
    const c = still(doc) ? null : sigCtx(doc);
    if (!c) return Promise.resolve();
    const end = signalFx(c, s, own, delay, nick);
    return new Promise((res) => setTimeout(() => {
      for (const el of Array.from(c.layer.children)) if (el.getAnimations({ subtree: true }).every((a) => a.playState === 'finished')) el.remove();
      res();
    }, end + 60));
  } catch (err) {
    console.error(err);
    return Promise.resolve();
  }
}

/** The scene of the reference (?fxScene=signals): its signals one after another, 1.3 s apart, as PLAY.ui_signal. */
export async function playSignals(list: readonly SignalShown[], sideOf: (code: string) => string, viewer: string, nickOf: (code: string) => string, doc: Document = document): Promise<void> {
  const mine = sideOf(viewer);
  await Promise.all(list.map((s, i) => playSignal(s, sideOf(s.from) === mine, { delay: i * 1300, nick: nickOf(s.from), doc })));
}
