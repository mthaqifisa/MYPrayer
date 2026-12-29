{
  const $ = id => document.getElementById(id), KL = [3.1412, 101.6865];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
  const inks = { Red: '#8e1530', 'Bright red': '#e03a3a', Orange: '#e28528', Amber: '#f5be3c', Cream: '#d6c8ac', White: '#ffffff', Green: '#4caf6a', Teal: '#3fb8af', Blue: '#4a90e2', Purple: '#9b6bd3', Grey: '#8a8a8a' };
  const cities = { 'Kuala Lumpur': 'Asia/Kuala_Lumpur', London: 'Europe/London', Makkah: 'Asia/Riyadh', Istanbul: 'Europe/Istanbul', Dubai: 'Asia/Dubai', Tokyo: 'Asia/Tokyo', Sydney: 'Australia/Sydney', 'New York': 'America/New_York', 'Los Angeles': 'America/Los_Angeles' };
  const places = { 'Kuala Lumpur': KL, London: [51.507, -.128], 'New York': [40.713, -74.006], Tokyo: [35.676, 139.65], Sydney: [-33.869, 151.209], 'Cape Town': [-33.925, 18.424] };

  // Kuala Lumpur is UTC+8 all year
  const klNow = () => {
    const d = new Date(Date.now() + 288e5);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), w: d.getUTCDay(), min: d.getUTCHours() * 60 + d.getUTCMinutes(), sec: d.getUTCSeconds() + d.getUTCMilliseconds() / 1000 };
  };
  let times = [], timesFor = '';
  const today = n => { const k = `${n.y}-${n.m}-${n.d}`; if (k !== timesFor) { timesFor = k; times = Prayer.times(n, ...KL, 8); } return times; };
  const state = (n, min, sec, more) => {
    const p = Prayer.next(today(n), Math.floor(min));
    return Object.assign({ minutes: min, sec, gmt: Math.floor(min / 60), day: DAYS[n.w], date: String(n.d), month: MONTHS[n.m - 1], hijri: Hijri.text(n.y, n.m, n.d), battery: 68, text: ['MYPRAYER', 'GMT', ''], colour: inks.Red,
      lines: ['3.1412° N, 101.6865° E', `Kuala Lumpur ${hhmm(min)}H`, `${Prayer.names[p[0]]} ${hhmm(p[1])}H`, 'Qibla 292.5°'] }, more);
  };

  // which canvases are on screen
  const seen = new Set();
  const watcher = new IntersectionObserver(es => es.forEach(e => seen[e.isIntersecting ? 'add' : 'delete'](e.target.id)));
  ['hero', 'scrub', 'mine', 'compass'].forEach(id => watcher.observe($(id)));

  // One day, five prayers: scrolling moves the clock from 05:00 to 22:30
  const sky = [[300, '#0b1026', '#1b2145'], [365, '#1d2350', '#7a4b63'], [436, '#3d5f94', '#c97f42'], [560, '#22659e', '#4d8db3'], [797, '#1a66ab', '#3f86b3'], [1000, '#2f6b99', '#a8843f'], [1120, '#4c4c80', '#b8602c'], [1157, '#3a2a5e', '#b34632'], [1229, '#141a3c', '#3c2d5a'], [1350, '#070a18', '#141a34']];
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, k) => { a = hex(a); b = hex(b); return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k))})`; };
  const five = $('five');
  function drawDay() {
    const box = $('day').getBoundingClientRect(), k = Math.min(1, Math.max(0, -box.top / (box.height - innerHeight))), min = 300 + k * 1050, n = klNow(), t = today(n);
    let i = 0; while (i < sky.length - 2 && sky[i + 1][0] < min) i++;
    const f = Math.min(1, Math.max(0, (min - sky[i][0]) / (sky[i + 1][0] - sky[i][0])));
    $('sky').style.background = `linear-gradient(${mix(sky[i][1], sky[i + 1][1], f)},${mix(sky[i][2], sky[i + 1][2], f)})`;
    const m = Math.floor(min), p = Prayer.next(t, m);
    if (five.dataset.for !== timesFor) {
      five.dataset.for = timesFor;
      five.replaceChildren(...[0, 2, 3, 4, 5].map(j => { const li = document.createElement('li'); li.dataset.i = j; li.textContent = `${Prayer.names[j]} ${hhmm(t[j])}`; return li; }));
    }
    for (const li of five.children) li.classList.toggle('on', +li.dataset.i === p[0]);
    const small = document.createElement('small');
    small.textContent = `It's ${hhmm(m)}. ${p[2] >= 60 ? Math.floor(p[2] / 60) + 'h ' : ''}${p[2] % 60}m to go.`;
    $('now').replaceChildren(`Next: ${Prayer.names[p[0]]}, ${hhmm(p[1])}`, small);
    drawFace($('scrub'), state(n, min, null));
  }

  // Compass
  let place = 'Kuala Lumpur', turn = 350;
  function drawTurn() { drawCompass($('compass'), turn, Prayer.qibla(...places[place])); $('turn').value = Math.round(turn) % 360; }
  Object.keys(places).forEach(name => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.setAttribute('aria-pressed', name === place);
    b.onclick = () => { place = name; for (const x of $('places').children) x.setAttribute('aria-pressed', x === b); drawTurn(); };
    $('places').append(b);
  });
  $('turn').oninput = e => { turn = +e.target.value; drawTurn(); };
  let grab = null;
  const angle = e => { const b = $('compass').getBoundingClientRect(); return deg(Math.atan2(e.clientX - b.left - b.width / 2, b.top + b.height / 2 - e.clientY)); };
  $('compass').onpointerdown = e => { grab = angle(e); $('compass').setPointerCapture(e.pointerId); };
  $('compass').onpointermove = e => { if (grab === null) return; const a = angle(e); turn = (turn - (a - grab) + 720) % 360; grab = a; drawTurn(); };
  $('compass').onpointerup = $('compass').onpointercancel = () => { grab = null; };

  // Make it yours
  let ink = 'Orange', sweep = false, quiet = false, shown = null;
  Object.entries(inks).forEach(([name, c]) => {
    const b = document.createElement('button'); b.type = 'button'; b.style.background = c; b.title = name; b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', name === ink);
    b.onclick = () => { ink = name; for (const x of $('inks').querySelectorAll('button')) x.setAttribute('aria-pressed', x === b); drawMine(); };
    $('inks').append(b);
  });
  Object.keys(cities).forEach(name => $('city').append(new Option(name)));
  $('city').value = 'Makkah';
  const cityHour = () => +new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: cities[$('city').value] }).format(new Date());
  let hour = cityHour();
  function drawMine() {
    const n = klNow(), want = hour;
    if (shown === null || calm) shown = want;
    const gap = ((want - shown + 36) % 24) - 12;
    shown = Math.abs(gap) < .02 ? want : (shown + gap * .14 + 24) % 24;
    const t = state(n, n.min, sweep && !calm ? Math.floor(n.sec * 8) / 8 : Math.floor(n.sec), { gmt: shown, text: [$('t0').value, $('t1').value, $('t2').value], colour: inks[ink] });
    (quiet ? drawQuiet : drawFace)($('mine'), t);
  }
  ['t0', 't1', 't2'].forEach(id => { $(id).oninput = drawMine; });
  $('city').onchange = () => { hour = cityHour(); };
  $('sweep').onclick = e => { sweep = !sweep; e.currentTarget.setAttribute('aria-pressed', sweep); };
  $('quiet').onclick = e => { quiet = !quiet; e.currentTarget.setAttribute('aria-pressed', quiet); drawMine(); };

  // The film loads from YouTube only when asked
  $('play').onclick = e => {
    const box = document.createElement('div'), f = document.createElement('iframe'); box.className = 'player';
    f.src = `https://www.youtube-nocookie.com/embed/${e.currentTarget.dataset.video}?autoplay=1&rel=0`;
    f.title = 'The MYPrayer film'; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin';
    box.append(f); e.currentTarget.replaceWith(box); f.focus();
  };

  // Sit back: scrolls the page slowly until the visitor takes over
  let touring = false, last = 0, pos = 0;
  const stop = () => { touring = false; $('tour').textContent = 'Scroll for me'; };
  const start = () => { if (touring) return stop(); touring = true; last = 0; pos = scrollY; $('tour').textContent = 'Stop scrolling'; };
  $('tour').onclick = start; $('tour-start').onclick = start;
  ['wheel', 'touchmove', 'keydown'].forEach(n => addEventListener(n, () => touring && stop(), { passive: true }));

  let lastSecond = -1, dayAt = -1;
  function frame(now) {
    if (touring) {
      if (last) { pos += (now - last) * innerHeight / 6500; scrollTo(0, pos); if (pos >= document.documentElement.scrollHeight - innerHeight - 1) stop(); }
      last = now;
    }
    const n = klNow(), s = Math.floor(n.sec), ticked = s !== lastSecond;
    if (ticked) { lastSecond = s; if (!s) hour = cityHour(); if (seen.has('hero')) drawFace($('hero'), state(n, n.min, s)); }
    if (seen.has('mine') && (ticked || (sweep && !quiet) || Math.abs(shown - hour) > .001)) drawMine();
    if (seen.has('scrub') && scrollY !== dayAt) { dayAt = scrollY; drawDay(); }
    requestAnimationFrame(frame);
  }
  const all = () => { const n = klNow(); drawFace($('hero'), state(n, n.min, Math.floor(n.sec))); drawDay(); drawTurn(); drawMine(); };
  addEventListener('resize', all);
  const fonts = ['500 20px Barlow', '400 13px Mono', '20px Michroma', '480 20px RobotoFace'].map(f => document.fonts.load(f));
  Promise.allSettled([...fonts, weave.decode()]).then(() => { all(); requestAnimationFrame(frame); });
}
