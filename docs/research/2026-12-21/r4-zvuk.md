# r4-zvuk — звук: диагноз, источники записей, план замены

Автор отзыва: звукорежиссёр-исследователь (рой 21.12). Репозиторий не менялся. Все замеры — на файлах из
`origin/feat/sound-looks:public/sfx/` (84 mp3 = общие 53 из `integration/2026-12` + 31 файл видов d1–d3).
Скрипты замеров (разовые, не в git): `SP/plan21/r4tools/analyze.py`, `fs_search.py`, `fs_verify.py`;
сырые выводы: `SP/plan21/r4work/analysis.txt`, `fs1.txt`, `fs2.txt`, `fs3.txt`, `fs-verify.txt`, `oga.txt`.

Отзыв автора 21.12: «Ambient в меню реально крутой, можно допилить. А звуки не нравятся: где-то слишком сильное
шуршание, где-то свист, нереалистичные, глухие. Нужно как в инди-играх (Stardew Valley), морской приятный вайб.
Выстрелы реалистичнее, повреждения тоже». Раньше: «звук можно брать откуда угодно, из всех библиотек».

---

## 0. Как устроен звук сейчас (с доказательствами)

| Что | Где | Факт |
|---|---|---|
| Каталог звуков | `src/ui/sound/catalog.json` (не в `public/sfx`, как в задании) | 38 звуков (cue), у каждого: группа `ui/battle/legend/sea/amb/music`, канал `fx/amb/music`, число вариантов, длина, `shortMs` (обрыв при пропущенной анимации), `load: menu/game` |
| Рецепты синтеза | `scripts/sound-synth/recipes.js` | каждый звук — код: шум (белый/розовый/коричневый) + фильтры + синусы/пилы + свёртка-«реверб» из своего шума; щипковые — Karplus-Strong |
| Сборка | `scripts/sound-build.mjs` | рендер в OfflineAudioContext (Chromium) → громкость группы → лимитер −2 dBFS → mp3 ffmpeg 128k (фон 96k), срез 15 кГц |
| Громкость групп в файлах | `sound-build.mjs:24` `TARGET` | `ui −22, battle −13, legend −15, sea −15` (K-взвешенный RMS самых громких 300 мс), `amb −28 LUFS`, `music −22 LUFS` |
| Каналы и ползунки | `src/ui/sound/engine.ts`, `settings.ts:15` | `DEFAULT_SOUND = { on: false, fx: 80, amb: 50, music: 40 }`; громкость = (ползунок/100)² → fx −3,9 дБ, amb −12 дБ, music −16 дБ |
| Что играет в меню | `engine.ts:49` | `LOOPS = { menu: ['amb-menu', 'music-menu'], table: ['amb-table'] }` — «ambient меню», который хвалит автор, это **два слоя вместе**: море `amb-menu` + петля музыки `music-menu` |
| События → звуки | `src/ui/sound/events.ts` | `volley` → `volley-light/volley/volley-heavy` по числу Пушек; `hit` → `hit-hull`/`hit-sails`/`boarding` по треку; промах → `miss-water`; `fireAdded` → `fire`; `sunk` → `sink`; `drew` → `card-draw` (только свои места); `cardPlayed` → `card-play`; морская карта → `sea-*` |
| Виды d1–d3 | `feat/sound-looks`, PR #135 (open, в `integration/2026-12`) | `?look=dN` подменяет 6 звуков интерфейса и фон меню/стола (`looks.ts`, `catalog.json → looks`). С `?look=d3` в меню вместо моря играет `d3-amb` — **в нём «свист в снастях»** |
| Лицензии | `public/sfx/LICENSES.md` | «Все звуки — собственные… Чужих файлов нет». Правило там же: чужой файл — только CC0 или CC-BY 3.0/4.0 со строкой в таблице |
| Почему всё синтез | `coord/board:docs/coord/inbox/zvuk.md:21` | «Только свои звуки (синтез или свои записи), без чужих файлов». Плюс 15.12 прокси окна закрыл сайты библиотек: `feat/sound-looks:docs/progress/zvuk.md`, таблица «0. Исследование» — opengameart, kenney, freesound, pixabay, zapsplat → `403 (agent proxy)` |

---

## 1. Диагноз: почему синтез звучит «глухо, шуршит, свистит, нереалистично»

### 1.1. Замеры (все 84 файла, `analysis.txt`; доли энергии по полосам, %)

