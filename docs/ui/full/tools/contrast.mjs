// WCAG contrast of the token pairs (text on its background) of both looks: node docs/ui/full/tools/contrast.mjs
// Gradients are checked at their darkest and lightest stops that sit under text.
const L = h => { const c = h.replace('#', '').slice(0, 6).match(/../g).map(x => parseInt(x, 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const CR = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const P = {
  'Лоция и латунь': [['текст на фоне', '#f3e6c6', ['#0b1d20', '#17383a']], ['второстепенный текст на фоне', '#c9b88f', ['#0b1d20', '#17383a']], ['бледный текст на фоне', '#8f8366', ['#0b1d20']],
    ['текст на эмали (плитки, панели)', '#f3e6c6', ['#173a3c', '#0b2023']], ['подписи на эмали', '#c9b88f', ['#173a3c', '#0b2023']],
    ['текст на латуни (Трюм, подсказка)', '#1d1407', ['#f6e2a4', '#c49a48', '#b8913f', '#b48c3c']], ['кнопка «Играть»', '#241706', ['#ffe7a6', '#b2832f']], ['кнопка горячая', '#fff3e0', ['#b8442b', '#7f2414']],
    ['текст на пергаменте', '#1d1407', ['#e6d7b2', '#c4ae80']], ['текст карты в руке', '#1d1407', ['#f3e6c6']]],
  'Порох и закат': [['текст на фоне', '#f7f1e6', ['#0b1820', '#18303c']], ['второстепенный текст на фоне', '#d6cbbd', ['#0b1820', '#18303c']], ['бледный текст на фоне', '#9c9184', ['#0b1820']],
    ['текст на стекле', '#f7f1e6', ['#16222c', '#2a2a36']], ['подписи на стекле', '#d6cbbd', ['#16222c', '#2a2a36']],
    ['кнопка «Играть»', '#1a0f06', ['#ffd9a0', '#c97a35']], ['кнопка горячая', '#1a0905', ['#ff9a78', '#e0583a']], ['текст карты в руке', '#f7f1e6', ['#1d2c37', '#121c24']]]
};
let bad = 0;
for (const [look, pairs] of Object.entries(P)) { console.log(`\n${look}`); for (const [n, fg, bgs] of pairs) { const m = Math.min(...bgs.map(b => CR(fg, b))); if (m < 4.5) bad++; console.log(`  ${m >= 4.5 ? 'ок ' : 'МАЛО'} ${m.toFixed(1)} — ${n}`); } }
console.log(`\nниже 4,5: ${bad}`);
