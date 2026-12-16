// d1 «Ночная палуба» (wave 4, idea A «корабли вместо табличек»): the ship of a plank, big, on the night water. The ship
// itself shows its state — the sails set (all / fewer / none), holes in the hull for the lost Hull, burnt-out ports for
// the lost Guns, men on deck for the Crew, fire — and the plank around it is only a thin brass strip of numbers (d1.css).
// The drawing is the art kit of the print (tools/look-d1/render.mjs → art/*.webp), one <img> per state: nothing inside
// it moves, the table only swaps or moves it (docs/mockups/anim/RULES.md 2).
//
// Anchors of the effects — CONTRACTS §8.3 (accepted by «Анимации», signal animacii--fx-ships; src/ui/game/fx/boatPoints.ts): the root carries data-fx-boat=<code>; inside, empty
// boxes with data-fx-part = hull | ports (+ data-fx-side left|right) | sails | deck | waterline (and stern — the lantern)
// mark where a shot lands, where the guns fire from, where the sails are, where men stand, where the ship meets the water;
// data-fx-caption=<code> — where a short caption of a Volley stands by the ship.
import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { FLAME } from "../../game/art/fire";
import { useLook } from "../look";
import geo from "../../art/d1/ships.json";

import { KIND, d1ShipUrl } from "./shipArt";
type Frame = { x0: number; x1: number; top: number; bottom: number };
const FRAMES = geo.frames as Record<"near" | "far", Frame>;
const FH = FRAMES.near.bottom - FRAMES.near.top;
const fw = (F: Frame) => F.x1 - F.x0;
/** A point of the ship (kit units, the waterline at y 0) → percent of the picture box of its row. */
const pxOf = (F: Frame) => (x: number) =>
  `${(((x - F.x0) / fw(F)) * 100).toFixed(2)}%`;
const py = (y: number) => `${(((y - FRAMES.near.top) / FH) * 100).toFixed(2)}%`;

/** A fixed scatter: a mark must not jump between renders (not the game's RNG — nothing here changes the game). */
const rnd = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export type DeckShipProps = {
  code: string;
  near: boolean;
  sunk: boolean;
  submerged: boolean;
  fires: number;
  hull: [number, number];
  sails: [number, number];
  guns: [number, number];
  crew: [number, number];
};

function sailSet(v: number, max: number): "full" | "reefed" | "furled" {
  return v >= max ? "full" : v <= 0 ? "furled" : "reefed";
}

