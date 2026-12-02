// Text check of the printed rules and memo (docs/tasks/print-kit-review-repo.md, 16):
//   npx vite-node tools/print/check-text.ts
// Every word of pages 2–5 of reference/bortom-k-bortu-demo-v0.3-PnP.txt must be in tools/print/text/rules.md +
// tools/print/text/memo.md the same number of times (the .txt mixes the two columns, so the order is not compared).
// Exit code 0 — the texts match; 1 — they differ (the differing words are printed).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/** Running heads and feet of the PnP pages: not part of the text. page — the page they must be found on, once. */
const HEADERS: { page: number; line: string }[] = [
  { page: 2, line: 'Б О РТОМ К БОРТУ · ПРАВ ИЛ А' },
  { page: 3, line: 'Б О РТОМ К БОРТУ · ПРАВ ИЛ А' },
  { page: 4, line: 'Б О РТОМ К БОРТУ · ПРАВ ИЛ А' },
  { page: 2, line: 'БОРТОМ К БОРТУ · демо-версия 0.3 · правила 2' },
  { page: 3, line: 'БОРТОМ К БОРТУ · демо-версия 0.3 · правила 3' },
  { page: 4, line: 'БОРТОМ К БОРТУ · демо-версия 0.3 · правила 4' },
  { page: 5, line: 'БОРТОМ К БОРТУ · демо-версия 0.3 · памятки 5' }
];

/**
 * The only allowed changes of the PnP text. 1–6: descriptions of components that changed with the new cards (no
 * codes and «circles» on them, the Legend's frame is brass; print-kit-review-player.md 3.8, QUESTIONS.md Q52–Q56,
 * Q59а). 7: the reference to pages 24–26 of the PnP, which are not printed (Q59б). 8: the Charge ribbon reads as on
 * the cards (print-kit-review-player.md 1.6, Q57). «now» must stand in our text exactly once; it is checked as «was».
 */
