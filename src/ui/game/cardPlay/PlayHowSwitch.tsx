// «Как играть карту»: three buttons in the window of a card (until the field is in ⚙ of «Вид: экраны»).
import { PLAY_HOW, setPlayHow, usePlayHow } from './setting';

const TIP = {
  drag: 'Тяните карту из руки на светящуюся цель; без цели — на середину стола.',
  tap: 'Коснитесь карты в руке, потом светящейся цели.',
  window: 'Касание карты открывает это окно с кнопкой «Сыграть».',
} as const;

export function PlayHowSwitch() {
  const how = usePlayHow();
  return (
    <div className="cp-how" role="radiogroup" aria-label="Как играть карту" data-testid="play-how">
      <span className="cp-how-title">Как играть карту</span>
      <span className="cp-how-row">
        {PLAY_HOW.map((o) => (
          <button
            key={o.v}
            type="button"
            role="radio"
            aria-checked={how === o.v}
            className={`cp-how-btn${how === o.v ? ' on' : ''}`}
            title={o.label}
            data-testid={`play-how-${o.v}`}
            onClick={() => setPlayHow(o.v)}
          >
            {o.short}
          </button>
        ))}
      </span>
      <span className="cp-how-tip" data-testid="play-how-tip">{TIP[how]}</span>
    </div>
  );
}