/** The overlay of the damage in the picture's own units (viewBox = the frame of the kit render). */
function damageSvg(kind: string, row: string, p: DeckShipProps): string {
  const g = (
    geo.geo as Record<
      string,
      { hb: number; Bh: number; masts: { x: number; top: number }[] }
    >
  )[`${kind}-${row}`];
  if (!g) return "";
  const dir = row === "far" ? -1 : 1; // the bow: left for the near row, right for the far one
  let s = "";
  // the Hull: a hole for every lost ~1/6 of it, along the side between the waterline and the rail
  const lostHull = p.hull[1] - p.hull[0];
  const holes = Math.min(
    7,
    Math.round((lostHull / Math.max(1, p.hull[1])) * 7),
  );
  for (let i = 0; i < holes; i++) {
    const x = (-0.72 + 1.44 * ((i * 0.618 + 0.13) % 1)) * g.hb * dir;
    const y = -g.Bh * (0.28 + 0.5 * rnd(i, 3));
    const r = 2.4 + rnd(i, 5) * 1.4; // round 1: the holes read from the table (they were 4–6 px on the phone)
    const pts: string[] = [];
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      const rr = r * (0.7 + rnd(i, k) * 0.5);
      pts.push(
        `${(x + Math.cos(a) * rr * 1.3).toFixed(2)},${(y + Math.sin(a) * rr * 0.85).toFixed(2)}`,
      );
    }
    s += `<ellipse cx="${x.toFixed(2)}" cy="${(y + 0.3).toFixed(2)}" rx="${(r * 2.6).toFixed(2)}" ry="${(r * 1.5).toFixed(2)}" fill="url(#d1char)"/>`;
    s += `<path d="M${(x - r * 1.3).toFixed(2)} ${y.toFixed(2)} l${(-1.4 - rnd(i, 7)).toFixed(2)} -.4 M${(x + r * 1.2).toFixed(2)} ${(y + 0.4).toFixed(2)} l${(1.6 + rnd(i, 8)).toFixed(2)} .5" stroke="#e0bf86" stroke-width=".7" stroke-linecap="round"/>`;
    s += `<polygon points="${pts.join(" ")}" fill="#06050a" stroke="#d6a868" stroke-width=".55" stroke-linejoin="bevel"/>`;
    s += `<path d="M${(x - r * 0.6).toFixed(2)} ${(y - r * 0.7).toFixed(2)} q${(r * 0.8).toFixed(2)} -${(r * 0.3).toFixed(2)} ${(r * 1.4).toFixed(2)} ${(r * 0.2).toFixed(2)}" stroke="#8fa6cc" stroke-width=".35" fill="none" opacity=".8"/>`;
  }
  // the Guns: a scorched, empty port for every lost gun (on the row of the ports, from the bow aft)
  const lostGuns = Math.max(0, p.guns[1] - p.guns[0]);
  for (let i = 0; i < lostGuns; i++) {
    const x = (-0.45 + 0.42 * i) * g.hb * dir,
      y = -g.Bh * 0.52;
    s += `<ellipse cx="${x.toFixed(2)}" cy="${(y - 1.6).toFixed(2)}" rx="3.4" ry="2.6" fill="url(#d1char)"/><rect x="${(x - 1.5).toFixed(2)}" y="${(y - 1.3).toFixed(2)}" width="3" height="2.6" fill="#0a0806"/>`;
  }
  // the Crew: men on the deck, lit by the lanterns from the stern
  const men = Math.max(0, Math.min(6, p.crew[0]));
  for (let i = 0; i < men; i++) {
    const x = (-0.38 + 0.26 * i + rnd(i, 9) * 0.06) * g.hb * dir,
      y = -g.Bh - 0.6;
    s += `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)})"><path d="M-1.1 0 L-.8 -3.4 Q0 -4.1 .8 -3.4 L1.1 0 Z" fill="#141826"/><circle cx="0" cy="-4.5" r=".95" fill="#1a1e2c"/><path d="M${(0.45 * -dir).toFixed(2)} -4.9 a.95 .95 0 0 1 .5 .9" stroke="#e8b46a" stroke-width=".35" fill="none" opacity=".8"/></g>`;
  }
  if (!s) return "";
  const F = FRAMES[row as "near" | "far"];
  return `<svg viewBox="${F.x0} ${F.top} ${fw(F)} ${FH}" preserveAspectRatio="none"><defs><radialGradient id="d1char"><stop offset="0" stop-color="#120a06" stop-opacity=".9"/><stop offset=".6" stop-color="#2a1a10" stop-opacity=".45"/><stop offset="1" stop-color="#2a1a10" stop-opacity="0"/></radialGradient></defs>${s}</svg>`;
}

/** The colour of the cloth of each ship (the torn rag on the broken mast of a wreck). */
const RAG: Record<string, string> = {
  pearl: "#23263a",
  revenge: "#5e2020",
  endeavour: "#cbbf9f",
  dutch: "#4a5a50",
};

/**
 * A sunk ship (the steady look after the sinking clip of «Анимации», which takes the ship under at its waterline): the
 * top of the broken mainmast with a rag of her cloth stands out of the water, planks and a barrel float round it, slow
 * rings of foam. The root is then a `.wreck` (CONTRACTS §8.3: the effects do not take it for a ship on the water).
 */