| Файл | < 200 Гц | 1–4 кГц | 4–8 кГц | > 8 кГц | «шумность» (1 = белый шум) | Что слышно |
|---|---|---|---|---|---|---|
| `volley-1` | **83** | 5,7 | 0,1 | 0,01 | 0,06 | глухой «пуф», щелчка выстрела почти нет |
| `volley-heavy-1` | **82** | 6,3 | 0,1 | 0,01 | 0,08 | то же, 4–5 раз |
| `hit-hull-1` | **93** | 4,8 | 0,9 | 0,03 | 0,33 | «бум» синусом 145→60 Гц, треска дерева мало |
| `sink-1` | 54 | 3,8 | 0 | 0 | 0,004 | гудение пилы + шум |
| `hit-sails-1` | 3 | 70 | **21** | **1,0** | **0,62** | шипение |
| `miss-water-1` | 21 | 52 | **21** | 0,6 | **0,65** | шипение вместо всплеска |
| `sea-sail-1` | 3 | 41 | 4,6 | **1,3** | 0,29 | «шшш» |
| `card-draw-1` | 0 | **89** | 8 | 0 | 0,15 | шорох полосой 2–3 кГц, атака 110 мс |
| `amb-menu-1` | 70 | 6 | 0,6 | 0,06 | 0,13 | мягко, тепло (см. 1.4) |
| `music-menu-1` | 99 | 0,6 | 0 | 0 | 0,07 | тёмный гул + тихие щипки |

### 1.2. Главная находка: на ноутбуке громкость «перевёрнута»

`ffmpeg … -af ebur128` по файлам, и то же через срез ниже 250 Гц (так играют динамики ноутбука и телефона):

| Файл | LUFS, полный | LUFS, «ноутбук» (срез < 250 Гц) |
|---|---|---|
| `hit-sails-1` | −16,7 | **−16,7** |
| `miss-water-1` | −19,9 | −20,2 |
| `sea-sail-1` | −18,8 | −19,1 |
| `volley-1` | −21,4 | **−26,8** |
| `volley-heavy-1` | −19,3 | −24,4 |
| `hit-hull-1` | −21,1 | **−28,0** |

На ноутбуке пробитый **парус громче пушечного залпа на 10 дБ, а попадания в корпус — на 11 дБ**. Отсюда оба
слова автора: «глухие» (пушка и корпус — энергия ниже 200 Гц, её динамик не играет) и «слишком сильное
шуршание» (парус, всплеск, ход под парусом — шум 1–8 кГц, к нему ухо чувствительнее всего). Сборка выравнивает
группу «бой» по одному числу (−13), но число не учитывает, где лежит энергия.

### 1.3. Причины по рецептам (`origin/integration/2026-12:scripts/sound-synth/recipes.js`)

1. **Шум вместо записи.** Почти каждый звук — отфильтрованный случайный шум. У настоящего звука есть
   микроструктура: волокна дерева лопаются сериями, вода — пузыри и капли, сталь — богатый неровный спектр,
   толпа — голоса. Несколько строк шума её не дают, поэтому все звуки — одно семейство «шшш».
   Абордаж «шум команды» — 7 полос розового шума с дрожанием (`boarding`, стр. 416–425), а не голоса.
2. **Нет транзиента (щелчка в начале).** Пушка (`cannon`, стр. 168–190): «треск» — 50 мс шума через полосу
   1,2–6,5 кГц с громкостью 0,45, а «бум» — три слоя 1,0 + 1,1 + 0,55 ниже 1,5 кГц. Щелчок тонет. У `hit-hull`
   (стр. 377–391) основа — синус 145→60 Гц. Пик-фактор залпов 10 дБ (сжаты лимитером), у настоящего выстрела
   18–25 дБ.
3. **«Реверб» глушит.** `reverbNode`/`room` (стр. 73–96) — затухающий шум, пропущенный через срез; у боя срез
   2,3–2,5 кГц (`volley*`, стр. 363–376). Хвост звучит «из-под одеяла». Нет ранних отражений и нет
   стерео: эффекты моно, все в одной точке.
4. **Свист = резонансные фильтры и генераторы.**
   - `d3-amb` (`feat/sound-looks`, стр. 916): «тонкий свист в снастях» — белый шум через полосу Q = 25 около
     1,1 кГц. Это чистый свист. Он играет в меню при `?look=d3`.
   - Чайки в `amb-table` (стр. 672–682) и `d3-amb` (стр. 931) — пила 1,5–1,8 кГц через полосу: синтетический
     писк, а не чайка.
   - `sea-flag` (стр. 549–562): «скрип троса» — синус 1150→1420 Гц.
   - `ui-open` (стр. 292–300), `card-draw` (стр. 310–319), `legend-jack` (стр. 472–485): шум через узкую
     полосу, которая едет вверх (500→2100 Гц, 700→3500 Гц) — слышится «фьють».
   - `d1-open` (стр. 659): пила 600–760 Гц через полосу Q = 5 — визг, а не петля.
