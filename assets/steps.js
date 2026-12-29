// The short loop on the home page: design a layout, copy the code, paste it on the phone, and the watch changes.
{
  const $ = id => document.getElementById(id), phone = $('phone'), finger = $('finger'), steps = [...document.querySelectorAll('#steps button')];
  const START = [0, 5.2, 7], STILL = [4.95, 6.4, 11.5], END = 13.5, TAPS = [3.5, 3.9, 4.3, 4.7], RAISE = -26;
  let t = 0, last = 0, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, visible = false, ready = false;
  const drawn = {};

  // The same code the design page makes (assets/design.js), for the two things that move here
  const A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  function code(size, y) {
    const v = [10];
    for (let i = 0; i < 6; i++) { const n = ((i ? 0 : size) + 2) * 4096 + 30 * 64 + 30 + (i === 5 ? y : 0); v.push(n >> 10, n >> 5 & 31, n & 31); }
    v.push(v.reduce((s, n, i) => s + (i + 1) * n, 0) % 31);
    return v.map(n => A[n]).join('').replace(/(.{5})(?=.)/g, '$1-');
  }
  const FINAL = code(TAPS.length, RAISE);

  const LINES = ['3.1412° N, 101.6865° E', 'Kuala Lumpur 10:10H', 'Zohor 13:17H', 'Qibla 292.5°'];
  function dial(id, size, y, chosen) {
    const key = [size.toFixed(2), y.toFixed(1), chosen, $(id).clientWidth].join(); if (drawn[id] === key) return; drawn[id] = key;
    drawFace($(id), { minutes: 610, sec: null, gmt: 10, day: 'MON', date: '28', month: 'DECEMBER', battery: 68, text: ['', '', ''], lines: [], wording(c) {
      fit(c, 'MYPRAYER', 101, 19.7 + size * 1.25, 480, '#eedcbe', 1.2, .9); fit(c, 'GMT', 120, 15.2, 560, '#c1b195', 1, .6);
      words(c, '7 Days', 98, 227, '400 12.6px RobotoFace', '#d6c8ac', 'left'); words(c, '18 Rejab', 313, 272, '400 12.6px RobotoFace', '#d6c8ac', 'left');
      LINES.forEach((l, i) => words(c, l, 227, 334 + y + i * 18, '400 13.4px Mono', '#dee0e1'));
      if (!chosen) return;
      c.strokeStyle = '#e18323'; c.lineWidth = 2; c.setLineDash([6, 4]); c.beginPath();
      if (chosen === 'six') c.roundRect(130, 320 + y, 194, 82, 5); else c.roundRect(227 - 76 - size * 5, 80 - size, 152 + size * 10, 27 + size, 5);
      c.stroke(); c.setLineDash([]);
    } });
  }

  const ease = k => k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k), span = (a, b) => ease((t - a) / (b - a)), during = (a, b) => t >= a && t < b;
  // Where the finger is, and when
  const PATH = [[.3, 'rest'], [1.1, 'six'], [2.8, 'six'], [3.4, 'bigger'], [5.1, 'bigger'], [5.9, 'copy'], [6.9, 'copy'], [8, 'paste'], [8.6, 'paste'], [9.2, 'save'], [END, 'save']];
  function spot(name, y) {
    const p = phone.getBoundingClientRect(), b = $(name === 'rest' || name === 'six' ? 'mini' : name + '-key').getBoundingClientRect();
    const [fx, fy] = name === 'six' ? [.5, (361 + y) / 454] : name === 'rest' ? [.8, 1.1] : [.5, .5];
    return [b.left - p.left + b.width * fx, b.top - p.top + b.height * fy];
  }
  function show() {
    const y = t > 7.6 ? 0 : RAISE * span(1.3, 2.6), size = t > 7.6 ? 0 : TAPS.filter(s => t >= s).length, slide = span(6.9, 7.4) - span(12.9, 13.4), synced = span(9.9, 10.9) - span(12.9, 13.4);
    dial('mini', size, y, during(1.1, 3) ? 'six' : during(3, 5.2) ? 'top' : '');
    dial('synced', TAPS.length * synced, RAISE * synced, '');
    phone.style.setProperty('--slide', slide);
    $('mini-code').textContent = code(size, Math.round(y));
    $('copy-key').textContent = during(6.1, 7.6) ? 'Copied' : 'Copy code'; $('copy-key').classList.toggle('done', during(6.1, 7.6));
    $('paste-key').textContent = during(8.2, END) ? FINAL : 'Tap to paste'; $('paste-key').classList.toggle('full', during(8.2, END));
    $('synced').parentNode.classList.toggle('new', during(9.7, 11.3));
    const press = during(1.2, 2.7) || [...TAPS, 6.1, 8.2, 9.4].some(s => during(s - .08, s + .12));
    let i = 0; while (i < PATH.length - 2 && PATH[i + 1][0] <= t) i++;
    const a = spot(PATH[i][1], y), b = spot(PATH[i + 1][1], y), k = ease((t - PATH[i][0]) / (PATH[i + 1][0] - PATH[i][0]));
    finger.style.transform = `translate(${a[0] + (b[0] - a[0]) * k}px,${a[1] + (b[1] - a[1]) * k}px) scale(${press ? .78 : 1})`;
    finger.style.opacity = span(.3, .7) - span(9.8, 10.1);
    const step = t < START[1] ? 0 : t < START[2] ? 1 : 2;
    steps.forEach((s, n) => n === step ? s.setAttribute('aria-current', 'step') : s.removeAttribute('aria-current'));
  }
  function frame(now) {
    if (!visible || !playing) { last = 0; return; }
    if (last) t = (t + Math.min(.1, (now - last) / 1000)) % END;
    last = now; show(); requestAnimationFrame(frame);
  }
  const go = () => { if (ready && visible && playing && !last) { last = performance.now(); requestAnimationFrame(frame); } };
  const label = () => { $('steps-play').textContent = playing ? 'Pause' : 'Play'; };
  $('steps-play').onclick = () => { playing = !playing; label(); go(); };
  steps.forEach((s, n) => { s.onclick = () => { t = playing ? START[n] : STILL[n]; show(); }; });
  if (!playing) t = STILL[0];
  label();
  new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; go(); }, { threshold: .25 }).observe($('scene'));
  addEventListener('resize', () => ready && show());
  Promise.allSettled([...['500 20px Barlow', '400 13px Mono', '20px Michroma', '480 20px RobotoFace'].map(f => document.fonts.load(f)), weave.decode()]).then(() => { ready = true; show(); go(); });
  globalThis.showStep = s => { playing = false; label(); t = s; show(); };
}
