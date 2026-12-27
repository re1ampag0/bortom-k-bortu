// The switches of the new look's ⚙ for the table (inbox of «Вид: стол», 16.12 05:25, from «Вид: экраны»): «Шаги хода»
// (settings.turnSteps) and «Не забыли?» (settings.forgotCheck). They can only turn off what the hints turn on: with the
// defaults (true) the table behaves as before. The fields come with the settings of «Вид: экраны» (feat/look-v3-screens);
// until then they are absent and read as true. In the old look they change nothing.
import { useSyncExternalStore } from 'react';
import { loadSettings, subscribeSettings } from '../../storage';
import { isLookV3 } from '../../look/look';

type Switches = { steps: boolean; forgot: boolean };
const ON: Switches = { steps: true, forgot: true };

const read = (): Switches => {
  if (!isLookV3()) return ON;
  const s = loadSettings() as { turnSteps?: boolean; forgotCheck?: boolean };
  const steps = s.turnSteps !== false, forgot = s.forgotCheck !== false;
  return steps && forgot ? ON : { steps, forgot };
};
let now: Switches | null = null;
const fns = new Set<() => void>();
const snapshot = () => (now ??= read());
if (typeof window !== 'undefined')
  subscribeSettings(() => {
    const next = read();
    if (next.steps !== now?.steps || next.forgot !== now?.forgot) { now = next; fns.forEach((fn) => fn()); }
  });
const subscribe = (fn: () => void) => { fns.add(fn); return () => { fns.delete(fn); }; };

/** React: the table's switches; both true unless the new look's ⚙ turned one off. */
export const useTableSwitches = (): Switches => useSyncExternalStore(subscribe, snapshot, () => ON);
