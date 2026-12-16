# Сигнал: стенд kit — Свод рисунка (16.12 23:40)

- `look/d2-chart@e0b9d8d6`: kit взят из PR #100 (`tools/card-art/scenes/kit`), стенд `scripts/art-kit-stand.cjs`, рендер `node scripts/art-kit-sheet.mjs scripts/art-kit-stand.cjs --out report/svod/kit --width 1600` (нужен `/opt/pw-browsers/chromium`).
- Кадры: `shots/svod/16.12-kit-stand.webp` (4 корабля × ночь d1 / день d2 / закат d3 + силуэт), `16.12-kit-vs-v3.webp`, `16.12-kit-sil64.webp`.
- Слепой тест силуэтов 64 px: **kit 2 из 4, ships-v3 1 из 4**; различие по типу kit 4, v3 1. **На стол лучше kit**, но силуэтный тест 64 px не пройден ни одним набором («Жемчужина» и «Голландец» у kit путаются).
- Для d1/d3: `K.ship(u, L, { kind, x, y, scale, wake, reflect, lights, roll, heel, sails, detail: 'near'|'mid'|'far' })`, свет `K.LIGHTS.pearl` (ночь) / `revenge` (закат). API — `tools/card-art/scenes/kit/README.md`.