function wreckSvg(kind: string, row: "near" | "far"): string {
  const F = FRAMES[row],
    dir = row === "far" ? -1 : 1,
    rag = RAG[kind] ?? "#23263a";
  const plank = (x: number, y: number, w: number, a: number) =>
    `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="${-w / 2}" y="-1.1" width="${w}" height="2.2" rx=".6" fill="#2b2119"/><path d="M${-w / 2 + 0.6} -1 H${w / 2 - 0.6}" stroke="#9db3d6" stroke-width=".4" opacity=".7"/></g>`;
  let s = "";
  for (let i = 0; i < 3; i++)
    s += `<ellipse cx="${(-6 + i * 4) * dir}" cy="${1 + i * 0.6}" rx="${16 + i * 13}" ry="${2.2 + i * 1.6}" fill="none" stroke="#a9c2e6" stroke-width=".5" opacity="${0.42 - i * 0.12}"/>`;
  // the broken mast, leaning, with a yard and the rag
  s += `<g transform="translate(${-4 * dir} 1) rotate(${11 * dir})">`;
  s += `<rect x="-1.6" y="-44" width="3.2" height="45" fill="#251c15"/><path d="M${-1.2 * dir} -43 V0" stroke="#9db3d6" stroke-width=".55" opacity=".8"/>`;
  s += `<path d="M-1.6 -44 l1 -2.2 l.9 1.4 l.8 -1.8 l.5 2.6 Z" fill="#251c15"/>`;
  s += `<rect x="-15" y="-31" width="30" height="1.8" rx=".7" fill="#2b2119" transform="rotate(${-6 * dir} 0 -30)"/>`;
  s += `<path d="M-13 -29.5 L13 -32 L11 -22 L6 -25 L3 -17 L-2 -23 L-7 -18 L-10 -24 Z" fill="${rag}" opacity=".92" transform="rotate(${-6 * dir} 0 -30)"/>`;
  s += `<path d="M-13 -29.5 L13 -32" stroke="#b9cff6" stroke-width=".45" opacity=".6" transform="rotate(${-6 * dir} 0 -30)"/>`;
  s += `</g>`;
  s +=
    plank(-34 * dir, 0.4, 13, 8) +
    plank(28 * dir, 1.2, 10, -14) +
    plank(46 * dir, 0.2, 7, 4) +
    plank(-54 * dir, 1.6, 8, -6);
  // a barrel
  s += `<g transform="translate(${16 * dir} -.6)"><ellipse cx="0" cy="0" rx="3.4" ry="2.6" fill="#3a2716"/><path d="M-2.2 -2 V2 M2.2 -2 V2" stroke="#1a120b" stroke-width=".6"/><path d="M-3 -1 A3.4 2.6 0 0 1 1 -2.5" stroke="#9db3d6" stroke-width=".45" fill="none" opacity=".7"/></g>`;
  // the moon on the water by the wreck
  s += `<path d="M${-22 * dir} 3 h10 M${-14 * dir} 5 h7 M${6 * dir} 4 h9" stroke="#c8d8f2" stroke-width=".6" opacity=".35" stroke-linecap="round"/>`;
  return `<svg viewBox="${F.x0} ${F.top} ${fw(F)} ${FH}" preserveAspectRatio="none">${s}</svg>`;
}