5. **Шуршание.** `hit-sails` (стр. 392–408), `miss-water`/`splash` (стр. 229–245, 409–415), `sea-sail`,
   `card-draw`, `d2-draw`: шумность 0,3–0,66, доля 4–8 кГц до 22 %. Ничто не смягчает верх (кроме среза 15 кГц
   в mp3).
6. **Однообразие.** Варианты 1–3, разброс высоты ±3 % (`engine.ts`, `PITCH = 0.03`). На 20-й залп слышно,
   что это тот же файл.

### 1.4. Почему ambient меню удачный (рецепт, его надо сохранить)

`amb-menu` = функция `sea()` (стр. 248–266), `music-menu` (стр. 684–735):

- **Море «дышит».** Ровная подложка (розовый шум, срез 650 Гц) + волны: у каждой волны срез фильтра едет
  350 → 1400–2000 → 380 Гц, громкость растёт 1,4–3 с и спадает 2,2–4,4 с. Волны идут неровно (через 2,4–6,8 с),
  каждая со своим положением слева–справа (±0,4), шум в каналах разный — широкое стерео.
- **Тёмный и тёплый спектр.** Центр тяжести 272 Гц, выше 4 кГц — 0,6 % энергии, шипение 3 кГц едва
  (0,018). Нет ни одного резкого события.
- **Музыка — своя, медленная.** 3/4, 90 ударов, ре минор `Dm Dm Bb F Gm Dm A A`, щипковая струна
  (Karplus-Strong) арпеджио через срез 4,2 кГц, под ней гул (треугольник + синус, срез 500 Гц) и тихий пэд
  (пила, срез 900 Гц), реверб 2,2 с. Аккорды сменяются плавной перекрёсткой. Петля 32 с без шва.
- **Тихо.** Файлы −28,4 LUFS (море) и −22,4 LUFS (музыка), разброс громкости (LRA) 4,8 и 2,5 LU, пики −11,5 и
  −14,2 dBFS. В игре ещё ×0,25 и ×0,16 от ползунков.

Это и есть «уютный» рецепт: медленное движение (0,1–0,4 Гц), тёмный спектр, широкое стерео, без
транзиентов, низкий уровень. Синтез тут работает, потому что море и само по себе — шум. Плохо выходит там,
где нужен **конкретный предмет** (пушка, дерево, вода, сталь, бумага, птица).

---

## 2. Источники записанных звуков: лицензии

Проверено 21.12 из облака (`curl -sI`, WebFetch). Вывод: брать **только CC0** (Freesound с фильтром CC0,
OpenGameArt CC0, Kenney через OpenGameArt, VSCO-2-CE с GitHub). CC-BY 4.0 — можно, но тогда строка в CREDITS
и в «Об игре»; проще не брать.