const REPLACED: { file: 'rules' | 'memo'; was: string; now: string }[] = [
  { file: 'rules', was: '96 карт кораблей: 4 колоды по 24 карты (код в углу: Ж, М, И, Г)', now: '96 карт кораблей: 4 колоды по 24 карты (чья карта — по полосе внизу и букве на рубашке)' },
  { file: 'rules', was: '4 Легенды — по одной на корабль (код Ж-Л, М-Л, И-Л, Г-Л)', now: '4 Легенды — по одной на корабль (латунная рамка)' },
  { file: 'rules', was: '17 карт Колоды моря (код С)', now: '17 карт Колоды моря (полоса «Колода моря»)' },
  { file: 'rules', was: 'карты с чёрным кружком (число в кружке — стоимость)', now: 'карты с чугунной монетой (число на монете — стоимость)' },
  { file: 'rules', was: 'Бирюзовый кружок — стоимость в Душах «Голландца»', now: 'Бирюзовая склянка — стоимость в Душах «Голландца»' },
  { file: 'rules', was: 'Легенда (карта в золотой рамке)', now: 'Легенда (карта в латунной рамке)' },
  { file: 'rules', was: 'Баланс проверен симуляцией (см. конец файла), но боты', now: 'Баланс проверен симуляцией, но боты' },
  { file: 'memo', was: 'ЗАРЯД · вместе с Залпом', now: 'ЗАРЯД · к своему Залпу' },
  // 9–10: one memo per ship instead of one per team (the print-kit boards-and-memos task): four memos in the set
  { file: 'rules', was: '2 памятки', now: '4 памятки' },
  { file: 'memo', was: 'Бортом к борту · одна на команду', now: 'Бортом к борту · одна на корабль' },
  // 11–12: the board has a nest for the Legend card (the boards v2 task, the user's request): it lies on the board, not beside it
  { file: 'rules', was: 'Положите Легенду каждого корабля открытой рядом с его планшетом', now: 'Положите Легенду каждого корабля открытой на его планшет' },
  { file: 'rules', was: 'с начала игры лежит открытой рядом с планшетом', now: 'с начала игры лежит открытой на планшете' },
  // 13–17: the memo said less than rules.md and a newcomer read it wrong (the memo review 17.11): the words of rules.md
  // put back — Powder per team, the Pearl's Plans, Перестроение «раз в ход» for the team and free only for the Pirates,
  // the Charge in the Command limit, Reactions only to cards against your team and «после Залпа» after the damage
  // (before the next line: it reads the same words)
  { file: 'memo', was: 'Трюм: +3 Пороха на команду', now: 'Порох: +3 Пороха на команду' },
  { file: 'memo', was: '+3 Пороха (не больше 8)', now: '+3 Пороха на команду (не больше 8)' },
  { file: 'memo', was: 'до 5 карт (Планы — в руке)', now: 'до 5 карт (Планы «Жемчужины» считаются картами в руке)' },
  { file: 'memo', was: 'Перестроение: 1 Порох (пока «Жемчужина» на плаву — 0)', now: 'Перестроение: 1 Порох, раз в ход на команду (Пиратам — 0, пока «Жемчужина» на плаву)' },
  { file: 'memo', was: '1 Заряд на Залп', now: '1 Заряд на Залп (в лимит Команды)' },
  // 18: the set has more than the PnP listed — the identical markers, the ship tokens, the battle scheme (the user, 17.11; 12
  // → 10 markers, no counter strips, no joint-volley mark — the user, 03.12)
  { file: 'rules', was: 'жетон «Под водой», 17 маркеров', now: 'жетон «Под водой», 17 маркеров шкал 10 одинаковых маркеров (2 из них — запас), 4 жетона кораблей, Схема боя' },
  { file: 'memo', was: 'Играйте после объявления Залпа или карты, до урона.', now: 'Играйте после объявления Залпа или карты против вашей команды, до урона (карты «после Залпа» — после него).' },
  // 19–23: the rules in the structure of the course (docs/progress/pravila.md): the game's name is the title, «Правила
  // игры» the line under it; «Состав» → «Комплектация», «Конец игры» → «Окончание и победа»; the first step of the turn is
  // named «Порох» (newcomers forgot to put the Powder in — the feedback of the live games), in the rules, the example and the memo
  { file: 'rules', was: 'Состав', now: 'Комплектация' },
  { file: 'rules', was: 'Конец игры', now: 'Окончание и победа' },
  { file: 'rules', was: 'Трюм. Положите в Трюм 3 Пороха', now: 'Порох. Положите в Трюм 3 Пороха' },
  { file: 'rules', was: '1. Трюм: +3 Пороха, теперь в Трюме 4', now: '1. Порох: +3 Пороха, теперь в Трюме 4' },
];

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();
/** Words (letters and digits, lower case) and the signs + − =. */
const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+|[+−=]/gu) ?? [];
const bag = (list: string[]) => { const m = new Map<string, number>(); for (const w of list) m.set(w, (m.get(w) ?? 0) + 1); return m; };
const errors: string[] = [];

// ---- the reference: pages 2–5 of the .txt (pages are separated by \f) ----
const pages = read('reference/bortom-k-bortu-demo-v0.3-PnP.txt').split('\f');
if (!pages[1]?.includes('Правила игры') || !pages[4]?.includes('Памятка') || pages[0]?.includes('Правила игры') || !pages[5]?.includes('капитан Джек Воробей'))
  errors.push('the .txt is not split as expected: pages 2–5 must be the rules (2–4) and the memo (5)');

