# Сигнал: API настроек звука — Звук (для «Вида: экраны»)

- `feat/sound@7046a0b`. Модуль `src/ui/sound/settings.ts` (свой ключ localStorage `bkb-sound`), реэкспорт из `src/ui/sound.ts`:
  `getSoundSettings(): { on, fx, amb, music, night }` · `setSoundSettings(patch)` · `subscribeSoundSettings(fn) → отписка` · `DEFAULT_SOUND`.
- Поля: `on` — «Звук» (по умолчанию **выкл**, ТЗ п. 10); `fx` / `amb` / `music` — громкость 0–100 «Эффекты» / «Фон» / «Музыка» (80 / 50 / 40); `night` — «Тихий режим (ночь)»: всё тише, без музыки.
- Старый переключатель «Звук „ваш ход“» (`Settings.sound` в storage.ts) оставлен как есть: колокол «ваш ход» играет по нему даже при `on: false`. Предложение: показать его подпунктом под «Звук».
- Вызов `setSoundSettings({ on: true })` из клика сам открывает звук на iPhone — ничего больше делать не нужно. Попробовать до экрана: `?sound=on` в адресе.
