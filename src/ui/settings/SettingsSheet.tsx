// ⚙ «Настройки»: the settings sheet of the start screen and of the table (moved from game/Overlays.tsx, wave 2).
import { useEffect, useState } from 'react';
import { TutorialLinks } from '../tutorial/TutorialLinks';
import { Icon } from '../menus/Menus';
import { holdMenuMotion } from '../menus/motion';
import type { Side } from '../../engine/types';
import { clearFxErrors, loadFxErrors, loadSettings, storeSettings, type TableView, type Speed } from '../storage';
import { clearTrace, loadTrace } from '../game/fx/trace';
import { Sheet } from '../Sheet';
import { SPEEDS } from '../game/text';
import { useLookV3 } from '../look/look';
import { getSoundSettings, setSoundSettings, subscribeSoundSettings, type SoundSettings } from '../sound';
import { SettingsV3 } from './SettingsV3';
import { COMFORT_FIELDS, useComfort } from './comfort';

/** «Версия: 1a2b3c4 · сборка 17.10, 23:40» — at once visible whether the site or the server is updated. */
function appVersion(): string {
  const built = new Date(__APP_BUILT__).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return __APP_COMMIT__ ? `${__APP_COMMIT__} · сборка ${built}` : `сборка ${built}`;
}

/** A two-way switch of ⚙ «Вид стола» (A5Rig: a pill, the chosen half is dark oak). */
function Switch3<T extends string>({ label, id, value, onChange, options }: { label: string; id: string; value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="row view-row">
      <b>{label}</b>
      <span className="view-switch" role="group" aria-label={label}>
        {options.map(([k, name]) => (
          <button key={k} type="button" aria-pressed={value === k} data-testid={`view-${id}-${k}`} onClick={() => onChange(k)}>
            {name}
          </button>
        ))}
      </span>
    </div>
  );
}

export interface SettingsSheetProps {
  /** null — not shown (a network game: the server moves the bots). */
  speed: Speed | null;
  setSpeed: (s: Speed) => void;
  effects: 'rich' | 'simple';
  setEffects: (v: 'rich' | 'simple') => void;
  /** The short sound «ваш ход». */
  sound: boolean;
  setSound: (v: boolean) => void;
  /** «Быстрый конец хода»: the countdown of «Ход окончен» is 1 s instead of 3 s. */
  fastEnd: boolean;
  setFastEnd: (v: boolean) => void;
  openHands: boolean | null;
  setOpenHands: (v: boolean) => void;
  /** null — the room does not allow hints. */
  hints: boolean | null;
  setHints: (v: boolean) => void;
  canConcede?: Side | null;
  onConcede?: () => void;
  newLabel?: string;
  /** Not given on the start screen (no game yet): the game buttons are not shown. */
  onNew?: () => void;
  onDownloadLog?: () => void;
  onDownloadGame?: (() => void) | null;
  /** The table shows the new «Вид стола» at once (the choice is kept with the settings here). */
  onView?: (v: TableView) => void;
  onClose: () => void;
}

const VOLUMES = [['fx', 'Выстрелы и карты'], ['amb', 'Море и ветер'], ['music', 'Музыка']] as const;

/** ⚙ «Настройки»: the new sheet in the new look (SettingsV3.tsx), the current one otherwise. */
export function SettingsSheet(props: SettingsSheetProps) {
  return useLookV3() ? <SettingsV3 {...props} /> : <SettingsClassic {...props} />;
}

