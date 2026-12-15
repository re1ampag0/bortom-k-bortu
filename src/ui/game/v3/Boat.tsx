// The ship of a plank on the water of the new table (?look=v3): drawn under the plank of the far row and over the plank of
// the near row, so the open sea between the rows stays free for the cannonballs, the smoke and the fire of the effects.
// It is a part of the plank (a press on it is a press on the plank: «объект — это и кнопка, и цель»), it shows the
// displayed state the plank is built from (sunk, under water, fire) and never takes the effects' anchors
// (data-fx-ship stays on the plank). data-fx-boat marks it for the layer of the effects if they want to aim at the hull.
// data-art-overlap-ok: it stands outside its plank on purpose (on the water) — art-check counts it as intended.
import { memo, useMemo } from 'react';
import { FLAME } from '../art/fire';
import { boatUrl, wreckUrl } from './boats';
import { tableVariant, useLookV3 } from './lookV3';

export const Boat = memo(function Boat({ code, near, sunk, submerged, fires }: { code: string; near: boolean; sunk: boolean; submerged: boolean; fires: number }) {
  const v3 = useLookV3();
  const sea = tableVariant();
  const url = !v3 ? null : sunk ? wreckUrl(sea) : boatUrl(code, near ? 'near' : 'far', sea);
  const flames = useMemo(() => (v3 && fires > 0 && !sunk ? Array.from({ length: Math.min(3, fires) }, () => FLAME(16, false)).join('') : ''), [v3, fires, sunk]);
  if (!url) return null;
  return (
    <span className={`v3-boat ${near ? 'near' : 'far'}${sunk ? ' wreck' : ''}${submerged ? ' under' : ''}`} data-fx-boat={code} data-art-overlap-ok aria-hidden>
      <img src={url} alt="" draggable={false} decoding="async" />
      {flames && <span className="v3-boat-fire" dangerouslySetInnerHTML={{ __html: flames }} />}
    </span>
  );
});