| Источник | Лицензия (дословно / ссылка) | Атрибуция | Можно в публичный git | Скачать без входа | Доступ из облака 21.12 | Решение |
|---|---|---|---|---|---|---|
| **Kenney** (kenney.nl) | «Creative Commons CC0» — https://kenney.nl/assets/casino-audio | не нужна (по желанию «Kenney.nl») | да (CC0) | да | kenney.nl → `HTTP/2 403 server: nginx` (сайт режет curl, не прокси); **те же паки лежат на OpenGameArt под автором Kenney, CC0** → 200 | **брать через OpenGameArt** |
| **OpenGameArt** | у каждого файла своя; берём фильтр «CC0» (`field_art_licenses_tid[]=4`) | для CC0 не нужна | да (CC0) | да, ссылки `opengameart.org/sites/default/files/…` | `curl -sI https://opengameart.org/` → 200 | **брать (только CC0)** |
| **Freesound** | у каждого звука своя; страница звука → `creativecommons.org/publicdomain/zero/1.0/` у всех кандидатов ниже (`fs-verify.txt`) | для CC0 не нужна | да (CC0) | **оригинал — нет**: `…/sounds/187767/download/` → 403; превью HQ mp3 `cdn.freesound.org/previews/…-hq.mp3` → 200 | поиск и страницы → 200 | **брать (CC0)**; оригиналы WAV качает автор со своего входа, либо окно берёт HQ-превью (для прослушивания хватит) |
| **VSCO-2-CE** (сэмплы инструментов, GitHub `sgossner/VSCO-2-CE`) | файл `LICENSE`: «CC0 1.0 Universal» | не нужна | да | да | `git ls-remote https://github.com/sgossner/VSCO-2-CE` → ответ; `raw.githubusercontent.com` → 200 | **брать для музыки меню** (арфа, маримба, флейта, деревянные коробочки) |
| Sonniss GDC Bundle | https://sonniss.com/gdc-bundle-license/ : Rights (c) «This right does not extend to supplying the sound effects themselves, whether as files…»; Restrictions (c) «Licensee may not distribute, publish, sub-license or otherwise supply the sound effects as sound effects to any other person» (и для изменённых) | не нужна | **нет**: публичный репозиторий с mp3 в `public/sfx` = раздаём сами файлы | да | 301 (доступен) | **не брать** |
| BBC Sound Effects | RemArc: сайт — «use them in your own personal/educational projects, or licence them for use»; BBC (по cdm.link): «free use … not make you any money»; производные — только некоммерческие и с указанием | нужна | **нет** (публикация файлов всем) | да | WebFetch → «site blocked», curl → 200 (только оболочка) | **не брать** |
| ZapSplat | https://www.zapsplat.com/license-agreement : §5.2 «Redistribute our sounds in any form (e.g., sound libraries, file sharing…» — запрещено; бесплатным: «You must provide clear credit to “ZapSplat”…»; §8.1 «You may only download sounds through your own ZapSplat account» | нужна (бесплатный аккаунт) | **нет** | **нет** (вход) | curl → 403 | **не брать** |
| Pixabay | лицензия: «Attribution … is not required»; запрещено: «Sale or distribution of Content … music files … without adding any additional elements» (копия на scancode-licensedb; живую страницу прочитать не удалось — `pixabay.com/service/license-summary/` не открылась) | не нужна | **рискованно**: файл «как есть» в публичном репо = раздача без доработки | не проверено | curl → 403 (Cloudflare) | **не брать** |
| Mixkit | текст лицензии звуков не открылся (Cloudflare); `mixkit.co/llm-info/`: «No attribution required», нельзя «Sell physical or digital copies of items without first altering them» | не нужна | **рискованно** (то же) | не проверено | 200, но страницы лицензии за проверкой | **не брать** |
| Зеркала CC0 на GitHub | не искал по пакам: OpenGameArt доступен напрямую, зеркала не нужны | — | — | — | GitHub чужих репо: API → «not enabled for this session», `git ls-remote`/raw → работает | не нужно |

**Важно про доступ окна.** 15.12 окну «Звук» прокси закрыл OpenGameArt, Kenney, Freesound (журнал
`feat/sound-looks:docs/progress/zvuk.md`). Сегодня из этой сессии OpenGameArt и Freesound открываются (200).
Окно в начале должно проверить `curl -sI https://opengameart.org/` и `https://cdn.freesound.org/`; если 403 от
прокси — автор добавляет эти адреса в разрешённые в настройках сети окружения или сам скачивает ≤ 25 файлов по
списку ниже в одну папку.

---

## 3. Кандидаты под наши события (все CC0, лицензия проверена на странице)

Ссылки Freesound: `https://freesound.org/people/<автор>/sounds/<id>/`. Проверка лицензий — `fs-verify.txt`
(все строки `publicdomain/zero 1.0`), OpenGameArt — `oga.txt` (`license=CC0`).

