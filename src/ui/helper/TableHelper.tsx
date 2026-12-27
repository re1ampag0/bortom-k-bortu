// «Помощник за столом» (docs/ideas/online-features.md; the demo at the table 21.01): the phone lies on the table and
// leads a cardboard game — whose turn, the step of the turn, the Powder of both teams, the sea card of the round,
// «Не забыли?» and the end of a round. One big oak button walks the steps; everything else is a tap away. The logic is
// src/engine/tableHelper.ts; this file only shows it. Opened by «?helper» (a menu item — window «Вид: экраны»).
//
// The look is the current site's: the deck planks, the brass Holds with the kegs, the oak board with the anchor, the
// painted sea posters. Colours and sizes go through the --th-* variables of helper.css, so the «Вид» windows can repaint
// the screen for «?look=v3» without touching this file.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { cardByCode, seaCardByCode, shipData } from '../../engine/state';
import { helperAct, helperForgotten, helperStart, helperSteps, type Helper, type HelperAct, type HelperOptions } from '../../engine/tableHelper';
import type { StepKey, TurnStep } from '../../engine/turnSteps';
import type { GameData, Side } from '../../engine/types';
import { DECK_TILE_H, DECK_TILE_URL, DECK_TILE_W } from '../game/art/deckTile';
import { oakMedal } from '../game/art/oak';
import { shipSvg } from '../game/art/ships';
import ballsArt from '../game/art/rig/deck-balls.svg';
import cannonArt from '../game/art/rig/deck-cannon.svg';
import coilArt from '../game/art/rig/deck-coil.svg';
import { weatherPoster } from '../game/scene-window/posters';
import { RoundButton } from '../game/Table';
import { SIDE_LABEL } from '../game/text';
import { seedFrom, urlSeedText } from '../seed';
import { loadHelperSave, storeHelperSave, type HelperSave } from './store';
import './helper.css';

const DECK_STYLE: CSSProperties = { backgroundImage: DECK_TILE_URL, backgroundSize: `${DECK_TILE_W}px ${DECK_TILE_H}px` };
/** The planks of the table for the wooden plaques too (helper.css --th-deck-img): grain, not a flat fill. */
const WOOD_VAR = { '--th-deck-img': DECK_TILE_URL } as CSSProperties;

const SIDES: Side[] = ['ПИРАТЫ', 'КОМПАНИЯ'];
const other = (side: Side): Side => (side === 'ПИРАТЫ' ? 'КОМПАНИЯ' : 'ПИРАТЫ');
const sideClass = (side: Side) => (side === 'ПИРАТЫ' ? 'pir' : 'com');
const html = (s: string) => ({ __html: s });
const OAK = oakMedal('anchor');

type Sheet = null | 'ships' | 'log' | 'menu' | 'forgot' | 'sea';

/** The step the big button marks now: the first open one; with none open — «Ход окончен». */
export function currentStep(steps: TurnStep[]): TurnStep {
  return steps.find((x) => x.status === 'open' && x.key !== 'end') ?? steps[steps.length - 1];
}

