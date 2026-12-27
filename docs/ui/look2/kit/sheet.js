// The style sheet: icons on one grid, materials, buttons in their states, scales, plaques, cards.
(function () {
  const K = window.LOOKKIT, L = window.LOOK || {}, I = window.ICONS;
  const ic = (n, cls) => I.icon(n, L.icon, cls);
  const icons = I.ORDER.map(n => `<figure class="sh-icon">${ic(n, 'sz64')}<div class="sh-small">${ic(n, 'sz32')}${ic(n, 'sz20')}</div><figcaption>${I.GEO[n].n}</figcaption></figure>`).join('');
  const btn = (cls, label, st, icon) => `<div class="sh-btn"><button class="btn ${cls} ${st === 'pressed' ? 'is-pressed' : ''}" ${st === 'off' ? 'disabled' : ''}>${icon ? ic(icon) : ''}${label}</button><small>${st === 'pressed' ? 'нажата' : st === 'off' ? 'недоступна' : 'обычная'}</small></div>`;
  const root = document.createElement('div');
  root.className = `game look-${K.STYLE} sheet-root`;
  root.innerHTML = `<div class="decor decor--back">${L.decorBack || ''}</div>
  <div class="sh-wrap">
    <header class="sh-head"><span class="sh-num">Стиль ${L.num || ''}</span><h1>${L.title || K.STYLE}</h1><p class="sh-world">${L.world || ''}</p><p class="sh-mood">${L.mood || ''}</p></header>
    <section class="sh-panel"><h2>Палитра</h2><div class="sh-pal">${(L.palette || []).map(p => `<div><i style="background:${p.c}"></i><b>${p.n}</b><small>${p.c}</small></div>`).join('')}</div>
      <h2>Шрифты</h2><p>${L.fonts || ''}</p><h2>Материалы</h2><p>${L.materials || ''}</p></section>
    <section class="sh-panel sh-wide"><h2>Значки — одна сетка 48 × 48, размеры 64 / 32 / 20 px</h2><div class="sh-icons">${icons}</div></section>
    <section class="sh-panel sh-wide"><h2>Кнопки</h2><div class="sh-btns">${btn('btn--accent', 'Ход окончен', '', 'ready')}${btn('btn--accent', 'Ход окончен', 'pressed', 'ready')}${btn('btn--accent', 'Ход окончен', 'off', 'ready')}
      ${btn('btn--quiet', 'Залп', '', 'volley')}${btn('btn--quiet', 'Залп', 'pressed', 'volley')}${btn('btn--quiet', 'Залп', 'off', 'volley')}</div></section>
    <section class="sh-panel sh-wide sh-table"><h2>Корабли, шкалы, плашки, Порох</h2>
      <div class="sh-row">${K.shipEl('pearl', true, { cls: 'is-selected' })}${K.shipEl('revenge', true)}${K.shipEl('endeavour', false, { cls: 'is-acting' })}${K.shipEl('dutch', false)}</div>
      <div class="sh-row sh-holds">${K.holdEl(5, 'pirates')}${K.holdEl(3, 'company')}</div></section>
    <section class="sh-panel sh-wide"><h2>Карты в руке: обычная · выбрана · можно сыграть · нельзя</h2><div class="sh-cards hand">${K.cardEl('Бочки с порохом')}${K.cardEl('Ядра', { cls: 'is-picked' })}${K.cardEl('Чёрные паруса в ночи', { cls: 'is-playable' })}${K.cardEl('Безумный план', { cls: 'is-off' })}</div>
      <div class="sh-big">${K.bigCard('Бочки с порохом')}</div></section>
  </div>`;
  document.body.appendChild(root);
  if (L.after) L.after(root);
})();
