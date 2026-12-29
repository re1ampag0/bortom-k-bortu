// Which sounds the events of one action bring (window «Звук»), and when. A pure function: the events are those the
// viewer may see (eventsFor / the server), the state only answers «how many Guns», «are there Sails», «what cell».
// Until the window «Анимации» gives the exact moments (signal animacii--cues), the times below follow the clips
// roughly: the shot first, the hit when the ball arrives, the sinking after the hit.
import type { GameEvent } from '../../engine/state';

export interface CueCall {
  id: string;
  delayMs: number;
}

export interface SoundCtx {
  /** The seats of this device: «взять карту» sounds only for them. */
  mine: readonly string[];
  /** The Guns of a ship now (the weight of its Volley). */
  guns: (ship: string) => number;
  /** The Sails of a ship now (0 → it goes by oars on the sea map). */
  sails: (ship: string) => number;
  /** The kind of a cell of the sea map ('fog', 'reef'…), null without the sea map. */
  cell: (zone: number) => string | null;
  /** The animations play (false: «мгновенно», «До конца хода», the curtain, reduced motion). */
  animated: boolean;
  /** A sea card's code → its key («storm»…); without it the sea cards are silent. */
  seaKey?: (code: string) => string | null;
}

/** The sounds of the sea map: they follow the events also with the animations on (no clips of their own yet). */
export const SEA_CUES: ReadonlySet<string> = new Set(['sea-sail', 'sea-oars', 'sea-reef', 'sea-current', 'sea-fog', 'sea-fort', 'sea-loot', 'sea-flag']);

/** The Legend cards are «<ship>-Л» (src/engine/data.ts, legendCards). */
const LEGEND: Record<string, string> = { Ж: 'legend-jack', М: 'legend-bottle', И: 'legend-armada', Г: 'legend-kraken' };

export function volleyCue(guns: number): string {
  return guns >= 5 ? 'volley-heavy' : guns >= 3 ? 'volley' : 'volley-light';
}

function trackCue(track: string): string {
  return track === 'sails' ? 'hit-sails' : track === 'crew' ? 'boarding' : 'hit-hull';
}

export function cuesForEvents(events: readonly GameEvent[], ctx: SoundCtx): CueCall[] {
  const out: CueCall[] = [];
  const seen = new Set<string>();
  // the times of the clips (ms): a shot, the ball's flight, the sinking after the hit
  const FLIGHT = ctx.animated ? 650 : 120;
  const AFTER = ctx.animated ? 450 : 150;
  let shotAt: number | null = null;
  let hitAt: number | null = null;
  let moved = false;
  const add = (id: string, delayMs: number) => {
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ id, delayMs: Math.max(0, Math.round(delayMs)) });
  };
  const outcome = () => (shotAt === null ? 0 : shotAt + FLIGHT);

  for (const e of events) {
    switch (e.type) {
      case 'volley':
        if (shotAt === null) shotAt = 0;
        add(volleyCue(ctx.guns(e.ship)), shotAt);
        break;
      case 'holdFired':
      case 'revengeShot':
        if (shotAt === null) shotAt = 0;
        add('volley-light', shotAt);
        if (e.damage > 0) add('hit-hull', outcome());
        else add('miss-water', outcome());
        hitAt = outcome();
        break;
      case 'hit':
        add(e.damage > 0 ? trackCue(e.track) : 'miss-water', outcome());
        hitAt = outcome();
        break;
      case 'volleyCancelled':
        add('miss-water', outcome());
        break;
      case 'damage':
        if (e.amount <= 0) break;
        // a reef: the ship moved this action and nobody shot
        if (moved && shotAt === null) add('sea-reef', 0);
        else add(trackCue(e.track), hitAt ?? outcome());
        break;
      case 'fireAdded':
        add('fire', (hitAt ?? outcome()) + (shotAt === null ? 0 : 120));
        break;
      case 'fireDamage':
        add('fire', 0);
        break;
      case 'sunk':
        add('sink', (hitAt ?? outcome()) + AFTER);
        break;
      case 'legendPlayed': {
        const cue = LEGEND[e.card.split('-')[0]];
        if (cue) add(cue, 0);
        break;
      }
      case 'cardPlayed':
      case 'reaction':
        add('card-play', 0);
        break;
      case 'drew':
        if (ctx.mine.includes(e.seat)) add('card-draw', 0);
        break;
      case 'sold':
        add('coins', 0);
        break;
      case 'powderGained':
        if (e.reason === 'hold') add('powder-hold', 0);
        else if (e.reason === 'sell') add('coins', 0);
        break;
      case 'turnEnded':
        add('turn-end', 0);
        break;
      case 'seaRevealed':
        // wave 4: thunder of «Буря» — only a look direction with thunder plays «storm» (looks.ts)
        if (ctx.seaKey?.(e.card) === 'storm') add('storm', 0);
        break;
      case 'seaMoved': {
        moved = true;
        if (ctx.cell(e.to) === 'fog') add('sea-fog', 0);
        if (e.reason === 'current' || e.reason === 'whirl') add('sea-current', 0);
        else add(ctx.sails(e.ship) > 0 ? 'sea-sail' : 'sea-oars', 0);
        break;
      }
      case 'seaTurned':
        moved = true;
        add('sea-sail', 0);
        break;
      case 'seaEffect':
        if (e.key === 'loot') add('sea-loot', 250);
        else if (e.key === 'fort') add('sea-fort', 0);
        else if (e.key === 'fortTaken' || e.key === 'galleonTaken') add('sea-flag', 0);
        break;
      // wave 2, «Последний бой» and the team Legend (the same sounds as their clips, clips.ts)
      case 'burning':
        add('fire', 0);
        break;
      case 'towed':
        add('stand-tow', 0);
        break;
      case 'guarded':
        add('card-play', 0);
        break;
      case 'prize':
        add('coins', 0);
        break;
      case 'struck':
        add('stand-struck', 0);
        break;
      case 'legend3':
        add('legend-team', 0);
        break;
      default:
        break;
    }
  }
  return out;
}

/** A burst of actions (the bots at «мгновенно»): each sound once (its last place wins), the last `max`, one by one. */
export function burstCues(calls: readonly CueCall[], max: number, stepMs: number): CueCall[] {
  const last = new Map(calls.map((c, i) => [c.id, i]));
  return calls
    .filter((c, i) => last.get(c.id) === i)
    .slice(-max)
    .map((c, i) => ({ id: c.id, delayMs: i * stepMs }));
}
