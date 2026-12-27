// Window «Поле и мир»: the sea map on the table of a real game (docs/rules-2/sea-map.md), when the game is played on it
// (GameOptions.seaMap / RoomSettings.seaMap). A window over the table: the map with the ships; in the player's turn —
// a tap on an own ship lights the zones it may go to with the damage from each (a tap there plans the move: the chart shows
// the ship in its new place, the text — the Volleys from there and the answer; «Плыть сюда» or a second tap makes it,
// «Отмена» takes it back), «Развернуть» (the proba «pole»), «Меч Тритона» and «Флаг над фортом»;
// a tap on an enemy in reach starts the ordinary Volley panel. What may be done comes from the engine on the real state
// (tryAction); the picture is the player's view. Everything on the map is public: nothing here needs hiding.
import { useMemo, useState } from 'react';
import { ABILITY, hasAbility, seaCardByCode, shipData, type Action, type GameState } from '../../engine/state';
import { formatTerms, tryAction, volleyTargets, type VolleyPreview } from '../../engine/hints';
import { seaPlan, seaShots, seaStay, type SeaEnd, type SeaPlan, type SeaStep } from '../../engine/seaPlan';
import { axisOf, galleonFor, isPool, seaMapOf, seaRulesOf, seaZoneName } from '../../engine/seaPlay';
import { galleonZone, type SeaMap } from '../../engine/seaMap';

import type { GameData, Side } from '../../engine/types';
import { SeaChart, SeaLegend } from '../seamap/SeaChart';
import { CALM_OARS, cellWords, LOOT_RULE, MECH_RULE, SEA_ON_MAP, SHORT, ZONE_NAME, ZONE_RULE, whyVolley } from '../seamap/texts';
import { Sheet } from '../Sheet';
import { SIDE_LABEL } from './text';

type Pick = { k: 'none' } | { k: 'ship'; code: string } | { k: 'sword'; target?: string } | { k: 'zone'; zone: number };

