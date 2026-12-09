// Builds the style tile: palette, fonts, materials, the six components (live, painted by the look's CSS), and two hero screens.
(function () {
  const K = window.LOOKKIT, Q = new URLSearchParams(location.search), M = window.LOOK, id = K.STYLE;
  const sw = (c, n, dark) => `<div class="sh-sw" style="background:${c};color:${dark ? '#fff' : '#111'}">${n}<br>${c}</div>`;
  const lum = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const pal = M.palette.map(p => sw(p.c, p.n, lum(p.c) < .45)).join('') + '<span></span>' + M.sides.map(p => sw(p.c, p.n, lum(p.c) < .45)).join('');
  const fonts = M.fonts.map(f => `<div class="sh-font" style="${f.css}">${f.sample}<small>${f.n}</small></div>`).join('');
  const head = `<header class="sh-head"><h1>${M.title}</h1><p>${M.idea}</p><span class="sh-n">${M.num || ''}</span></header>`;
  const tile = `<section class="sh-tile game is-sample look-${id}"><div class="decor decor--back">${M.tileBack || ''}</div>
    <div class="sh-sec"><div class="sh-lbl">Палитра · 3 + стороны</div><div class="sh-pal">${pal}</div></div>
    <div class="sh-sec"><div class="sh-lbl">Шрифты</div><div class="sh-fonts">${fonts}</div></div>
    <div class="sh-sec"><div class="sh-lbl">Материалы и свет</div><p class="sh-mat">${M.materials}</p></div>
    <div class="sh-sec"><div class="sh-lbl">Корабль на столе · число Корпуса</div><div class="sh-row"><div class="sh-ship">${K.shipEl('pearl', true)}</div><div class="sh-hullbig">${K.shipEl('revenge', true).replace(/[\s\S]*?(<div class="hull">[\s\S]*?<\/div>)[\s\S]*/, '$1')}</div></div></div>
    <div class="sh-sec"><div class="sh-lbl">Карта в руке · Трюм · «Ход окончен»</div><div class="sh-row"><div class="sh-card hand">${K.cardEl('Ядра')}</div><div style="display:grid;gap:14px">${K.holdEl(5, 'pirates', 'Трюм')}<button class="btn btn--accent bar-main">Ход окончен</button><button class="btn btn--quiet">Залп · 1</button></div></div></div>
    <div class="sh-sec"><div class="sh-lbl">Карта моря</div>${K.seaEl(false)}</div></section>`;
  const src = s => `table.html?style=${id}&screen=${s}`;
  const brief = `<div class="sh-brief">
    <div><h3>На что похоже</h3>${M.like}</div>
    <div><h3>Ориентиры</h3><ul>${M.refs.map(r => `<li><b>${r.name}</b> — ${r.take}</li>`).join('')}</ul></div>
    <div><h3>Не похоже на</h3><div class="sh-tags">${M.notlike.map(t => `<span>${t}</span>`).join('')}</div></div>
    ${M.heavy ? `<div><h3>Тяжёлое и как облегчить</h3>${M.heavy}</div>` : ''}</div>`;
  document.body.innerHTML = head + `<div class="sh-grid">${tile}<div class="sh-phone"><iframe src="${src(Q.get('phone') || 'my')}"></iframe></div><div><div class="sh-pc"><iframe src="${src(Q.get('pc') || 'my')}"></iframe></div>${brief}</div></div>`;
  if (M.after) M.after(document.querySelector('.sh-tile'));
})();
