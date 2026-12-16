// d1 «Ночная палуба» (wave 4): the start screen — the same night as the table, seen from our own deck. The sky with the
// moon top left, «Жемчужина» at anchor close by with her lanterns lit, a Company ship on the horizon (one kit render,
// src/ui/art/d1/menu-*.webp), and the modes are brass plaques hung on ropes from the rail cap of our bulwark.
// Same data and test ids as StartV3 (modes / resume / links / version / sheets); only by «?look=d1».
import type { ReactNode } from "react";
import { Icon, MenuSurface } from "../../menus/Menus";
import { useMenuLayout } from "../../menus/layout";
import type { V3Link, V3Mode, V3Resume } from "../../start/StartV3";
import "./start-d1.css";

function Arrow() {
  return (
    <svg
      className="d1-arrow"
      width="20"
      height="12"
      viewBox="0 0 20 12"
      aria-hidden="true"
    >
      <path
        d="M1 6H18M13 1L18 6L13 11"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Two ropes from the rail cap (or from the plaque above) to the rings of a plaque. */
function Ropes() {
  return (
    <span className="d1-ropes" aria-hidden="true">
      <i className="l" />
      <i className="r" />
    </span>
  );
}

function Plaque({ mode, index }: { mode: V3Mode; index: number }) {
  return (
    <button
      className="d1-plaque"
      data-testid={mode.id}
      data-i={index}
      data-primary={mode.id === "quick-bots" || undefined}
      onClick={mode.go}
    >
      <Ropes />
      <span className="d1-plaque-face">
        <span className="d1-screw tl" aria-hidden="true" />
        <span className="d1-screw tr" aria-hidden="true" />
        <span className="d1-screw bl" aria-hidden="true" />
        <span className="d1-screw br" aria-hidden="true" />
        <span className="d1-plaque-medal" aria-hidden="true">
          <Icon name={mode.icon} size={40} />
        </span>
        <span className="d1-plaque-words">
          <b>{mode.title}</b>
          <span className="d1-plaque-text">
            <span className="d1-wide">{mode.text}</span>
            <span className="d1-narrow">{mode.phone}</span>
          </span>
        </span>
        <span className="d1-plaque-cta">
          <span className="d1-wide">{mode.cta}</span>
          <Arrow />
        </span>
      </span>
    </button>
  );
}

function Resume({ r }: { r: V3Resume }) {
  return (
    <section className="d1-plaque d1-resume" data-testid={r.testid}>
      <Ropes />
      <span className="d1-plaque-face">
        <span className="d1-screw tl" aria-hidden="true" />
        <span className="d1-screw tr" aria-hidden="true" />
        <span className="d1-plaque-medal" aria-hidden="true">
          <Icon name="logbook" size={40} />
        </span>
        <span className="d1-plaque-words">
          <small>{r.kicker}</small>
          <b>{r.title}</b>
          <span className="d1-plaque-text">{r.lines.join(" · ")}</span>
        </span>
        <button
          className="d1-plaque-go"
          data-testid={r.ctaTestid}
          onClick={r.go}
        >
          {r.cta}
          <Arrow />
        </button>
      </span>
      {r.onForget && (
        <button
          className="d1-resume-x"
          aria-label="Удалить сохранённую партию"
          onClick={r.onForget}
        >
          ×
        </button>
      )}
    </section>
  );
}

export function StartD1({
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
  const phone = useMenuLayout().mode === "phone";
  return (
    <MenuSurface
      kind="main"
      className={`menus-start d1-start ${phone ? "d1-start-phone" : "d1-start-wide"}`}
    >
      <main className="d1-night">
        <div className="d1-night-scene" aria-hidden="true" />
        <span className="d1-night-glow" aria-hidden="true" />
        <header className="d1-title">
          <small>Пираты · против · Компании</small>
          <h1>Бортом к борту</h1>
          <p>Морской бой два на два, до последнего корабля.</p>
        </header>
        <nav
          className="d1-plaques"
          data-count={modes.length + (resume ? 1 : 0)}
          aria-label="Начать игру"
        >
          {resume && <Resume r={resume} />}
          {modes.map((m, i) => (
            <Plaque key={m.id} mode={m} index={i + (resume ? 1 : 0)} />
          ))}
        </nav>
        <nav className="d1-links" aria-label="Ещё">
          {links.map((l) => (
            <button key={l.label} data-testid={l.testid} onClick={l.go}>
              <span className="d1-link-medal">
                <Icon name={l.icon} size={30} />
              </span>
              <span className="d1-link-label">
                {l.phone ? (
                  <>
                    <span className="d1-wide">{l.label}</span>
                    <span className="d1-narrow">{l.phone}</span>
                  </>
                ) : (
                  l.label
                )}
              </span>
            </button>
          ))}
        </nav>
        <footer className="d1-version">{version}</footer>
      </main>
      {sheets}
    </MenuSurface>
  );
}
