/* ?fps=1 — a frame counter for the author's own phone (the Chronicler's idea): frames per second over the last
   second, the worst frame of the last 5 s and how many frames took longer than 50 ms. Loaded only with ?fps=1,
   so nobody else pays for it. The text changes twice a second; the box takes no presses. Colours are tokens. */
(function () {
  var box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 2px);transform:translateX(-50%);' +
    'z-index:9999;pointer-events:none;padding:2px 8px;border-radius:6px;border:1px solid var(--line-strong,#888);' +
    'background:var(--bg,#000);color:var(--text,#fff);font:600 11px/1.3 var(--font-ui,sans-serif);' +
    'font-variant-numeric:tabular-nums;white-space:pre;text-align:center';
  var times = [], last = 0, shown = 0, slow = 0, start = performance.now();
  function frame(t) {
    if (last) {
      var d = t - last;
      times.push([t, d]);
      if (d > 50) slow++;
    }
    last = t;
    while (times.length && t - times[0][0] > 5000) times.shift();
    if (t - shown > 500) {
      shown = t;
      var n = 0, worst = 0;
      for (var i = 0; i < times.length; i++) {
        if (t - times[i][0] <= 1000) n++;
        if (times[i][1] > worst) worst = times[i][1];
      }
      box.textContent = n + ' кадр/с · худший ' + Math.round(worst) + ' мс\nдолгих (>50 мс): ' + slow +
        ' за ' + Math.round((t - start) / 1000) + ' с';
    }
    requestAnimationFrame(frame);
  }
  // A hidden tab stops frames: begin again on return, so the pause does not count as one long frame.
  document.addEventListener('visibilitychange', function () { last = 0; });
  function go() { document.body.appendChild(box); requestAnimationFrame(frame); }
  if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
})();
