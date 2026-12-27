// Window «Поле и мир»: the editor of a sea map inside «?seaMap» (docs/rules-2/sea-map.md). Paint the zones on fine
// hexes, give each zone its type, put the starts, check the map with bot games (a Web Worker, variant zK) and play
// it in the demo or save it as a file for data/maps/. Own SVG/CSS only.
import { useEffect, useMemo, useRef, useState } from 'react';
import { loadMap, type CellType, type SeaMap, type SeaMapFile, type SeaZoneFile } from '../../engine/seaMap';
import type { Side } from '../../engine/types';
import { GOOD_RANDOM, SEA_MAPS, seaMapFile } from '../../engine/seaMaps';
import { hexPoints, R, HW } from './geometry';
import type { SeaRunReply, SeaRunResult } from './seaSim.worker';
import { ZONE_NAME, ZONE_RULE } from './texts';

const W = 14;
const H = 9;
const LETTERS = 'abcdefghijklm'.split('');
const TYPES: CellType[] = ['sea', 'reef', 'shoal', 'current', 'fog', 'fort'];
const SIDES: Side[] = ['ПИРАТЫ', 'КОМПАНИЯ'];

interface Draft {
  name: string;
  rows: string[];
  zones: Record<string, Omit<SeaZoneFile, 'id' | 'adj'>>;
  starts: Record<Side, string[]>;
}

function fromFile(f: SeaMapFile): Draft {
  const zones: Draft['zones'] = {};
  for (const z of f.zones ?? []) zones[z.id] = { type: z.type, to: z.to, loot: z.loot, label: z.label };
  const rows = Array.from({ length: H }, (_, y) => (f.cells?.[y] ?? '').padEnd(W, '.').slice(0, W));
  return { name: f.name, rows, zones, starts: { ПИРАТЫ: f.starts.ПИРАТЫ.map(String), КОМПАНИЯ: f.starts.КОМПАНИЯ.map(String) } };
}

const TRANSLIT: Record<string, string> = Object.fromEntries(
  'а-a б-b в-v г-g д-d е-e ё-e ж-zh з-z и-i й-y к-k л-l м-m н-n о-o п-p р-r с-s т-t у-u ф-f х-h ц-ts ч-ch ш-sh щ-sch ъ- ы-y ь- э-e ю-yu я-ya'
    .split(' ')
    .map((pair) => pair.split('-') as [string, string]),
);

