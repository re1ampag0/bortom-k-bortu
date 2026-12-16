# Как это сделано в хороших играх — что берём (окно «Интерфейс 2»)

Поиск 09.12.2026 (WebSearch). Официальных разборов интерфейса у студий почти нет: опора — справка Riot, вики, обзоры
и жалобы игроков. Где источник любительский — так и помечено. Ниже 10 приёмов, которые подходят «Бортом к борту».

| # | Приём | Где | Что берём у нас |
|---|---|---|---|
| 1 | **Атака тягой от своего юнита к цели, стрелка прицела.** Миньона тянут на цель; карта, которую не дотянули, возвращается в руку | Hearthstone [1][2] | Залп: тянешь от своего корабля к вражескому, стрелка и итог на цели; отпустил мимо — ничего не случилось |
| 2 | **Два пути на одно действие: тяга или «коснись карту → коснись цель».** В описании игры для iOS прямо сказано: тяните карту на врага или коснитесь карты, потом врага | Slay the Spire [3] | Каждое действие — тягой и двумя касаниями; на ПК — тягой и «клик → клик» |
| 3 | **Подсвечено всё, что можно сделать; когда делать нечего — светится только «Конец хода».** | Hearthstone [4] | Доступные цели — контур и значок, недоступные серые с причиной; «Ход окончен» выделяется, только когда полезных действий нет (как в ТЗ, «Подсказки») |
| 4 | **Одна кнопка на всё время хода, которая меняет смысл и цвет по состоянию** (ход / атака / пас; синий — можно действовать, зелёный — остаётся только пас, серый — ход соперника) | Legends of Runeterra [5][6] (цвета — по любительскому своду правил) | Единственная постоянная кнопка — «Ход окончен»; в ход врага на её месте «Не отвечать» (если есть чем ответить) или серая надпись «Ход Компании» |
| 5 | **Атака объявляется, защитник отвечает до удара.** У Riot: после того как атака объявлена, противник может блокировать и играть быстрые заклинания | Legends of Runeterra [5] | Ответ в ход врага: красная стрелка на ваш корабль, карты, которыми можно ответить, приподняты; ответ — та же тяга карты на стрелку |
| 6 | **Видно будущее: что сделает враг и чем кончится ход — до решения.** «Мы жертвуем крутыми идеями ради ясности каждый раз» (Джастин Ма) | Into the Breach [7][8] | Итог Залпа на цели во время тяги и наведения: «Индевор −4 Корпус (6→2)»; в ответ на Залп — «Залп отменён» прямо на стрелке |
| 7 | **Отмена до точки невозврата, не после.** В Marvel Snap выложенную карту можно утянуть обратно в руку, пока ход не закончен; добавили «Отменить конец хода» | Marvel Snap [9][10] (подробности — по гайду, вторичный источник) | «Ход окончен · Отменить» 3 с (как в ТЗ); Undo — только на одном экране; в онлайне вместо отмены — предпросмотр при тяге |
| 8 | **Тяга опасна: палец соскользнул — сыграл не то.** Игроки жалуются на случайный розыгрыш и что на iPad стрелка «не дотягивается» | Legends of Runeterra, Hearthstone [11][1], Slay the Spire [12] | Розыгрыш только отпусканием на подсвеченной цели; стрелка «прилипает» к цели в радиусе; цели крупные (корабль целиком) |
| 9 | **Обучение тем же жестом, а не текстом.** Первая карта: подсвечена зона, куда тянуть; учебные бои снимают ограничения постепенно | Hearthstone [13] | Первый раз — «призрачный палец» проводит жест (Залп, Перестроение, продажа) и одна строка; после первого удачного действия больше не показывается |
| 10 | **ПК — не растянутый телефон: быстрые клавиши и наведение.** В Slay the Spire есть «быстрый выбор карты» с клавиатуры и «Конец хода» клавишей; во второй части — режим без мыши | Slay the Spire [14][15] | 1–5 — карта, Tab — следующая цель, Enter — сыграть, Пробел — «Ход окончен», Esc / правая кнопка — отмена; наведение показывает итог |

Чего не берём: таймер хода (в Hearthstone — фитиль 75 с [4]) — в ТЗ таймеров нет; принудительные учебные бои — у нас
одна первая партия с подсказками.

## Источники

1. Blizzard forums, «iPad broken card interactions» — https://us.forums.blizzard.com/en/hearthstone/t/ipad-broken-card-interactions/126869
2. TouchArcade, Hearthstone beginners guide (2015) — https://toucharcade.com/2015/04/14/hearthstone-heroes-of-warcraft-beginners-guide-newbie-tips-to-get-started/
3. App Store, Slay the Spire — https://apps.apple.com/au/app/slay-the-spire/id1491530147
4. Hearthstone Wiki, Gameplay / Turn — https://hearthstone.wiki.gg/wiki/Gameplay , https://hearthstone.fandom.com/wiki/Turn
5. Riot Support, Legends of Runeterra Round FAQ — https://support.riotgames.com/en-us/legends-of-runeterra/gameplay/round-faq
6. League of Legends Wiki (любительская), LoR Attack — https://leagueoflegends.fandom.com/wiki/Vocabs_(Legends_of_Runeterra)/Attack
7. Game Developer, «Into the Breach dev on UI design: sacrifice cool ideas for the sake of clarity every time» — https://gamedeveloper.com/design/-i-into-the-breach-i-dev-on-ui-design-sacrifice-cool-ideas-for-the-sake-of-clarity-every-time-
8. GameSpot, Into the Breach review — https://gamespot.com/reviews/into-the-breach-review-a-mechanized-masterpiece/1900-6416865/
9. Marvel Snap, patch notes 12.03.2024 (Undo End Turn) — https://marvelsnap.com/?p=90023
10. Pixel Twelve, Marvel Snap beginner guide (вторичный) — https://pixeltwelve.com/guides/marvel-snap-beginner-guide-cards-locations-energy-snap
11. outof.games, LoR dev tracker (жалоба на случайный розыгрыш) — https://outof.games/devtracker/legends-of-runeterra/reddit/r-legendsofruneterra/6455
12. Android Central, Slay the Spire on Android — https://www.androidcentral.com/slay-spire-android-game-week
13. Hearthstone Wiki, New player experience — https://hearthstone.wiki.gg/wiki/New_player_experience
14. KeyCuts (мод, описывает встроенные Card Quick Select Keys) — https://github.com/daviscook477/KeyCuts
15. GamesRadar, Slay the Spire 2 keyboard-only mode — https://www.gamesradar.com/games/roguelike/new-slay-the-spire-2-patch-adds-keyboard-only-mode-lots-of-balance-changes-and-one-major-buff-finally-i-wont-be-humiliated-by-turn-1-bowlbugs/
