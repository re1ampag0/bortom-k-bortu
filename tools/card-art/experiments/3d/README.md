# Проба: кисти с 3D-манекена (окно «Картинки карт 3», 09.12)

Как художник рисует с деревянного манекена: правильная форма берётся из готовой 3D-кисти (MIT, см. ATTRIBUTION.md),
поза — углами суставов, рендер — в тонах и масках, а рисунок — 2D-формы в цветах сцены.

1. `handrig.py` — поза кисти по углам суставов (оси суставов — из самого GLB, по стандарту WebXR), маленький подбор углов
   («подушечки большого и указательного должны сойтись»).
2. `render_hand.py <job.json>` — Blender (pip `bpy`) + Cycles на CPU: `-tone.png` (свет), `-geo.png` (нормали и глубина),
   `-id.png` (части: ладонь, большой палец, каждый палец), `-pts.json` (точки суставов на картинке). Предметы-«вырезы»
   (мешочек) закрывают кисть там, где они впереди.
3. `stylize.py <job.json>` — 3 тона кожи (свет / полутень / тень, без градиентов), контур снаружи толще в тени
   (0,6–1,0 ед.), внутренние линии там, где встречаются разные пальцы или есть ступень глубины, с сужением на концах;
   `style: engrave` — плюс штриховка (полутень — одна, тень — перекрёстная, шаг 1,9 ед., штрих 0,5 ед.).
   Пишет `frag/<карта>-<кто>-<стиль>.svg` и `-placed.json` (запястье и др. в единицах сцены).
4. `scenes/podkup.cjs` — копия принятой сцены, где кисти заменены фрагментами (`HANDS3D=flat|engrave`).

```
python -m venv venv && venv/bin/pip install bpy opencv-python-headless scikit-image pillow
npm pack @webxr-input-profiles/assets@1.0.20   # -> package/dist/profiles/generic-hand/{left,right}.glb
venv/bin/python -I render_hand.py job.json && venv/bin/python stylize.py style.json
HANDS3D=flat CHROMIUM_PATH=/opt/pw-browsers/chromium node tools/card-art/experiments/smooth/render.mjs tools/card-art/experiments/3d/scenes/podkup.cjs --scale 5
```
Задания (job) для «Подкупа» — в `jobs/`. Пути к GLB в них — к рабочей папке; поменяйте на свою.
