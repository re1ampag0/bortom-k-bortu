// chalk strokes: one SVG filter roughens chalk lines in high quality (static layer only)
window.STYLE = { name: 'Капитанская доска', icons: 'line', decor: {
  bg: () => '<svg width="0" height="0" style="position:absolute"><filter id="chalky"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.2"/></filter></svg><div class="frame"></div><div class="smudge"></div>',
} };
