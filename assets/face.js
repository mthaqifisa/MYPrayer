// Draws the MYPrayer watch face and compass on a canvas, from the same measurements as the real one.
const S = 227 / 350, TAU = Math.PI * 2, rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const weave = new Image();
weave.src = new URL('weave.jpg', document.currentScript.src).href;

const Prayer = {
  names: ['Subuh', 'Syuruk', 'Zohor', 'Asar', 'Maghrib', 'Isyak'],
  // Same sums as the watch: 18 degree Subuh and Isyak, Shafi Asar, 2 safety minutes
  times(date, lat, lon, tz) {
    const n = Date.UTC(date.y, date.m - 1, date.d) / 864e5 - 10957 - lon / 360;
    const sun = n => {
      const g = rad(357.529 + .98560028 * n), q = 280.459 + .98564736 * n;
      const l = rad(q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)), e = rad(23.439 - .00000036 * n);
      const t = q / 15 - deg(Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l))) / 15;
      return [deg(Math.asin(Math.sin(e) * Math.sin(l))), t - 24 * Math.floor((t + 12) / 24)];
    };
    const angle = (a, dec) => deg(Math.acos((-Math.sin(rad(a)) - Math.sin(rad(dec)) * Math.sin(rad(lat))) / (Math.cos(rad(dec)) * Math.cos(rad(lat))))) / 15;
    const noon = 12 + tz - lon / 15 - sun(n)[1], am = sun(n - .25)[0], pm = sun(n + .25)[0];
    const asar = -deg(Math.atan(1 / (1 + Math.tan(rad(Math.abs(lat - pm))))));
    const up = h => Math.ceil(h * 60) + 2;
    return [up(noon - angle(18, am)), Math.floor((noon - angle(.833, am)) * 60), up(noon), up(noon + angle(asar, pm)), up(noon + angle(.833, pm)), up(noon + angle(18, pm))];
  },
  // [index, minute of the day, minutes left]
  next(t, now) {
    for (let i = 0; i < 6; i++) if (i !== 1 && t[i] > now) return [i, t[i], t[i] - now];
    return [0, t[0], t[0] + 1440 - now];
  },
  qibla(lat, lon) {
    const d = rad(39.826206 - lon);
    return (deg(Math.atan2(Math.sin(d), Math.cos(rad(lat)) * Math.tan(rad(21.422487)) - Math.sin(rad(lat)) * Math.cos(d))) + 360) % 360;
  }
};
// Hijri dates from JAKIM's published calendar: the day each month starts, from 1 Rejab 1448. Add a year when JAKIM publishes it.
const Hijri = {
  names: ['Muharam', 'Safar', 'Rab. Awal', 'Rab. Akhir', 'Jmd. Awal', 'Jmd. Akhir', 'Rejab', 'Syaaban', 'Ramadan', 'Syawal', 'Zulkaedah', 'Zulhijah'],
  starts: ['2026-12-11', '2027-01-10', '2027-02-08', '2027-03-10', '2027-04-09', '2027-05-08', '2027-06-06', '2027-07-06', '2027-08-04', '2027-09-02', '2027-10-02', '2027-10-31', '2027-11-30', '2027-12-29'].map(s => Date.parse(s) / 864e5),
  // [day, month from 0], or null outside the calendar above
  on(y, m, d) {
    const n = Date.UTC(y, m - 1, d) / 864e5, i = this.starts.findLastIndex(s => s <= n), day = n - this.starts[i] + 1;
    return i < 0 || day > 30 ? null : [day, (6 + i) % 12];
  },
  text(y, m, d) { const h = this.on(y, m, d); return h ? `${h[0]} ${this.names[h[1]]}` : ''; }
};
const two = n => String(n).padStart(2, '0');
const hhmm = m => { m = (Math.floor(m) + 1440) % 1440; return two(Math.floor(m / 60)) + ':' + two(m % 60); };

