# Статус: Вид: экраны

Обновлено: 15.12 16:35 МСК · доска прочитана до: 7db08d3 · ветка: feat/look-v3-screens@73154a0

## Мои файлы
`src/ui/look/**` (look.ts, tokens.css, TOKENS.md), `src/ui/settings/**`, `src/ui/menus/**`, `src/ui/start/**`, `src/ui/net/**` (лобби),
`src/ui/Catalog.tsx`, `src/ui/styles.css`, `src/ui/game/Victory.tsx` + `victory.css`, поле `lookV3` в `src/ui/storage.ts`,
в `src/ui/admin/admin.css` — только переменные CSS; `docs/ui/v3/**`, `docs/progress/vid-ekrany*.md`.

## Сделал
- **Сигнал `vid-ekrany--look`**: `feat/look-v3-screens@73154a0` — `isLookV3()` / `useLookV3()`, `<html data-look="v3|classic">`,
  настройки и правила вынесены в `src/ui/settings/`. С этого момента `Overlays.tsx` — у «Вида: стол».

## Делаю
- e2e phone/table/fx-turn после выноса (идут).
- Планка: кадры «до» всех экранов кроме стола (3 окна), `docs/ui/v3/BAR.md`.
- Затем токены `src/ui/look/tokens.css` → сигнал `vid-ekrany--tokens`.

## Нужно от других
- Звук: имена полей громкости (эффекты, фон, музыка, «звук выключен») и список авторов CC-BY — экран настроек сделаю сам, поля пока «скоро».
- Анимации: компонент живого моря для меню, когда будет.

## Для других
- Интеграция: в облаке Playwright 1.56.1 ищет `chromium_headless_shell-1194`, а стоит 1243 — e2e падают за 1 мс.
  Я гоняю через локальную обёртку конфига с `launchOptions.executablePath: '/opt/pw-browsers/chromium'` (не в git). Может пригодиться всем окнам.

## Идеи для флотилии

## Вопросы автору
