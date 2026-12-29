// The strong bot's thinking off the main thread (strongBot.ts): the data once, then one action per message.
import type { GameState } from '../engine/state';
import type { GameData } from '../engine/types';
import { safeStrongStep } from './strongBot';

let data: GameData | null = null;

// The worker's global scope; `globalThis`, not `self` (tests/no-implicit-globals.test.ts).
const scope = globalThis as unknown as Worker;

scope.onmessage = (e: MessageEvent<{ type: 'data'; data: GameData } | { type: 'move'; id: number; state: GameState; leftMs: number; seed: number }>) => {
  const m = e.data;
  if (m.type === 'data') {
    data = m.data;
    return;
  }
  const t = performance.now();
  const action = data ? safeStrongStep(m.state, data, m.leftMs, m.seed) : null;
  scope.postMessage({ id: m.id, action, ms: performance.now() - t });
};
