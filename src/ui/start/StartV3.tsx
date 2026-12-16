// The start screen in the new look «Каюта капитана» (?look=v3, ⚙ «Новый вид (проба)»), wave 2.
// The same harbour scene and the same buttons (and test ids) as Start.tsx, framed as the captain's cabin: the sea
// through the stern window, the modes on the captain's desk lit by a lantern from the top left.
// The modes are orders on parchment pinned to the desk (variant «a»; the oak plaques «b» lost in art round 1).
import type { ReactNode } from 'react';
import { Icon, MenuScene, MenuSurface, Flourish } from '../menus/Menus';
import { LiveSea } from '../game/fx/menuSea/LiveSea';
import { useMenuLayout } from '../menus/layout';
import './start-v3.css';

const rig = import.meta.glob('../game/art/rig/{deck-lantern,deck-cannon,deck-balls,deck-coil,prop-candle,prop-ink}.svg', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;
const prop = (name: string) => rig[`../game/art/rig/${name}.svg`];


export interface V3Mode {
  id: string;
  icon: string;
  title: string;
  text: string;
  phone: string;
  cta: string;
  go: () => void;
}

export interface V3Resume {
  testid: string;
  kicker: string;
  title: string;
  lines: string[];
  cta: string;
  ctaTestid?: string;
  go: () => void;
  onForget?: () => void;
}

export interface V3Link {
  icon: string;
  label: string;
  phone?: string;
  testid?: string;
  go: () => void;
}

function Arrow() {
  return (
    <svg className="v3-arrow" width="22" height="14" viewBox="0 0 22 14" aria-hidden="true">
      <path d="M1 7H20M14 1L20 7L14 13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A card of a mode: a parchment order (a) or an oak plaque (b). The face is clipped; the shadow is its own layer. */
function ModeCard({ mode, index }: { mode: V3Mode; index: number }) {
  return (
    <button className="v3-mode" data-testid={mode.id} data-i={index} data-primary={mode.id === 'quick-bots' || undefined} onClick={mode.go}>
      <span className="v3-mode-shadow" aria-hidden="true" />
      <span className="v3-mode-face">
        <span className="v3-mode-medal">
          <Icon name={mode.icon} size={50} />
        </span>
        <span className="v3-mode-plate">
          <b>{mode.title}</b>
        </span>
        <span className="v3-mode-text">
          <span className="v3-desktop">{mode.text}</span>
          <span className="v3-phone">{mode.phone}</span>
        </span>
        <span className="v3-mode-cta">
          {mode.cta}
          <Arrow />
        </span>
      </span>
      <span className="v3-tack l" aria-hidden="true" />
      <span className="v3-tack r" aria-hidden="true" />
    </button>
  );
}

function ResumeCard({ r }: { r: V3Resume }) {
  return (
    <section className="v3-mode v3-resume" data-testid={r.testid}>
      <span className="v3-mode-shadow" aria-hidden="true" />
      <span className="v3-mode-face">
        <span className="v3-mode-medal">
          <Icon name="logbook" size={50} />
        </span>
        <span className="v3-mode-plate">
          <small>{r.kicker}</small>
          <b>{r.title}</b>
        </span>
        <span className="v3-mode-text">
          {r.lines.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </span>
        <button className="v3-mode-go" data-testid={r.ctaTestid} onClick={r.go}>
          {r.cta}
          <Arrow />
        </button>
      </span>
      {r.onForget && (
        <button className="v3-resume-x" aria-label="Удалить сохранённую партию" onClick={r.onForget}>
          ×
        </button>
      )}
      <span className="v3-tack l" aria-hidden="true" />
      <span className="v3-tack r" aria-hidden="true" />
    </section>
  );
}

/** «Живое море» (Анимации) in the stern window — only by `?liveSea`: the art director (round 5) found the menu with it
 *  poorer than the harbour (one ship of four, no fort), so the accepted harbour stays the default. */
const liveSea = typeof location !== 'undefined' && new URLSearchParams(location.search).has('liveSea');

/** The stern window around the harbour: oak posts, a carved beam, a sill, brass corner plates. */
function SternWindow() {
  return (
    <div className="v3-window" aria-hidden="true" data-art-overlap-ok="the frame lies over the edges of the harbour scene">
      <span className="v3-window-beam" />
      <span className="v3-window-post l" />
      <span className="v3-window-post r" />
      <span className="v3-window-sill" />
      <span className="v3-window-corner tl" />
      <span className="v3-window-corner tr" />
      <span className="v3-window-corner bl" />
      <span className="v3-window-corner br" />
    </div>
  );
}

export function StartV3({
  modes,
  resume,
  links,
  version,
  sheets,
}: {
  modes: V3Mode[];
  resume: V3Resume | null;
  links: V3Link[];
  version: ReactNode;
  sheets: ReactNode;
}) {
  const phone = useMenuLayout().mode === 'phone';
  return (
    <MenuSurface kind="main" className={`menus-start v3-start v3-menu-a`}>
      <main className="v3-cabin">
        <section className="v3-hero">
          {liveSea ? (
            <div className="menu-scene v3-live-sea">
              <LiveSea ship="pearl" />
            </div>
          ) : (
            <MenuScene name="Main" />
          )}
          <SternWindow />
          <div className="v3-heading">
            <small>Пираты · против · Компании</small>
            <h1>Бортом к борту</h1>
            <Flourish />
            <p>Морской бой два на два, до последнего корабля.</p>
          </div>
        </section>
        <section className="v3-desk" data-count={modes.length + (resume ? 1 : 0)}>
          <span className="v3-lamp-glow" aria-hidden="true" />
          {!phone && <span className="v3-chart" aria-hidden="true" data-art-overlap-ok="the medals lie on the chart on purpose" />}
          <img className="v3-prop v3-lantern" src={prop('deck-lantern')} alt="" aria-hidden="true" />
          {!phone && <img className="v3-prop v3-ink" src={prop('prop-ink')} alt="" aria-hidden="true" />}
          {!phone && <img className="v3-prop v3-candle" src={prop('prop-candle')} alt="" aria-hidden="true" />}
          <nav className="v3-modes" aria-label="Начать игру">
            {resume && <ResumeCard r={resume} />}
            {modes.map((m, i) => (
              <ModeCard key={m.id} mode={m} index={i + (resume ? 1 : 0)} />
            ))}
          </nav>
          <nav className="v3-links" aria-label="Ещё">
            {links.map((l) => (
              <button key={l.label} data-testid={l.testid} onClick={l.go}>
                <span className="v3-medal">
                  <Icon name={l.icon} size={38} />
                </span>
                <span className="v3-label">
                  {l.phone ? (
                    <>
                      <span className="v3-desktop">{l.label}</span>
                      <span className="v3-phone">{l.phone}</span>
                    </>
                  ) : (
                    l.label
                  )}
                </span>
              </button>
            ))}
          </nav>
          <div className="v3-deck-props" aria-hidden="true">
            <img className="v3-prop v3-coil" src={prop('deck-coil')} alt="" />
            <img className="v3-prop v3-cannon" src={prop('deck-cannon')} alt="" />
            <img className="v3-prop v3-balls" src={prop('deck-balls')} alt="" />
          </div>
          <footer className="v3-version">{version}</footer>
        </section>
      </main>
      {sheets}
    </MenuSurface>
  );
}