| Наш звук (cue) | Кандидат 1 | Кандидат 2 | Кандидат 3 / заметка |
|---|---|---|---|
| Залп `volley-light`, `volley`, `volley-heavy` | OGA Thimras «Battle at sea» — `cannon_fire_1.ogg` (морской бой парусников) https://opengameart.org/content/battle-at-sea | Freesound qubodup «Cannon Shot» 187767 (12,3 с, несколько выстрелов — нарезать варианты) | Freesound alienistcog «reenactment2» 125932 (346 с, реконструкция: настоящие дымные пушки и мушкеты — источник для бортового залпа). Ещё: Kneeling «cannon.mp3» 448002, Kastenfrosch «Cannonball» 162455 |
| Форт издалека `sea-fort` | Freesound Henrythetrain «Distant Boom» 142598 | NenadSimic «Muffled Distant Explosion» 149966 | или любой выстрел из reenactment2 с дальним эхом |
| Попадание в Корпус `hit-hull` | OGA Thimras `cannon_hit_1.ogg` / `cannon_hit_ship_short.ogg` («ядро в деревянный корабль, щепки») | Freesound utsuru «Wood Crack 5» 183450 / «Wood Crack 1» 183453 | harrisonlace «Plywood Board Splinters x 7» 873248; OGA rubberduck «100 CC0 metal and wood SFX» |
| Промах, всплеск `miss-water` | OGA Thimras `cannon_miss_1.ogg` (https://opengameart.org/content/ocean-splash) | Freesound qubodup «Big Water Splash» 442773 | roboroo «Large Splash» 436792 |
| Парус пробит `hit-sails` | Freesound reg7783 «cloth_ripping» 133440 | fotoshop «Fabric Rip» 93346 | + хлопок zembacraftworks «Canvas Dropcloth Snap 1» 428337 |
| Пожар `fire`, `burning` | Freesound TheWoodlandNomad «Fire Crackle and Flames 002» 363092 | kingsrow «Fire Crackling 01» 181563 | старт: elonen «fuse_burning» 45650 (фитиль) |
| Гибель корабля `sink` | OGA Thimras `ship_destroyed_1.ogg` / `_short.ogg` (https://opengameart.org/content/ship-sinking) | Freesound craigsmith «Titanic Sinks» 438293 | + kijjaz «bubbles-03» 16738, craigsmith «Movie Boat Creak Scene» 438354 |
| Абордаж `boarding` (сталь + крики без слов) | Freesound spycrah «Sword clash 1» 471095; loudernoises «Sword Clash» 334169 | OGA StarNinjas «20 Sword SFX» https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes | крики: ShangusBurger «Crowd Yells Charge» 764158, florianreichelt «charging into battle» 563011, FillMat «Crowd … Voices Only» 384401 — **проверить на слух, что нет слов**, брать короткие куски |
| Скрип корабля (фон стола, `stand-tow`) | Freesound PimFeijen «LargeWoodenShip» 195193 (600 с, оценка 4,9) | Walter_Odington «ship_creak» 31574 | 6polnic «hamp rope creaks» 231438; Rmutt «Mooring Rope» 145721 |
| Ветер в парусах `sea-sail`, флаг `sea-flag` | Freesound leonelmail «Cloth Flapping … Gently» 330639 | GeorgeHopkins «flag» 448975; IENBA «Fabric Flapping» 701647 | блок/фал: mikewest «Large rope pulley operated» 394222 |
| Вёсла `sea-oars` | Freesound Fenodyrie «rowing boat rear wave» 588308 | craigsmith «Oars Rowing» 438846 | — |
| Волны (фон) | Freesound Alex_hears_things «Gentle small waves lapping» 352356 | SamsterBirdies «Calm ocean waves» 578524; esh9419 «Gentle Ocean Waves Mix» 417797 | OGA yorgen «CC0 Nature, Rain & Water Ambiences» |
| Чайки | Freesound squashy555 «Seagull on beach» 353416 | Soojay «Seagulls clean wildtrack» 462462 | steaq «Seagull single call» 263786 |
| Карта: взять `card-draw`, сыграть `card-play` (мягко) | OGA Kenney «54 Casino sound effects» (23 звука карт) https://opengameart.org/content/54-casino-sound-effects-cards-dice-chips | Freesound snuq «Playing cards on a wooden table» 564128 | Splashdust «flipCard» 84322 |
| Листы `ui-open`/`ui-close` (бумага) | Freesound LilMati «Page Turn 01» 397548 | OGA StarNinjas «10 Book Page Flips» https://opengameart.org/content/10-book-page-flips | davidbain «Page Turn» 136778 |
| Кнопки `ui-tap` (дерево/латунь) | OGA Kenney «51 UI sound effects (organic)» https://opengameart.org/content/51-ui-sound-effects-buttons-switches-and-clicks | Freesound GameAudio «Basic Click Wooden» 220200; hollandm «Woodblock-soft» 692828 | VSCO-2-CE `VSCO 1 Percussion/varWood` (деревянные коробочки, можно настроить в ре минор); латунь — OGA Kenney «50 RPG sound effects» (metal latch/click) |
| Монеты `coins`, добыча `sea-loot` | Freesound altfuture «Coins» 174629 | husky70 «Counting Me Shillings» 161315 | OGA Amarikah «Sack of Gold» |
| Порох в трюм `powder-hold` | Freesound kevinkace «Barrel Break 4» 66772 (бочка, взять мягкую часть) | Wagna «sandfall5» 326304 (сыплется) | — |
| Колокол `turn-yours`, `sea-fog` | Freesound Sojan «Ship Bell Two Chimes» 353232 | Sojan «Ship Bell Single Ring» 353233 | — |
| Музыка/ambient меню | **оставить свою** (`music-menu`, автору нравится); заменить только «инструмент»: VSCO-2-CE арфа/маримба/флейта вместо Karplus-Strong | для сравнения на странице: OGA Thimras «A sailor's chant» (CC0, клавесин, флейты, голос) https://opengameart.org/content/a-sailors-chant; NBJDLukasAbsolute «Merchants and Sea Salt» (CC0) | RandomMind «Medieval: Market Day» (CC0), Bobjt «Crowded Pub» (CC0) |

Легенды (`legend-*`), сигналы союзнику (`signal-*`) — это музыкальные мотивы, их оставить своими; можно
только заменить синтез-инструменты на сэмплы VSCO-2-CE (те же ноты).

---

## 4. Стиль «инди-уютный морской»: что делает звук приятным, правила микса

Ниже — практика звукорежиссуры инди-игр, а не замер Stardew Valley (его файлы не разбирал).

**Что делает звук «уютным»:**
1. Настоящий предмет, записанный близко (бумага, дерево, вода), короткий: 0,1–0,6 с у интерфейса и карт.
2. Ясный, но мягкий удар: атака 2–5 мс (не 100 мс шума и не голый щелчок 0 мс), короткий хвост.
3. Середина спектра: энергия 300 Гц – 4 кГц. У интерфейса срезать низ ниже 100–150 Гц, у шумов
   (бумага, вода, ветер, ткань) приглушить верх полкой −4…−6 дБ выше 6 кГц и срезать выше 10–12 кГц.
4. Никаких свистов: запрет на узкие полосы (Q > 4) по шуму и на «едущие» полосы; чайки, ветер, скрип — только
   записи.
5. Одно общее «помещение»: короткий реверб 0,3–0,6 с, 5–12 % у интерфейса; у боя — открытое море: эхо
   150–400 мс и хвост 1,5–2,5 с, но хвост светлее (срез 5–6 кГц, не 2,5).
6. Лёгкая «мультяшность» для мелочей: карты и монеты на 1–2 полутона выше, под кнопкой — тихая
   деревянная нота в тональности музыки (ре минор).
7. Разнообразие: 3–5 вариантов частых звуков, разброс высоты ±4 %, громкости ±1,5 дБ.
8. Бой — плотный, но не больно: у пушки обязательно есть «щелчок» 1–4 кГц + «тело» 80–250 Гц + эхо; не
   сжимать лимитером (пик-фактор ≥ 16 дБ у ударов).

**Правила микса (стартовые цифры, подстраиваются на странице прослушивания):**

| Что | Сейчас | Предлагаю | Как мерить |
|---|---|---|---|
| Общий уровень партии | не мерили | около −18 LUFS за минуту боя (между ориентирами IESD: консоль −24, мобильные −16 LUFS ±2) | запись минуты партии с ботами, `ebur128` |
| Истинный пик | файлы ≤ −1 dBFS (sample peak) | ≤ −1 dBTP (true peak) после декодирования mp3 | `ebur128=peak=true` |
| Короткие звуки (< 1 с) | K-взвешенный RMS 300 мс | так же (`loudRms` из `sound-build.mjs`), **не `loudnorm`**: интегральная громкость коротких файлов не меряется — `card-draw-1`, `ui-tap-1` дают «I: −70 LUFS» | оставить свой `loudRms` |
| Интерфейс | −22 | −24…−22 | `loudRms` |
| Карты, монеты, бумага | в группе ui −22 | −22 | `loudRms` |
| Бой (удары, всплеск) | −13 | −15…−13, **и проверка «ноутбук»** | `loudRms` + то же после среза < 250 Гц |
| Залп тяжёлый | −13 | −13…−12 | то же |
| Легенды | −15 | −16 | то же |
| Фон (море) | −28 LUFS файл, ×0,25 ползунок | файл −26 LUFS, ползунок по умолчанию оставить | `ebur128` |
| Музыка меню | −22 LUFS файл, ×0,16 | −23 LUFS файл | `ebur128` |
| Новые проверки | — | 1) «ноутбук»: после среза < 250 Гц `volley` ≥ `hit-sails`, `hit-hull` ≥ `card-draw` + 6 дБ; 2) у «шумных» звуков доля энергии > 8 кГц ≤ 1 %; 3) нет узких пиков-свистов в спектре (пик выше соседей на 15 дБ дольше 150 мс) | дописать в `scripts/sound-measure.mjs` |

