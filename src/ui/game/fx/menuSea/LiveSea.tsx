// «Живое море в меню» (wave 2, item 5): water, a ship rocking at anchor, clouds, glints — for the menu of the new look
// («Вид: экраны» places it, e.g. in the stern window of StartV3). Every layer is a still image made once (art.ts, the
// ship — the menu's own picture); only the wrappers move, by transform and opacity, in CSS (liveSea.css).
// It stands still with ⚙ «Меньше движения» (data-v3-motion="less" on <html>) and prefers-reduced-motion, and pauses
// like the menu's scene: when it is off screen, the tab is hidden, a window covers the menu or effects are «простые»
// (src/ui/menus/motion.ts). It never takes a press (pointer-events: none).
import { useEffect, useMemo, useRef } from 'react';
import { initMenuMotion, menuMotionAllowed, subscribeMenuMotion } from '../../../menus/motion';
import { beamSVG, capeSVG, cloudSVG, foamSVG, glintSVG, HORIZON, moonPathSVG, moonSVG, rippleSVG, skySVG, svgUrl, waveSVG } from './art';
import './liveSea.css';

const ships = import.meta.glob('../../../menus/art/Boat_{pearl,revenge,endeavour,dutch}-asset-ship_*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const shipUrl = (ship: LiveSeaShip) => ships[`../../../menus/art/Boat_${ship}-asset-ship_${ship}.svg`];

export type LiveSeaShip = 'pearl' | 'revenge' | 'endeavour' | 'dutch';

/** The pictures, made once for the page and decoded ahead (RULES.md: prepare before the show). */
interface Art { sky: string; waves: string[]; ripples: string[]; clouds: string[]; glint: string; moon: string; path: string; capes: string[]; beam: string; foam: string }
let ART: Art | null = null;
function art() {
  if (!ART) {
    ART = {
      sky: svgUrl(skySVG()), waves: [0, 1, 2].map((k) => svgUrl(waveSVG(k))), ripples: [0, 1, 2].map((k) => svgUrl(rippleSVG(k))), clouds: [0, 1, 2].map((k) => svgUrl(cloudSVG(k))),
      glint: svgUrl(glintSVG()), moon: svgUrl(moonSVG()), path: svgUrl(moonPathSVG()), capes: [svgUrl(capeSVG(false)), svgUrl(capeSVG(true))], beam: svgUrl(beamSVG()), foam: svgUrl(foamSVG()),
    };
    if (typeof Image !== 'undefined') for (const src of [ART.sky, ...ART.waves, ...ART.ripples, ...ART.clouds, ART.glint, ART.moon, ART.path, ...ART.capes, ART.beam, ART.foam]) { const im = new Image(); im.src = src; void im.decode().catch(() => {}); }
  }
  return ART;
}
/** Warm the pictures while the menu is idle (optional: the component makes them itself). */
export const prepareLiveSea = () => void art();

/** The glints: where on the water (share of width, share of the sea's height) and their beat; most lie on the moon's path (the moon is high on the left). */
const GLINTS = [[0.17, 0.06, 0], [0.2, 0.14, 1.1], [0.14, 0.22, 2.3], [0.23, 0.3, 0.6], [0.12, 0.4, 1.7], [0.27, 0.48, 2.9], [0.16, 0.6, 0.3], [0.62, 0.2, 2.1], [0.82, 0.36, 1.4], [0.45, 0.66, 2.6]];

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
      <img className="lsea-moon" src={a.moon} alt="" draggable={false} />
      <img className="lsea-drift-hi" src={a.clouds[1]} alt="" draggable={false} />
      {a.clouds.map((src, k) => (
        <div key={k} className={`lsea-drift c${k}`}><img src={src} alt="" draggable={false} /></div>
      ))}
      <img className="lsea-cape l" src={a.capes[0]} alt="" draggable={false} />
      <div className="lsea-beam"><img src={a.beam} alt="" draggable={false} /></div>
      <img className="lsea-cape r" src={a.capes[1]} alt="" draggable={false} />
      <div className="lsea-band b0" style={{ ['--ripple' as string]: `url("${a.ripples[0]}")` }}><img src={a.waves[0]} alt="" draggable={false} /></div>
      <div className="lsea-glints">
        {GLINTS.map(([x, y, d], i) => (
          <img key={i} src={a.glint} alt="" draggable={false} style={{ left: `${x * 100}%`, top: `${y * 100}%`, animationDelay: `${d}s` }} />
        ))}
      </div>
      <div className="lsea-band b1" style={{ ['--ripple' as string]: `url("${a.ripples[1]}")` }}><img src={a.waves[1]} alt="" draggable={false} /></div>
      <img className="lsea-path near" src={a.path} alt="" draggable={false} />
      <div className="lsea-ship" style={{ ['--ship-url' as string]: `url("${shipUrl(ship)}")` }}><img src={shipUrl(ship)} alt="" draggable={false} /><i className="lsea-lit" /><img className="lsea-foam" src={a.foam} alt="" draggable={false} /><img className="lsea-bow" src={a.foam} alt="" draggable={false} /></div>
      <div className="lsea-band b2" style={{ ['--ripple' as string]: `url("${a.ripples[2]}")` }}><img src={a.waves[2]} alt="" draggable={false} /></div>
      <img className="lsea-path front" src={a.path} alt="" draggable={false} />
      <div className="lsea-reflect"><img src={shipUrl(ship)} alt="" draggable={false} /></div>
    </div>
  );
}