/** The map as it is played: no current runs in a whirlpool of the proba (the ship stays until it sails out). */
function withoutPools(s: GameState): SeaMap {
  const map = seaMapOf(s);
  if (!seaRulesOf(s)?.mech?.includes('maelpool')) return map;
  return { ...map, cells: map.cells.map((c, z) => (isPool(s, z) ? { ...c, type: 'sea', to: null } : c)) };
}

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
  /** A move tapped but not made yet: «Плыть сюда» makes it, «Отмена» takes it back. */
  const [step, setStep] = useState<SeaStep | null>(null);
  const big = useMemo(() => typeof matchMedia === 'function' && matchMedia('(max-width: 700px)').matches, []);
  const chart = seaMapOf(view);
  const map = useMemo(() => withoutPools(view), [chart, seaRulesOf(view)?.mech?.join()]);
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
    const turn = selected && leads(selected.code) && rules.bow ? can({ type: 'seaTurn', side, ship: selected.code }) : false;
    // «Видно до хода»: what each move brings (a dry run of the engine, seaPlan.ts).
    const plans = new Map<number, SeaPlan>();
    for (const z of moves) {
      const p = seaPlan(s, data, { type: 'bfMove', side, ship: selected!.code, to: z });
      if (p) plans.set(z, p);
    }
    return { moves, sword, swordTargets, forts, targets, turn, plans };
  }, [s, pick, myTurn, side]);

  // The planned move, as long as the rules still allow it (by network the state may have changed under it).
  const plan = useMemo(() => {
    if (!step || !selected || step.ship !== selected.code) return null;
    return (step.type === 'bfMove' && legal.plans.get(step.to)) || (step.type === 'seaTurn' && legal.turn ? seaPlan(s, data, step) : null) || null;
  }, [step, legal]);
  /** The ship as it would lie and stand after the planned move; without a plan — as the table shows it. */
  const shown = plan ? plan.after : view;

  // The damage from here at each enemy, next to it: the picked ship's own Volley (an enemy's — at one's own ships).
  const shots = useMemo(() => (selected && !selected.sunk ? (plan ? plan.shots : seaShots(view, data, selected.code)) : null), [view, plan, pick]);
  const fired = !!selected && selected.side === s.active && (s.turn.volleys[selected.code] ?? 0) > 0;
  const reach = useMemo(() => {
    if (!selected || !shots || fired) return undefined;
    const out: Record<string, { text: string; ok: boolean }> = {};
    for (const e of ships) {
      if (e.side === selected.side || e.sunk) continue;
      const p = shots.get(e.code);
      out[e.code] = p?.damage ? { text: `урон ${p.damage}`, ok: true } : { text: p ? 'урон 0' : 'нет', ok: false };
    }
    return out;
  }, [shots, fired]);

  const swordZones = pick.k === 'sword' && pick.target ? legal.swordTargets.get(pick.target) : undefined;
  const lit = swordZones ?? (pick.k === 'ship' ? legal.moves : undefined);
  const marked = pick.k === 'sword' ? new Set(pick.target ? [pick.target] : legal.swordTargets.keys()) : legal.targets;
  // «Поле и мир 2» (inbox of «Вид: стол», 16.12): in one's turn with nothing picked, one's own ships wear a brass «press me»
  // ring (the novice spent ≈440 of ≈650 taps looking for it); a picked ship lights the zones it may go to from which it
  // reaches an enemy (where to fire from)
  const tappable = myTurn && pick.k === 'none' ? new Set(ships.filter((x) => leads(x.code) && !x.sunk && !x.submerged).map((x) => x.code)) : undefined;
  const gains = useMemo(() => {
    if (pick.k !== 'ship') return undefined;
    const out = new Map<number, { code: string; damage: number }[]>();
    for (const [z, p] of legal.plans) out.set(z, fired ? [] : [...p.shots].filter(([, x]) => x.damage > 0).map(([code, x]) => ({ code, damage: x.damage })));
    return out;
  }, [legal, fired]);
  const aim = gains && lit ? new Set([...lit].filter((z) => gains.get(z)?.length)) : undefined;

  const doAct = (a: Action, then: Pick) => {
    const r = tryAction(s, a, data);
    if (!r.ok) {
      setNote(r.reason);
      return;
    }
    if (act(a)) {
      setNote(null);
      setStep(null);
      setPick(then);
    }
  };
  const choose = (p: Pick) => {
    setNote(null);
    setStep(null);
    setPick(p);
  };

  const onZone = (z: number) => {
    if (pick.k === 'sword' && pick.target && legal.sword && swordZones?.has(z)) {
      doAct({ type: 'sword', ship: legal.sword.code, target: pick.target, to: z }, { k: 'none' });
      return;
    }
    if (selected && legal.moves.has(z)) {
      const to: SeaStep = { type: 'bfMove', side, ship: selected.code, to: z };
      if (plan && plan.to === z && plan.action.type === 'bfMove') doAct(to, { k: 'ship', code: selected.code });
      else {
        setNote(null);
        setStep(to);
      }
      return;
    }
    // A tap on a zone with an own ship picks the ship: a big target for the finger.
    const own = ships.find((x) => x.pos === z && !x.sunk && leads(x.code) && x.code !== selected?.code);
    choose(own ? { k: 'ship', code: own.code } : { k: 'zone', zone: z });
  };

  const onShip = (code: string) => {
    setNote(null);
    if (pick.k === 'sword') {
      if (legal.swordTargets.has(code)) setPick({ k: 'sword', target: code });
      return;
    }
    if (selected && leads(selected.code) && !plan && legal.targets.has(code)) {
      onVolley(selected.code, code);
      return;
    }
    choose({ k: 'ship', code });
  };

  /** «2 Пушки − 1 дистанция»: a term does not break between two lines. */
  const sum = (p: VolleyPreview) => formatTerms(p.terms).replace(/([−+]) (\d+) /g, '$1\u00a0$2\u00a0');
  const lines: string[] = [];
  /** «…унесёт дальше: «Запад». Там «Индевор»: вы окажетесь в упор. Потеря: Корпус −1.» — or null, when the sea leaves the ship alone. */
  const carried = (when: string, own: Side, e: SeaEnd): string | null => {
    if (e.to === null) return null;
    const there = ships.filter((x) => x.side !== own && !x.sunk && x.pos === e.to).map((x) => SHORT[x.code]);
    const loss = [e.hull && `Корпус −${-e.hull}`, e.sails && `Паруса −${-e.sails}`].filter(Boolean).join(', ');
    return `${when} корабль ${e.whirl ? 'затянет в водоворот' : 'снесёт течением'}: «${seaZoneName(view, e.to)}».${there.length ? ` Там ${there.join(' и ')}: вы окажетесь в упор.` : ''}${loss ? ` Потеря: ${loss}.` : ''}`;
  };
  let title = 'Морская карта';
  /** «Голландцу»: whom a Volley hits. */
  const to = (code: string) => `«${shipData(data, code).nickDative}»`;
  if (pick.k === 'sword') {
    title = 'Меч Тритона';
    lines.push(pick.target ? `Теперь нажмите обведённую зону рядом с ${SHORT[pick.target]}: туда его сдвинет Меч.` : 'Нажмите обведённый вражеский корабль: кого сдвинуть.');
  } else if (pick.k === 'zone') {
    const c = map.cells[pick.zone];
    title = seaZoneName(view, pick.zone);
    lines.push(`${ZONE_NAME[c.type]}: ${ZONE_RULE[c.type]}`);
    if (view.seaCells?.loot.includes(pick.zone)) lines.push(LOOT_RULE);
    if (galleonZone(map, rules, view.round) === pick.zone) lines.push(`Галеон. ${MECH_RULE.galleon}`);
    if (rules.mech?.includes('maelpool') && map.mech.maelpool?.includes(pick.zone)) lines.push(`Водоворот. ${MECH_RULE.maelpool}`);
  } else if (selected && plan) {
    title = SHORT[selected.code] ?? selected.code;
    const at = (z: number) => `«${seaZoneName(view, z)}»`;
    const lies = rules.bow ? ` Борта — на ${axisOf(plan.after, selected.code) === 'h' ? 'север и юг' : 'запад и восток'}.` : '';
    lines.push(`Ещё не сделано. ${plan.action.type === 'seaTurn' ? `${title} развернётся на месте вместо хода.` : `${title} пойдёт сюда: ${at(plan.to)}.`}${lies}`);
    if (!fired) {
      for (const [code, p] of plan.shots) lines.push(`Залп отсюда по ${to(code)}: урон ${p.damage} (${sum(p)}).`);
      if (!plan.shots.size) lines.push('Отсюда Залпом никого не достать.');
    }
    const answers = [...plan.answers].filter(([, n]) => n > 0);
    lines.push(answers.length ? `Враг ответит со своих мест: ${answers.map(([code, n]) => `${SHORT[code]} — урон ${n}`).join(', ')}. Он может и подойти ближе.` : 'Со своих мест враг вас там не достанет, но может подойти.');
    const cost: string[] = [];
    if (plan.hull) cost.push(`Корпус −${-plan.hull}`);
    if (plan.sails) cost.push(`Паруса −${-plan.sails}`);
    if (plan.powder) cost.push(`Порох ${plan.powder > 0 ? '+' : '−'}${Math.abs(plan.powder)}`);
    if (plan.flag) cost.push(plan.flag === 'fort' ? 'можно поднять флаг над фортом' : 'можно поднять флаг над галеоном');
    if (cost.length) lines.push(`Ещё этот ход: ${cost.join(', ')}.`);
    const drift = carried('В конце вашего хода', selected.side, plan.end);
    if (drift) lines.push(drift);
    const type = map.cells[plan.to].type;
    if (plan.action.type === 'bfMove' && type !== 'sea' && type !== 'current') lines.push(`${ZONE_NAME[type]}: ${ZONE_RULE[type]}`);
  } else if (selected) {
    title = SHORT[selected.code] ?? selected.code;
    lines.push(`Корпус ${selected.tracks.hull} · Паруса ${selected.tracks.sails} · Пушки ${selected.tracks.guns}. Стоит: ${seaZoneName(view, selected.pos)}.`);
    const mine = leads(selected.code) && myTurn && !selected.sunk;
    if (mine) {
      if (legal.moves.size) lines.push('Нажмите обведённую зону: увидите, что выйдет, и решите, плыть или отменить.');
      else if ((s.turn.seaMoved ?? []).includes(selected.code)) lines.push('Этот корабль уже ходил в этот ход.');
      else if (s.turn.firstTarget !== null || Object.values(s.turn.volleys).some((n) => (n ?? 0) > 0)) lines.push('Плыть уже нельзя: ходят до первого Залпа команды, флаг считается за Залп.');
      const stay = carried('Если ход закончить сейчас, в конце', selected.side, seaStay(s, data, selected.code));
      if (stay) lines.push(stay);
      if (legal.targets.size) lines.push('Враг в красном пунктире — его можно обстрелять: нажмите на него.');
      const other = !legal.moves.size && !legal.targets.size && ships.find((x) => x.code !== selected.code && leads(x.code) && map.cells.some((_, z) => can({ type: 'bfMove', side, ship: x.code, to: z })));
      if (other) lines.push(`Ещё может проплыть ${SHORT[other.code]}: нажмите на этот корабль.`);
    }
    if (!fired && !selected.sunk) {
      for (const [code, p] of shots ?? []) lines.push(`${mine ? 'Залп' : 'Его Залп'} по ${to(code)}: урон ${p.damage} (${sum(p)}).`);
      const far = ships.filter((x) => x.side !== selected.side && !x.sunk && !shots?.has(x.code));
      for (const e of far) {
        const why = whyVolley(view, data, map, rules, selected, e, seaKey);
        // In reach, and still no Volley: a card forbids it («Право на переговоры»), not the distance.
        lines.push(`По ${to(e.code)} Залпа нет. ${why.can ? 'Дистанция подходит, но сейчас стрелять нельзя.' : why.text.join(' ')}`);
      }
    }
  } else {
    lines.push(myTurn ? 'Каждый ваш корабль за ход может один раз проплыть и потом дать Залп. Нажмите свой корабль: на зонах появится, что даст ход туда. Нажмите зону — прочтёте, что она делает.' : `Ход ${SIDE_LABEL[s.active].gen}. Нажмите зону или корабль — что это.`);
  }
  if (seaKey && SEA_ON_MAP[seaKey]) lines.push(`Карта моря: ${seaKey === 'calm' && rules.calmOars ? CALM_OARS : SEA_ON_MAP[seaKey]}`);

  const foot = plan ? (
    <div className="sm-sheet-actions sm-sheet-plan">
      <button type="button" className="btn" data-testid="sea-plan-cancel" onClick={() => setStep(null)}>
        Отмена
      </button>
      <button type="button" className="btn primary" data-testid="sea-plan-go" onClick={() => doAct(plan.action, { k: 'ship', code: plan.action.ship })}>
        {plan.action.type === 'seaTurn' ? 'Развернуть' : 'Плыть сюда'}
      </button>
    </div>
  ) : (
    <div className="sm-sheet-actions">
      {pick.k === 'sword' ? (
        <button type="button" className="btn" onClick={() => choose({ k: 'none' })}>
          Отменить Меч
        </button>
      ) : (
        legal.swordTargets.size > 0 && (
          <button type="button" className="btn" data-testid="sea-sword" onClick={() => choose({ k: 'sword' })}>
            Меч Тритона · {data.rules.swordCost} П
          </button>
        )
      )}
      {pick.k === 'ship' && legal.turn && (
        <button type="button" className="btn" data-testid="sea-turn" onClick={() => (setNote(null), setStep({ type: 'seaTurn', side, ship: pick.code }))}>
          Развернуть
        </button>
      )}
      {pick.k !== 'sword' &&
        legal.forts.map((x) => (
          <button key={x.code} type="button" className="btn" data-testid={`sea-fort-${x.code}`} onClick={() => doAct({ type: 'seaFort', side, ship: x.code }, pick)}>
            {galleonFor(s, x) ? 'Флаг над галеоном' : 'Флаг над фортом'}: {SHORT[x.code]}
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
        ships={plan ? Object.values(shown.ships) : ships}
        cells={shown.seaCells}
        rules={rules}
        round={view.round}
        shots={gains}
        way={plan && { from: plan.from, to: plan.to, end: plan.end.to }}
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
      {!plan && <SeaLegend map={map} mech={rules.mech ?? []} bow={!!rules.bow} />}
      <div className="sm-sheet-info" aria-live="polite">
        {lines.map((l, i) => (
          <p key={i}>{cellWords(l, map.grid === 'hex')}</p>
        ))}
        {note && <p className="sm-sheet-note">{note}</p>}
      </div>
    </Sheet>
  );
}