---

## 5. План: как окно заменит и смешает звуки

**Основа:** `integration/2026-12` (в нём движок, каталог, сборка). PR #135 (звуки видов d1–d3) — направления
вида не приняты (d1 отвергнут 17.12), поэтому его в работу не брать; из него полезно только сравнение «общий —
свой» на странице прослушивания.

**Решение автора, которое надо записать в план:** «чужие записи можно, только CC0» — это снимает правило
`coord/board:docs/coord/inbox/zvuk.md:21` («только свои звуки, без чужих файлов»).

**Конвейер (окно «Звук 2», ~8–12 ч работы окна):**

1. **Список источников** `scripts/sound-src/sources.json` (в git): для каждого файла — ссылка, автор, лицензия
   (`CC0 1.0`), sha256 оригинала, откуда резать (`trim: [начало, конец]`), какой cue.
2. **Скачать** оригиналы в `report/zvuk/src/` (не в git, папка уже в `.gitignore` как `report/`). Freesound:
   оригиналы скачивает автор со своего входа (список ≤ 25 ссылок) или окно берёт HQ-превью для первого
   прослушивания. Ничего не запускать из скачанного.
3. **Обработка** — новый `scripts/sound-import.mjs` (node + системный ffmpeg), переиспользует из
   `sound-build.mjs` `finishShot`, `loudRms`, `limit`, `closeLoop`, `calmStart`:
   - обрезка по `trim`, вход 2–5 мс, выход 30–150 мс (косинус), моно для эффектов;
   - срез низа 40–80 Гц (интерфейс — 120 Гц), у шумных — полка −4…−6 дБ выше 6 кГц и срез 10–12 кГц;
   - **смесь «запись + свой синтез»** там, где нужно «своё»: например залп = запись выстрела + свой
     низкий «бум» из `cannon()` тише на 6–8 дБ (так звук остаётся нашим и не глухим);
   - общий короткий реверб (свой IR из `reverbNode`, но со срезом 5–6 кГц) для боя;
   - громкость — `loudRms` по группе (не `loudnorm`), лимитер только последние 1–2 дБ, true peak ≤ −1 dBTP;
   - mp3: эффекты 128k моно, фон и музыка 128k стерео (движок и iPhone уже проверены на mp3 — формат не менять).
