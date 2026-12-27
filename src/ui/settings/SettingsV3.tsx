// ⚙ «Настройки» in the new look «Каюта капитана» (?look=v3): every switch of the site in seven sections, each with a line
// «что это меняет» for a newcomer and, where it helps, a small live example. A change works at once and is kept
// (src/ui/storage.ts). Switches whose logic another window has not given yet are shown off with «скоро».
// The same props as the current sheet (SettingsSheet.tsx), the same test ids for the same controls.
import { useEffect, useState, type ReactNode } from 'react';
import { BOT_LEVELS, botLevelName, type BotLevel } from '../../engine/ai/levels';
import { TutorialLinks } from '../tutorial/TutorialLinks';
import { Icon } from '../menus/Menus';
import { holdMenuMotion } from '../menus/motion';
import { Sheet } from '../game/Overlays';
import { loadName, storeName } from '../../net/ws';
import { SeaMapPick } from '../start/SeaMapPick';
import { lookFromUrl } from '../look/look';
import { COMFORT_FIELDS, useComfort } from './comfort';
import { clearTrace, loadTrace } from '../game/fx/trace';
import {
  DEFAULT_SETTINGS,
  clearFxErrors,
  loadFxErrors,
  loadSettings,
  resetSettings,
  storeSettings,
  type Settings,
  type Speed,
  type TableView,
} from '../storage';
import type { SettingsSheetProps } from './SettingsSheet';
import { DEFAULT_SOUND, getSoundSettings, setSoundSettings, subscribeSoundSettings, type SoundSettings } from '../sound';
import './settings-v3.css';

export type SectionId = 'game' | 'look' | 'sound' | 'rules' | 'net' | 'data' | 'about';
export const SECTIONS: { id: SectionId; icon: string; title: string }[] = [
  { id: 'game', icon: 'hourglass', title: 'Игра' },
  { id: 'look', icon: 'lantern', title: 'Вид' },
  { id: 'sound', icon: 'bell', title: 'Звук' },
  { id: 'rules', icon: 'chart', title: 'Правила партии' },
  { id: 'net', icon: 'flags', title: 'Сеть' },
  { id: 'data', icon: 'logbook', title: 'Данные' },
  { id: 'about', icon: 'compass', title: 'Об игре' },
];

const SPEED_NAMES: [Speed, string][] = [
  ['slow', 'Медленно'],
  ['normal', 'Обычно'],
  ['fast', 'Быстро'],
  ['instant', 'Мгновенно'],
];

/** One setting: its name, one line «что это меняет», the control; «скоро» — shown off, the logic is not there yet. */
function Row({ title, note, soon, children, example, id }: { title: string; note: string; soon?: string; children: ReactNode; example?: ReactNode; id: string }) {
  return (
    <div className={`v3-set-row${soon ? ' soon' : ''}`} data-setting={id}>
      <div className="v3-set-copy">
        <b>
          {title}
          {soon && <span className="v3-soon">скоро</span>}
        </b>
        <small>{note}</small>
        {soon && <small className="v3-soon-note">Пока не действует: выбор сохранится. {soon}</small>}
      </div>
      <div className="v3-set-control">{children}</div>
      {example && (
        <div className="v3-set-example" aria-hidden="true">
          <i>Образец</i>
          {example}
        </div>
      )}
    </div>
  );
}

/** A row of choices: one is pressed (brass), the rest are oak. */
function Choice<T extends string>({ id, label, value, options, onChange, disabled }: { id: string; label: string; value: T; options: [T, string][]; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <span className="v3-choice" role="group" aria-label={label}>
      {options.map(([k, name]) => (
        <button key={k} type="button" aria-pressed={value === k} data-testid={`${id}-${k}`} disabled={disabled} onClick={() => onChange(k)}>
          {name}
        </button>
      ))}
    </span>
  );
}

