// d3 «Живое море»: the sea under the whole screen of the table (and the sunset over it in the menu). Still pictures drawn by
// the kit (tools/look-d3) and four live layers that only move and fade (docs/mockups/anim/RULES.md 1, 10): the swell slides
// with the wind, the flecks of the sun path blink in turn, the shadows of clouds drift over the water, and in the menu the
// clouds drift over the sky. The weather of the round (the board's data-wx, set by fx/weather.ts) changes the sea: a storm
// darkens it and the swell runs faster; the fog, the wind, the rain are drawn by the weather layer of the effects as before.
import { memo, useEffect, useRef, useState } from 'react';
import { d3Art } from './d3';

const STORMY = new Set(['storm', 'wave', 'maelstrom']);
const MISTY = new Set(['fog']);

/** The weather of the board, read once per change (MutationObserver on one attribute — no state on the root, RULES.md 9). */
function useBoardWeather(host: React.RefObject<HTMLElement | null>): string | null {
  const [wx, setWx] = useState<string | null>(null);
  useEffect(() => {
    const game = host.current?.closest('.game');
    const board = game?.querySelector<HTMLElement>('.board');
    if (!board || typeof MutationObserver === 'undefined') return;
    const read = () => setWx(board.dataset.wx ?? null);
    read();
    const mo = new MutationObserver(read);
    mo.observe(board, { attributes: true, attributeFilter: ['data-wx'] });
    return () => mo.disconnect();
  }, [host]);
  return wx;
}

/** The phone table of d3 is drawn for 430 × 932 (the board 859 high); a smaller phone gets it whole, zoomed down
 *  (--d3-z on .game, d3.css zooms the board): min(width / 430, board height / 859), never above 1. */
function useBoardZoom(host: React.RefObject<HTMLElement | null>, on: boolean): void {
  useEffect(() => {
    const game = host.current?.closest<HTMLElement>('.game');
    if (!on || !game) return;
    const set = () => {
      const bar = game.querySelector<HTMLElement>(':scope > .bottom-bar')?.offsetHeight ?? 73;
      const z = Math.min(1, window.innerWidth / 430, (window.innerHeight - bar) / 859);
      game.style.setProperty('--d3-z', z.toFixed(4));
    };
    set();
    window.addEventListener('resize', set);
    return () => { window.removeEventListener('resize', set); game.style.removeProperty('--d3-z'); };
  }, [host, on]);
}

export const D3Sea = memo(function D3Sea({ menu = false }: { menu?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const wx = useBoardWeather(ref);
  useBoardZoom(ref, !menu);
  const storm = !menu && !!wx && STORMY.has(wx);
  const mist = !menu && !!wx && MISTY.has(wx);
  const base = menu ? 'menu' : storm ? 'storm' : mist ? 'fog' : 'sea';
  return (
    <div className={`d3-sea ${menu ? 'menu' : 'table'}`} data-wx={wx ?? undefined} ref={ref} aria-hidden data-testid="d3-sea">
      <picture className="d3-sea-base">
        <source media="(orientation: portrait)" srcSet={d3Art(`${base}-phone`)} />
        <img src={d3Art(`${base}-wide`)} alt="" decoding="async" draggable={false} />
      </picture>
      {!menu && (
        <>
          <span className="d3-sky">
            <i style={{ backgroundImage: `url(${d3Art('sky-clouds')})` }} />
          </span>
          <span className="d3-water">
            <span className="d3-cloudshade">
              <img src={d3Art('cloud-shade')} alt="" draggable={false} />
            </span>
            <span className="d3-swell">
              <i style={{ backgroundImage: `url(${d3Art('swell-tile')})` }} />
            </span>
            <picture className="d3-glint a">
              <source media="(orientation: portrait)" srcSet={d3Art('glint-phone-a')} />
              <img src={d3Art('glint-wide-a')} alt="" draggable={false} />
            </picture>
            <picture className="d3-glint b">
              <source media="(orientation: portrait)" srcSet={d3Art('glint-phone-b')} />
              <img src={d3Art('glint-wide-b')} alt="" draggable={false} />
            </picture>
          </span>
        </>
      )}
    </div>
  );
});