4. **Каталог** `src/ui/sound/catalog.json`: новые поля `origin: "synth" | "rec" | "mix"` и `credits: [id…]`;
   файлы по-прежнему `public/sfx/<id>-<n>.mp3`, так что движок (`engine.ts`) и `events.ts` не меняются.
5. **Лицензии**: `public/sfx/LICENSES.md` — строка на каждый файл (файл, ссылка, автор, CC0 1.0, что изменено);
   `CREDITS.md` (его предлагает x3-licenzii) — «Спасибо авторам CC0: …»; тест: у каждого mp3 в `public/sfx`
   есть строка в LICENSES.
6. **Ambient меню — сохранить и допилить** (А не трогать, пока автор не выберет):
   - **А** — как сейчас (`amb-menu-1` + `music-menu-1`).
   - **Б «живое море»** — то же + записанные тихие волны (Alex_hears_things 352356) на −8 дБ под синтезом,
     срез 3 кГц; «дыхание» волн синтеза остаётся.
   - **В** — Б + редкие настоящие события, которые движок ставит сам в случайный момент, а не зашиты в петлю:
     далёкая чайка раз в 25–50 с, скрип троса раз в 15–30 с, далёкий колокол раз в 2–3 мин; каждое −20 дБ,
     случайно слева–справа, срез 4–5 кГц. Нужна маленькая доработка движка: список `ambEvents` у сцены.
   - **Музыка**: те же аккорды и ноты (своё сочинение), щипок Karplus-Strong → сэмплы VSCO-2-CE (арфа или
     маримба), раз в 4 такта — долгая тихая нота флейты; петля 64 с (вторая половина — вариант арпеджио),
     чтобы не надоедало. Гармонию не менять без автора.
   - Убрать из фонов: свист `d3-amb`, «чаек» из генераторов, шипение выше 6 кГц.
7. **Страница прослушивания «было / стало»** — расширить `public/sfx/listen.html` (`npm run sound:listen`):
   у каждого звука кнопки «А — сейчас (синтез)», «Б», «В» (запись или смесь, 2–3 кандидата), «беру А/Б/В»,
   «скопировать выбор» (уже есть «скопировать отзыв»); кнопка «сцена боя» (залп → попадание → всплеск поверх
   фона при громкостях по умолчанию) и переключатель «как на ноутбуке» (срез < 250 Гц фильтром WebAudio).
   До выбора автора на сайте ничего не меняется.

**Готово, когда (проверяемо):**
1. Страница прослушивания открывается на телефоне и ПК, у каждого из 38 звуков есть А и хотя бы Б, у меню —
   А/Б/В; «скопировать выбор» даёт текст вида `volley: Б; hit-hull: В; …` — **автор выбирает**.
