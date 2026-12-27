// «Фичи онлайн 2», item 7: the switches of the conveniences (src/engine/comfort.ts and the remembered placement), kept
// on the device. The settings screen belongs to «Вид: экраны»: COMFORT_FIELDS gives each switch its name and the one
// line of description; loadComfort / saveComfort read and write them. Storage may be unavailable — then the defaults.

export interface Comfort {
  /** № 29 «Сгорит Порох» in «Не забыли?». */
  burn: boolean;
  /** № 28 «Последний Порох»: a warning before a spending that leaves an ally without a Volley. */
  lastPowder: boolean;
  /** № 33 «Что даст Реакция»: the target «уцелеет / утонет» in the Reaction window. */
  reactionFate: boolean;
  /** № 34 «Запомнить расстановку»: the secret placement offers the team's last one first. */
  rememberPlacement: boolean;
  /** ЗАПАС «Только главное» for a newbie: the table hides what a turn does not need (src/ui/helper/onlyMain.ts). Off. */
  onlyMain: boolean;
}

export const COMFORT_DEFAULTS: Comfort = {
  burn: true,
  lastPowder: true,
  reactionFate: true,
  rememberPlacement: true,
  onlyMain: false,
};

/** The fields of the settings screen, in its order: the name of the switch and one line of what it does. */
export const COMFORT_FIELDS: {
  key: keyof Comfort;
  name: string;
  line: string;
}[] = [
  {
    key: 'reactionFate',
    name: 'Что даст Реакция',
    line: 'В окне Реакций — уцелеет корабль или утонет, с Реакцией и без неё',
  },
  {
    key: 'lastPowder',
    name: 'Последний Порох',
    line: 'Под «Огонь!» предупредить, если этот Залп оставит союзника без Пороха на свой',
  },
  {
    key: 'burn',
    name: 'Сгорит Порох',
    line: 'Перед концом хода — сколько Пороха сгорит сверх Трюма. Работает вместе с «Подсказками»',
  },
  {
    key: 'rememberPlacement',
    name: 'Запомнить расстановку',
    line: 'На тайной расстановке первой предлагать прошлую расстановку команды',
  },
  {
    key: 'onlyMain',
    name: 'Только главное',
    line: 'Для первой партии: без имён капитанов и длинного текста карт в руке (полный текст — по нажатию на карту)',
  },
];

const KEY = 'bortom-k-bortu.comfort';
const PLACEMENT = 'bortom-k-bortu.placement';

function read(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // A convenience: the game goes on without it.
  }
}

/** The switches; unknown or broken values fall back to the defaults. */
export function loadComfort(): Comfort {
  let raw: unknown = null;
  try {
    raw = JSON.parse(read(KEY) ?? 'null');
  } catch {
    raw = null;
  }
  const out = { ...COMFORT_DEFAULTS };
  if (raw && typeof raw === 'object') {
    for (const k of Object.keys(COMFORT_DEFAULTS) as (keyof Comfort)[]) {
      const v = (raw as Record<string, unknown>)[k];
      if (typeof v === 'boolean') out[k] = v;
    }
  }
  return out;
}

export function saveComfort(c: Comfort): void {
  write(KEY, JSON.stringify(c));
  for (const f of listeners) f(c);
}

const listeners = new Set<(c: Comfort) => void>();

/** Called after each saveComfort (the settings screen): a switch that changes the page at once listens here. */
export function onComfort(f: (c: Comfort) => void): () => void {
  listeners.add(f);
  return () => void listeners.delete(f);
}

/** № 34: the last placement of a team on this device (codes of its two ships, left first), if it fits the ships. */
export function rememberedPlacement(side: string, ships: readonly string[]): [string, string] | null {
  if (!loadComfort().rememberPlacement) return null;
  try {
    const all = JSON.parse(read(PLACEMENT) ?? '{}') as Record<string, unknown>;
    const p = all[side];
    if (Array.isArray(p) && p.length === 2 && ships.length === 2 && ships.every((x) => p.includes(x))) return [String(p[0]), String(p[1])];
  } catch {
    // Broken — as if none.
  }
  return null;
}

export function rememberPlacement(side: string, order: readonly [string, string]): void {
  let all: Record<string, unknown> = {};
  try {
    all = JSON.parse(read(PLACEMENT) ?? '{}') as Record<string, unknown>;
  } catch {
    all = {};
  }
  write(PLACEMENT, JSON.stringify({ ...all, [side]: [...order] }));
}
