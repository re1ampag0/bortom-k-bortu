// «Помощник за столом»: the game at the table is kept on the phone (localStorage), so a closed tab or a dead screen
// does not lose it. Offline: nothing goes to a server.
import type { Helper } from '../../engine/tableHelper';

const KEY = 'bkb-table-helper-v1';

export interface HelperSave {
  helper: Helper;
  /** The last round whose sea card the table has seen (the «Раунд N» window is shown once a round). */
  seenRound: number;
}

export function loadHelperSave(): HelperSave | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const save = JSON.parse(raw) as HelperSave;
    return save && typeof save.seenRound === 'number' && save.helper && typeof save.helper.round === 'number' ? save : null;
  } catch {
    return null;
  }
}

export function storeHelperSave(save: HelperSave | null): void {
  try {
    if (save === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // private mode or a full storage: the game goes on, only without the copy
  }
}