/** A brass switch. */
function Toggle({ label, value, onChange, testid, disabled }: { label: string; value: boolean; onChange: (v: boolean) => void; testid?: string; disabled?: boolean }) {
  return (
    <label className="v3-toggle">
      <input type="checkbox" role="switch" aria-label={label} checked={value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} data-testid={testid} />
      <span aria-hidden="true" />
    </label>
  );
}

/** A volume: 0–100 with its number. */
function Volume({ label, value, onChange, testid, disabled }: { label: string; value: number; onChange: (v: number) => void; testid: string; disabled?: boolean }) {
  return (
    <span className="v3-volume">
      <input type="range" min={0} max={100} step={5} value={value} aria-label={label} disabled={disabled} data-testid={testid} onChange={(e) => onChange(Number(e.target.value))} style={{ '--v': `${value}%` } as React.CSSProperties} />
      <output>{value}</output>
    </span>
  );
}

function appVersion(): string {
  const built = new Date(__APP_BUILT__).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return __APP_COMMIT__ ? `${__APP_COMMIT__} · сборка ${built}` : `сборка ${built}`;
}

export function SettingsV3(props: SettingsSheetProps) {
  const { speed, setSpeed, effects, setEffects, sound, setSound, fastEnd, setFastEnd, openHands, setOpenHands, hints, setHints, onView, onClose } = props;
  useEffect(() => holdMenuMotion(), []);
  const [section, setSection] = useState<SectionId>('game');
  // The settings this sheet keeps itself (the rest come through the props: the table applies them at once).
  const [own, setOwn] = useState<Settings>(loadSettings);
  const keep = (patch: Partial<Settings>) => {
    const next = { ...loadSettings(), ...patch };
    storeSettings(next);
    setOwn(next);
  };
  const setView = (v: TableView) => {
    keep({ view: v });
    onView?.(v);
  };
  const [name, setName] = useState(loadName);
  const [fxErrors, setFxErrors] = useState(loadFxErrors);
  const [comfort, setComfort] = useComfort();
  // «?perf=1» — the developer's animation log, as in the old sheet
  const devTrace = new URLSearchParams(location.search).get('perf') === '1';
  const [fxTrace, setFxTrace] = useState(loadTrace);
  const [confirmReset, setConfirmReset] = useState(false);
  // «Звук» keeps its own settings (window «Звук», src/ui/sound/settings.ts); this screen only shows and changes them
  const [snd, setSnd] = useState<SoundSettings>(getSoundSettings);
  useEffect(() => subscribeSoundSettings(setSnd), []);
  const view = own.view;

  const panel: Record<SectionId, ReactNode> = {
    game: (
      <>
        {speed !== null && (
          <Row
            id="speed"
            title="Скорость анимаций"
            note="Как быстро боты ходят и как долго идут выстрелы, урон и карты на столе."
            example={<span className={`v3-ex-speed s-${speed}`}><i /></span>}
          >
            <Choice id="set-speed" label="Скорость анимаций" value={speed} options={SPEED_NAMES} onChange={setSpeed} />
          </Row>
        )}
        <Row id="effects" title="Спецэффекты" note="«Простые» — без дыма, искр и качки: легче для старого телефона.">
          <Choice id="set-effects" label="Спецэффекты" value={effects} options={[['rich', 'Полные'], ['simple', 'Простые']]} onChange={setEffects} />
        </Row>
        <Row id="tapSkip" title="Пропуск анимации касанием" note="Коснитесь стола — анимация сразу покажет итог. Мышью пропуск работает всегда.">
          <Toggle label="Пропуск анимации касанием" value={own.tapSkip} onChange={(tapSkip) => keep({ tapSkip })} testid="tap-skip" />
        </Row>
        <Row id="hints" title="Подсказки" note={hints === null ? 'В этой комнате подсказки выключены хозяином.' : 'Урон на целях до выстрела, «4 → 2» на Реакциях, выгодные ходы.'}>
          <Toggle label="Подсказки" value={hints ?? false} onChange={setHints} disabled={hints === null} testid="set-hints" />
        </Row>
        <Row id="turnSteps" title="Шаги хода" note="Над морем — что осталось сделать в ход: карта моря, Порох, Залп." soon="Переключатель заработает со столом нового вида; сейчас шаги видны вместе с подсказками.">
          <Toggle label="Шаги хода" value={own.turnSteps} onChange={(turnSteps) => keep({ turnSteps })} testid="set-turn-steps" disabled />
        </Row>
        <Row id="forgotCheck" title="«Не забыли?»" note="Перед «Ход окончен» спросит, если остался Залп или Порох." soon="Заработает со столом нового вида; сейчас — вместе с подсказками.">
          <Toggle label="Не забыли?" value={own.forgotCheck} onChange={(forgotCheck) => keep({ forgotCheck })} testid="set-forgot" disabled />
        </Row>
        <h4 className="v3-set-sub">Помощь в партии</h4>
        <p className="v3-set-lead">Подсказки, которые ничего не решают за вас: только показывают, к чему приведёт ход.</p>
        {COMFORT_FIELDS.map((f) => (
          <Row key={f.key} id={`comfort-${f.key}`} title={f.name} note={`${f.line}.`}>
            <Toggle label={f.name} value={comfort[f.key]} onChange={(v) => setComfort(f.key, v)} testid={`comfort-${f.key}`} />
          </Row>
        ))}
        <Row id="fastEnd" title="Отмена «Ход окончен»" note="Сколько секунд после «Ход окончен» можно нажать «Отменить».">
          <Choice id="set-fast-end" label="Отмена «Ход окончен»" value={fastEnd ? 'fast' : 'slow'} options={[['slow', '3 секунды'], ['fast', '1 секунда']]} onChange={(v) => setFastEnd(v === 'fast')} />
        </Row>
        {openHands !== null && (
          <Row id="openHands" title="Открытые руки" note="Все руки видны, без заставок между ходами: для игры одному за обе стороны.">
            <Toggle label="Открытые руки" value={openHands} onChange={setOpenHands} testid="set-open-hands" />
          </Row>
        )}
        <Row id="botLevel" title="Сложность ботов" note={`${botLevelName(own.botLevel)}. ${BOT_LEVELS.find((x) => x.id === own.botLevel)!.line} Выбор — умолчание для новой партии; его можно поменять при подготовке.`}>
          <Choice id="set-bot-level" label="Сложность ботов" value={own.botLevel} options={BOT_LEVELS.map((x): [BotLevel, string] => [x.id, x.name])} onChange={(botLevel) => keep({ botLevel })} />
        </Row>
      </>
    ),
    look: (
      <>
        <Row id="lookV3" title="Новый вид (проба)" note={lookFromUrl() ? 'Сейчас вид задан адресом страницы (?look=…): переключатель сработает, когда откроете сайт без него.' : '«Каюта капитана»: новое оформление меню и окон. Выключите — вернётся прежний вид.'}>
          <Toggle label="Новый вид (проба)" value={own.lookV3} onChange={(lookV3) => keep({ lookV3 })} testid="look-v3" />
        </Row>
        <Row id="textSize" title="Размер текста" note="Крупнее надписи в меню и окнах нового вида." example={<span className={`v3-ex-text t-${own.textSize}`}>Залп: урон равен Пушкам</span>}>
          <Choice id="set-text" label="Размер текста" value={own.textSize} options={[['md', 'Обычный'], ['lg', 'Крупный'], ['xl', 'Очень крупный']]} onChange={(textSize) => keep({ textSize })} />
        </Row>
        <Row id="contrast" title="Контраст" note="Ярче второй текст и линии: легче читать на солнце." example={<span className={`v3-ex-contrast c-${own.contrast}`}><b>Корпус</b> 9</span>}>
          <Choice id="set-contrast" label="Контраст" value={own.contrast} options={[['normal', 'Обычный'], ['high', 'Высокий']]} onChange={(contrast) => keep({ contrast })} />
        </Row>
        <Row id="lessMotion" title="Меньше движения" note="Меню и окна без качки и плавных выездов. Показ ходов на столе — по «Скорости анимаций».">
          <Toggle label="Меньше движения" value={own.lessMotion} onChange={(lessMotion) => keep({ lessMotion })} testid="set-less-motion" />
        </Row>
        <h4 className="v3-set-sub">Стол</h4>
        <Row id="guns" title="Залп на планшете" note="Шкала Пушек значками или пушечными портами борта.">
          <Choice id="view-guns" label="Залп на планшете" value={view.guns} options={[['icons', 'Значки'], ['ports', 'Порты']]} onChange={(guns) => setView({ ...view, guns })} />
        </Row>
        <Row id="hand" title="Фон под рукой" note="Под картами руки — палуба или стол капитана.">
          <Choice id="view-hand" label="Фон под рукой" value={view.hand} options={[['deck', 'Палуба'], ['table', 'Стол капитана']]} onChange={(hand) => setView({ ...view, hand })} />
        </Row>
        <Row id="frame" title="Рамка моря" note="Море обрамляет фальшборт из досок или латунь.">
          <Choice id="view-frame" label="Рамка моря" value={view.frame} options={[['bulwark', 'Фальшборт'], ['brass', 'Латунь']]} onChange={(frame) => setView({ ...view, frame })} />
        </Row>
        <Row id="damage" title="Разбор урона" note="Во время Залпа — из чего сложился урон.">
          <Choice id="view-damage" label="Разбор урона" value={view.damage} options={[['show', 'Показывать'], ['hide', 'Скрыть']]} onChange={(damage) => setView({ ...view, damage })} />
        </Row>
        <Row id="play" title="Розыгрыш карты" note="Лист снизу занимает место руки; свиток — место журнала (на телефоне — руки).">
          <Choice id="view-play" label="Розыгрыш карты" value={view.play} options={[['sheet', 'Лист снизу'], ['scroll', 'Свиток у журнала']]} onChange={(play) => setView({ ...view, play })} />
        </Row>
      </>
    ),
    sound: (
      <>
        <Row id="soundOn" title="Звук" note="Выстрелы, море и музыка. Выключен — сайт молчит и ничего не загружает.">
          <Toggle label="Звук" value={snd.on} onChange={(on) => setSoundSettings({ on })} testid="set-sound-on" />
        </Row>
        <Row id="volEffects" title="Громкость эффектов" note="Выстрелы, удары, карты.">
          <Volume label="Громкость эффектов" value={snd.fx} onChange={(fx) => setSoundSettings({ fx })} testid="set-vol-effects" disabled={!snd.on} />
        </Row>
        <Row id="volAmbient" title="Громкость фона" note="Море, ветер, скрип снастей.">
          <Volume label="Громкость фона" value={snd.amb} onChange={(amb) => setSoundSettings({ amb })} testid="set-vol-ambient" disabled={!snd.on} />
        </Row>
        <Row id="volMusic" title="Громкость музыки" note="Музыка меню и боя.">
          <Volume label="Громкость музыки" value={snd.music} onChange={(music) => setSoundSettings({ music })} testid="set-vol-music" disabled={!snd.on} />
        </Row>
        <Row id="night" title="Тихий режим (ночь)" note="Всё тише и мягче, без музыки.">
          <Toggle label="Тихий режим (ночь)" value={snd.night} onChange={(night) => setSoundSettings({ night })} testid="set-night" disabled={!snd.on} />
        </Row>
        <Row id="sound" title="Звук «ваш ход»" note="Колокол, когда очередь дошла до вас. Звенит и при выключенном звуке.">
          <Toggle label="Звук «ваш ход»" value={sound} onChange={setSound} testid="sound" />
        </Row>
      </>
    ),
    rules: (
      <>
        <p className="v3-set-lead">Проба правил: действует только в новой партии на этом устройстве. По умолчанию всё выключено — обычная игра по своду правил.</p>
        <Row id="trialSeaMap" title="Морская карта" note="Корабли ходят по зонам карты: дальность выстрела, течения, туман, форт.">
          <SeaMapPick testid="set-sea-map" value={own.trialSeaMap} onChange={(trialSeaMap) => keep({ trialSeaMap })} />
        </Row>
        <Row id="cells" title="«Клетки»" note="Поле боя из клеток вместо двух колонок." soon="Ждёт окно «Поле и мир».">
          <Toggle label="Клетки" value={false} onChange={() => {}} disabled />
        </Row>
        <Row id="set0912" title="Набор 09.12" note="Бесплатный манёвр после Залпа, «Месть» отвечает выстрелом, Порох одним шагом." soon="Ждёт решения автора.">
          <Toggle label="Набор 09.12" value={false} onChange={() => {}} disabled />
        </Row>
        <Row id="legend3" title="Легенда команды" note="Общая Легенда на двоих: абордаж всей командой или удар из глубины." soon="Ждёт решения автора.">
          <Toggle label="Легенда команды" value={false} onChange={() => {}} disabled />
        </Row>
        <Row id="lastStand" title="«Последний бой»" note="Корабль с Корпусом 0 воюет до конца хода своей команды." soon="Ждёт решения автора.">
          <Toggle label="Последний бой" value={false} onChange={() => {}} disabled />
        </Row>
      </>
    ),
    net: (
      <>
        <Row id="name" title="Ваше имя" note="Так вас увидят другие в комнате игры по сети.">
          <input
            className="v3-input"
            data-testid="set-name"
            value={name}
            maxLength={24}
            placeholder="Например, Аня"
            aria-label="Ваше имя"
            onChange={(e) => {
              setName(e.target.value);
              storeName(e.target.value.trim());
            }}
          />
        </Row>
        <Row id="signals" title="Сигналы союзнику" note="Короткие фразы союзнику за столом: «Бей по этому», «Нужен Порох»." soon="Выбор появится со столом нового вида; сейчас сигналы всегда включены.">
          <Toggle label="Сигналы союзнику" value onChange={() => {}} disabled />
        </Row>
      </>
    ),
    data: (
      <>
        <Row id="reset" title="Сбросить настройки" note="Все переключатели — как при первом запуске. Сохранённая партия и имя останутся.">
          {confirmReset ? (
            <span className="v3-choice">
              <button
                type="button"
                className="v3-danger"
                data-testid="set-reset-yes"
                onClick={() => {
                  const d = resetSettings();
                  setOwn(d);
                  setSpeed(DEFAULT_SETTINGS.speed);
                  setEffects(DEFAULT_SETTINGS.effects);
                  setSound(DEFAULT_SETTINGS.sound);
                  setSoundSettings(DEFAULT_SOUND);
                  setFastEnd(DEFAULT_SETTINGS.fastEnd);
                  onView?.(d.view);
                  setConfirmReset(false);
                }}
              >
                Да, сбросить
              </button>
              <button type="button" onClick={() => setConfirmReset(false)}>
                Нет
              </button>
            </span>
          ) : (
            <span className="v3-choice">
              <button type="button" data-testid="set-reset" onClick={() => setConfirmReset(true)}>
                Сбросить
              </button>
            </span>
          )}
        </Row>
        <Row id="tutorial" title="Пройти обучение заново" note="Первая партия с подсказками у нужного места; морская карта — отдельно.">
          <TutorialLinks className="v3-choice" />
        </Row>
        {fxErrors.length > 0 && (
          <div className="v3-set-row fx-errors" data-testid="fx-errors">
            <div className="v3-set-copy">
              <b>Ошибки анимаций ({fxErrors.length})</b>
              <small>Анимация пропустила эти показы. Пришлите снимок экрана разработчику.</small>
              <ol>
                {fxErrors.map((x, i) => (
                  <li key={i}>
                    <code>
                      {x.at.slice(5, 16).replace('T', ' ')} · {x.clip} · {x.width}px: {x.text}
                    </code>
                  </li>
                ))}
              </ol>
            </div>
            <div className="v3-set-control">
              <span className="v3-choice">
                <button
                  type="button"
                  onClick={() => {
                    clearFxErrors();
                    setFxErrors([]);
                  }}
                >
                  Очистить
                </button>
              </span>
            </div>
          </div>
        )}
        {devTrace && fxTrace.length > 0 && (
          <details className="v3-set-row fx-errors" data-testid="fx-trace">
            <summary className="v3-set-copy">
              <b>Журнал анимаций (для разработчика)</b>
              <small>Если анимация оборвалась или не показалась, сразу откройте и пришлите скриншот.</small>
            </summary>
            <ol>
              {fxTrace.map((x, i) => (
                <li key={i}>
                  <code>{x}</code>
                </li>
              ))}
            </ol>
            <span className="v3-choice">
              <button
                type="button"
                onClick={() => {
                  clearTrace();
                  setFxTrace([]);
                }}
              >
                Очистить
              </button>
            </span>
          </details>
        )}
      </>
    ),
    about: (
      <div className="v3-about">
        <p className="v3-set-lead">«Бортом к борту» — морской бой два на два: Пираты против Ост-Индской компании, Карибы.</p>
        <dl>
          <dt>Версия</dt>
          <dd data-testid="app-version">{appVersion()}</dd>
          <dt>Шрифты</dt>
          <dd>Alegreya, Alegreya SC, Alegreya Sans, Old Standard TT — свободная лицензия SIL OFL.</dd>
          <dt>Звуки</dt>
          <dd>
            Свои: выстрелы, море, ветер и музыка сделаны для игры — чужих записей и строк CC-BY нет.
          </dd>
          <dt>Рисунки</dt>
          <dd>Свои: корабли, значки, карта, фактуры дерева и пергамента нарисованы для игры.</dd>
        </dl>
      </div>
    ),
  };

  const foot =
    props.onDownloadLog || props.onNew ? (
      <div className="v3-set-foot">
        {props.onDownloadLog && (
          <button className="v3-btn" onClick={props.onDownloadLog}>
            <Icon name="book" size={20} /> Скачать журнал
          </button>
        )}
        {props.onDownloadGame && (
          <button className="v3-btn" onClick={props.onDownloadGame}>
            Скачать партию
          </button>
        )}
        {props.canConcede && props.onConcede && (
          <button className="v3-btn v3-danger" data-testid="concede" onClick={props.onConcede}>
            Спустить флаг
          </button>
        )}
        {props.onNew && (
          <button className="v3-btn" onClick={props.onNew}>
            {props.newLabel ?? 'Новая партия'}
          </button>
        )}
      </div>
    ) : undefined;

  return (
    <Sheet
      title={
        <span className="v3-set-title">
          <Icon name="wheel" size={36} />
          Настройки
        </span>
      }
      onClose={onClose}
      testid="settings"
      className="v3-settings"
      foot={foot}
    >
      <div className="v3-set-layout">
        <nav className="v3-set-tabs" aria-label="Разделы настроек">
          {SECTIONS.map((x) => (
            <button key={x.id} type="button" aria-pressed={section === x.id} data-testid={`settings-tab-${x.id}`} onClick={() => setSection(x.id)}>
              <Icon name={x.icon} size={26} />
              <span>{x.title}</span>
            </button>
          ))}
        </nav>
        <section className="v3-set-panel" data-section={section} aria-label={SECTIONS.find((x) => x.id === section)!.title}>
          <h3>{SECTIONS.find((x) => x.id === section)!.title}</h3>
          {panel[section]}
        </section>
      </div>
    </Sheet>
  );
}
