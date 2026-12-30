# Чужие материалы и лицензии

Что в проекте не своё и на каких условиях. Добавляя чужое (звук, шрифт, библиотеку), допиши строку сюда.
Берём только то, что можно использовать в публичном репозитории.

## Шрифты — SIL Open Font License 1.1

Подключаются пакетами `@fontsource/*`, отдаются с нашего сайта. Текст лицензии: <https://openfontlicense.org>, копия — в файле `LICENSE` каждого пакета.

| Шрифт | Правообладатель |
|---|---|
| Alegreya, Alegreya SC | Copyright 2011 The Alegreya Project Authors (<https://github.com/huertatipografica/Alegreya>) |
| Alegreya Sans | Copyright 2013 The Alegreya Sans Project Authors (<https://github.com/huertatipografica/Alegreya-Sans>) |
| Old Standard TT | Copyright 2011 The Old Standard Project Authors |

## Пакеты, которые попадают на сайт и сервер — MIT

| Пакет | Правообладатель |
|---|---|
| react, react-dom, scheduler | Copyright (c) Facebook, Inc. and its affiliates |
| qrcode | Copyright (c) 2012 Ryan Day |
| dijkstrajs (часть qrcode) | Copyright (C) 2008 Wyatt Baldwin |
| ws (сервер) | Copyright (c) 2011 Einar Otto Stangvik; Copyright (c) 2013 Arnout Kazemier and contributors; Copyright (c) 2016 Luigi Pinca and contributors |

Текст MIT для всех пакетов выше:

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Пакеты только для разработки и тестов (Vite, Vitest, Playwright, TypeScript и другие) на сайт не попадают; их лицензии — в `node_modules`.

## Звук сайта

Все звуки и музыка в `public/sfx/` — свои: синтезированы кодом (`scripts/sound-synth/recipes.js`, сборка `scripts/sound-build.mjs`), без чужих записей, сэмплов и мелодий. Подробно — `public/sfx/LICENSES.md`.

## «Новый бой», `public/novyy-boy/`

Свой звук и свои мелодии плюс записи CC0 и инструменты CC0 и MIT, шрифт Marck Script (OFL). Полный список — `public/novyy-boy/AVTORY.md`.

## Рисунки и 3D-модели

Свои: нарисованы генераторами проекта (`tools/card-art/`, `tools/3d-markers/`, SVG и CSS интерфейса). Кадров из фильмов и чужих изображений нет.