export default function TableHelper({ data, onBack }: { data: GameData; onBack: () => void }) {
  const [save, setSave] = useState<HelperSave | null>(() => loadHelperSave());
  const [sheet, setSheet] = useState<Sheet>(null);
  useEffect(() => storeHelperSave(save), [save]);
  const ribbon = useRef<HTMLElement>(null);
  const nowKey = save ? currentStep(helperSteps(save.helper, data)).key : null;
  // the ribbon scrolls sideways on a phone: keep the step of now in view (reads, then one write)
  useEffect(() => {
    const r = ribbon.current;
    const chip = r?.querySelector<HTMLElement>('.th-chip.now');
    if (!r || !chip || r.scrollWidth <= r.clientWidth) return;
    r.scrollLeft = chip.offsetLeft - r.offsetLeft - (r.clientWidth - chip.offsetWidth) / 2;
  }, [nowKey, save?.helper.active]);

  if (!save) return <HelperSetup data={data} onBack={onBack} onStart={(o) => setSave({ helper: helperStart(data, o), seenRound: 0 })} />;

  const h = save.helper;
  const act = (a: HelperAct) => setSave({ ...save, helper: helperAct(h, data, a) });
  const steps = helperSteps(h, data);
  const now = currentStep(steps);
  const roundWindow = !h.winner && h.round > save.seenRound;

  const endTurn = (force = false) => {
    if (!force && helperForgotten(h, data).length > 0) setSheet('forgot');
    else {
      setSheet(null);
      act({ type: 'endTurn' });
    }
  };
  const next = () => (now.key === 'end' ? endTurn() : act({ type: 'step', key: now.key }));
  const nextAfter = steps.find((x) => x.status === 'open' && x.key !== 'end' && x.key !== now.key);

  return (
    <main className={`th th-${sideClass(h.active)}`} style={WOOD_VAR} data-testid="helper" data-round={h.round} data-active={h.active} data-step={now.key}>
      <div className="th-deck" aria-hidden style={DECK_STYLE} />
      <header className="th-top">
        <div className="th-round" data-testid="helper-round">
          <small>Раунд</small>
          <b>{h.round}</b>
        </div>
        <div className="th-title">
          <small>Помощник за столом</small>
          <b>Ход {SIDE_LABEL[h.active].gen}</b>
        </div>
        <div className="th-tools">
          <RoundButton b={{ key: 'undo', label: 'Отменить', onClick: () => act({ type: 'undo' }), disabled: h.history.length ? undefined : 'Нечего отменять', testid: 'helper-undo' }} icon="undo" className="tool" />
          <RoundButton b={{ key: 'menu', label: 'Меню', onClick: () => setSheet('menu'), testid: 'helper-menu' }} icon="settings" className="tool" />
        </div>
      </header>

      <div className="th-body">
        <section className="th-holds" aria-label="Порох команд">
          {SIDES.map((side) => (
            <Hold
              key={side}
              side={side}
              n={h.powder[side]}
              cap={data.econ.cap}
              active={side === h.active}
              gain={h.round === 1 && h.active === h.options.first ? data.econ.first_income : data.econ.income}
              onPowder={(n) => act({ type: 'powder', side, n })}
            />
          ))}
        </section>

        {h.sea && <SeaStrip h={h} data={data} onOpen={() => setSheet('sea')} />}

        <nav className="th-ribbon" aria-label="Шаги хода" ref={ribbon}>
          {steps.map((x, i) => (
            <button
              key={x.key}
              className={`th-chip ${x.status} ${x.key === now.key ? 'now' : ''}`}
              data-testid={`helper-chip-${x.key}`}
              aria-pressed={x.status === 'done'}
              title={x.detail}
              onClick={() => (x.key === 'end' ? endTurn() : x.status !== 'skip' && act({ type: 'step', key: x.key }))}
            >
              <i>{x.status === 'done' ? '' : i + 1}</i>
              <span>
                {x.title}
                {x.status === 'skip' && <small> — нет</small>}
              </span>
            </button>
          ))}
        </nav>

        <StepCard h={h} data={data} step={now} onAct={act} />
      </div>

      <footer className="th-foot">
        <button className="btn oak-btn th-next ready" data-testid="helper-next" onClick={next}>
          <span className="oak-med" aria-hidden dangerouslySetInnerHTML={html(OAK)} />
          <span className="oak-pan">
            <b>{now.key === 'end' ? 'Ход окончен' : 'Готово'}</b>
            <small>{now.key === 'end' ? `дальше — ${SIDE_LABEL[other(h.active)].name}` : nextAfter ? `дальше: ${nextAfter.title}` : 'дальше: конец хода'}</small>
          </span>
        </button>
        <div className="th-foot-row">
          <TableProps />
          <button className="th-link" data-testid="helper-ships" onClick={() => setSheet('ships')}>
            Корабли
          </button>
          <button className="th-link" data-testid="helper-log" onClick={() => setSheet('log')}>
            Журнал
          </button>
        </div>
      </footer>

      {roundWindow && <RoundWindow h={h} data={data} onDone={() => setSave({ ...save, seenRound: h.round })} />}
      {sheet === 'sea' && h.sea?.current && (
        <RoundWindow h={h} data={data} again onDone={() => setSheet(null)} />
      )}
      {sheet === 'forgot' && <ForgotSheet h={h} data={data} onBack={() => setSheet(null)} onEnd={() => endTurn(true)} />}
      {sheet === 'ships' && <ShipsSheet h={h} data={data} onAct={act} onClose={() => setSheet(null)} />}
      {sheet === 'log' && <LogSheet h={h} onClose={() => setSheet(null)} />}
      {sheet === 'menu' && (
        <MenuSheet
          onClose={() => setSheet(null)}
          onNew={() => {
            setSheet(null);
            setSave(null);
          }}
          onExit={onBack}
        />
      )}
      {h.winner && <WinWindow h={h} onUndo={() => act({ type: 'undo' })} onNew={() => setSave(null)} />}
    </main>
  );
}

