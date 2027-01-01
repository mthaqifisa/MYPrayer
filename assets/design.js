// Design your layout: moves and resizes the wording, and turns the result into the code that MYPrayer Face reads.
// Positions, letter shapes and the code must match watchface/source/FaceView.mc and Layout.mc.
{
  const $ = id => document.getElementById(id), clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const ITEMS = ['Line 1', 'Line 2', 'Line 3', 'Hijri date', 'Battery days', '6 o\'clock lines'];
  const FAMILIES = [['text1', 'text2', 'small'], ['text2', 'small'], ['accent', 'small']], BASES = [101, 120, 138], MIDDLE = 93;
  const TOP = 1, HIJRI = 2, DAYS = 4, SIX = 8, SECTIONS = [TOP, TOP, TOP, HIJRI, DAYS, SIX];     // auto-centre switches: lines 1 to 3 share one
  const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const fresh = () => ({ centre: 0, size: Array(6).fill(0), x: Array(6).fill(0), y: Array(6).fill(0) });
  // What the phone settings can hide (FaceView.mc): name here, name in those settings, the wording it belongs to
  const SHOW = [['Line 1', 'custom text 1', 0], ['Line 2', 'custom text 2', 1], ['Line 3', 'custom text 3', 2], ['Hijri date', 'Hijri date', 3],
    ['Coordinates', 'coordinates', 5], ['District and local time', 'district and local time', 5], ['Next prayer', 'next prayer', 5], ['Qibla direction', 'qibla direction', 5]];
  let off = 0;      // one bit for each hidden one. Not part of the code: the watch takes these from its settings. Links carry them after a ~
  const shown = k => !(off >> k & 1);
  let layout = fresh(), item = 0, quiet = false, boxes = [], metrics = {};

  // ---- the code
  const check = v => v.slice(0, 19).reduce((sum, n, i) => sum + (i + 1) * n, 0) % 31;
  function encode(l) {
    const v = [l.centre === 0 ? 10 : l.centre === 15 ? 11 : 16 + l.centre];     // A none, B all, G to Z some
    for (let i = 0; i < 6; i++) { const n = (l.size[i] + 2) * 4096 + (l.x[i] + 30) * 64 + l.y[i] + 30; v.push(n >> 10, n >> 5 & 31, n & 31); }
    v.push(check(v));
    return v.map(n => ALPHABET[n]).join('').replace(/(.{5})(?=.)/g, '$1-');
  }
  function decode(text) {
    const v = [...text.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')].map(ch => ALPHABET.indexOf(ch));
    if (v.length !== 20 || v.includes(-1) || (v[0] !== 10 && v[0] !== 11 && v[0] < 16) || check(v) !== v[19]) return null;
    const l = fresh(); l.centre = v[0] === 10 ? 0 : v[0] === 11 ? 15 : v[0] - 16;
    for (let i = 0; i < 6; i++) {
      const n = v[1 + i * 3] * 1024 + v[2 + i * 3] * 32 + v[3 + i * 3];
      l.size[i] = (n >> 12) - 2; l.x[i] = (n >> 6 & 63) - 30; l.y[i] = (n & 63) - 30;
      if (l.size[i] > 4 || l.x[i] > 30 || l.y[i] > 30) return null;
    }
    return l;
  }

  // ---- the watch's own letters
  const sheets = {}, inked = new Map();
  const fontName = (family, i) => family + (layout.size[i] ? '_' + String(layout.size[i]).replace('-', 'm') : '');
  function sheet(name) {
    if (!sheets[name]) { const im = sheets[name] = new Image(); im.onload = draw; im.src = new URL(`../assets/watch/${name}.png`, location.href).href; }
    return sheets[name];
  }
  function ink(name, colour) {
    const im = sheet(name), key = name + colour;
    if (!im.complete || !im.naturalWidth) return null;
    if (!inked.has(key)) {
      const k = document.createElement('canvas'); k.width = im.naturalWidth; k.height = im.naturalHeight;
      const g = k.getContext('2d'); g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = colour; g.fillRect(0, 0, k.width, k.height);
      inked.set(key, k);
    }
    return inked.get(key);
  }
  const glyphs = (name, text) => [...text].map(ch => metrics[name].glyphs[ch]).filter(Boolean);
  const width = (name, text) => glyphs(name, text).reduce((w, g) => w + g[6], 0);
  // align: 0 left, .5 centre. Draws from the top of the line, like the watch.
  function write(c, i, name, text, x, top, align, colour) {
    if (!text) return;
    const w = width(name, text), art = ink(name, colour), left = Math.round(x - w * align); top = Math.round(top);
    const box = boxes[i] || (boxes[i] = [999, 999, 0, 0]), m = metrics[name];
    boxes[i] = [Math.min(box[0], left), Math.min(box[1], top + m.height * .15), Math.max(box[2], left + w), Math.max(box[3], top + m.height * .92)];
    if (!art) return;
    let at = left; c.imageSmoothingQuality = 'high';
    for (const [sx, sy, gw, gh, ox, oy, step] of glyphs(name, text)) { if (gw && gh) c.drawImage(art, sx * 3, sy * 3, gw * 3, gh * 3, at + ox, top + oy, gw, gh); at += step; }
  }
  const lines = () => ['t0', 't1', 't2'].map((id, i) => shown(i) ? $(id).value : '');
  const fitting = (text, i) => FAMILIES[i].map(f => fontName(f, i)).find((n, k, all) => k === all.length - 1 || width(n, text) <= 220);
  function topShift() {
    if (!(layout.centre & TOP)) return 0;
    let top = null, bottom = 0;
    lines().forEach((text, i) => { if (!text) return; bottom = BASES[i]; if (top === null) top = bottom - metrics[fitting(text, i)].base * .75; });
    return top === null ? 0 : Math.round(227 - MIDDLE - (top + bottom) / 2);
  }
  function custom(c, i, colour) {
    const text = lines()[i]; if (!text) return;
    const n = fitting(text, i); write(c, i, n, text, 227 + layout.x[i], BASES[i] + topShift() + layout.y[i] - metrics[n].base, .5, colour);
  }
  function block(c, texts, middle, gap, colour) {
    const n = fontName('info', 5); gap += layout.size[5] * 1.3;
    if (layout.centre & SIX) middle = 227 + MIDDLE;
    const y = middle + layout.y[5] - gap * (texts.length - 1) / 2;
    texts.forEach((t, k) => write(c, 5, n, t, 227 + layout.x[5], Math.round(y + k * gap) - metrics[n].height / 2, .5, colour));
  }

  // ---- drawing: 10:10 on an ordinary day in Kuala Lumpur
  // What the visitor chose to see. Names are the watch's own (PrayerData.mc); one language covers prayers and Hijri months.
  const now = { minutes: 610, sec: null, gmt: 10, text: ['', '', ''], lines: [] };
  const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const PRAYERS = [['Subuh', 'Zohor', 'Asar', 'Maghrib', 'Isyak'], ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']], TIMES = ['06:05', '13:17', '16:41', '19:15', '20:30'];
  const HIJRI_MONTHS = [Hijri.names, ['Muharram', 'Safar', 'Rabi I', 'Rabi II', 'Jumada I', 'Jumada II', 'Rajab', 'Shaban', 'Ramadan', 'Shawwal', 'Dhul Qadah', 'Dhul Hijjah']];
  const today = new Date(), year = today.getFullYear(), upTo = n => Array.from({ length: n }, (_, i) => i + 1);
  // Fills a dropdown and keeps the choice, or the nearest one left
  const fill = (id, names, first, pick) => { const s = $(id), v = pick ?? +s.value; s.replaceChildren(...names.map((n, i) => new Option(n, i + first))); s.value = Math.min(v, names.length - 1 + first); };
  PRAYERS.forEach((names, l) => { const g = document.createElement('optgroup'); g.label = ['Malay names', 'English names'][l]; g.append(...names.map((n, i) => new Option(n, l * 5 + i))); $('prayer').append(g); });
  $('prayer').value = 1;
  fill('month', MONTHS, 0, today.getMonth()); fill('date', upTo(31), 1, today.getDate()); 
  const [hijriDay, hijriMonth] = Hijri.on(year, today.getMonth() + 1, today.getDate()) || [18, 6];
  fill('hijri-date', upTo(30), 1, hijriDay); fill('hijri-month', HIJRI_MONTHS[0], 0, hijriMonth);
  let LINES, hijri, left;
  function sample() {
    const m = +$('month').value, days = new Date(year, m + 1, 0).getDate(), p = +$('prayer').value, language = p < 5 ? 0 : 1, charge = +$('battery').value;
    if ($('date').length !== days) fill('date', upTo(days), 1);
    if ($('hijri-month').options[0].text !== HIJRI_MONTHS[language][0]) fill('hijri-month', HIJRI_MONTHS[language], 0);
    const d = +$('date').value, n = Math.round(charge / 10);
    Object.assign(now, { day: WEEKDAYS[new Date(year, m, d).getDay()], date: String(d), month: MONTHS[m].toUpperCase(), battery: charge });
    hijri = `${$('hijri-date').value} ${HIJRI_MONTHS[language][$('hijri-month').value]}`; left = n + (n === 1 ? ' Day' : ' Days'); $('charge').textContent = charge + '%';
    LINES = ['3.1412° N, 101.6865° E', `${$('town').value.trim()} 10:10H`.trim(), `${PRAYERS[language][p % 5]} ${TIMES[p % 5]}H`, 'Qibla 292.5°'];
  }
  function lit(c) {
    custom(c, 0, '#eedcbe'); custom(c, 1, '#c1b195'); custom(c, 2, '#e28528');
    const small = i => fontName('small', i), half = i => metrics[small(i)].height / 2;
    if (shown(3)) write(c, 3, small(3), hijri, (layout.centre & HIJRI ? 351.5 : 313) + layout.x[3], 271 + layout.y[3] - half(3), layout.centre & HIJRI ? .5 : 0, '#d6c8ac');
    write(c, 4, small(4), left, (layout.centre & DAYS ? 227 - MIDDLE : 98) + layout.x[4], 226 + layout.y[4] - half(4), layout.centre & DAYS ? .5 : 0, '#d6c8ac');
    block(c, LINES.filter((_, k) => shown(4 + k)), 360, 18, '#dee0e1');
  }
  function dim(c) {
    custom(c, 0, '#776e5f'); custom(c, 1, '#5b5446');
    block(c, LINES.filter((_, k) => (k === 1 || k === 2) && shown(4 + k)), 355.5, 19, '#787878');
    words(c, now.day, 313, 228.5, '500 22.2px Barlow', '#9b8c73', 'left', 'middle', '.5px'); words(c, now.date, 380, 228.5, '500 22.2px Barlow', '#9b8c73', 'center', 'middle', '.5px');
  }
  let queued = false;
  function draw() {
    if (queued) return; queued = true;
    requestAnimationFrame(() => {
      queued = false; if (!metrics.info) return;
      boxes = []; (quiet ? drawQuiet : drawFace)($('dial'), Object.assign({}, now, { wording: quiet ? dim : lit }));
      const b = boxes[item]; if (!b) return;
      const c = $('dial').getContext('2d'); c.strokeStyle = '#e18323'; c.lineWidth = 1.2; c.setLineDash([4, 3]);
      c.beginPath(); c.roundRect(b[0] - 5, b[1] - 2, b[2] - b[0] + 10, b[3] - b[1] + 4, 4); c.stroke(); c.setLineDash([]);
    });
  }

  // ---- controls
  const signed = v => (v > 0 ? '+' : '') + v;
  const away = (v, minus, plus) => v ? `${Math.abs(v)} ${v < 0 ? minus : plus}` : '';
  function show() {
    sample();
    [...$('items').children].forEach((b, i) => b.setAttribute('aria-pressed', i === item));
    $('size').textContent = layout.size[item] ? `${signed(layout.size[item])} px` : 'Original';
    $('place').textContent = [away(layout.x[item], 'left', 'right'), away(layout.y[item], 'up', 'down')].filter(Boolean).join(', ') || 'Original';
    $('smaller').disabled = layout.size[item] <= -2; $('bigger').disabled = layout.size[item] >= 4;
    $('centre').setAttribute('aria-pressed', !!(layout.centre & SECTIONS[item])); $('centre').textContent = item < 3 ? 'Auto-centre lines 1 to 3' : 'Auto-centre'; $('quiet').setAttribute('aria-pressed', quiet);
    const mine = SHOW.map((s, k) => [s[2], k]).filter(([i, k]) => i === item && (!quiet || k !== 4 && k !== 7)).map(([, k]) => k);      // coordinates and qibla are never on the dim screen
    [...$('switches').querySelectorAll('input')].forEach((box, k) => { box.checked = shown(k); });
    const flips = SHOW.filter((_, k) => !shown(k)).map(s => s[1]);
    $('flip').hidden = !flips.length; $('flips').textContent = flips.join(', ');
    $('hidden').textContent = mine.length && !mine.some(shown) ? `You've hidden ${item === 5 ? 'these lines' : 'this'}. Switch ${item === 5 ? 'them' : 'it'} back on under "Show or hide".` : quiet && ![0, 1, 5].includes(item) ? `${ITEMS[item]} doesn't show when your wrist is down.` : item < 3 && !lines()[item] ? 'This line is empty. Type some words under "Make it look like your watch".' : '';
    const code = encode(layout); $('code').value = code; $('copy').textContent = 'Copy code'; $('copy-link').textContent = 'Copy link'; $('said').textContent = '';
    const tail = off ? '~' + off.toString(16) : '', plain = code === encode(fresh());
    history.replaceState(null, '', plain && !off ? location.pathname : '#' + (plain ? '' : code) + tail);
    draw();
  }
  ITEMS.forEach((name, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.onclick = () => { item = i; show(); }; $('items').append(b); });
  SHOW.forEach(([name], k) => {
    const l = document.createElement('label'), box = document.createElement('input'); box.type = 'checkbox'; box.checked = true;
    box.onchange = () => { off ^= 1 << k; if (box.checked) item = SHOW[k][2]; show(); }; l.append(box, name); $('switches').append(l);
  });
  const grow = d => { layout.size[item] = clamp(layout.size[item] + d, -2, 4); show(); };
  const move = (dx, dy) => { layout.x[item] = clamp(layout.x[item] + dx, -30, 30); layout.y[item] = clamp(layout.y[item] + dy, -30, 30); show(); };
  $('smaller').onclick = () => grow(-1); $('bigger').onclick = () => grow(1);
  for (const [id, dx, dy] of [['left', -1, 0], ['right', 1, 0], ['up', 0, -1], ['down', 0, 1]]) {
    let timer; const b = $(id), stop = () => clearInterval(timer);
    b.onclick = () => move(dx, dy);
    b.onpointerdown = () => { stop(); timer = setTimeout(() => { timer = setInterval(() => move(dx, dy), 70); }, 400); };
    b.onpointerup = b.onpointerleave = b.onpointercancel = stop;
  }
  // Centres the chosen section only, from its exact middle. Switching it off puts the words back where they were.
  const before = {};
  $('centre').onclick = () => {
    const s = SECTIONS[item], on = !(layout.centre & s);
    layout.centre ^= s;
    if (on) before[s] = [[...layout.x], [...layout.y]];
    SECTIONS.forEach((t, i) => { if (t === s && (on || before[s])) { layout.x[i] = on ? 0 : before[s][0][i]; layout.y[i] = on ? 0 : before[s][1][i]; } });
    show();
  };
  $('quiet').onclick = () => { quiet = !quiet; show(); };
  $('reset-one').onclick = () => { layout.centre &= ~SECTIONS[item]; layout.size[item] = layout.x[item] = layout.y[item] = 0; show(); };
  $('reset-all').onclick = () => { layout = fresh(); off = 0; show(); };
  ['t0', 't1', 't2', 'date', 'month', 'hijri-date', 'hijri-month', 'town', 'prayer', 'battery'].forEach(id => { $(id).oninput = show; });

  // Drag the wording on the dial itself
  let grab = null; const dial = $('dial');
  const spot = e => { const b = dial.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * 454, (e.clientY - b.top) / b.height * 454]; };
  const hit = ([x, y]) => boxes.reduce((best, b, i) => { if (!b) return best; const d = Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3])); return d < best[1] ? [i, d] : best; }, [-1, 14])[0];
  dial.onpointerdown = e => { const p = spot(e), i = hit(p); if (i < 0) return; item = i; grab = [p, layout.x[i], layout.y[i]]; dial.setPointerCapture(e.pointerId); show(); };
  dial.onpointermove = e => {
    if (!grab) { dial.style.cursor = hit(spot(e)) < 0 ? '' : 'grab'; return; }
    const p = spot(e); layout.x[item] = clamp(Math.round(grab[1] + p[0] - grab[0][0]), -30, 30); layout.y[item] = clamp(Math.round(grab[2] + p[1] - grab[0][1]), -30, 30); show();
  };
  dial.onpointerup = dial.onpointercancel = () => { grab = null; };
  dial.addEventListener('touchstart', e => { const t = e.touches[0]; if (hit(spot(t)) >= 0) e.preventDefault(); }, { passive: false });     // drag the words, or scroll the page from anywhere else
  dial.onkeydown = e => { const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (k) { e.preventDefault(); move(...k); } };

  async function copy(button, text, said) {
    try { await navigator.clipboard.writeText(text); } catch {
      const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select();
      const ok = document.execCommand('copy'); t.remove(); if (!ok) { $('said').textContent = 'Your browser blocked copying. Select the code and copy it yourself.'; return; }
    }
    $('copy').textContent = 'Copy code'; $('copy-link').textContent = 'Copy link'; $(button).textContent = 'Copied'; $('said').textContent = said;
  }
  $('copy').onclick = () => copy('copy', $('code').value, off ? 'Now paste it in the Connect IQ app, and switch off the words you hid.' : 'Now paste it in the Connect IQ app.');
  $('copy-link').onclick = () => copy('copy-link', `${location.origin}${location.pathname}#${$('code').value}${off ? '~' + off.toString(16) : ''}`, 'Now send the link to your friend.');
  $('code').onfocus = () => $('code').select();
  $('load').onsubmit = e => {
    e.preventDefault(); const text = $('old').value, l = read(text.split('#').pop(), text.includes('#') || text.includes('~'));      // a pasted link works too; a bare code says nothing about what is hidden
    $('load-said').textContent = l ? 'This is that layout. Change anything you like.' : 'That code isn\'t complete. Copy all 20 letters and numbers.';
    if (l) show();
  };
  // "CODE", "CODE~hidden" or "~hidden" (the original layout)
  function read(text, whole) {
    const [code, bits = ''] = text.trim().split('~'), l = code ? decode(code) : bits ? fresh() : null;
    if (!l || (bits && !/^[0-9a-f]{1,2}$/i.test(bits))) return null;
    layout = l; if (whole) off = bits ? parseInt(bits, 16) : 0;
    return l;
  }
  const open = () => { try { return read(decodeURIComponent(location.hash.slice(1)), true); } catch { return null; } };
  open(); addEventListener('hashchange', () => { if (open()) show(); });
  addEventListener('resize', draw);
  weave.addEventListener('load', draw);
  fetch('../assets/watch/fonts.json').then(r => r.json()).then(m => { metrics = m; show(); }).catch(() => { $('hidden').textContent = 'The preview could not load. Check your connection and reload the page.'; });
  Promise.allSettled(['500 20px Barlow', '20px Michroma', '400 13px RobotoFace'].map(f => document.fonts.load(f))).then(draw);
  globalThis.layoutCode = { encode, decode };
}
