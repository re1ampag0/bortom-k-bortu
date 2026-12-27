# Составитель: поток «Онлайн, слияние и ревью» (21.12)

Задание: `plan21/prompts/onlayn-sliyanie.md`, 8182 байта (`wc -c`).

## Проверено (команда → вывод)

- `gh pr list … --json …` → **HTTP 403: «GitHub GraphQL is not available from Claude Code sessions; use the REST API»**. `gh pr merge` тоже на GraphQL. В задании — только REST (`gh api …/pulls`, `PUT …/pulls/N/merge`, `PATCH … state=closed`). Список открытых PR сохранён: `plan21/open-prs-rest.json` (37 PR).
- #120: `gh api …/pulls/120` → `mergeable=true, mergeable_state=clean, head b9d97ba4`; check-runs на b9d97ba4: build success (16.12 16:44Z), e2e success (17:30Z), changes success, deploy skipped. `git merge-base --is-ancestor origin/main origin/integration/2026-12` → да (main с 30.10 не двигался, конфликтов нет).
- #138: clean; build, e2e, changes success.
- Репозиторий: `delete_branch_on_merge=false`, разрешены merge/squash/rebase; `branches/main/protection` → 404 «Branch not protected»; релизов 0.
- Зелёные и clean: #124, #131, #133, #134, #135, #137, #139 (#124 и #134 — e2e skipped, только docs/тесты — по CI-диете это норма).
- #136: `mergeable_state=unstable`, build **failure**: лог — `tests/move-preview.test.ts` 2 failed, «TypeError: map.adj[a] is not iterable», «expected -1 to be greater than or equal to 0».
- #123 art/library: GitHub `mergeable=false, dirty` (база PR 75908766, старая), но `git merge-tree` с integration@b9d97ba4 — без конфликтов → `[проверить]` пробой.
- Проба подряд (`git merge-tree --write-tree`, отдельный голый клон, rev-repo не тронут): card-play, review, online-features-3, отчёты, bots, sound-looks, fx-print-face, friendly-shannon, art/library, look-v3-table — чисто; **feat/tutorial — конфликт `docs/progress/fichi.md` после #131** (по отдельности с integration чисто); **claude/mechanics-2 — конфликт `src/engine/state.ts`** (и с одной integration тоже).
- `merge-base --is-ancestor <голова PR> integration`: в integration уже #101–#107, #109–#117, #119. С базой main (#101–#106, #109–#112, #117, #119) GitHub должен сам пометить merged после #120 `[проверить]`; #107, #113, #114, #115, #116 — база не main, сами не закроются. #94, #95, #98, #108, #118 — не в integration.
- `feat/fx-ships ⊂ feat/fx-print-face ⊂ look/d2-chart`; PR на fx-ветки нет.
- docs/: `git ls-tree -r -l origin/integration/2026-12 -- docs` → 102 388 405 Б = **97,6 МиБ**; лимит `scripts/check-size.mjs` — `100 * 1024 * 1024` (104 857 600 Б). **Не превышено**, запас 2,4 МиБ (card-play 97,8). Тяжёлое: `docs/mockups/2026-10-26` 17,8 МиБ, `a5` 16,6, `menus` 15,3, `docs/ui/proto` 15,1. Готовы `docs/integration/docs-diet.md` и `tools/docs-diet/archive.mjs`; там же: `docs/ui/full` — образец «отвергнуто» для проверяющего, не выносить.
- Сеть: `package.json` → `"lan": "npm run build && npm run build:server && node dist-server/main.js --lan"`; `server/main.ts` печатает QR (`qrcode`). Тесты есть: `tests/server.test.ts` (46 it/test), `tests/view.test.ts` (28), `tests/revizor-leaks.test.ts` (3; в integration). e2e: `e2e/net.spec.ts`, `e2e/invite.spec.ts`. Починки R-03…R-08 (`c800c946`) уже в integration; R-05 (утечка «Ложного флага») — только в `claude/mechanics-2`.
- QR: **сделан и уже в main** (`origin/main:src/ui/net/Lobby.tsx`, `room-qr`, `qrcode` в package.json main).
- PWA: **сделан, только в integration**: `public/manifest.webmanifest`, `public/sw.js`, `src/net/pwa.ts`, `scripts/pwa-icons.mjs`, `e2e/pwa.spec.ts`; в main нет. `pwa.ts`: работник только при `PROD` и не в режиме e2e. Ставится только по https → проверка на телефоне возможна лишь на github.io после #120. `theme_color: "#fffaf2"` (светлая полоса) — может спорить с «никаких белых» (26.10), вопрос автору.
- `docs/DECISIONS.md`, `docs/PLAN.md` — нет ни в одной из 75 веток (`git cat-file -e` по всем) → `[проверить]`.

## Правки плана rev5

1. «Онлайн, слияние и ревью» → все команды GitHub только REST → `gh pr list/merge` дают 403 (GraphQL закрыт).
2. «Документация и процесс» → «docs/ 102 МБ при лимите 100» заменить на «97,6 из 100 МиБ, запас 2,4 МиБ» → `ls-tree -l`, `MAX_DOCS`.
3. «План работ / Онлайн» → #136 красный, #121 конфликт `src/engine/state.ts`, #137 конфликт журнала после #131 → merge-tree, check-runs.
4. «Онлайн» → «QR — в main, PWA — в integration; телефон проверять только после #120 на github.io (https)».
5. «Риски» → необратимое ждёт записи в DECISIONS.md, а файла ещё нет; запись в integration двигает голову #120 → повторный CI (~50 мин по прогону 16.12).
6. «Документы» → в merge-plan.md «сливает только автор» и «#114 закроется сам» — устарело/ошибка.