export const DeckShip = memo(function DeckShip(p: DeckShipProps) {
  const look = useLook();
  const kind = KIND[p.code];
  const row = p.near ? "near" : "far";
  const set = sailSet(p.sails[0], p.sails[1]);
  const url = d1ShipUrl(p.code, row, set);
  const marks = useMemo(
    () => (look === "d1" && kind ? damageSvg(kind, row, p) : ""),
    [look, kind, row, p.hull[0], p.hull[1], p.guns[0], p.guns[1], p.crew[0]],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const burning = p.fires > 0 && !p.sunk;
  const flames = useMemo(
    () =>
      look === "d1" && burning
        ? Array.from({ length: Math.min(3, p.fires) }, () =>
            FLAME(18, true),
          ).join("")
        : "",
    [look, burning, p.fires],
  );
  const wreck = useMemo(
    () => (look === "d1" && kind && p.sunk ? wreckSvg(kind, row) : ""),
    [look, kind, row, p.sunk],
  );
  const root = useRef<HTMLSpanElement>(null);
  const g = kind
    ? (
        geo.geo as Record<
          string,
          { hb: number; Bh: number; masts: { x: number; top: number }[] }
        >
      )[`${kind}-${row}`]
    : undefined;
  const dir = p.near ? 1 : -1;
  const F = FRAMES[row],
    px = pxOf(F);
  const main = g ? (g.masts[1] ?? g.masts[0]) : undefined;
  // The numbers stand on the ship itself (the brief: «на кораблях только маленькие латунные цифры»; round 2 of the
  // navigator: a skeleton of its own, not a strip under each ship): the places of the four tracks, in % of the ship's
  // box, as variables on the plank — its strip (Table.tsx, not ours) is laid over the ship by d1.css and reads them.
  useLayoutEffect(() => {
    const plank = root.current?.parentElement;
    if (!plank || !g || !main) return;
    const at: Record<string, [number, number]> = {
      sails: [main.x, main.top * 0.64],
      guns: [-0.58 * g.hb * dir, -g.Bh * 0.5],
      hull: [0.5 * g.hb * dir, 1],
      crew: [0.3 * g.hb * dir, -g.Bh - 5],
      souls: [-0.78 * g.hb * dir, main.top * 0.78],
      fire: [0.78 * g.hb * dir, main.top * 0.78],
    };
    for (const [k, [x, y]] of Object.entries(at)) {
      plank.style.setProperty(`--d1-${k}-x`, px(x));
      plank.style.setProperty(`--d1-${k}-y`, py(y));
    }
    return () => {
      for (const k of Object.keys(at)) {
        plank.style.removeProperty(`--d1-${k}-x`);
        plank.style.removeProperty(`--d1-${k}-y`);
      }
    };
  }, [g, main, dir, row]); // eslint-disable-line react-hooks/exhaustive-deps
  if (look !== "d1" || !url || !kind || !g || !main) return null;
  const part = (name: string, x: number, y: number, w: number, h: number) => (
    <i
      className="d1-part"
      data-fx-part={name}
      style={{
        left: px(x - w / 2),
        top: py(y - h / 2),
        width: `${((w / fw(F)) * 100).toFixed(2)}%`,
        height: `${((h / FH) * 100).toFixed(2)}%`,
      }}
    />
  );
  return (
    <span
      ref={root}
      className={`d1-ship ${row}${p.sunk ? " sunk wreck" : ""}${p.submerged ? " under" : ""}${burning ? " burning" : ""} sails-${set}`}
      data-fx-boat={p.code}
      data-fx-bow={p.near ? "left" : "right"}
      data-art-overlap-ok
      aria-hidden
    >
      <span className="d1-ship-body" data-fx-bob>
        <img src={url} alt="" draggable={false} decoding="async" />
        {marks && (
          <span
            className="d1-ship-marks"
            dangerouslySetInnerHTML={{ __html: marks }}
          />
        )}
        {flames && (
          <span
            className="d1-ship-fire"
            dangerouslySetInnerHTML={{ __html: flames }}
          />
        )}
      </span>
      {wreck && (
        <span
          className="d1-wreck"
          dangerouslySetInnerHTML={{ __html: wreck }}
        />
      )}
      {p.near && !p.sunk && (
        <i
          className="d1-lamp-pool"
          style={{ left: px(g.hb * 0.95), top: py(2) }}
        />
      )}
      {part("hull", 0, -g.Bh * 0.5, g.hb * 1.6, g.Bh * 0.9)}
      {/* the ports of the side, its halves by the screen (CONTRACTS §8.3: data-fx-side — the Volley takes the one towards the target) */}
      <i
        className="d1-part"
        data-fx-part="ports"
        data-fx-side="left"
        style={{
          left: px(-g.hb * 0.8),
          top: py(-g.Bh * 0.52),
          width: `${(((g.hb * 0.8) / fw(F)) * 100).toFixed(2)}%`,
          height: "0",
        }}
      />
      <i
        className="d1-part"
        data-fx-part="ports"
        data-fx-side="right"
        style={{
          left: px(0),
          top: py(-g.Bh * 0.52),
          width: `${(((g.hb * 0.8) / fw(F)) * 100).toFixed(2)}%`,
          height: "0",
        }}
      />
      {/* the place of a short caption of the Volley by the ship (CONTRACTS §8.3: data-fx-caption) — over the masts */}
      <i
        className="d1-part d1-caption"
        data-fx-caption={p.code}
        style={{
          left: px(main.x - 40),
          top: py(Math.min(...g.masts.map((m) => m.top)) - 6),
          width: `${((80 / fw(F)) * 100).toFixed(2)}%`,
          height: "0",
        }}
      />
      {part("sails", main.x, main.top * 0.55, 46, main.top * -0.55)}
      {part("deck", 0, -g.Bh - 2, g.hb * 1.4, 4)}
      {part("waterline", 0, 0, g.hb * 2, 0)}
      {part("stern", g.hb * 0.95 * dir, -g.Bh * 1.2, 8, 8)}
    </span>
  );
});
