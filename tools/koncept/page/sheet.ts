// The comparison sheet of the six table concepts (site fonts, the chart paper of the print as the ground).
import '../src/ui/fonts';
import '@fontsource/alegreya-sc/cyrillic-700.css';
import '@fontsource/alegreya-sc/latin-700.css';
const A = import.meta.env.BASE_URL + 'k/';
const q = new URLSearchParams(location.search), only = q.get('set');
const N: [number, string, string][] = [[1, 'Возврат+', 'планшеты сайта, чище и крупнее'], [2, 'Схема боя', 'печатная схема: гнёзда и стрелки'], [3, 'Корабли-карты', 'каждый корабль — большая карта'],
  [4, 'Бортом к борту', 'полосы чисел и море между ними'], [5, 'Настолка сверху', 'печатные планшеты на столе'], [6, 'Штурманские приборы', 'Корпус — шкала на латунном кольце']];
const list = only ? N.filter(([k]) => only.split(',').includes(String(k))) : N;
document.body.innerHTML = `<div class="sh"><div class="hd"><b>Концепт стола</b><span>шесть вариантов одного хода · Пираты, раунд II, море «Туман» · телефон 430×932</span></div>
<div class="row">${list.map(([k, n, d]) => `<figure><figcaption><i>${k}</i><b>${n}</b><span>${d}</span></figcaption><img src="${A}k${k}.png" width="430" height="932"></figure>`).join('')}</div></div>
<style>body{margin:0;background:#1c140c}.sh{padding:14px 16px 16px;background:url(${A}assets/paper.png) 0 0/256px,#e9d8ae;width:max-content;box-shadow:inset 0 0 60px rgba(110,70,20,.45)}
.hd{display:flex;align-items:baseline;gap:16px;margin:0 2px 12px}.hd b{font:700 30px/1 'Alegreya SC',serif;color:#2a1c0c;letter-spacing:.03em}.hd span{font:italic 400 18px/1 Alegreya,serif;color:#5a3f1e}
.row{display:flex;gap:16px}figure{margin:0}figcaption{display:flex;align-items:baseline;gap:8px;height:30px}figcaption i{font:700 24px/1 'Alegreya SC',serif;color:#8a1f12;font-style:normal}
figcaption b{font:700 20px/1 'Alegreya SC',serif;color:#2a1c0c}figcaption span{font:italic 400 14px/1 Alegreya,serif;color:#5a3f1e;white-space:nowrap}
img{display:block;box-shadow:0 0 0 1px #5a3a10,3px 6px 12px rgba(40,20,0,.45)}</style>`;
(window as any).__ready = document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.decode().catch(() => 0))));
