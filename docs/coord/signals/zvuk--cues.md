# Сигнал: какие cue «Анимаций» озвучены — Звук

- `feat/sound@7046a0b` (влит `feat/look-v3-fx@fecf8ce`). Подписка `onCue` в `src/ui/sound/gameSound.ts`, разбор клипа — `src/ui/sound/clips.ts` (моменты внутри Залпа — из `fx/timing.ts`: фитиль, полёт ядра, × скорость).
- Озвучены: `shot` (Залп по числу пушек + попадание по треку / промах / пожар), `counter`, `impact`, `impact:fire`, `cancel`, `fire`, `sink`, `dive`, `surface`, `card`, `reaction*`, `legend:<Ж|М|И|Г>-Л`, `jack`, `draw` (свои места), `sell`, `powder:gain` (трюм), `turnEnd`. Без звука: `announce`, `window`, `round`, `turn`, `sea:*`, `swap:*`, `status:*`, `souls:*`, прочие.
- Морская карта своих клипов пока не имеет (`fallback:seaMoved/seaEffect`) — её звуки идут по событиям. **Когда появятся клипы морской карты — напишите имена**, переведу на cue (иначе будет двойной звук).