// Sizes a canvas for the screen and gives a context in watch pixels (454 x 454)
function face(canvas) {
  const w = Math.round(canvas.clientWidth * Math.min(Math.max(devicePixelRatio || 1, +canvas.dataset.sharp || 1), 2.5)) || 454;
  if (canvas.width !== w) canvas.width = canvas.height = w;
  const c = canvas.getContext('2d');
  c.setTransform(w / 454, 0, 0, w / 454, 0, 0);
  c.clearRect(0, 0, 454, 454);
  c.globalAlpha = 1;
  return c;
}
const at = (r, a) => [227 + r * Math.sin(rad(a)), 227 - r * Math.cos(rad(a))];
function words(c, text, x, y, font, colour, align = 'center', base = 'middle', gap = '0px') {
  c.font = font; c.fillStyle = colour; c.textAlign = align; c.textBaseline = base;
  if ('letterSpacing' in c) c.letterSpacing = gap;
  c.fillText(text, x, y);
}
function tick(c, a, r0, r1, w) {
  c.lineWidth = w; c.beginPath(); c.moveTo(...at(r0, a)); c.lineTo(...at(r1, a)); c.stroke();
}
function ringText(c, text, r, a, h, wmax, bold) {
  c.save(); c.translate(...at(r, a)); c.rotate(rad(a > 100 && a < 260 ? a + 180 : a));
  c.font = '100px Michroma'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  const m = c.measureText(text), cap = m.actualBoundingBoxAscent + bold, k = h / cap;
  const w = (m.width + bold) * k;
  c.scale(k * (wmax && w > wmax ? wmax / w : 1), k);
  c.lineWidth = bold; c.lineJoin = 'round';
  c.fillText(text, 0, cap / 2 - bold / 2); if (bold) c.strokeText(text, 0, cap / 2 - bold / 2);
  c.restore();
}
function shape(c, a, pts, colour, alpha = 1, dx = 0, dy = 0) {
  const s = Math.sin(rad(a)) * S, k = Math.cos(rad(a)) * S;
  c.globalAlpha = alpha; c.fillStyle = colour; c.beginPath();
  pts.forEach(([u, v], i) => c[i ? 'lineTo' : 'moveTo'](227 + dx + u * s + v * k, 227 + dy - u * k + v * s));
  c.closePath(); c.fill(); c.globalAlpha = 1;
}
const LUME = '#f9eacd', ORANGE = '#e18323', STEEL = '#30302e';
function baton(c, a, tip) {
  const whole = [[0, -16], [0, 16], [44, 19], [tip - 37, 19], [tip + 4, 0], [tip - 37, -19], [44, -19]];
  shape(c, a, whole, '#000', .43, 1.5, 2.5);
  const parts = [[[0, -16], [0, 16], [44, 19], [44, -19]], [[44, 13], [44, 19], [tip - 37, 19], [tip + 4, 0], [tip - 4, 0], [tip - 39, 13]], [[44, -13], [44, -19], [tip - 37, -19], [tip + 4, 0], [tip - 4, 0], [tip - 39, -13]]];
  parts.forEach(p => shape(c, a, p, '#383833', .7));
  shape(c, a, [[44, -13], [44, 13], [tip - 39, 13], [tip - 4, 0], [tip - 39, -13]], LUME, .7);
}
// Shrinks long text to the space there is, like the watch
function fit(c, text, y, size, weight, colour, wide, gap) {
  if (!text) return;
  c.save(); c.translate(227, y); c.scale(wide, 1);
  let s = size; c.font = `${weight} ${s}px RobotoFace`;
  if ('letterSpacing' in c) c.letterSpacing = gap + 'px';
  const w = c.measureText(text).width * wide; if (w > 220) s *= 220 / w;
  words(c, text, 0, 0, `${weight} ${s}px RobotoFace`, colour, 'center', 'alphabetic', gap + 'px');
  c.restore();
}