function SettingsClassic({
  speed,
  setSpeed,
  effects,
  setEffects,
  sound,
  setSound,
  fastEnd,
  setFastEnd,
  openHands,
  setOpenHands,
  hints,
  setHints,
  canConcede = null,
  onConcede,
  newLabel = 'Новая партия',
  onNew,
  onDownloadLog,
  onDownloadGame = null,
  onView,
  onClose,
}: SettingsSheetProps) {
  useEffect(()=>holdMenuMotion(),[]);
  const [view, setViewState] = useState(() => loadSettings().view);
  const setView = (v: TableView) => {
    setViewState(v);
    storeSettings({ ...loadSettings(), view: v });
    onView?.(v);
  };
  // The errors of the animation layer on this device: a player sends a screenshot of them (the show skips a broken clip).
  const [fxErrors, setFxErrors] = useState(loadFxErrors);
  const [fxTrace, setFxTrace] = useState(loadTrace);
  const [comfort, setComfort] = useComfort();
  // A finger on the table skips the show only when asked for (a mouse click always does); kept with the settings.
  const [tapSkip, setTapSkipState] = useState(() => loadSettings().tapSkip);
  const setTapSkip = (v: boolean) => {
    setTapSkipState(v);
    storeSettings({ ...loadSettings(), tapSkip: v });
  };
  // the sounds of the game keep their own settings (src/ui/sound/settings.ts)
  const [snd, setSnd] = useState<SoundSettings>(getSoundSettings);
  useEffect(() => subscribeSoundSettings(setSnd), []);
  const foot =
    onDownloadLog || onNew ? (
      <>
        {onDownloadLog && (
          <div className="row buttons">
            <button className="btn polish-download" onClick={onDownloadLog}>
              <Icon name="book" size={18}/> Скачать журнал
            </button>
            {onDownloadGame && (
              <button className="btn" onClick={onDownloadGame}>
                Скачать партию
              </button>
            )}
          </div>
        )}
        {onNew && (
          <div className="row buttons">
            {canConcede && onConcede && (
              <button className="btn danger polish-concede" data-testid="concede" onClick={onConcede}>
                <svg width="22" height="24" viewBox="0 0 22 24" aria-hidden="true"><path d="M5 3V22" stroke="currentColor" strokeWidth="2"/><path d="M6 8Q11 5 15 8T21 8V17Q16 20 12 17T6 17Z" fill="#f4e8cf" stroke="#b39a65"/></svg><span>Спустить флаг<small>пощады!</small></span>
              </button>
            )}
            <button className="btn" onClick={onNew}>
              {newLabel}
            </button>
          </div>
        )}
      </>
    ) : undefined;
  return (
    <Sheet title={<span className="menu-settings-title"><Icon name="wheel" size={38}/>Настройки</span>} onClose={onClose} testid="settings" foot={<>{foot}      <p className="row muted" data-testid="app-version">
        <span title="Этот компас показывает не на север, а туда, куда вам действительно нужно"><Icon name="compass" size={28}/></span>Версия: {appVersion()}
      </p></>}>
      <div className="menu-settings-grid"><section className="menu-settings-left"><h3 className="menu-settings-section"><Icon name="lantern"/>Показ</h3>
      {speed!==null&&<div className="menu-setting-segment"><span>Скорость показа ходов</span><span className="view-switch" role="group" aria-label="Скорость показа ходов">{Object.keys(SPEEDS).map(k=><button key={k} aria-pressed={speed===k} onClick={()=>setSpeed(k as Speed)}>{{slow:'Медленно',normal:'Обычно',fast:'Быстро',instant:'Мгновенно'}[k]}</button>)}</span></div>}
      <div className="menu-setting-segment"><span>Спецэффекты</span><span className="view-switch" role="group" aria-label="Спецэффекты">{(['rich','simple']as const).map(v=><button key={v} aria-pressed={effects===v} onClick={()=>setEffects(v)}>{v==='rich'?'Полные':'Простые'}</button>)}</span></div>
      <SettingToggle label="Касание стола пропускает показ" note="для телефона" value={tapSkip} onChange={setTapSkip} testid="tap-skip"/>
      <h3 className="menu-settings-section"><Icon name="bell"/>Игра</h3>
      <SettingToggle label="Звуки игры" note="Выстрелы, море и музыка. Выключено: сайт молчит" value={snd.on} onChange={(on) => setSoundSettings({ on })} testid="set-sound-on"/>
      {snd.on && VOLUMES.map(([k, name]) => <label key={k} className="menu-setting-toggle menu-setting-volume"><span>{name}</span><input type="range" min={0} max={100} step={5} value={snd[k]} onChange={(e) => setSoundSettings({ [k]: Number(e.target.value) })} data-testid={`set-vol-${k}`}/></label>)}
      {snd.on && <SettingToggle label="Тихий режим (ночь)" note="Всё тише и мягче, без музыки" value={snd.night} onChange={(night) => setSoundSettings({ night })} testid="set-night"/>}
      <SettingToggle label="Звук «ваш ход»" value={sound} onChange={setSound} testid="sound"/>
      <SettingToggle label="Быстрый конец хода" note="Отменить «Ход окончен» можно 1 с, а не 3 с" value={fastEnd} onChange={setFastEnd} testid="fast-end"/>
      {openHands!==null&&<SettingToggle label="Открытые руки" note="Все руки видны, без заставок" value={openHands} onChange={setOpenHands} testid="set-open-hands"/>}
      {hints!==null?<SettingToggle label="Подсказки" note="Урон на целях, «4 → 2» на Реакциях, шаги хода, «Не забыли?»" value={hints} onChange={setHints} testid="set-hints"/>:<p className="muted">Подсказки в этой комнате выключены.</p>}
      <h3 className="menu-settings-section"><Icon name="lantern"/>Помощь в партии</h3>
      {COMFORT_FIELDS.map((f)=><SettingToggle key={f.key} label={f.name} note={f.line} value={comfort[f.key]} onChange={(v)=>setComfort(f.key,v)} testid={`comfort-${f.key}`}/>)}
      <div className="menu-setting-segment" data-testid="tutorial-row"><span>Пройти обучение заново</span><TutorialLinks className="view-switch"/></div>
      </section><section className="view-switches" data-testid="table-view" aria-label="Вид стола">
        <h3 className="menu-settings-section"><Icon name="compass"/>Вид стола</h3>
        <Switch3 label="Залп на планшете" id="guns" value={view.guns} onChange={(guns) => setView({ ...view, guns })} options={[['icons', 'Значки'], ['ports', 'Порты']]} />
        <Switch3 label="Фон" id="hand" value={view.hand} onChange={(hand) => setView({ ...view, hand })} options={[['deck', 'Палуба'], ['table', 'Стол капитана']]} />
        <Switch3 label="Рамка моря" id="frame" value={view.frame} onChange={(frame) => setView({ ...view, frame })} options={[['bulwark', 'Фальшборт'], ['brass', 'Латунь']]} />
        <Switch3 label="Разбор урона" id="damage" value={view.damage} onChange={(damage) => setView({ ...view, damage })} options={[['show', 'Показывать'], ['hide', 'Скрыть']]} />
        <Switch3 label="Розыгрыш карты" id="play" value={view.play} onChange={(play) => setView({ ...view, play })} options={[['sheet', 'Лист снизу'], ['scroll', 'Свиток у журнала']]} />
        <p className="menu-view-note">Лист занимает место руки и Трюма. Свиток занимает место журнала, на телефоне место руки.</p>
        <aside className="menu-view-preview"><svg width="80" height="54" viewBox="0 0 80 54" aria-hidden="true"><rect x="2" y="2" width="76" height="50" rx="7" fill="#254556" stroke="#c9a048" strokeWidth="2"/><rect x="8" y="8" width="64" height="12" rx="2" fill="#e9ddb9"/><rect x="8" y="34" width="27" height="12" rx="2" fill="#c9a048"/><rect x="43" y="34" width="29" height="12" rx="2" fill="#e9ddb9"/></svg><span>Вид стола меняется сразу,<br/>в партии это видно за окном.</span></aside>
      </section></div>
      {fxErrors.length > 0 && (
        <div className="row fx-errors" data-testid="fx-errors">
          <b>Ошибки анимаций ({fxErrors.length})</b>
          <span className="muted">Анимация пропустила эти показы. Пришлите скриншот разработчику.</span>
          <ol>
            {fxErrors.map((x, i) => (
              <li key={i}>
                <code>
                  {x.at.slice(5, 16).replace('T', ' ')} · {x.clip} · {x.width}px: {x.text}
                </code>
              </li>
            ))}
          </ol>
          <button
            className="btn small"
            onClick={() => {
              clearFxErrors();
              setFxErrors([]);
            }}
          >
            Очистить
          </button>
        </div>
      )}
      {new URLSearchParams(location.search).get('perf')==='1' && fxTrace.length > 0 && (
        <details className="row fx-errors" data-testid="fx-trace">
          <summary>Журнал анимаций (для разработчика)</summary>
          <span className="muted">Если анимация оборвалась или не показалась, сразу откройте и пришлите скриншот.</span>
          <ol>
            {fxTrace.map((x, i) => (
              <li key={i}>
                <code>{x}</code>
              </li>
            ))}
          </ol>
          <button
            className="btn small"
            onClick={() => {
              clearTrace();
              setFxTrace([]);
            }}
          >
            Очистить
          </button>
        </details>
      )}

    </Sheet>
  );
}

function SettingToggle({label,note,value,onChange,testid}:{label:string;note?:string;value:boolean;onChange:(v:boolean)=>void;testid?:string}){return <label className="menu-setting-toggle"><span>{label}{note&&<small>{note}</small>}</span><input type="checkbox" checked={value} onChange={e=>onChange(e.target.checked)} data-testid={testid}/></label>;}
