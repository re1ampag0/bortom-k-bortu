// «Живое море в меню» (wave 2, item 5): water, a ship rocking at anchor, clouds, glints — for the menu of the new look
// («Вид: экраны» places it, e.g. in the stern window of StartV3). Every layer is a still image made once (art.ts, the
// ship — the menu's own picture); only the wrappers move, by transform and opacity, in CSS (liveSea.css).
// It stands still with ⚙ «Меньше движения» (data-v3-motion="less" on <html>) and prefers-reduced-motion, and pauses
// like the menu's scene: when it is off screen, the tab is hidden, a window covers the menu or effects are «простые»
// (src/ui/menus/motion.ts). It never takes a press (pointer-events: none).
import { useEffect, useMemo, useRef } from 'react';
import { initMenuMotion, menuMotionAllowed, subscribeMenuMotion } from '../../../menus/motion';
import { cloudSVG, glintSVG, HORIZON, skySVG, svgUrl, waveSVG } from './art';
import './liveSea.css';

const ships = import.meta.glob('../../../menus/art/Boat_{pearl,revenge,endeavour,dutch}-asset-ship_*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const shipUrl = (ship: LiveSeaShip) => ships[`../../../menus/art/Boat_${ship}-asset-ship_${ship}.svg`];

export type LiveSeaShip = 'pearl' | 'revenge' | 'endeavour' | 'dutch';

/** The pictures, made once for the page and decoded ahead (RULES.md: prepare before the show). */
let ART: { sky: string; waves: string[]; clouds: string[]; glint: string } | null = null;
function art() {
  if (!ART) {
    ART = { sky: svgUrl(skySVG()), waves: [0, 1, 2].map((k) => svgUrl(waveSVG(k))), clouds: [0, 1, 2].map((k) => svgUrl(cloudSVG(k))), glint: svgUrl(glintSVG()) };
    if (typeof Image !== 'undefined') for (const src of [ART.sky, ...ART.waves, ...ART.clouds, ART.glint]) { const im = new Image(); im.src = src; void im.decode().catch(() => {}); }
  }
  return ART;
}
/** Warm the pictures while the menu is idle (optional: the component makes them itself). */
export const prepareLiveSea = () => void art();

/** The glints: where on the water (share of width, share of the sea's height) and their beat. */
const GLINTS = [[0.12, 0.18, 0], [0.22, 0.32, 1.1], [0.31, 0.12, 2.3], [0.44, 0.4, 0.6], [0.58, 0.22, 1.7], [0.7, 0.5, 2.9], [0.83, 0.3, 0.3], [0.9, 0.62, 2.1]];

export function LiveSea({ ship = 'pearl', className = '' }: { ship?: LiveSeaShip; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const a = useMemo(art, []);
  // the menu's rule of motion: paused off screen, in a hidden tab, under a window, with «простые» effects
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    initMenuMotion();
    let visible = true;
    const update = () => { const run = !document.hidden && visible && menuMotionAllowed(); el.style.setProperty('--lsea-play', run ? 'running' : 'paused'); };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; update(); });
    io.observe(el);
    document.addEventListener('visibilitychange', update);
    const off = subscribeMenuMotion(update);
    update();
    return () => { off(); io.disconnect(); document.removeEventListener('visibilitychange', update); };
  }, []);
  return (
    <div ref={ref} className={'lsea ' + className} aria-hidden="true" style={{ ['--lsea-horizon' as string]: `${HORIZON * 100}%` }}>
      <img className="lsea-sky" src={a.sky} alt="" draggable={false} />
      {a.clouds.map((src, k) => (
        <div key={k} className={`lsea-drift c${k}`}><img src={src} alt="" draggable={false} /></div>
      ))}
      <div className="lsea-band b0"><img src={a.waves[0]} alt="" draggable={false} /></div>
      <div className="lsea-glints">
        {GLINTS.map(([x, y, d], i) => (
          <img key={i} src={a.glint} alt="" draggable={false} style={{ left: `${x * 100}%`, top: `${y * 100}%`, animationDelay: `${d}s` }} />
        ))}
      </div>
      <div className="lsea-band b1"><img src={a.waves[1]} alt="" draggable={false} /></div>
      <div className="lsea-ship"><img src={shipUrl(ship)} alt="" draggable={false} /></div>
      <div className="lsea-band b2"><img src={a.waves[2]} alt="" draggable={false} /></div>
    </div>
  );
}