function pageText(n: number): string {
  let lines = pages[n - 1].split('\n');
  for (const h of HEADERS.filter(x => x.page === n)) {
    const hits = lines.filter(l => squash(l) === h.line).length;
    if (hits !== 1) errors.push(`page ${n}: running line «${h.line}» found ${hits} time(s), expected 1`);
    lines = lines.filter(l => squash(l) !== h.line);
  }
  // a word broken at the end of a line: «сло-\nво» → «слово»
  return lines.join('\n').replace(/(\p{L})-\n\s*(\p{Ll})/gu, '$1$2');
}
const refRules = [2, 3, 4].map(pageText).join('\n');
// Page 5 carries the same memo twice (one per team): both copies must be equal, one is compared.
const memoLines = pageText(5).split('\n');
const starts = memoLines.map((l, i) => (squash(l).startsWith('Памятка') ? i : -1)).filter(i => i >= 0);
if (starts.length !== 2) errors.push(`page 5: «Памятка» starts ${starts.length} time(s), expected 2 copies`);
const copyA = memoLines.slice(starts[0] ?? 0, starts[1] ?? memoLines.length).join('\n'), copyB = memoLines.slice(starts[1] ?? memoLines.length).join('\n');
if (words(copyA).slice().sort().join(' ') !== words(copyB).slice().sort().join(' ')) errors.push('page 5: the two copies of the memo differ');
const reference = words(refRules + '\n' + copyA);

// ---- our texts: mark-up off, blocks not from the PnP aside, allowed replacements back ----
// Not from the PnP (counted as «added», not compared): «::: add», «::: new» (ordinary text added for the newcomer —
// the course structure, what each component is for, the secret placement, Перестроение; docs/progress/pravila.md),
// «::: facts» (players, age, time — page 1 of the PnP) and any «::: kind+» (a framed block of new text).
let added = 0;
function ours(file: 'rules' | 'memo'): string {
  const out: string[] = [];
  let inAdd = false, inBlock = false;
  for (const raw of read(`tools/print/text/${file}.md`).split('\n')) {
    const open = raw.match(/^:::\s*(\w+)(\+?)\s*(.*)$/);
    if (open) {
      inBlock = true; inAdd = open[1] === 'add' || open[1] === 'new' || open[1] === 'facts' || open[2] === '+';
      if (inAdd) added += words(open[3]).length; else out.push(open[3]);
      continue;
    }
    if (/^:::\s*$/.test(raw)) { if (!inBlock) errors.push(`${file}.md: «:::» closes nothing`); inBlock = inAdd = false; continue; }
    if (inAdd) { added += words(raw.replace(/\{\w+\}/g, ' ')).length; continue; }
    out.push(raw.replace(/\{\w+\}/g, ' ').replace(/^\s*(#{1,3}|>|-)\s+/, '').replace(/\*+/g, '').replace(/\\/g, '').replace(/\s\|\s/g, ' '));
  }
  if (inBlock) errors.push(`${file}.md: a «:::» block is not closed`);
  let text = squash(out.join('\n'));
  for (const r of REPLACED.filter(x => x.file === file)) {
    const hits = text.split(r.now).length - 1;
    if (hits !== 1) errors.push(`${file}.md: «${r.now}» found ${hits} time(s), expected 1`);
    text = text.replace(r.now, r.was);
  }
  return text;
}
const mine = words(ours('rules') + '\n' + ours('memo'));

// ---- compare the two bags of words ----
const a = bag(reference), b = bag(mine);
const missing: string[] = [], extra: string[] = [];
for (const [w, n] of a) if ((b.get(w) ?? 0) < n) missing.push(`${w} ×${n - (b.get(w) ?? 0)}`);
for (const [w, n] of b) if ((a.get(w) ?? 0) < n) extra.push(`${w} ×${n - (a.get(w) ?? 0)}`);
if (missing.length) errors.push(`нет в наших текстах (есть в PnP): ${missing.join(', ')}`);
if (extra.length) errors.push(`лишнее в наших текстах (нет в PnP): ${extra.join(', ')}`);

if (errors.length) {
  console.error('check-text: ТЕКСТЫ РАСХОДЯТСЯ');
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
}
console.log(`check-text: сверено слов — ${reference.length} (стр. 2–4 PnP 0.3 → rules.md, стр. 5 → memo.md; различных слов ${a.size}).`);
console.log(`Памятка на стр. 5 напечатана дважды: копии равны, сверена одна. Колонтитулов исключено: ${HEADERS.length}.`);
console.log(`Разрешённых замен: ${REPLACED.length}. Дополнения вне сверки (блоки «::: add», «::: new», «::: facts», «::: …+»): ${added} слов.`);
