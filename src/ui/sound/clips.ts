// Which sounds a clip of the animation layer brings (window «Звук»), timed inside the clip. The clip starts are given by
// the window «Анимации» (src/ui/game/fx/cue.ts, onCue); the moments inside a Volley come from its timings
// (src/ui/game/fx/timing.ts: the fuse, the step between guns, the flight of a hitting ball), scaled by the speed.
// Wave 2: the sea map, «Последний бой» and the team Legend have their own clips (src/ui/game/fx/seamap.ts, stand.ts);
// the moments inside them are the ones seamap.ts and stand.ts draw (feat/look-v3-fx@d297e63: the token starts at 780 ms,
// a fort fires at 700 ms, one shot each 700 ms, the ball lands 700 ms after its flash; the flag goes up at 700 ms; the
// team Legend acts at 900 ms) — written here, as those numbers are not exported.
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
const SEA = { start: 780, sail: 420, fort: 700, fortStep: 700, fortLand: 700, flag: 700, loot: 150 };
/** The team Legend (stand.ts): the action at 900 ms; boarding — the hooks fly 560 ms, the fight holds 420 + 1200 ms;
 *  a blow from the deep — the diver surfaces at +360, fires at +860, the ball lands at +1400, the damage at +2300. */
const TEAM = { act: 900, hooks: 560, boardHit: 560 + 420 + 1200, surface: 360, fire: 860, land: 1400, deepHit: 2300 };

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
      // the same steps as playSeaMove: a current streams 520 ms first; a step takes 700 ms on a current, 560 into a
      // shoal, else 420 (one step: the path between zones is not known here); a reef 520 ms, fog 1000, a shoal 700
      let t = SEA.start;
      for (const mv of clip.moves) {
        const water = mv.reason === 'current' || mv.reason === 'sword' || mv.reason === 'whirl';
        out.push({ id: water ? 'sea-current' : ctx.sails && ctx.sails(mv.ship) <= 0 ? 'sea-oars' : 'sea-sail', delayMs: at(t) });
        if (mv.reason === 'current') t += 520;
        const cell = ctx.cell ? ctx.cell(mv.to) : null;
        t += mv.reason === 'current' ? 700 : cell === 'shoal' ? 560 : SEA.sail;
        const hit = clip.hits.find((h) => h.ship === mv.ship);
        if (hit) { out.push({ id: 'sea-reef', delayMs: at(t) }); t += 520; }
        else if (cell === 'shoal') t += 700;
        else if (cell === 'fog') { out.push({ id: 'sea-fog', delayMs: at(t) }); t += 1000; }
        t += 120;
      }
      if (clip.loot > 0) out.push({ id: 'sea-loot', delayMs: at(t + SEA.loot) });
      return out;
    }
    case 'fort': {
      // one shot of the fort per ship hit (the first two: the third would sound over the end of the clip)
      if (!clip.hits.length) return [{ id: 'sea-fort', delayMs: at(SEA.fort) }];
      const out: CueCall[] = [];
      clip.hits.slice(0, 2).forEach((h, i) => {
        const t0 = SEA.fort + i * SEA.fortStep;
        out.push({ id: 'sea-fort', delayMs: at(t0) });
        if (h.amount + h.toHull > 0) out.push({ id: 'hit-hull', delayMs: at(t0 + SEA.fortLand) });
      });
      return out;
    }
    case 'flag':
      return [{ id: 'sea-flag', delayMs: at(SEA.flag - 200) }];
    case 'sea':
      // wave 4: the card «Буря» — thunder with the flash of the board (playSea of fx/sea.ts: the banner if a round
      // starts, the card up, shown, flown into the plaque, then the weather rolls in and the board flashes 200 ms later);
      // the thunder 150 ms after the flash starts: light first, then the sound.
      // «storm» has no common sound: only a look direction that has thunder (d3, looks.ts) plays it.
      if (clip.key !== 'storm') return [];
      return [{ id: 'storm', delayMs: at((clip.round ? T.round.bannerWait : 0) + T.round.cardWait + T.round.show + T.round.flyWait + T.round.after + 200 + 150) }];
    case 'burning':
      return [{ id: 'fire', delayMs: 0 }];
    case 'stand': {
      const id = { towed: 'stand-tow', guarded: 'card-play', prize: 'coins', struck: 'stand-struck' }[clip.what];
      return id ? [{ id, delayMs: 0 }] : [];
    }
    case 'teamLegend': {
      const out: CueCall[] = [{ id: 'legend-team', delayMs: 0 }];
      const what = clip.fx.length ? clip.fx[clip.fx.length - 1].what : null;
      const hurt = clip.hits.some((h) => h.amount + h.toHull > 0);
      if (clip.legend === 'boarding' || (what && what.startsWith('board'))) {
        out.push({ id: 'boarding', delayMs: at(TEAM.act + TEAM.hooks) });
        if (hurt) out.push({ id: 'hit-hull', delayMs: at(TEAM.act + TEAM.boardHit) });
      } else if (clip.legend === 'depth' || what === 'depth') {
        out.push({ id: 'miss-water', delayMs: at(TEAM.act + TEAM.surface) });
        out.push({ id: 'volley-light', delayMs: at(TEAM.act + TEAM.fire) });
        out.push({ id: hurt ? 'hit-hull' : 'miss-water', delayMs: at(TEAM.act + (hurt ? TEAM.deepHit : TEAM.land)) });
      } else if (hurt) out.push({ id: 'hit-hull', delayMs: at(TEAM.act) });
      return out;
    }
    default:
      return [];
  }
}

/** The sound of an effect outside the queue of clips (onOutsideCue of «Анимации»): the signals to the ally, «signal:<kind>». */
export function outsideCueSound(name: string): string | null {
  if (!name.startsWith('signal:')) return null;
  return name === 'signal:no' ? 'signal-no' : 'signal-ping';
}
