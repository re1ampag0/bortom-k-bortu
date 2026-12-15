// Which sounds a clip of the animation layer brings (window «Звук»), timed inside the clip. The clip starts are given by
// the window «Анимации» (src/ui/game/fx/cue.ts, onCue); the moments inside a Volley come from its timings
// (src/ui/game/fx/timing.ts: the fuse, the step between guns, the flight of a hitting ball), scaled by the speed.
// Wave 2: the sea map, «Последний бой» and the team Legend have their own clips (src/ui/game/fx/seamap.ts, stand.ts);
// the moments inside them are the ones seaMap.ts draws (the token starts at 480 ms, a fort's ball lands 600 ms after the
// flash, the flag goes up at 700 ms) — written here, as those numbers are not exported.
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
  /** The kind of a zone of the sea map ('fog', 'reef'…), null without one. */
  cell?: (zone: number) => string | null;
  /** The Sails of a ship now (a ship without Sails rows). */
  sails?: (ship: string) => number;
}

/** The moments of the sea clips (src/ui/game/fx/seamap.ts), ms at speed 1. */
const SEA = { start: 480, sail: 420, fort: 520, fortStep: 380, fortLand: 600, flag: 700, loot: 450 };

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
    case 'seaMove': {
      const out: CueCall[] = [];
      let t = SEA.start;
      for (const mv of clip.moves) {
        const water = mv.reason === 'current' || mv.reason === 'sword';
        out.push({ id: water ? 'sea-current' : ctx.sails && ctx.sails(mv.ship) <= 0 ? 'sea-oars' : 'sea-sail', delayMs: at(t) });
        t += SEA.sail;
        const hit = clip.hits.find((h) => h.ship === mv.ship);
        if (hit) out.push({ id: 'sea-reef', delayMs: at(t) });
        else if (ctx.cell && ctx.cell(mv.to) === 'fog') out.push({ id: 'sea-fog', delayMs: at(t) });
        t += 120;
      }
      if (clip.loot > 0) out.push({ id: 'sea-loot', delayMs: at(t + SEA.loot) });
      return out;
    }
    case 'fort': {
      const out: CueCall[] = [{ id: 'sea-fort', delayMs: at(SEA.fort) }];
      if (clip.hits.some((h) => h.amount + h.toHull > 0)) out.push({ id: 'hit-hull', delayMs: at(SEA.fort + SEA.fortLand) });
      if (clip.hits.length > 1) out.push({ id: 'sea-fort', delayMs: at(SEA.fort + SEA.fortStep) });
      return out;
    }
    case 'flag':
      return [{ id: 'turn-yours', delayMs: at(SEA.flag) }];
    case 'burning':
      return [{ id: 'fire', delayMs: 0 }];
    case 'stand': {
      const id = { towed: 'sea-oars', guarded: 'card-play', prize: 'coins', struck: 'turn-end' }[clip.what];
      return id ? [{ id, delayMs: 0 }] : [];
    }
    case 'teamLegend': {
      const out: CueCall[] = [{ id: 'legend-armada', delayMs: 0 }];
      if (clip.fx.some((f) => f.what === 'boarding') || clip.legend === 'boarding') out.push({ id: 'boarding', delayMs: at(900) });
      if (clip.hits.some((h) => h.amount + h.toHull > 0)) out.push({ id: 'hit-hull', delayMs: at(1200) });
      return out;
    }
    default:
      return [];
  }
}
