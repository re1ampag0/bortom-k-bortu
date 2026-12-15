# Сигнал: точки привязки на морской карте — Поле и мир 2

- `feat/sea-map-2@d4d59c9d`, файл `src/ui/seamap/anchors.ts` (тест `tests/sea-anchors.test.ts`, 6/6).
- `zoneAnchors(map)` — центр каждой зоны (индекс = `ship.pos`), `null` у острова-клетки; `shipAnchors(map, ships, big)` —
  где стоит каждый корабль (как рисует SeaChart: несколько в зоне — вокруг центра, порядок Ж, М, И, Г);
  `movePath(map, from, to)` — путь хода по воде (центры зон по порядку, оба конца); `toScreen(svg, p)` — в пиксели страницы
  по нарисованной карте `svg.sm-chart`. Единицы — SVG SeaChart (`geometry.ts`), работают и для «Клеток» (`hex-windward`).
- На карте: `[data-ship="<код>"]` — фишка корабля, `[data-zone="<индекс>"]` — гексы зоны. События: `seaMoved` {ship, from, to, reason:
  move|sword|jack|current}, `seaEffect` {key: loot|fort|fortTaken}.