2. Только после выбора: выбранные файлы в `public/sfx`, `catalog.json` с `origin`, строки в `LICENSES.md` для
   каждого чужого файла, `sources.json` с sha256.
3. `npm run sound:measure`: 0 не прошли, включая новые проверки «ноутбук», «> 8 кГц ≤ 1 %», «нет свиста»;
   весь звук ≤ 4 МБ (сейчас в `integration/2026-12` 53 mp3 = 2313 КБ, `git ls-tree -r -l`).
4. `npx vitest run tests/sound.test.ts` и `e2e/sound.spec.ts` зелёные; `npm run typecheck` — 0 ошибок.
5. Отчёт: 3–6 картинок спектра «было/стало» в `report/zvuk/`, таблица «звук → выбор автора → файл → лицензия».

---

## 6. Правки плана (`SP/plan21/PLAN-rev5.md`)

| Раздел | Что поменять | Почему / доказательство |
|---|---|---|
| «Что сделано к 21.12» → строка «Звук» | «55 своих звуков…; отзыва автора ещё нет» → «38 своих звуков (53 файла), с видами d1–d3 — 84 файла; отзыв 21.12: фон меню нравится, остальное — глухо, шуршит, свистит» | `catalog.json` (38 cue), `ls public/sfx/*.mp3` (53 / 84); отзыв автора 21.12 |
| «Главное: что решить автору» | Решение: «Звук из библиотек: только CC0 (Freesound CC0, OpenGameArt CC0, Kenney, VSCO-2-CE); Sonniss, BBC, ZapSplat, Pixabay, Mixkit — нет» (рекомендация первой) | раздел 2 этого файла; правило `inbox/zvuk.md:21` надо снять явно |
| «Главное» | Решение «звук при первом запуске — тихо включён» (по записи координатора автор ответил так): `DEFAULT_SOUND.on: true`, громкости ниже (например fx 60, amb 45, music 35) | `settings.ts:15` сейчас `on: false`; браузер всё равно ждёт первого касания (`unlock` в движке) |
| «Техника» / «План работ» | Новая задача «Звук 2: записи вместо синтеза» — конвейер и «готово, когда» из раздела 5; ~8–12 ч окна; параллельно со всем; база `integration/2026-12`, PR #135 не брать | раздел 5 |
| «План работ» | Первый шаг окна — 15 минут: проверить доступ (`curl -sI opengameart.org`, `cdn.freesound.org`) и прислать автору список ≤ 25 ссылок Freesound для скачивания оригиналов | 15.12 прокси закрыл эти сайты (`zvuk.md`, «0. Исследование») |
| «Риски» | 1) прокси закроет библиотеки → автор скачивает сам; 2) ошибка лицензии в публичном репо → тест «у каждого mp3 есть строка LICENSES»; 3) крики абордажа со словами → проверка на слух; 4) замена музыки меню испортит то, что нравится → вариант А остаётся по умолчанию до выбора | разделы 2, 3, 5 |
| «Документация» | `public/sfx/LICENSES.md` и CREDITS — переписать фразу «чужих файлов нет» в момент первого чужого файла | `LICENSES.md` сейчас |

---

## Источники (веб)

- Kenney, Casino Audio — https://kenney.nl/assets/casino-audio
- OpenGameArt: https://opengameart.org/content/battle-at-sea , /content/ocean-splash , /content/ship-sinking ,
  /content/54-casino-sound-effects-cards-dice-chips , /content/51-ui-sound-effects-buttons-switches-and-clicks ,
  /content/50-rpg-sound-effects , /content/20-sword-sound-effects-attacks-and-clashes , /content/10-book-page-flips ,
  /content/a-sailors-chant , /content/merchants-and-sea-salt
- Freesound (CC0): ссылки в таблице раздела 3, лицензии — `fs-verify.txt`
- VSCO-2-CE — https://github.com/sgossner/VSCO-2-CE (LICENSE: CC0 1.0 Universal)
- Sonniss — https://sonniss.com/gameaudiogdc , https://sonniss.com/gdc-bundle-license/
- ZapSplat — https://www.zapsplat.com/license-agreement
- Pixabay — https://scancode-licensedb.aboutcode.org/pixabay-content.html (копия; живая страница не открылась)
- Mixkit — https://mixkit.co/llm-info/ , https://mixkit.co/terms/
- BBC — https://sound-effects.bbcrewind.co.uk/licensing , https://cdm.link/bbc-gives-away-16k-wav-sound-effects-disallows-using/
- Уровни громкости игр — IESD Mix Ref Levels v03.02: https://www.audiogang.org/wp-content/uploads/2015/04/IESD-Mix-Ref-Levels-v03.02.pdf