// t: {minutes, sec, gmt (hour on the 24-hour ring), day, date, month, hijri, lines[4], text[3], colour, battery}
function drawFace(canvas, t) {
  const c = face(canvas), hour = (t.minutes / 720) * 360, minute = (t.minutes % 60) * 6;
  c.save(); c.beginPath(); c.arc(227, 227, 227, 0, TAU); c.clip();
  c.fillStyle = '#0a0a0a'; c.fillRect(0, 0, 454, 454);
  if (weave.complete && weave.naturalWidth) {
    c.save(); c.beginPath(); c.arc(227, 227, 202.5, 0, TAU); c.clip(); c.drawImage(weave, 0, 0, 454, 454); c.restore();
  }
  c.strokeStyle = '#040404'; c.lineWidth = 3; c.beginPath(); c.arc(227, 227, 202.5, 0, TAU); c.stroke();
  c.fillStyle = c.strokeStyle = '#beb199';
  for (let h = 1; h <= 24; h++) { ringText(c, two(h), 332.5 * S, h * 15, 20.5 * S, 40 * S, 14); tick(c, h * 15 + 7.5, 320 * S, 345 * S, 2.1); }
  for (let m = 1; m <= 60; m++) {
    if (m % 5) tick(c, m * 6, 288 * S, 306 * S, 1.9); else ringText(c, two(m), 299 * S, m * 6, 14 * S, 29 * S, 10);
    for (let k = 1; k < 4; k++) { const a = m * 6 + k * 1.5; if (Math.abs(a - Math.round(a / 30) * 30) > 3.2) tick(c, a, 297 * S, 306 * S, 1); }
  }
  // battery
  const g = c.createLinearGradient(0, 278, 0, 176);
  g.addColorStop(0, '#c42214'); g.addColorStop(.4, '#ea6224'); g.addColorStop(1, '#f7c23e');
  c.lineWidth = 10; c.strokeStyle = '#1a212b'; c.beginPath(); c.arc(227, 227, 172.8, rad(162), rad(198)); c.stroke();
  c.strokeStyle = g; c.beginPath(); c.arc(227, 227, 172.8, rad(162), rad(162 + .36 * t.battery)); c.stroke();
  for (let p = 0; p <= 100; p += 10) {
    c.strokeStyle = p % 50 ? (p < t.battery ? '#2a1408' : '#b9ad95') : LUME;
    tick(c, 252 + p * .36, p % 50 ? 170 : 164, p % 50 ? 176 : 178, p % 50 ? 1 : 2.4);
  }
  [0, 50, 100].forEach(p => { const a = rad(162 + p * .36); words(c, p + '%', 227 + 250 * S * Math.cos(a), 227 + 250 * S * Math.sin(a), '400 12.6px RobotoFace', '#d6c8ac', 'left'); });
  if (!t.wording) words(c, Math.round(t.battery / 10) + ' Days', 98, 227, '400 12.6px RobotoFace', '#d6c8ac', 'left');
  // date
  c.fillStyle = '#0a0a0a'; c.strokeStyle = '#3e3e3e'; c.lineWidth = 1.2; c.beginPath(); c.roundRect(306, 212, 91, 31, 4.5); c.fill(); c.stroke();
  c.fillStyle = '#323232'; c.fillRect(363, 213, 1, 29);
  words(c, t.day, 313, 228.5, '500 22.2px Barlow', LUME, 'left', 'middle', '.5px');
  words(c, t.date, 380, 228.5, '500 22.2px Barlow', LUME, 'center', 'middle', '.5px');
  words(c, t.month, 313, 255.5, '500 15.6px Barlow', '#d6c8ac', 'left');
  if (!t.wording && t.hijri) words(c, t.hijri, 313, 272, '400 12.6px RobotoFace', '#d6c8ac', 'left');
  if (t.wording) t.wording(c); else {      // the design page draws the wording itself
  fit(c, t.text[0], 101, 19.7, 480, '#eedcbe', 1.2, .9);
  fit(c, t.text[1], 120, 15.2, 560, '#c1b195', 1, .6);
  fit(c, t.text[2], 138, 13.8, 400, t.colour, 1, .5);
  t.lines.forEach((l, i) => words(c, l, 227, 334 + i * 18, '400 13.4px Mono', '#dee0e1'));
  }
  // hands
  const G = t.gmt * 15;
  shape(c, G, [[0, -6], [0, 6], [196, 6], [196, -6]], STEEL, .7);
  shape(c, G, [[196, -6], [196, 6], [252, 6], [252, -6]], ORANGE, .7);
  [[[252, -32], [252, 32], [258, 19], [258, -19]], [[252, 32], [301, 0], [288, 0], [258, 19]], [[252, -32], [301, 0], [288, 0], [258, -19]]].forEach(p => shape(c, G, p, ORANGE, .7));
  shape(c, G, [[258, -19], [258, 19], [288, 0]], LUME, .7);
  baton(c, hour, 210); baton(c, minute, 297);
  if (t.sec != null) {
    const a = t.sec * 6;
    shape(c, a, [[-73, -6.8], [-73, 6.8], [0, 6.8], [0, -6.8]], '#3f3f3c', .7);
    shape(c, a, [[0, -3], [0, 3], [246, 3], [246, -3]], '#343432', .7);
    shape(c, a, [[246, -3], [246, 3], [315, 2.8], [315, -2.8]], ORANGE, .7);
  }
  [[18, '#2b2d2a'], [12.5, '#3a3d3a'], [5, '#0b0b0b']].forEach(([r, f]) => { c.fillStyle = f; c.beginPath(); c.arc(227, 227, r, 0, TAU); c.fill(); });
  c.restore();
}

