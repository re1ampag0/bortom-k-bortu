// Which sounds a clip of the animation layer brings (window «Звук»), timed inside the clip. The clip starts are given by
// the window «Анимации» (src/ui/game/fx/cue.ts, onCue); the moments inside a Volley come from its timings
// (src/ui/game/fx/timing.ts: the fuse, the step between guns, the flight of a hitting ball), scaled by the speed.
// The sea map has no clips yet (its events fall back to a placeholder): its sounds stay on the events (events.ts).
import type { FxClip } from '../game/fx/planFx';
import { T } from '../game/fx/timing';
import type { CueCall } from './events';
import { volleyCue } from './events';

const LEGEND: Record<string, string> = { Ж: 'legend-jack', М: 'legend-bottle', И: 'legend-armada', Г: 'legend-kraken' };
const trackCue = (track: string) => (track === 'sails' ? 'hit-sails' : track === 'crew' ? 'boarding' : 'hit-hull');

export interface ClipSoundCtx {
  /** The time factor of the layer (speedFactor of the speed setting): 1 normal, < 1 faster. */
  k: number;
  /** The seats of this device. */
  mine: readonly string[];
}

export function clipCues(clip: Readonly<FxClip>, ctx: ClipSoundCtx): CueCall[] {
  const at = (ms: number) => Math.max(0, Math.round(ms * ctx.k));
  const fire = at(T.volley.fuse);
  const hit = at(T.volley.fuse + T.volley.flyHit);
  switch (clip.kind) {
    case 'shot': {
      // the guns of the broadside: the shots that leave a gun (not a keg, a dive or the ally's)
      const guns = clip.shots ? clip.shots.filter((s) => !['under', 'keg', 'joint'].includes(s.kind)).length : 2;
      const out: CueCall[] = [{ id: volleyCue(guns), delayMs: fire }];
      out.push({ id: clip.amount > 0 ? trackCue(clip.track) : 'miss-water', delayMs: hit });
      if (clip.fire > 0) out.push({ id: 'fire', delayMs: hit + at(150) });
      return out;
    }
    case 'counter': {
      const out: CueCall[] = [{ id: 'volley-light', delayMs: fire }];
      const h = clip.hits.find((x) => x.amount > 0);
      out.push({ id: h ? trackCue(h.track) : 'miss-water', delayMs: hit });
      if (clip.fire > 0) out.push({ id: 'fire', delayMs: hit + at(150) });
      return out;
    }
    case 'impact':
      if (clip.amount <= 0) return [];
      return [{ id: clip.cause === 'fire' ? 'fire' : trackCue(clip.track), delayMs: 0 }];
    case 'cancel':
      return clip.shooter ? [{ id: 'miss-water', delayMs: 0 }] : [];
    case 'fire':
      return [{ id: 'fire', delayMs: 0 }];
    case 'sink':
      return [{ id: 'sink', delayMs: 0 }];
    case 'dive':
    case 'surface':
      return [{ id: 'miss-water', delayMs: 0 }];
    case 'card':
    case 'reaction':
      return [{ id: 'card-play', delayMs: 0 }];
    case 'legend': {
      const id = LEGEND[clip.card.split('-')[0]];
      return id ? [{ id, delayMs: 0 }] : [];
    }
    case 'jack':
      return [{ id: 'legend-jack', delayMs: 0 }];
    case 'draw':
      return ctx.mine.includes(clip.seat) ? [{ id: 'card-draw', delayMs: 0 }] : [];
    case 'sell':
      return [{ id: 'coins', delayMs: 0 }];
    case 'powder':
      return clip.n > 0 && clip.reason === 'hold' ? [{ id: 'powder-hold', delayMs: 0 }] : [];
    case 'turnEnd':
      return [{ id: 'turn-end', delayMs: 0 }];
    default:
      return [];
  }
}
