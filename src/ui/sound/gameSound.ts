// The sounds of a game (window «Звук»): the table's background while Game is open, and the sounds of the actions.
// With the animations on, a sound starts with its clip (onCue of the window «Анимации», src/ui/sound/clips.ts);
// without them (the speed «мгновенно», «До конца хода», the curtain, less motion) it follows the events, short,
// without a tail (src/ui/sound/events.ts). The sea map has no clips yet: its sounds follow the events always.
// One line in Game.tsx. Without the sound nothing is computed.
import { useEffect, useRef } from 'react';
import { onCue, onOutsideCue } from '../game/fx/cue';
import { speedFactor } from '../game/text';
import { loadSettings } from '../storage';
import { clipCues, outsideCueSound } from './clips';
import { isSea, seaMapOf } from '../../engine/seaPlay';
import type { GameState } from '../../engine/state';
import type { Side } from '../../engine/types';
import { eventsFor, type Viewer } from '../../engine/view';
import type { Recent } from '../../net/local';
import { burstCues, cuesForEvents, type SoundCtx } from './events';
import { soundCue, soundScene } from './player';
import { loaded } from '../data';
import { seaCardByCode } from '../../engine/state';
import { getSoundSettings } from './settings';

/** A sea card's key by its code (the main data: the codes of the sea cards are the same in the presets). */
function seaKey(code: string): string | null {
  try {
    return loaded.data ? seaCardByCode(loaded.data, code)?.key ?? null : null;
  } catch {
    return null;
  }
}

/** More actions at once than this (back after a lost connection): no sounds, «Пока вас не было» tells it. */
const JUMP = 12;
/** A burst of actions (the bots at «мгновенно»): at most this many different sounds, one after another. */
const BURST = 5;
/** Two actions that arrive together: the second sounds a little later. */
const STAGGER_MS = 400;
const BURST_STEP_MS = 160;

export function useGameSound(p: { recent: Recent[]; version: number; kind: 'local' | 'net'; state: GameState; viewer: Viewer; bottom: Side; animated: boolean; myTurn: boolean }): void {
  const seen = useRef((p.recent.at(-1)?.n ?? -1) + 1);
  const live = useRef(p);
  live.current = p;

  useEffect(() => {
    soundScene('table');
    return () => soundScene('menu');
  }, []);

  useEffect(() => {
    if (p.myTurn) soundCue('turn-yours');
  }, [p.myTurn]);

  const mine = () => Object.values(live.current.state.ships).filter((x) => x.side === live.current.bottom).map((x) => x.code);
  // the clips of the animation layer: a sound starts with its clip
  useEffect(
    () =>
      onCue((_name, _at, cue) => {
        if (!getSoundSettings().on || !live.current.animated) return;
        const { state } = live.current;
        const sea = isSea(state) ? seaMapOf(state) : null;
        const ctx = { k: speedFactor(loadSettings().speed) || 1, mine: mine(), cell: (zone: number) => sea?.cells[zone]?.type ?? null, sails: (ship: string) => state.ships[ship]?.tracks.sails ?? 1 };
        for (const c of clipCues(cue.clip, ctx)) soundCue(c.id, { delayMs: c.delayMs });
      }),
    [],
  );
  // the effects outside the queue (the signals to the ally): their own cue, by name only
  useEffect(
    () =>
      onOutsideCue((name) => {
        const id = getSoundSettings().on ? outsideCueSound(name) : null;
        if (id) soundCue(id);
      }),
    [],
  );

  useEffect(() => {
    const { recent, kind, state, viewer, animated } = live.current;
    const fresh = recent.filter((r) => r.n >= seen.current);
    if (fresh.length === 0) {
      // undo: the actions are gone
      seen.current = Math.min(seen.current, (recent.at(-1)?.n ?? -1) + 1);
      return;
    }
    seen.current = fresh.at(-1)!.n + 1;
    if (!getSoundSettings().on || fresh.length > JUMP) return;
    const sea = isSea(state) ? seaMapOf(state) : null;
    const ctx: SoundCtx = {
      mine: mine(),
      guns: (ship) => state.ships[ship]?.tracks.guns ?? 0,
      sails: (ship) => state.ships[ship]?.tracks.sails ?? 1,
      cell: (zone) => sea?.cells[zone]?.type ?? null,
      animated,
      seaKey,
    };
    const calls: { id: string; delayMs: number }[] = [];
    fresh.forEach((r, k) => {
      const events = kind === 'local' ? eventsFor(state, viewer, r.events) : r.events;
      // with the animations, the clips sound (above, the sea map included since wave 2): the events only without them
      if (animated) return;
      for (const c of cuesForEvents(events, ctx)) calls.push({ id: c.id, delayMs: c.delayMs + k * STAGGER_MS });
    });
    if (fresh.length > 2) {
      // a burst: each sound once, the last ones of the turn win, one after another and short
      for (const c of burstCues(calls, BURST, BURST_STEP_MS)) soundCue(c.id, { delayMs: c.delayMs, short: true });
    } else for (const c of calls) soundCue(c.id, { delayMs: c.delayMs, short: !animated });
  }, [p.version]);
}
