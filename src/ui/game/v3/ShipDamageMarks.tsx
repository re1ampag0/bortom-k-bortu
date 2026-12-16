// The damage marks of the ship window (new look only): over the still picture while the scene loads (a box with the
// class of the stills, so it hides with them when the live scene starts), then inside the live ship layer, so the holes
// bob with the planks. The marks follow the shown state (the window's own `shown`), not the true one.
import { useLayoutEffect, useMemo, useRef } from 'react';
import { findShipLayer, SHIP_AT, shipDamageSvg, type ShipDamage } from './shipDamage';

export function ShipDamageMarks({ code, damage }: { code: string; damage: ShipDamage }) {
  const still = useRef<HTMLDivElement>(null);
  const key = [damage.hull, damage.hullMax, damage.sails, damage.sailsMax, damage.guns, damage.gunsMax, damage.burning].join();
  const svg = useMemo(() => shipDamageSvg(damage), [key]);
  const at = SHIP_AT[code];
  useLayoutEffect(() => {
    const header = still.current?.parentElement;
    if (!header || !svg) return;
    const marks = document.createElement('div');
    marks.className = 'sw-dmg-live';
    marks.setAttribute('aria-hidden', 'true');
    marks.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    marks.innerHTML = svg;
    // the scene may build its layers late or again (a resize to a phone): keep watching the header's children
    const place = () => { const layer = findShipLayer(header); if (layer && marks.parentElement !== layer) layer.append(marks); };
    place();
    const watch = new MutationObserver(place);
    watch.observe(header, { childList: true, subtree: true });
    return () => { watch.disconnect(); marks.remove(); };
  }, [svg]);
  if (!at || !svg) return null;
  return <div ref={still} className="sw-scene-still sw-dmg-still" aria-hidden="true">
    <div style={{ position: 'absolute', left: at.left, top: at.top, width: 270, height: 175 }} dangerouslySetInnerHTML={{ __html: svg }} />
  </div>;
}
