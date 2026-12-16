import { k1 } from './k1';
import { k2 } from './k2';
import { k3 } from './k3';
import { k4 } from './k4';
import { k5 } from './k5';
import { k6 } from './k6';
const q = new URLSearchParams(location.search), k = q.get('k') ?? '1', pc = q.has('pc');
const R: Record<string, (pc: boolean) => string> = { '1': k1, '2': k2, '3': k3, '4': k4, '5': k5, '6': k6 };
document.body.innerHTML = R[k](pc);
(window as any).__ready = document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.decode().catch(() => 0))));
// A phone sketch in a window of another size is shown whole, scaled (the layout itself is 430×932).
const fit = () => { const s = document.querySelector<HTMLElement>('.scr'); if (!s || pc) return; const W = s.offsetWidth, H = s.offsetHeight;
  const z = Math.min(innerWidth / W, innerHeight / H, 1); document.body.style.cssText = 'margin:0;overflow:hidden';
  s.style.transformOrigin = '0 0'; s.style.transform = z < 1 ? `scale(${z})` : ''; s.style.marginBottom = z < 1 ? `${H * (z - 1)}px` : ''; s.style.marginRight = z < 1 ? `${W * (z - 1)}px` : ''; };
fit(); addEventListener('resize', fit);
