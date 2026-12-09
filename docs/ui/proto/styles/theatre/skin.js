// cut-paper waves: three static SVG layers drawn once
(function () {
  const wave = (cls, amp, len, y, fill) => {
    let d = `M0 ${y}`; for (let x = 0; x <= 1200; x += len) d += ` q ${len / 4} ${-amp} ${len / 2} 0 t ${len / 2} 0`;
    return `<svg class="wave ${cls}" viewBox="0 0 1200 200" preserveAspectRatio="none" aria-hidden="true"><path d="${d} V200 H0Z" fill="${fill}"/><path d="${d}" fill="none" stroke="#eaf3ff" stroke-width="3" stroke-dasharray="1 0" opacity=".55"/></svg>`;
  };
  window.STYLE = { name: 'Бумажный театр', icons: 'line', decor: {
    bg: () => '<div class="sky"></div>' + wave('w1', 18, 120, 60, '#2e6db5') + wave('w2', 22, 150, 60, '#23559a') + wave('w3', 26, 190, 60, '#173d7a') + '<div class="valance"></div><div class="wings"></div>',
  } };
})();