function drawQuiet(canvas, t) {
  const c = face(canvas);
  c.fillStyle = '#000'; c.beginPath(); c.arc(227, 227, 227, 0, TAU); c.fill();
  c.fillStyle = c.strokeStyle = '#706654';
  for (let h = 1; h <= 12; h++) ringText(c, String(h), 332.5 * S, h * 30, 18.5 * S, 0, 3);
  c.fillStyle = c.strokeStyle = '#5c5445';
  for (let m = 1; m <= 60; m++) if (m % 5) tick(c, m * 6, 289 * S, 305 * S, 1.2); else ringText(c, two(m), 298 * S, m * 6, 12.5 * S, 0, 1);
  if (t.wording) t.wording(c); else {
  fit(c, t.text[0], 101, 19.7, 480, '#776e5f', 1.2, .9); fit(c, t.text[1], 120, 15.2, 560, '#5b5446', 1, .6);
  words(c, t.lines[1], 227, 347, '400 13.4px Mono', '#787878'); words(c, t.lines[2], 227, 366, '400 13.4px Mono', '#787878');
  words(c, t.day, 313, 228.5, '500 22.2px Barlow', '#9b8c73', 'left', 'middle', '.5px'); words(c, t.date, 380, 228.5, '500 22.2px Barlow', '#9b8c73', 'center', 'middle', '.5px');
  }
  c.strokeStyle = '#94866b'; c.lineWidth = 2; c.lineJoin = 'round';
  [[t.minutes / 2, 208], [(t.minutes % 60) * 6, 297]].forEach(([a, tip]) => {
    const s = Math.sin(rad(a)) * S, k = Math.cos(rad(a)) * S; c.beginPath();
    [[14, 10], [tip - 46, 13], [tip, 0], [tip - 46, -13], [14, -10]].forEach(([u, v], i) => c[i ? 'lineTo' : 'moveTo'](227 + u * s + v * k, 227 - u * k + v * s));
    c.stroke();
  });
  c.beginPath(); c.arc(227, 227, 9, 0, TAU); c.stroke();
}

function drawCompass(canvas, heading, q) {
  const c = face(canvas), off = ((q - heading + 540) % 360) - 180, hit = Math.abs(off) < 5, main = hit ? '#4caf6a' : '#e28528';
  c.fillStyle = '#000'; c.beginPath(); c.arc(227, 227, 227, 0, TAU); c.fill();
  for (let a = 0; a < 360; a += 15) if (a % 90) { c.strokeStyle = a % 45 ? '#6a6458' : '#d6c8ac'; tick(c, a - heading, 196, 216, a % 45 ? 2 : 4); }
  ['N', 'E', 'S', 'W'].forEach((n, i) => { const [x, y] = at(203, i * 90 - heading); words(c, n, x, y + 1, '500 34px Barlow', i ? '#e6dcc8' : '#e03a3a'); });
  c.strokeStyle = hit ? '#4caf6a' : '#35312a'; c.lineWidth = 3; c.beginPath(); c.arc(227, 227, 178, 0, TAU); c.stroke();
  shape(c, off, [[168 / S, 0], [118 / S, 34 / S], [128 / S, 0], [118 / S, -34 / S]], main);
  words(c, 'Qiblat ' + q.toFixed(1) + '°', 227, 181, '500 26px Barlow', '#d6c8ac');
  words(c, (hit ? 0 : Math.floor(Math.abs(off))) + '°', 233, 231, '500 64px Barlow', main);
  words(c, hit ? 'Facing qiblat' : off > 0 ? 'Turn right' : 'Turn left', 227, 281, '500 26px Barlow', main);
  return hit;
}