function Hold({ side, n, cap, active, gain, onPowder }: { side: Side; n: number; cap: number; active: boolean; gain?: number; onPowder: (n: number) => void }) {
  const name = SIDE_LABEL[side];
  return (
    <div className={`th-hold th-${sideClass(side)} ${active ? 'active' : ''}`} data-testid={`helper-hold-${side}`} data-powder={n}>
      <div className="th-hold-head">
        <b>{name.upper}</b>
        {active && <span className="th-hold-turn">ходят</span>}
      </div>
      {active && gain !== undefined && (
        <span className="th-hold-gain" data-testid="helper-gain">
          +{gain} в Трюм в начале хода
        </span>
      )}
      <div className="th-kegs" aria-hidden>
        {Array.from({ length: cap }, (_, i) => (
          <i key={i} className={i < n ? 'on' : ''} />
        ))}
      </div>
      <div className="th-hold-row">
        <button className="th-step-btn" aria-label={`${name.name}: −1 Порох`} data-testid={`helper-minus-${side}`} onClick={() => onPowder(-1)} disabled={n === 0}>
          −
        </button>
        <span className="th-hold-n" aria-label={`Порох ${name.gen}: ${n} из ${cap}`}>
          {n}
          <small>/{cap}</small>
        </span>
        <button className="th-step-btn" aria-label={`${name.name}: +1 Порох`} data-testid={`helper-plus-${side}`} onClick={() => onPowder(1)} disabled={n >= cap}>
          +
        </button>
      </div>
    </div>
  );
}

function SeaStrip({ h, data, onOpen }: { h: Helper; data: GameData; onOpen: () => void }) {
  const card = h.sea?.current ? seaCardByCode(data, h.sea.current) : null;
  if (!card) return null;
  return (
    <button className="th-sea" data-testid="helper-sea" data-sea={card.key} onClick={onOpen} aria-label={`Карта моря «${card.name}»: ${card.big}`}>
      <span className="th-sea-pic" aria-hidden>
        <img src={weatherPoster(card.key, true)} alt="" decoding="async" />
      </span>
      <span className="th-sea-plate">
        <span className="th-sea-words">
          <small>Море · {card.when.toLowerCase()}</small>
          <b>«{card.name}»</b>
          <span>{card.big}</span>
        </span>
      </span>
    </button>
  );
}