/** A file name a browser keeps on every system: «Моя проба» → «moya-proba» (the Russian name stays inside the map). */
export function fileSlug(name: string): string {
  return [...name.toLowerCase()]
    .map((ch) => TRANSLIT[ch] ?? ch)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/** Saves the map as «<name in Latin letters>.json» on this device (the same file as «Показать файл карты»). */
function saveFile(file: SeaMapFile): void {
  const id = 'my-map';
  const blob = new Blob([JSON.stringify({ ...file, id }, null, 2) + '\n'], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${fileSlug(file.name) || id}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Reads a saved map back: the file, or a plain message on what is wrong with it. */
async function readFile(f: File): Promise<SeaMapFile | string> {
  if (f.size > 200_000) return 'Файл слишком большой для карты.';
  let file: SeaMapFile;
  try {
    file = JSON.parse(await f.text()) as SeaMapFile;
  } catch {
    return 'Это не файл карты: не читается как JSON.';
  }
  if (!file || file.grid !== 'zones' || !Array.isArray(file.cells) || !Array.isArray(file.zones) || !file.starts)
    return 'Редактор открывает только карты из зон (файл «Сохранить в файл» или data/maps/*.json, кроме «Клеток»).';
  if (file.cells.length > H || file.cells.some((r) => typeof r !== 'string' || r.length > W)) return `Карта больше листа редактора (${W}×${H}).`;
  try {
    loadMap(file, { partial: true });
  } catch (err) {
    return `Файл карты с ошибкой: ${err instanceof Error ? err.message : String(err)}`;
  }
  return { ...file, starts: { ПИРАТЫ: file.starts.ПИРАТЫ ?? [], КОМПАНИЯ: file.starts.КОМПАНИЯ ?? [] } };
}

function toFile(d: Draft, version: number): SeaMapFile {
  const used = LETTERS.filter((c) => d.rows.some((r) => r.includes(c)));
  return {
    id: 'my-map',
    name: d.name || 'Моя карта',
    version,
    grid: 'zones',
    w: W,
    h: H,
    cells: d.rows,
    zones: used.map((id) => {
      const z = d.zones[id] ?? { type: 'sea' as CellType };
      const to = z.type === 'current' && z.to && used.includes(z.to) ? z.to : undefined;
      return { id, adj: [], type: z.type, ...(to ? { to } : {}), ...(z.loot ? { loot: true } : {}), ...(z.label ? { label: z.label } : {}) };
    }),
    starts: { ПИРАТЫ: d.starts.ПИРАТЫ.filter((s) => used.includes(s)), КОМПАНИЯ: d.starts.КОМПАНИЯ.filter((s) => used.includes(s)) },
  };
}

/** What is wrong with the map, in plain words; the map when it can be played. */
function check(file: SeaMapFile): { map: SeaMap | null; problems: string[] } {
  const problems: string[] = [];
  let map: SeaMap | null = null;
  try {
    map = loadMap(file, { partial: true });
  } catch (err) {
    return { map: null, problems: [err instanceof Error ? err.message : String(err)] };
  }
  if (map.dist.some((row) => row.some((d) => !Number.isFinite(d)))) problems.push('Есть зона, до которой не доплыть: острова отрезали её от моря.');
  for (const side of SIDES) if (file.starts[side].length !== 2) problems.push(`${side === 'ПИРАТЫ' ? 'Пиратам' : 'Компании'} нужны две зоны старта.`);
  if (!problems.length)
    for (const p of map.starts.ПИРАТЫ) for (const c of map.starts.КОМПАНИЯ) if (map.dist[p][c] < 3) problems.push(`Старты ${map.cells[p].id} и ${map.cells[c].id} ближе 3 зон: стрельба с первого хода.`);
  return { map, problems };
}

const pct = (n: number) => `${(n * 100).toFixed(1).replace('.', ',')} %`;
const num = (n: number) => n.toFixed(2).replace('.', ',');

export function MapEditor({ onPlay, onClose }: { onPlay: (file: SeaMapFile) => void; onClose: () => void }) {
  const [draft, setDraft] = useState<Draft>(() => fromFile(SEA_MAPS.archipelago));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [brush, setBrush] = useState('a');
  const [zone, setZone] = useState('a');
  const [version, setVersion] = useState(1);
  const [run, setRun] = useState<{ done: number; games: number } | null>(null);
  const [result, setResult] = useState<SeaRunResult | string | null>(null);
  const [json, setJson] = useState<string | null>(null);
  const painting = useRef(false);
  const worker = useRef<Worker | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);

  const file = useMemo(() => toFile(draft, version), [draft, version]);
  const { map, problems } = useMemo(() => check(file), [file]);
  const zoneIndex = (id: string) => map?.cells.findIndex((c) => c.id === id) ?? -1;

  const change = (f: (d: Draft) => Draft) => {
    setDraft((d) => f(d));
    setResult(null);
  };
  const paint = (x: number, y: number) =>
    change((d) => {
      if (d.rows[y][x] === brush) return d;
      const rows = d.rows.slice();
      rows[y] = rows[y].slice(0, x) + brush + rows[y].slice(x + 1);
      return { ...d, rows };
    });
  const setZoneProp = (id: string, p: Partial<Draft['zones'][string]>) => change((d) => ({ ...d, zones: { ...d.zones, [id]: { ...(d.zones[id] ?? { type: 'sea' as CellType }), ...p } } }));
  const toggleStart = (side: Side, id: string) =>
    change((d) => {
      const cur = d.starts[side];
      const next = cur.includes(id) ? cur.filter((s) => s !== id) : [...cur, id].slice(-2);
      return { ...d, starts: { ...d.starts, [side]: next } };
    });

  const start = (games: number) => {
    worker.current?.terminate();
    const w = new Worker(new URL('./seaSim.worker.ts', import.meta.url), { type: 'module' });
    worker.current = w;
    setRun({ done: 0, games });
    setResult(null);
    w.onmessage = (e: MessageEvent<SeaRunReply>) => {
      const m = e.data;
      if (m.t === 'progress') setRun({ done: m.done, games });
      else {
        setRun(null);
        setResult(m.t === 'done' ? m.result : m.message);
        w.terminate();
      }
    };
    w.postMessage({ file, variant: 'zK', games, seed: 1 });
  };

  const width = (W + 0.5) * HW;
  const height = 2 * R + (H - 1) * 1.5 * R;
  const used = LETTERS.filter((c) => draft.rows.some((r) => r.includes(c)));
  const z = draft.zones[zone] ?? { type: 'sea' as CellType };
  const verdict =
    result && typeof result !== 'string'
      ? [
          { ok: result.pirates >= 0.45 && result.pirates <= 0.52, text: `Пираты ${pct(result.pirates)} (норма 45–52 %)` },
          { ok: result.rounds >= 4.5 && result.rounds <= 6, text: `Раундов ${num(result.rounds)} (норма 4,5–6)` },
          { ok: result.firstSink >= 3, text: `Первое потопление в раунде ${num(result.firstSink)} (норма — не раньше 3-го)` },
          { ok: result.noTarget <= 0.05, text: `Корабль без цели: ${pct(result.noTarget)} ходов (норма ≤ 5 %)` },
          { ok: result.draws <= 0.02, text: `Ничьи ${pct(result.draws)}` },
        ]
      : [];

  return (
    <section className="sm-editor" aria-label="Редактор морской карты">
      <div className="sm-ed-tools">
        <div className="sm-card">
          <h2>Редактор карты</h2>
          <label className="sm-ed-row">
            Название <input value={draft.name} onChange={(e) => change((d) => ({ ...d, name: e.target.value }))} />
          </label>
          <div className="sm-ed-row">
            Взять за основу:
            {['open-sea', 'archipelago', 'fort-strait'].map((id) => (
              <button key={id} type="button" className="seamap-btn" onClick={() => change(() => fromFile(SEA_MAPS[id]))}>
                {SEA_MAPS[id].name}
              </button>
            ))}
            <button
              type="button"
              className="seamap-btn"
              onClick={() => {
                const seed = GOOD_RANDOM[Math.floor(Math.random() * GOOD_RANDOM.length)];
                change(() => fromFile(seaMapFile(`random-${seed}`)));
              }}
            >
              Случайная честная
            </button>
          </div>
          <p className="sm-hint">Кисть — зона (буква) или остров. Ведите по карте, чтобы закрасить мелкие гексы.</p>
          <div className="sm-ed-brushes" role="radiogroup" aria-label="Кисть">
            {[...LETTERS, '.'].map((c) => (
              <button key={c} type="button" role="radio" aria-checked={brush === c} className={`sm-brush${brush === c ? ' on' : ''}`} onClick={() => setBrush(c)}>
                {c === '.' ? 'остров' : c}
              </button>
            ))}
          </div>
        </div>

        <div className="sm-card">
          <h3>Зона</h3>
          <div className="sm-ed-brushes" role="radiogroup" aria-label="Зона">
            {used.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={zone === c} className={`sm-brush${zone === c ? ' on' : ''}`} onClick={() => setZone(c)}>
                {c}
              </button>
            ))}
          </div>
          {used.includes(zone) && (
            <>
              <label className="sm-ed-row">
                Тип
                <select value={z.type} onChange={(e) => setZoneProp(zone, { type: e.target.value as CellType })}>
                  {TYPES.map((t) => (
                    <option key={t} value={t}>
                      {ZONE_NAME[t]}
                    </option>
                  ))}
                </select>
              </label>
              <p className="sm-hint">{ZONE_RULE[z.type]}</p>
              {z.type === 'current' && (
                <label className="sm-ed-row">
                  Течение несёт в зону
                  <select value={z.to ?? ''} onChange={(e) => setZoneProp(zone, { to: e.target.value || undefined })}>
                    <option value="">—</option>
                    {used
                      .filter((c) => c !== zone && map && map.adj[zoneIndex(zone)]?.includes(zoneIndex(c)))
                      .map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <label className="sm-ed-row">
                Название <input value={z.label ?? ''} onChange={(e) => setZoneProp(zone, { label: e.target.value || undefined })} />
              </label>
              <label className="sm-ed-row">
                <input type="checkbox" checked={!!z.loot} onChange={(e) => setZoneProp(zone, { loot: e.target.checked || undefined })} /> Обломки (2 Пороха первому)
              </label>
              <div className="sm-ed-row">
                {SIDES.map((side) => (
                  <label key={side}>
                    <input type="checkbox" checked={draft.starts[side].includes(zone)} onChange={() => toggleStart(side, zone)} /> старт {side === 'ПИРАТЫ' ? 'Пиратов' : 'Компании'}
                  </label>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="sm-card">
          <h3>Проверка</h3>
          {problems.length ? (
            <ul className="sm-ed-problems">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          ) : (
            <p>Карта собирается: {map?.cells.length} зон.</p>
          )}
          <div className="sm-ed-row">
            <button type="button" className="seamap-btn" disabled={!!problems.length || !!run} onClick={() => start(200)}>
              Прогон: 200 партий ботов
            </button>
            <button
              type="button"
              className="seamap-btn sm-main"
              disabled={!!problems.length}
              onClick={() => {
                setVersion((v) => v + 1);
                onPlay(toFile(draft, version + 1));
              }}
            >
              Играть на этой карте
            </button>
          </div>
          {run && (
            <p role="status">
              Идёт прогон: {run.done} из {run.games}…
            </p>
          )}
          {typeof result === 'string' && <p className="sm-ed-problems">Прогон сломался: {result}</p>}
          {verdict.length > 0 && (
            <ul className="sm-ed-verdict">
              {verdict.map((v) => (
                <li key={v.text} className={v.ok ? 'ok' : 'bad'}>
                  {v.ok ? 'в норме' : 'вне нормы'} — {v.text}
                </li>
              ))}
            </ul>
          )}
          <div className="sm-ed-row">
            <button type="button" className="seamap-btn" onClick={() => setJson(JSON.stringify({ ...file, id: 'my-map' }, null, 2))}>
              Показать файл карты
            </button>
            <button type="button" className="seamap-btn" onClick={() => saveFile(file)}>
              Сохранить в файл
            </button>
            <label className="seamap-btn sm-ed-load">
              Открыть файл
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void readFile(f).then((r) => (typeof r === 'string' ? setLoadError(r) : (setLoadError(null), change(() => fromFile(r)))));
                }}
              />
            </label>
            <button type="button" className="seamap-btn" onClick={onClose}>
              Закрыть редактор
            </button>
          </div>
          {loadError && <p className="sm-ed-error" role="alert">{loadError}</p>}
          {json && <textarea className="sm-ed-json" readOnly value={json} rows={8} aria-label="Файл карты (JSON для data/maps/)" />}
        </div>
      </div>

      <svg
        className="sm-chart sm-ed-svg"
        viewBox={`-6 -6 ${width + 12} ${height + 12}`}
        role="img"
        aria-label="Карта для рисования"
        onPointerUp={() => (painting.current = false)}
        onPointerLeave={() => (painting.current = false)}
      >
        {draft.rows.flatMap((row, y) =>
          row.split('').map((c, x) => {
            const type = c === '.' ? 'land' : (draft.zones[c]?.type ?? 'sea');
            const idx = c === '.' ? -1 : zoneIndex(c);
            const centre = idx >= 0 && map?.hexes?.[idx]?.[Math.floor((map.hexes[idx].length - 1) / 2)];
            const isCentre = centre && centre[0] === x && centre[1] === y;
            const start = SIDES.find((s) => draft.starts[s].includes(c));
            const [cx, cy] = [(x + (y % 2 === 1 ? 0.5 : 0) + 0.5) * HW, R + y * 1.5 * R];
            return (
              <g
                key={`${x},${y}`}
                onPointerDown={(e) => {
                  (e.target as Element).releasePointerCapture?.(e.pointerId);
                  painting.current = true;
                  paint(x, y);
                }}
                onPointerEnter={() => painting.current && paint(x, y)}
              >
                <polygon points={hexPoints(x, y, R + 0.6)} className={`sm-hex sm-${type}${c === zone ? ' sm-sel' : ''}`} />
                {c !== '.' && (
                  <text x={cx} y={cy + 5} className={`sm-ed-letter${isCentre ? ' big' : ''}${start ? ` sm-start-${start === 'ПИРАТЫ' ? 'p' : 'k'}` : ''}`}>
                    {c}
                  </text>
                )}
              </g>
            );
          }),
        )}
      </svg>
    </section>
  );
}
