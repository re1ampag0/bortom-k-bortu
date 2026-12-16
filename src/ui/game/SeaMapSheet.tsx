// Window «Поле и мир»: the sea map on the table of a real game (docs/rules-2/sea-map.md), when the game is played on it
// (GameOptions.seaMap / RoomSettings.seaMap). A window over the table: the map with the ships; in the player's turn —
// a tap on an own ship lights the zones it may go to (a tap there moves it), «Меч Тритона» and «Флаг над фортом»;
// a tap on an enemy in reach starts the ordinary Volley panel. What may be done comes from the engine on the real state
// (tryAction); the picture is the player's view. Everything on the map is public: nothing here needs hiding.
import { useMemo, useState } from 'react';
import { ABILITY, hasAbility, seaCardByCode, type Action, type GameState } from '../../engine/state';
import { tryAction, volleyTargets } from '../../engine/hints';
import { seaMapOf, seaReach, seaRulesOf, seaZoneName } from '../../engine/seaPlay';
import { fireReach } from '../../engine/seaMap';

import type { GameData, Side } from '../../engine/types';
import { SeaChart, SeaLegend } from '../seamap/SeaChart';
import { LOOT_RULE, SEA_ON_MAP, SHORT, ZONE_NAME, ZONE_RULE, whyVolley } from '../seamap/texts';
import { Sheet } from './Overlays';
import { SIDE_LABEL } from './text';

type Pick = { k: 'none' } | { k: 'ship'; code: string } | { k: 'sword'; target?: string } | { k: 'zone'; zone: number };

const REACH = ['в упор', '−1', 'нет'];