/** The step of the turn, big: its title, what to do, and the few acts the step needs (pay Powder, a Legend, a Fire). */
function StepCard({ h, data, step, onAct }: { h: Helper; data: GameData; step: TurnStep; onAct: (a: HelperAct) => void }) {
  const side = h.active;
  // «Заплатили» only where the step costs Powder: a Volley; a change of places that is not free (its detail says so)
  const pays: Partial<Record<StepKey, string>> = { volleys: 'за Залп' };
  if (step.key === 'regroup' && /за \d/.test(step.detail) && !/^до Залпов — бесплатно/.test(step.detail)) pays.regroup = 'за смену мест';
  const paid = paidThisTurn(h, side);
  return (
    <section className="th-card" data-testid="helper-step" data-key={step.key} aria-live="polite">
      <span className="th-card-who">Ход {SIDE_LABEL[side].gen}</span>
      <h1 className="th-card-title">{step.title}</h1>
      <p className="th-card-detail">{step.key === 'end' ? `Все шаги отмечены. Дальше ходит ${SIDE_LABEL[other(side)].name}.` : step.detail}</p>
      {pays[step.key] && (
        <div className="th-card-acts">
          <button className="th-act" data-testid="helper-pay" disabled={h.powder[side] === 0} onClick={() => onAct({ type: 'powder', side, n: -1 })}>
            Заплатили 1 Порох<small>{pays[step.key]} · в Трюме {h.powder[side]}{paid > 0 ? ` · за ход заплачено ${paid}` : ''}</small>
          </button>
        </div>
      )}
      {step.key === 'legend' && (
        <div className="th-card-acts">
          {step.ships.map((code) => (
            <button key={code} className="th-act" data-testid={`helper-legend-${code}`} onClick={() => onAct({ type: 'legend', ship: code })}>
              «{cardByCode(data, `${code}-Л`).name}» сыграна<small>«{shipData(data, code).nick}»</small>
            </button>
          ))}
        </div>
      )}
      {step.key === 'fires' && (
        <div className="th-card-acts">
          {step.ships.map((code) => (
            <button key={code} className="th-act" onClick={() => onAct({ type: 'fire', ship: code, n: -1 })}>
              Потушили Пожар<small>«{shipData(data, code).nick}» · {h.fires[code]}</small>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** The Powder the team on turn paid in this turn (the log since its turn began): «за ход заплачено 2». */
function paidThisTurn(h: Helper, side: Side): number {
  const name = SIDE_LABEL[side].name;
  let paid = 0;
  for (let i = h.log.length - 1; i >= 0; i--) {
    const line = h.log[i];
    if (line.startsWith(`${name}: в Трюм`)) break;
    const m = line.match(new RegExp(`^${name}: −(\\d+)`));
    if (m) paid += Number(m[1]);
  }
  return paid;
}

/** Things on the deck by the links of the foot: a coil of rope, the gun and its balls (art/rig of the table). Decoration only. */
function TableProps() {
  return (
    <div className="th-props" aria-hidden>
      <img className="th-prop-coil" src={coilArt} alt="" />
      <img className="th-prop-cannon" src={cannonArt} alt="" />
      <img className="th-prop-balls" src={ballsArt} alt="" />
    </div>
  );
}

/** «Раунд N»: the new sea card, big, to be read aloud — the step the live games forgot. Once a round. */
function RoundWindow({ h, data, again = false, onDone }: { h: Helper; data: GameData; again?: boolean; onDone: () => void }) {
  const card = h.sea?.current ? seaCardByCode(data, h.sea.current) : null;
  const first = h.round === 1 && !again;
  return (
    <div className="th-veil" role="dialog" aria-modal="true" aria-label={`Раунд ${h.round}`} data-testid="helper-round-window">
      <div className="th-window">
        <p className="th-window-kicker">{first ? 'Партия начинается' : again ? 'Карта моря' : `Конец раунда ${h.round - 1}`}</p>
        <h2 className="th-window-title">Раунд {h.round}</h2>
        {card ? (
          <>
            <div className="th-window-pic" aria-hidden>
              <img src={weatherPoster(card.key, true)} alt="" decoding="async" />
            </div>
            <p className="th-window-when">Карта моря · {card.when.toLowerCase()}</p>
            <p className="th-window-name">«{card.name}»</p>
            <p className="th-window-big">{card.big}</p>
            <p className="th-window-text">{stripTags(card.text)}</p>
          </>
        ) : (
          <p className="th-window-big">Без карт моря</p>
        )}
        <div className="th-window-holds" data-testid="helper-round-powder">
          {SIDES.map((x) => (
            <span key={x} className={`th-mini-hold th-${sideClass(x)} ${x === h.active ? 'active' : ''}`}>
              <b>{SIDE_LABEL[x].name}</b>
              <i aria-hidden className="th-mini-keg" />
              <em>{h.powder[x]}</em>
            </span>
          ))}
        </div>
        <p className="th-window-note">{again ? '' : `Ходят ${SIDE_LABEL[h.active].name}: в Трюм уже положено.`}</p>
        <button className="btn oak-btn th-next ready" data-testid="helper-round-ok" onClick={onDone}>
          <span className="oak-med" aria-hidden dangerouslySetInnerHTML={html(OAK)} />
          <span className="oak-pan">
            <b>{again ? 'Закрыть' : 'Прочитали'}</b>
            <small>{again ? 'к шагам хода' : 'карта моря лежит на столе'}</small>
          </span>
        </button>
      </div>
    </div>
  );
}

const stripTags = (s: string) => s.replace(/<[^>]+>/g, '');

function ForgotSheet({ h, data, onBack, onEnd }: { h: Helper; data: GameData; onBack: () => void; onEnd: () => void }) {
  const list = helperForgotten(h, data);
  return (
    <div className="th-veil" role="dialog" aria-modal="true" aria-label="Не забыли?" data-testid="helper-forgot">
      <div className="th-window th-sheet">
        <h2 className="th-window-title">Не забыли?</h2>
        <ul className="th-forgot">
          {list.map((r) => (
            <li key={r.key} className={r.level}>
              {r.text}
            </li>
          ))}
        </ul>
        <div className="th-sheet-btns">
          <button className="th-act" data-testid="helper-forgot-back" onClick={onBack}>
            Вернуться к шагам
          </button>
          <button className="th-act th-act-strong" data-testid="helper-forgot-end" onClick={onEnd}>
            Всё сделано — ход окончен
          </button>
        </div>
      </div>
    </div>
  );
}

function ShipsSheet({ h, data, onAct, onClose }: { h: Helper; data: GameData; onAct: (a: HelperAct) => void; onClose: () => void }) {
  return (
    <div className="th-veil" role="dialog" aria-modal="true" aria-label="Корабли" data-testid="helper-ships-sheet" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="th-window th-sheet">
        <h2 className="th-window-title">Корабли</h2>
        <p className="th-window-note">Отметьте то, что случилось на столе: телефон напомнит о Пожарах и Легендах.</p>
        <ul className="th-ships">
          {data.ships.map((x) => {
            const sunk = h.sunk.includes(x.code);
            const fires = h.fires[x.code] ?? 0;
            return (
              <li key={x.code} className={`th-ship th-${sideClass(x.side)} ${sunk ? 'sunk' : ''}`} data-testid={`helper-ship-${x.code}`}>
                <span className="th-ship-pic" aria-hidden dangerouslySetInnerHTML={html(shipSvg(x.code, 72, 46, `th${x.code}`))} />
                <span className="th-ship-name">
                  <b>«{x.nick}»</b>
                  <small>{sunk ? 'потоплен' : `${SIDE_LABEL[x.side].name}${fires ? ` · Пожаров: ${fires}` : ''}`}</small>
                </span>
                {!sunk && (
                  <span className="th-ship-acts">
                    <button className="th-mini" disabled={fires >= data.rules.maxFires} onClick={() => onAct({ type: 'fire', ship: x.code, n: 1 })}>
                      +Пожар
                    </button>
                    {fires > 0 && (
                      <button className="th-mini" onClick={() => onAct({ type: 'fire', ship: x.code, n: -1 })}>
                        −Пожар
                      </button>
                    )}
                    {h.options.legends && !h.legendsUsed.includes(x.code) && (
                      <button className="th-mini" onClick={() => onAct({ type: 'legend', ship: x.code })}>
                        Легенда
                      </button>
                    )}
                    <button className="th-mini th-mini-red" data-testid={`helper-sunk-${x.code}`} onClick={() => onAct({ type: 'sunk', ship: x.code })}>
                      Потоплен
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <div className="th-sheet-btns">
          <button className="th-act th-act-strong" onClick={onClose}>
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}

function LogSheet({ h, onClose }: { h: Helper; onClose: () => void }) {
  return (
    <div className="th-veil" role="dialog" aria-modal="true" aria-label="Журнал" data-testid="helper-log-sheet" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="th-window th-sheet">
        <h2 className="th-window-title">Журнал</h2>
        <ol className="th-log" reversed>
          {[...h.log].reverse().map((line, i) => (
            <li key={h.log.length - i}>{line}</li>
          ))}
        </ol>
        <div className="th-sheet-btns">
          <button className="th-act th-act-strong" onClick={onClose}>
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}

function MenuSheet({ onClose, onNew, onExit }: { onClose: () => void; onNew: () => void; onExit: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <div className="th-veil" role="dialog" aria-modal="true" aria-label="Меню" data-testid="helper-menu-sheet" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="th-window th-sheet">
        <h2 className="th-window-title">Меню</h2>
        <div className="th-sheet-btns th-col">
          <button className="th-act" data-testid="helper-new" onClick={() => (sure ? onNew() : setSure(true))}>
            {sure ? 'Да, начать заново' : 'Новая партия'}
            <small>{sure ? 'эта партия сотрётся' : 'с новой колодой моря'}</small>
          </button>
          <button className="th-act" onClick={onExit}>
            На главный экран<small>партия сохранится</small>
          </button>
          <button className="th-act th-act-strong" onClick={onClose}>
            Вернуться к партии
          </button>
        </div>
      </div>
    </div>
  );
}

function WinWindow({ h, onUndo, onNew }: { h: Helper; onUndo: () => void; onNew: () => void }) {
  const title = h.winner === 'НИЧЬЯ' ? 'Ничья' : `Победа: ${SIDE_LABEL[h.winner as Side].name}`;
  return (
    <div className="th-veil" role="dialog" aria-modal="true" aria-label={title} data-testid="helper-win">
      <div className="th-window">
        <p className="th-window-kicker">Раунд {h.round}</p>
        <h2 className="th-window-title">{title}</h2>
        <div className="th-sheet-btns th-col">
          <button className="th-act" onClick={onUndo}>
            Отменить последнее<small>если отметили по ошибке</small>
          </button>
          <button className="th-act th-act-strong" onClick={onNew}>
            Новая партия
          </button>
        </div>
      </div>
    </div>
  );
}

/** A new game at the table: the few choices of RULES.md 4 and 20 (the defaults are the full game). */
function HelperSetup({ data, onStart, onBack }: { data: GameData; onStart: (o: HelperOptions) => void; onBack: () => void }) {
  const [sea, setSea] = useState(true);
  const [legends, setLegends] = useState(true);
  const [firstGame, setFirstGame] = useState(false);
  const [first, setFirst] = useState<Side>('ПИРАТЫ');
  const [manoeuvre, setManoeuvre] = useState<NonNullable<HelperOptions['manoeuvre']>>('regroup');
  const toggle = (label: string, note: string, on: boolean, set: (v: boolean) => void, testid: string) => (
    <button className={`th-opt ${on ? 'on' : ''}`} role="switch" aria-checked={on} data-testid={testid} onClick={() => set(!on)}>
      <i aria-hidden />
      <span>
        <b>{label}</b>
        <small>{note}</small>
      </span>
    </button>
  );
  return (
    <main className="th th-setup" style={WOOD_VAR} data-testid="helper-setup">
      <div className="th-deck" aria-hidden style={DECK_STYLE} />
      <div className="th-window th-setup-card">
        <p className="th-window-kicker">Бортом к борту · картонная партия</p>
        <h1 className="th-window-title">Помощник за столом</h1>
        <p className="th-window-note">
          Положите телефон на стол. Он ведёт партию: чей ход, шаги хода, Порох обеих команд и карта моря раунда. Карты, урон и
          Залпы — на столе.
        </p>
        <div className="th-opts">
          {toggle('Карты моря', 'новая карта каждый раунд', sea, setSea, 'helper-opt-sea')}
          {toggle('Легенды', 'раз за партию у каждого корабля', legends, setLegends, 'helper-opt-legends')}
          {toggle('Первая партия', `у второй команды ${data.rules.firstGameSecondStart} Пороха`, firstGame, setFirstGame, 'helper-opt-first')}
        </div>
        <div className="th-seg" role="radiogroup" aria-label="Кто ходит первым">
          <span>Первыми ходят</span>
          {SIDES.map((x) => (
            <button key={x} role="radio" aria-checked={first === x} className={first === x ? 'on' : ''} onClick={() => setFirst(x)}>
              {SIDE_LABEL[x].name}
            </button>
          ))}
        </div>
        <div className="th-seg" role="radiogroup" aria-label="Смена мест">
          <span>Смена мест</span>
          {(
            [
              ['regroup', 'Перестроение'],
              ['manoeuvre', 'Манёвр'],
              ['none', 'Нет'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} role="radio" aria-checked={manoeuvre === k} className={manoeuvre === k ? 'on' : ''} onClick={() => setManoeuvre(k)}>
              {label}
            </button>
          ))}
        </div>
        <button
          className="btn oak-btn oak-long th-next ready"
          data-testid="helper-start"
          onClick={() => onStart({ seed: seedFrom(urlSeedText()), sea, legends, firstGame, first, manoeuvre })}
        >
          <span className="oak-med" aria-hidden dangerouslySetInnerHTML={html(OAK)} />
          <span className="oak-pan">
            <b>Начать партию</b>
            <small>колода моря перемешана</small>
          </span>
        </button>
        <button className="th-link th-back" onClick={onBack}>
          На главный экран
        </button>
      </div>
    </main>
  );
}
