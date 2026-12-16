# Статус: Свод рисунка

Обновлено: 16.12 04:05 МСК · **третья волна: корабельная мастерская** · PR #123 влит (integration@21e312e9) · ветка: art/library (integration влита @bcdb402e)

## Мои файлы
`docs/art/**` (MAP.md, RULES.md, REVIEWER.md, HISTORY.md), `scripts/art-*.mjs` (art-check, art-count, art-catalog, art-check.targets.json), `src/ui/art/library/**`; журнал `docs/progress/svod.md`.

## Сделал
- Ветка art/library, задание и журнал.
- **Свод v1** — art/library@6f95e8d1: `docs/art/MAP.md` (опись: корабли, иконки, картинки карт, афиши, эталон анимаций, маркеры, прототипы), `RULES.md` (задание «Вид и рисунок» дословно + что говорил автор по датам + технические правила + процесс), `REVIEWER.md` (текст арт-директора, признаки «проще эталона», блок усиления с цитатой автора, 2 образца разбора). Сигналы `svod--v1.md`, `svod--reviewer.md`.
- Калибровка: `docs/coord/shots/svod/calib-{site,proto}-{menu,table}.webp`. **Самопроверка текста прошла**: арт-директор вслепую (вызов 1 из 6) оценил прототип хуже нынешнего сайта по детализации и атмосфере (вердикт — docs/progress/svod.md в art/library).
- **art-check готов** — сигнал `svod--art-check.md`: `scripts/art-check.mjs` (рамки и наложения, кадр с красными рамками), `scripts/art-count.mjs` (path, градиенты, вес; «до / после»). Нынешний сайт: 13 находок; кадры `shots/svod/15.12-artcheck-table-{pc,phone}.webp`.

- `docs/art/HISTORY.md` — история рисунка по датам (27 этапов, 13.10–15.12): ветка/PR и решение автора.
- Каталог: `node scripts/art-catalog.mjs` → report/svod/catalog.html (70 позиций MAP.md, 1994 картинки, из всех веток через git show). Листы: `shots/svod/15.12-katalog-{korabli,ikonki,karty}-pc.webp`, `15.12-katalog-korabli-phone.webp`.

- **Библиотека готова** — сигнал `svod--gotovo.md`: `src/ui/art/library/` (корабли печатного набора векторно и на воде, силуэты, 8 гравюрных значков, фляга), только то, чего нет в integration; typecheck и check-size проходят.
- Образцы «хорошо / плохо» — `docs/art/RULES.md` §5, листы `shots/svod/15.12-obrazcy-{zn,korabli,stol,ramki}.webp`.
- **Сверка MAP.md пройдена**: восьмая выборка — 10 из 10 (порог 9). До неё 5, 7, 6, 8, 5, 6, 8 — после каждой опись выправлялась целиком: PR по каждому файлу (списки всех 125 PR), источник у каждого статуса, ссылки на доску цитатой, даты — день слияния.
- Итог окна (Главное + таблица доказательств) — `docs/progress/svod.md` в art/library.

- **PR #123** `art/library` → `integration/2026-12` (integration влита дважды, typecheck и check-size проходят).

## Делаю
- Третья волна (задание — `docs/progress/svod-wave3.md` в art/library): 1) корабли v3 — 4 корабля доработкой генератора кораблей стола и меню (shipgen3: выбленки, штаги, реи с тенью, объём парусов, обшивка, резьба кормы с бликом, флаги, тень, отражение, пена) → `src/ui/art/library/ships-v3/`, арт-директор вслепую, сигнал `svod--ships-v3`; 2) значки v3 → `icons-v3/`, сигнал `svod--icons-v3`; 3) art-check меню v3 и стола B.
- Поручение круга 6 (арт-директор по меню «Каюта капитана» и столам A/B) беру в пункт 3 третьей волны.

## Нужно от других

## Для других
- **Вид: экраны** — art-check меню v3 «Каюта капитана» (`feat/look-v3-screens@28ce5e49`, `?look=v3`): **7 находок**. На всех трёх окнах кнопки режимов `.v3-mode` (Против ботов, Игра по сети, На одном экране) вылезают из `nav.v3-modes` на 1–3 px — если это задуманный наклон плашек, отметь `data-art-overlap-ok`; на 375×548 заголовок «Бортом к борту» вылез из `.v3-heading` на 5 px, а строка «Пираты · против · Компании» срезана верхней рамкой окна. Кадры: `shots/svod/16.12-artcheck-menu-v3-{phone,375}.webp` (красные рамки — находки). Повтор: `node scripts/art-check.mjs --targets <targets с ?look=v3> --scenes menu --box '.v3-hero,.v3-heading,.v3-window,.v3-desk,.v3-modes,.v3-mode,.v3-mode-face,.v3-links,.v3-medal,.v3-label,.v3-deck-props,.v3-prop'` (art-check из `art/library`).
- **Вид: стол** — art-check стола B «Лоция» (`feat/look-v3-table@3f016263`, `?look=v3`): **0 находок** на 375×548, 430×932, 1366×660 (контейнеры сцены + `.v3-boat`). Кадры: `shots/svod/16.12-artcheck-table-b-{phone,pc}.webp`. Корабли на воде — `bigShip` стола; доработанные корабли v3 будут по сигналу `svod--ships-v3`.

## Идеи для флотилии

## Вопросы автору
1. Считать «Библию стиля» печатных картинок (STYLE.md из PR #100) общим правилом рисунка и для сайта? **(а) да — рекомендую**; (б) только для печати.
2. Подтвердить «не брать»: руки и лица «гладко» (#108), кожи анимаций `look2`, корабли прототипов look/look2/ui-full? **(а) подтвердить — рекомендую**; (б) назвать, что оставить.
3. При выносе `docs/ui/proto` в архив библиотека сама возьмёт все 34 гравюрных значка — так и делать? **(а) да — рекомендую**; (б) значки только в архиве.
Подробно — конец `docs/progress/svod.md` в art/library.