export function SeaMapSheet({
  s,
  view,
  data,
  side,
  seats,
  myTurn,
  first,
  act,
  onVolley,
  onClose,
}: {
  /** The real state (by network: the player's view from the server) — what may be done. */
  s: GameState;
  /** What the table shows. */
  view: GameState;
  data: GameData;
  /** The player's team. */
  side: Side;
  /** The ships the player leads. */
  seats: readonly string[];
  myTurn: boolean;
  /** The ship to pick at once (the plank button «Плыть»). */
  first?: string;
  act: (a: Action) => boolean;
  onVolley: (shooter: string, target: string) => void;
  onClose: () => void;
}) {
  const [pick, setPick] = useState<Pick>(first ? { k: 'ship', code: first } : { k: 'none' });
  const [note, setNote] = useState<string | null>(null);
  const big = useMemo(() => typeof matchMedia === 'function' && matchMedia('(max-width: 700px)').matches, []);
  const map = seaMapOf(view);
  const rules = seaRulesOf(view)!;
  const seaKey = s.sea?.current ? seaCardByCode(data, s.sea.current).key : null;
  const ships = Object.values(view.ships);
  const enemy: Side = side === 'ПИРАТЫ' ? 'КОМПАНИЯ' : 'ПИРАТЫ';
  const can = (a: Action) => myTurn && tryAction(s, a, data).ok;

  const selected = pick.k === 'ship' ? view.ships[pick.code] : null;
  const leads = (code: string) => seats.includes(code) && s.ships[code]?.side === side;

  // What the player may do now, from the real state.
  const legal = useMemo(() => {
    const zones = map.cells.map((_, z) => z);
    const moves = new Set<number>();
    if (selected && leads(selected.code)) for (const z of zones) if (can({ type: 'bfMove', side, ship: selected.code, to: z })) moves.add(z);
    const sword = Object.values(s.ships).find((x) => leads(x.code) && !x.sunk && hasAbility(data, x, ABILITY.sword));
    const swordTargets = new Map<string, Set<number>>();
    if (sword && myTurn) {
      for (const e of Object.values(s.ships).filter((x) => x.side === enemy && !x.sunk)) {
        const ok = new Set(zones.filter((z) => can({ type: 'sword', ship: sword.code, target: e.code, to: z })));
        if (ok.size) swordTargets.set(e.code, ok);
      }
    }
    const forts = Object.values(s.ships).filter((x) => leads(x.code) && can({ type: 'seaFort', side, ship: x.code }));
    const targets = new Set<string>();
    if (selected && leads(selected.code) && myTurn) for (const t of volleyTargets(s, data, { ship: selected.code }).targets) targets.add(t.target);
    return { moves, sword, swordTargets, forts, targets };
  }, [s, pick, myTurn, side]);

  const reach = useMemo(() => {
    if (!selected || selected.sunk) return undefined;
    const out: Record<string, { text: string; ok: boolean }> = {};
    for (const e of ships) if (e.side !== selected.side && !e.sunk) out[e.code] = { text: REACH[seaReach(view, selected, e)], ok: seaReach(view, selected, e) < 2 };
    return out;
  }, [view, selected]);

  const swordZones = pick.k === 'sword' && pick.target ? legal.swordTargets.get(pick.target) : undefined;
  const lit = swordZones ?? (pick.k === 'ship' ? legal.moves : undefined);
  const marked = pick.k === 'sword' ? new Set(pick.target ? [pick.target] : legal.swordTargets.keys()) : legal.targets;
  // «Поле и мир 2» (inbox of «Вид: стол», 16.12): in one's turn with nothing picked, one's own ships wear a brass «press me»
  // ring (the novice spent ≈440 of ≈650 taps looking for it); a picked ship lights the zones it may go to from which it
  // reaches an enemy (where to fire from)
  const tappable = myTurn && pick.k === 'none' ? new Set(ships.filter((x) => leads(x.code) && !x.sunk && !x.submerged).map((x) => x.code)) : undefined;
  const foes = ships.filter((e) => e.side === enemy && !e.sunk && !e.submerged);
  const aim = pick.k === 'ship' && lit ? new Set([...lit].filter((z) => foes.some((e) => fireReach(map, rules, z, e.pos) < 2))) : undefined;

  const doAct = (a: Action, then: Pick) => {
    const r = tryAction(s, a, data);
    if (!r.ok) {
      setNote(r.reason);
      return;
    }
    if (act(a)) {
      setNote(null);
      setPick(then);
    }
  };

  const onZone = (z: number) => {
    if (pick.k === 'sword' && pick.target && legal.sword && swordZones?.has(z)) {
      doAct({ type: 'sword', ship: legal.sword.code, target: pick.target, to: z }, { k: 'none' });
      return;
    }
    if (selected && legal.moves.has(z)) {
      doAct({ type: 'bfMove', side, ship: selected.code, to: z }, { k: 'ship', code: selected.code });
      return;
    }
    // A tap on a zone with an own ship picks the ship: a big target for the finger.
    const own = ships.find((x) => x.pos === z && !x.sunk && leads(x.code) && x.code !== selected?.code);
    setNote(null);
    setPick(own ? { k: 'ship', code: own.code } : { k: 'zone', zone: z });
  };

  const onShip = (code: string) => {
    setNote(null);
    if (pick.k === 'sword') {
      if (legal.swordTargets.has(code)) setPick({ k: 'sword', target: code });
      return;
    }
    if (selected && leads(selected.code) && legal.targets.has(code)) {
      onVolley(selected.code, code);
      return;
    }
    setPick({ k: 'ship', code });
  };

  const lines: string[] = [];
  let title = 'Морская карта';
  if (pick.k === 'sword') {
    title = 'Меч Тритона';
    lines.push(pick.target ? `Теперь нажмите обведённую зону рядом с ${SHORT[pick.target]}: туда его сдвинет Меч.` : 'Нажмите обведённый вражеский корабль: кого сдвинуть.');
  } else if (pick.k === 'zone') {
    const c = map.cells[pick.zone];
    title = seaZoneName(view, pick.zone);
    lines.push(`${ZONE_NAME[c.type]}: ${ZONE_RULE[c.type]}`);
    if (view.seaCells?.loot.includes(pick.zone)) lines.push(LOOT_RULE);
  } else if (selected) {
    title = SHORT[selected.code] ?? selected.code;
    lines.push(`Корпус ${selected.tracks.hull} · Паруса ${selected.tracks.sails} · Пушки ${selected.tracks.guns}. Стоит: ${seaZoneName(view, selected.pos)}.`);
    if (leads(selected.code) && myTurn && !selected.sunk) {
      if (legal.moves.size) lines.push('Обведённые зоны — куда можно пойти (до первого Залпа команды). Нажмите зону — корабль пойдёт.');
      else if ((s.turn.seaMoved ?? []).includes(selected.code)) lines.push('Этот корабль уже ходил в этот ход.');
      if (legal.targets.size) lines.push('Нажмите обведённого врага — откроется Залп по нему.');
      for (const e of ships.filter((x) => x.side === enemy && !x.sunk)) {
        const why = whyVolley(view, data, map, rules, selected, e, seaKey);
        lines.push(`${why.can ? 'Залп' : 'Нет Залпа'} по ${SHORT[e.code]}: ${why.text.join(' ')}`);
      }
    }
  } else {
    lines.push(myTurn ? 'Нажмите свой корабль: обведённые зоны — куда идти, подписи у врагов — достаёте ли вы их. Нажмите зону — что она делает.' : `Ход ${SIDE_LABEL[s.active].gen}. Нажмите зону или корабль — что это.`);
  }
  if (seaKey && SEA_ON_MAP[seaKey]) lines.push(`Карта моря: ${SEA_ON_MAP[seaKey]}`);

  const foot = (
    <div className="sm-sheet-actions">
      {pick.k === 'sword' ? (
        <button type="button" className="btn" onClick={() => setPick({ k: 'none' })}>
          Отменить Меч
        </button>
      ) : (
        legal.swordTargets.size > 0 && (
          <button type="button" className="btn" data-testid="sea-sword" onClick={() => (setNote(null), setPick({ k: 'sword' }))}>
            Меч Тритона · {data.rules.swordCost} П
          </button>
        )
      )}
      {pick.k !== 'sword' &&
        legal.forts.map((x) => (
          <button key={x.code} type="button" className="btn" data-testid={`sea-fort-${x.code}`} onClick={() => doAct({ type: 'seaFort', side, ship: x.code }, pick)}>
            Флаг над фортом: {SHORT[x.code]}
          </button>
        ))}
      <button type="button" className="btn primary" onClick={onClose}>
        К столу
      </button>
    </div>
  );

  return (
    <Sheet title={`${title} · ${map.name}`} onClose={onClose} wide testid="sea-map" className="sm-sheet" foot={foot}>
      <SeaChart
        map={map}
        ships={ships}
        cells={view.seaCells}
        selected={pick.k === 'ship' ? pick.code : null}
        can={lit}
        zone={pick.k === 'zone' ? pick.zone : null}
        marked={marked}
        reach={pick.k === 'ship' ? reach : undefined}
        aim={aim}
        tappable={tappable}
        big={big}
        label={`Морская карта «${map.name}»`}
        onZone={onZone}
        onShip={onShip}
      />
      <SeaLegend map={map} />
      <div className="sm-sheet-info" aria-live="polite">
        {lines.map((l, i) => (
          <p key={i}>{l}</p>
        ))}
        {note && <p className="sm-sheet-note">{note}</p>}
      </div>
    </Sheet>
  );
}
