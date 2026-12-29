// A deep copy of a game state (or any part of it): plain objects, arrays and primitives only, as the state is by
// design (it is saved as JSON). Much faster than structuredClone, and applyAction copies the state on every action, so
// the strong bot looks through about twice as many moves in the same time.
export function cloneState<T>(x: T): T {
  if (typeof x !== 'object' || x === null) return x;
  if (Array.isArray(x)) {
    const out = x.slice();
    for (let i = 0; i < out.length; i++) {
      const v = out[i];
      if (typeof v === 'object' && v !== null) out[i] = cloneState(v);
    }
    return out as T;
  }
  const out = { ...x } as Record<string, unknown>;
  for (const k in out) {
    const v = out[k];
    if (typeof v === 'object' && v !== null) out[k] = cloneState(v);
  }
  return out as T;
}
