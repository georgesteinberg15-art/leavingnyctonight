// The "subway station" look for the nightly video (1080 x 1920). Loaded after app.js by
// scripts/render-look.mjs; uses its data (state, CROSSINGS, crossingAt, buildBulletin…).
//
//   const vid = await prepareSubwayVideo({ words, voiceEnd });  vid.drawAt(seconds)
//
// words = [{ text, start, end }] in seconds, from ElevenLabs' character timings: the caption
// sign lights up each word as it's read, and the map moves to each road as it's named.

const SW = 1080, SH = 1920;
const POSTER = { x: 60, y: 500, w: 960, h: 900 };
const SUBWAY_BOUNDS = [[-74.21, 40.578], [-73.69, 40.925]];
const INK = '#f6f5f0', ENAMEL = '#111214', DIM = '#74777d';
const TRAFFIC = { g: '#2f9e5b', y: '#f0a91b', r: '#e2452f', rr: '#8f1524', na: '#a7a79f' };
// Our own two-letter codes for the ways out (not subway lines).
const BULLETS = {
  'Lincoln Tunnel': ['LT', '#7a3f98'], 'George Washington Br.': ['GW', '#1f6fb5'], 'Brooklyn-Battery Tunnel': ['BT', '#0f8b8d'],
  'Brooklyn Bridge': ['BB', '#8a5a2b'], 'Queens-Midtown Tunnel': ['QM', '#5b54c4'], 'RFK Bridge': ['RK', '#c2417c'],
  'GWB from the Bronx': ['CB', '#1f6fb5'], 'Major Deegan north': ['MD', '#4d5b6a'], Verrazzano: ['VZ', '#0b6e99'],
  'Bayonne Bridge': ['BY', '#6b6f2a'], 'Long Island': ['LI', '#2d4b9b'], 'Throgs Neck': ['TN', '#8b3a62'],
};

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const font = (size, weight = 700) => `${weight} ${size}px Inter, "Helvetica Neue", Arial, sans-serif`;
const newCanvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
const clockText = (min) => { const h = Math.floor(min / 60); return `${((h + 11) % 12) + 1}:${String(Math.floor(min % 60)).padStart(2, '0')}`; };

function mixHex(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], t))).join(',')})`;
}
const trafficHex = (ratio) => (ratio == null ? TRAFFIC.na : ratio >= 0.75 ? TRAFFIC.g : ratio >= 0.5 ? TRAFFIC.y : ratio >= 0.25 ? TRAFFIC.r : TRAFFIC.rr);

// ---------- station parts ----------
function tileWall() {
  const c = newCanvas(SW, SH), g = c.getContext('2d'), rand = rng(7);
  g.fillStyle = '#aaa698'; g.fillRect(0, 0, SW, SH);
  const tw = 120, th = 60, gap = 3;
  for (let row = 0, y = 0; y < SH; row++, y += th) {
    for (let x = row % 2 ? -tw / 2 : 0; x < SW; x += tw) {
      const l = 88 + rand() * 4.5, hue = 42 + rand() * 8;
      const fill = g.createLinearGradient(x, y, x + tw * 0.4, y + th);
      fill.addColorStop(0, `hsl(${hue} 22% ${l + 3}%)`);
      fill.addColorStop(1, `hsl(${hue} 16% ${l - 5}%)`);
      g.fillStyle = fill; g.beginPath(); g.roundRect(x + gap / 2, y + gap / 2, tw - gap, th - gap, 5); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x + 7, y + 5); g.lineTo(x + tw - 9, y + 5); g.stroke();
      g.strokeStyle = 'rgba(70,62,45,.16)';
      g.beginPath(); g.moveTo(x + 7, y + th - 5); g.lineTo(x + tw - 9, y + th - 5); g.stroke();
    }
  }
  // mosaic bands
  mosaicBand(g, 0, 1740, SW, 84, rand);
  // light from above, dark toward the platform
  const v = g.createLinearGradient(0, 0, 0, SH);
  v.addColorStop(0, 'rgba(255,246,220,.20)'); v.addColorStop(0.35, 'rgba(60,50,30,.05)'); v.addColorStop(1, 'rgba(25,22,18,.42)');
  g.fillStyle = v; g.fillRect(0, 0, SW, SH);
  const r = g.createRadialGradient(SW / 2, 760, 500, SW / 2, 860, 1250);
  r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(20,16,10,.34)');
  g.fillStyle = r; g.fillRect(0, 0, SW, SH);
  return c;
}

const MOSAIC = { green: [164, 42, 24], cream: [42, 42, 86], ochre: [38, 68, 48], blue: [205, 48, 27], rust: [14, 56, 40] };
function chip(g, x, y, s, tone, rand) {
  const [h, sat, l] = MOSAIC[tone];
  g.fillStyle = `hsl(${h + rand() * 10 - 5} ${sat + rand() * 10 - 5}% ${l + rand() * 11 - 5.5}%)`;
  g.fillRect(x + 0.6, y + 0.6, s - 1.5 + rand() * 0.5, s - 1.5 + rand() * 0.5);
}
function mosaicBand(g, x0, y0, w, h, rand) {
  const s = 12, rows = Math.round(h / s);
  g.fillStyle = '#5d594e'; g.fillRect(x0, y0, w, h);
  for (let r = 0; r < rows; r++) for (let c = 0; c * s < w; c++) {
    const edge = r === 0 || r === rows - 1, d = Math.abs((c % 12) - 5.5) + Math.abs(r - (rows - 1) / 2);
    chip(g, x0 + c * s, y0 + r * s, s, edge ? 'ochre' : d < 2.2 ? 'rust' : d < 3.4 ? 'cream' : 'green', rand);
  }
}
// Station-name tablet: the weekday laid out in little tiles.
function mosaicTablet(text) {
  const s = 8, cols = 118, rows = 46, c = newCanvas(cols * s, rows * s), g = c.getContext('2d'), rand = rng(21);
  const mask = newCanvas(cols * 4, rows * 4), m = mask.getContext('2d', { willReadFrequently: true });
  m.textAlign = 'center'; m.textBaseline = 'alphabetic'; m.fillStyle = '#fff';
  let size = 110;
  do { m.font = font(--size, 800); } while (m.measureText(text).width > (cols - 20) * 4);
  const b = m.measureText(text);
  m.fillText(text, mask.width / 2, mask.height / 2 + (b.actualBoundingBoxAscent - b.actualBoundingBoxDescent) / 2);
  const px = m.getImageData(0, 0, mask.width, mask.height).data;
  g.fillStyle = '#4b483f'; g.fillRect(0, 0, c.width, c.height);
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    let a = 0;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) a += px[((r * 4 + i) * mask.width + k * 4 + j) * 4 + 3];
    const e = Math.min(r, k, rows - 1 - r, cols - 1 - k);
    const tone = a / 16 > 118 ? 'cream' : e < 1 ? 'cream' : e < 3 ? 'ochre' : e < 4 ? 'cream' : e < 5 ? 'rust' : 'blue';
    chip(g, k * s, r * s, s, tone, rand);
  }
  const sh = g.createLinearGradient(0, 0, c.width, c.height);
  sh.addColorStop(0, 'rgba(255,255,255,.14)'); sh.addColorStop(0.45, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,.18)');
  g.fillStyle = sh; g.fillRect(0, 0, c.width, c.height);
  return c;
}

function shadowed(g, blur, dy, alpha, fn) {
  g.save(); g.shadowColor = `rgba(15,10,0,${alpha})`; g.shadowBlur = blur; g.shadowOffsetY = dy; fn(); g.restore();
}
function enamel(g, x, y, w, h, { r = 12, stripe = true, bolts = true } = {}) {
  shadowed(g, 34, 16, 0.5, () => { g.fillStyle = ENAMEL; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); });
  g.save(); g.beginPath(); g.roundRect(x, y, w, h, r); g.clip();
  const f = g.createLinearGradient(x, y, x, y + h);
  f.addColorStop(0, '#232529'); f.addColorStop(0.2, '#141518'); f.addColorStop(1, '#0c0d0f');
  g.fillStyle = f; g.fillRect(x, y, w, h);
  const gl = g.createLinearGradient(x, y, x + w, y + Math.min(h, w * 0.6));
  gl.addColorStop(0, 'rgba(255,255,255,.09)'); gl.addColorStop(0.34, 'rgba(255,255,255,.03)'); gl.addColorStop(0.341, 'rgba(255,255,255,0)');
  g.fillStyle = gl; g.fillRect(x, y, w, h);
  if (stripe) { g.fillStyle = INK; g.fillRect(x, y + 20, w, 5); }
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,.20)'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x + 1, y + 1, w - 2, h - 2, r - 1); g.stroke();
  if (bolts) for (const [bx, by] of [[x + 20, y + h - 18], [x + w - 20, y + h - 18]]) {
    g.fillStyle = '#8c8f94'; g.beginPath(); g.arc(bx, by, 5, 0, 7); g.fill();
    g.strokeStyle = '#3b3d41'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(bx - 3, by - 3); g.lineTo(bx + 3, by + 3); g.stroke();
  }
}
function pole(g, x, y0, y1) {
  const f = g.createLinearGradient(x - 9, 0, x + 9, 0);
  f.addColorStop(0, '#4c4f54'); f.addColorStop(0.35, '#d5d7da'); f.addColorStop(1, '#53565b');
  shadowed(g, 14, 6, 0.4, () => { g.fillStyle = f; g.fillRect(x - 9, y0, 18, y1 - y0); });
}
function bullet(g, name, x, y, r, ring = false) {
  const [code, color] = BULLETS[name] || ['?', '#555'];
  if (ring) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r + 3.5, 0, 7); g.fill(); }
  g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.font = font(r * 0.92, 800); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(code, x, y + r * 0.05);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
}
// December only: a string of warm bulbs along the ceiling.
function stringLights(g, t) {
  const sag = (u) => 62 + Math.sin(u * Math.PI * 3) ** 2 * 62;
  g.strokeStyle = '#20281f'; g.lineWidth = 5; g.beginPath();
  for (let i = 0; i <= 120; i++) g.lineTo((i / 120) * SW, sag(i / 120));
  g.stroke();
  const tones = ['#ffcf5a', '#e8503a', '#ffe9b0', '#3fae6d', '#ffcf5a', '#5aa0e6'];
  for (let i = 0; i < 19; i++) {
    const u = (i + 0.5) / 19, x = u * SW, y = sag(u), glow = 0.55 + 0.45 * Math.sin(t * 2.1 + i * 1.9);
    g.fillStyle = '#20281f'; g.fillRect(x - 5, y, 10, 12);
    g.save(); g.shadowColor = tones[i % 6]; g.shadowBlur = 18 + 24 * glow; g.globalAlpha = 0.75 + 0.25 * glow;
    g.fillStyle = tones[i % 6]; g.beginPath(); g.ellipse(x, y + 26, 10, 16, 0, 0, 7); g.fill(); g.restore();
    g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(x - 3, y + 20, 2.5, 5, 0.3, 0, 7); g.fill();
  }
}
// A passing train, used as the cut from the opening to the map.
function trainCar() {
  const W = 2900, c = newCanvas(W, SH), g = c.getContext('2d');
  const body = g.createLinearGradient(0, 0, 0, SH);
  [[0, '#6f7479'], [0.12, '#c9cdd0'], [0.2, '#9ba0a5'], [0.62, '#b9bdc1'], [0.72, '#82878c'], [0.86, '#a9adb1'], [1, '#3c3f43']].forEach(([p, k]) => body.addColorStop(p, k));
  g.fillStyle = body; g.fillRect(0, 0, W, SH);
  for (let y = 1290; y < 1760; y += 34) { g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(0, y, W, 9); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, y + 9, W, 9); }
  for (let x = 150; x < W - 300; x += 660) {
    const w = g.createLinearGradient(0, 380, 0, 1120);
    w.addColorStop(0, '#fff6d8'); w.addColorStop(0.5, '#f3dfa8'); w.addColorStop(1, '#a98f5c');
    g.fillStyle = '#2b2d30'; g.beginPath(); g.roundRect(x - 18, 362, 516, 776, 50); g.fill();
    g.fillStyle = w; g.beginPath(); g.roundRect(x, 380, 480, 740, 38); g.fill();
    g.fillStyle = 'rgba(45,38,30,.75)'; // passengers
    for (const px of [90, 235, 380]) { g.beginPath(); g.arc(x + px, 800, 48, 0, 7); g.fill(); g.beginPath(); g.roundRect(x + px - 72, 858, 144, 262, 46); g.fill(); }
  }
  g.fillStyle = '#1d4e89'; g.fillRect(0, 1190, W, 44);
  // smear it sideways for speed
  const out = newCanvas(W, SH), o = out.getContext('2d');
  for (let i = 0; i < 40; i++) { o.globalAlpha = 1 / (i + 1); o.drawImage(c, (i - 20) * 6, 0); }
  o.globalAlpha = 1; o.globalCompositeOperation = 'destination-over'; o.drawImage(c, 0, 0);
  return out;
}

// ---------- map poster ----------
// Draws the paper map once at 2x; roads are painted on top every frame so colours can glide.
async function posterMap() {
  const K = 2, el = document.createElement('div');
  el.style.cssText = `position:fixed;left:0;top:0;width:${POSTER.w * K}px;height:${POSTER.h * K}px;z-index:-1`;
  document.body.appendChild(el);
  const line = (id, classes, color, width) => ({ id, type: 'line', source: 'c', 'source-layer': 'transportation',
    filter: ['in', 'class', ...classes], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': width } });
  const m = new maplibregl.Map({
    container: el, interactive: false, attributionControl: false, preserveDrawingBuffer: true, fadeDuration: 0, pixelRatio: 1,
    bounds: SUBWAY_BOUNDS,
    style: { version: 8, sources: { c: { type: 'vector', url: 'https://tiles.basemaps.cartocdn.com/vector/carto.streets/v1/tiles.json' } },
      layers: [
        { id: 'bg', type: 'background', paint: { 'background-color': '#ece7da' } },
        { id: 'cover', type: 'fill', source: 'c', 'source-layer': 'landcover', filter: ['in', 'class', 'wood', 'grass'], paint: { 'fill-color': '#d3d9bd' } },
        { id: 'park', type: 'fill', source: 'c', 'source-layer': 'park', paint: { 'fill-color': '#cbd5b3' } },
        { id: 'water', type: 'fill', source: 'c', 'source-layer': 'water', paint: { 'fill-color': '#a9c5d3' } },
        line('minor', ['secondary', 'tertiary'], '#dcd5c4', 2),
        line('primary', ['primary'], '#fffdf6', 3.5),
        line('hwy-case', ['motorway', 'trunk'], '#c7bda6', 9),
        line('hwy', ['motorway', 'trunk'], '#fffdf6', 6),
      ] },
  });
  m.on('error', (e) => console.error('poster map: ' + e.error?.message));
  await new Promise((res, rej) => { m.once('idle', res); setTimeout(() => rej(new Error('poster map did not load')), 60_000); });
  const img = newCanvas(POSTER.w * K, POSTER.h * K), g = img.getContext('2d');
  g.drawImage(m.getCanvas(), 0, 0, img.width, img.height);
  const project = ([lng, lat]) => { const p = m.project([lng, lat]); return [p.x / K, p.y / K]; };
  const roads = [...state.links].map(([id, l]) => ({ id, pts: l.coords.map(project) }));
  const places = [['NEW JERSEY', -74.12, 40.805], ['MANHATTAN', -73.972, 40.778, -62], ['THE BRONX', -73.868, 40.868], ['QUEENS', -73.815, 40.722],
    ['BROOKLYN', -73.955, 40.645], ['STATEN ISLAND', -74.15, 40.602], ['LONG ISLAND →', -73.735, 40.757]].map(([n, a, b, rot = 0]) => ({ n, p: project([a, b]), rot }));
  // project() stops working once the map is removed, so keep its formula
  const [x0, y0] = project([-74, 40.7]), [x1] = project([-73.9, 40.7]), mercY = (la) => Math.log(Math.tan(Math.PI / 4 + (la * Math.PI) / 360)) * (180 / Math.PI);
  const k = (x1 - x0) / 0.1;
  m.remove(); el.remove();
  return { img, roads, places, project: ([lng, lat]) => [x0 + (lng + 74) * k, y0 - (mercY(lat) - mercY(40.7)) * k] };
}

function pathMid(pts) {
  let total = 0; const seg = [];
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); total += d; }
  let left = total / 2;
  for (let i = 0; i < seg.length; i++) { if (left <= seg[i]) return pts[i].map((v, k) => lerp(v, pts[i + 1][k], seg[i] ? left / seg[i] : 0)); left -= seg[i]; }
  return pts[pts.length - 1];
}

// The worst evening delay on another day (for "Last Friday: +12 min"). It loads that day the way
// the page loads any day, then puts today's readings back. null if that day can't be loaded.
async function worstOn(date) {
  const keep = { today: state.today, nowSlot: state.nowSlot, baseline: state.baseline, history: state.history, rows: state.rows,
    rowsDate: state.rowsDate, lastSeen: state.lastSeen, backup: state.backup, backupDate: state.backupDate };
  try {
    Object.assign(state, { today: date, nowSlot: SLOTS - 1, baseline: new Map(), rows: [], rowsDate: null, backupDate: null });
    await loadBaseline(); await loadToday();
    return Math.max(0, ...CROSSINGS.map((c) => peakOf(c, EVENING[0], EVENING[1])?.delay || 0));
  } catch (e) { console.error('last week: ' + e.message); return null; }
  finally { Object.assign(state, keep); }
}

// ---------- the video ----------
async function prepareSubwayVideo({ words, voiceEnd }) {
  await document.fonts.ready;
  await Promise.all([500, 600, 700, 800].map((w) => document.fonts.load(font(40, w))));
  const b = buildBulletin(), rows = b.rows, worst = rows[0], best = rows[rows.length - 1];
  const day = new Date(state.today + 'T12:00:00Z');
  const weekday = day.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
  const dateText = day.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
  const [from, to] = EVENING.map((m) => m / SLOT_MIN);
  const last = Math.min(to, state.nowSlot);
  const festive = state.today.slice(5, 7) === '12';

  const wall = tileWall(), train = trainCar(), poster = await posterMap(), lastWeek = await worstOn(shiftDate(state.today, -7));
  const quiet = !worst || worst.peak.delay < 180;
  const roadById = new Map(poster.roads.map((r) => [r.id, r]));
  const crossingLinks = new Map(CROSSINGS.flatMap((c) => c.links.map((id) => [id, c.name])));
  const spot = new Map(CROSSINGS.map((c) => [c.name, pathMid(roadById.get(c.links[c.links.length - 1])?.pts || [[480, 450]])]));
  // markers sit on the crossing itself, even where the measured road is the approach to it
  for (const [n, at] of Object.entries({ 'George Washington Br.': [-73.9555, 40.8525], 'Brooklyn Bridge': [-73.9965, 40.706], 'RFK Bridge': [-73.927, 40.796] })) spot.set(n, poster.project(at));
  const ratioAt = (id, s) => { const v = linkAt(id, s); return v ? v.ratio : null; };
  const slowCount = (s) => CROSSINGS.filter((c) => { const v = crossingAt(c, s); return v && (v.closed || v.delay >= 120); }).length;
  const reporting = CROSSINGS.filter((c) => peakOf(c, EVENING[0], EVENING[1])).length;

  // --- timeline from the voice ---
  const shown = words.map((w) => ({ ...w, text: w.text.replace(/\b([A-Z])-([A-Z])-([A-Z])\b/g, '$1$2$3') }));
  const sentences = [];
  for (const w of shown) {
    if (!sentences.length || sentences.at(-1).done) sentences.push({ words: [], done: false });
    const s = sentences.at(-1); s.words.push(w); if (/[.?!]$/.test(w.text)) s.done = true;
  }
  // long sentences are split into pieces that fit two lines on the sign
  const measure = newCanvas(8, 8).getContext('2d'); measure.font = font(58, 700);
  const wrap = (ws) => {
    const lines = [[]]; let x = 0;
    for (const w of ws) { const wd = measure.measureText(w.text + ' ').width; if (x + wd > 880 && lines.at(-1).length) { lines.push([]); x = 0; } lines.at(-1).push({ ...w, x }); x += wd; }
    return lines;
  };
  const captions = [];
for (const s of sentences) {
    let rest = s.words;
    while (rest.length) {
      const l = wrap(rest); let n = l.slice(0, 2).flat().length;
      // too long for one sign: break at a comma or colon rather than mid-phrase
      if (n < rest.length) {
        const full = n;
        for (let i = full - 1; i > 2 && n === full; i--) if (/[,:;]$/.test(rest[i].text)) n = i + 1;
        for (let i = full - 1; i > full / 2 && n === full; i--) if (/^(around|at|and|with|peaked|hit|hosting)$/.test(rest[i].text)) n = i;
      }
      captions.push({ lines: wrap(rest.slice(0, n)), start: rest[0].start });
      rest = rest.slice(n);
    }
  }

  const openEnd = (sentences[1]?.words[0].start ?? 2.4) - 0.1;
  const endStart = (sentences.find((x) => /^Smoothest/.test(x.words[0].text)) || sentences.at(-1)).words[0].start - 0.15;
  const total = Math.max(voiceEnd + 1.8, endStart + 5.5);

  // when is each road named?
  const norm = (t) => t.toLowerCase().replace(/[^a-z]/g, '');
  const said = words.map((w) => ({ n: norm(w.text), t: w.start })).filter((w) => w.n !== 'the');
  const mentions = [];
  for (const r of rows.slice(0, 6)) {
    const want = (r.c.say || r.c.name).split(/\s+/).map(norm).filter((w) => w && w !== 'the');
    for (let i = 0; i + want.length <= said.length; i++) {
      if (want.every((w, k) => said[i + k].n === w) && said[i].t > openEnd - 0.2 && said[i].t < endStart) { mentions.push({ r, t: said[i].t }); break; }
    }
  }
  mentions.sort((a, z) => a.t - z.t);
  mentions.forEach((m, i) => { m.end = mentions[i + 1]?.t - 0.12 || endStart; m.end = Math.min(m.end, m.t + 6.5); });

  // clock: 3pm as the train clears, 8pm by the end card; if the worst moment came early enough,
  // it slows down there while that road is described
  const firstSeen = mentions[0] ? mentions[0].t + 0.9 : 0, w0 = worst.peak.slot;
  const keys = [[openEnd, from], [endStart, last]];
  if (firstSeen && w0 > from && w0 < lerp(from, last, 0.5)) keys.splice(1, 0, [firstSeen, w0], [Math.min(firstSeen + 2, endStart - 1), w0 + 1]);
  const slotAt = (t) => { for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], clamp01((t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]))); return last; };

  // camera: opens close on the worst road and slowly pushes in; the replay sits a little closer
  // than the whole city, then leans in on each road as it's named
  const pts = CROSSINGS.map((c) => spot.get(c.name));
  const home = { x: pts.reduce((a, p) => a + p[0], 0) / pts.length, y: pts.reduce((a, p) => a + p[1], 0) / pts.length, z: 1.2 };
  const cams = [{ t: 0, ...home }];
  for (const m of mentions) {
    const [x, y] = spot.get(m.r.c.name); cams.push({ t: m.t - 0.25, x, y, z: 2 });
  }
  if (mentions.length) cams.push({ t: mentions.at(-1).end - 0.1, ...home });
  const [hx, hy] = spot.get(worst.c.name);
  const camAt = (t, hook) => {
    let c = hook ? { x: hx, y: hy, z: lerp(2.2, 2.7, ease(t / Math.max(1, openEnd))) } : cams[0];
    for (let i = 1; !hook && i < cams.length; i++) { const k = ease((t - cams[i].t) / 1.05); if (k <= 0) break; c = { x: lerp(c.x, cams[i].x, k), y: lerp(c.y, cams[i].y, k), z: lerp(c.z, cams[i].z, k) }; }
    const hw = POSTER.w / 2 / c.z, hh = POSTER.h / 2 / c.z;
    return { z: c.z, x: Math.max(hw, Math.min(POSTER.w - hw, c.x)), y: Math.max(hh, Math.min(POSTER.h - hh, c.y)) };
  };

  // which side of its marker a road's sign hangs on, judged where the camera ends up
  for (const m of mentions) { const c = camAt(m.t + 1.1); m.above = (spot.get(m.r.c.name)[1] - c.y) * c.z > 60; }

  const cv = newCanvas(SW, SH), g = cv.getContext('2d');

  // the opening: the night's news in big type over the worst road, from the very first frame
  function drawHook(t) {
    const x = 60, y = 150, w = 960, h = 316;
    pole(g, 210, 0, y); pole(g, SW - 210, 0, y);
    enamel(g, x, y, w, h, { r: 14 });
    const Day = weekday.toUpperCase();
    g.fillStyle = '#ffcc00'; g.font = font(36, 800); g.letterSpacing = '4px';
    g.fillText(quiet ? `${Day} NIGHT` : `WORST WAY OUT · ${Day} NIGHT`, x + 44, y + 64);
    g.letterSpacing = '0px';
    const big = quiet ? 'EASY' : fmtDelay(worst.peak.delay).replace(' min', '');
    g.font = font(196, 800); g.fillStyle = quiet ? TRAFFIC.g : TRAFFIC.r;
    g.shadowColor = g.fillStyle; g.shadowBlur = 20 + 6 * Math.sin(t * 5); g.fillText(big, x + 34, y + 262); g.shadowBlur = 0;
    let tx = x + 34 + g.measureText(big).width + 8;
    if (!quiet) { g.font = font(52, 800); g.fillText('MIN', tx, y + 262); tx += g.measureText('MIN').width + 40; } else tx += 36;
    const name = worst.c.name.replace(/ Br\.$/, ' Bridge'), right = x + w - 40;
    if (!quiet) bullet(g, worst.c.name, tx + 24, y + 138, 24);
    const nx = quiet ? tx : tx + 60;
    let s = 46; do g.font = font(s--, 700); while (g.measureText(quiet ? 'every way out' : name).width > right - nx && s > 26);
    g.fillStyle = INK; g.fillText(quiet ? `max ${fmtDelay(worst.peak.delay)}` : name, nx, y + 152);
    g.fillStyle = '#b9bcc1'; g.font = font(36, 600);
    g.fillText(quiet ? 'every way out' : `at ${clockText(worst.peak.slot * SLOT_MIN)} PM`, tx, y + 206);
    if (lastWeek != null) { g.font = font(30, 600); g.fillText(`Last ${weekday}: ${fmtDelay(lastWeek)}`, tx, y + 258); }
  }

  function drawMap(t, slot, hook) {
    const { x, y, w, h } = POSTER, i = Math.floor(slot), f = slot - i, cam = camAt(t, hook);
    // steel frame
    shadowed(g, 40, 18, 0.5, () => { const s = g.createLinearGradient(x, y, x + w, y + h); s.addColorStop(0, '#e3e5e7'); s.addColorStop(0.5, '#8f9499'); s.addColorStop(1, '#d0d3d6'); g.fillStyle = s; g.beginPath(); g.roundRect(x - 16, y - 16, w + 32, h + 32, 10); g.fill(); });
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    const at = ([px, py]) => [x + w / 2 + (px - cam.x) * cam.z, y + h / 2 + (py - cam.y) * cam.z];
    const [ox, oy] = at([0, 0]);
    g.drawImage(poster.img, ox, oy, w * cam.z, h * cam.z);
    const named = hook ? { r: worst, t: -1, end: 1e9, hook } : mentions.filter((m) => t >= m.t - 0.1 && t < m.end).at(-1);
    const focus = named ? ease((t - named.t + 0.1) / 0.5) * ease((named.end - t) / 0.3) : 0;
    const focusLinks = new Set(named?.r.c.links);
    for (const p of poster.places) {
      const [px, py] = at(p.p); g.save(); g.translate(px, py); g.rotate((p.rot * Math.PI) / 180);
      g.font = font(21, 700); g.letterSpacing = '4px'; g.textAlign = 'center'; g.fillStyle = 'rgba(82,76,60,.62)'; g.fillText(p.n, 0, 0); g.restore();
    }
    g.lineCap = 'round'; g.lineJoin = 'round';
    const stroke = (r, width, color) => { g.lineWidth = width; g.strokeStyle = color; g.beginPath(); r.pts.forEach((p, k) => { const q = at(p); k ? g.lineTo(...q) : g.moveTo(...q); }); g.stroke(); };
    const grow = lerp(1, 1.5, (cam.z - 1) / 1.6);
    // a named road shows the colour it had at the peak its sign describes
    const colorNow = (id) => {
      const s0 = focusLinks.has(id) ? named.r.peak.slot : i, s1 = focusLinks.has(id) ? s0 : Math.min(last, i + 1);
      const a = trafficHex(ratioAt(id, s0)), z = trafficHex(ratioAt(id, s1));
      return a === z ? a : mixHex(a, z, ease((f - 0.4) / 0.6));
    };
    const order = [...poster.roads].sort((a, z) => (crossingLinks.has(a.id) - crossingLinks.has(z.id)) || (focusLinks.has(a.id) - focusLinks.has(z.id)));
    for (const r of order) {
      const main = crossingLinks.has(r.id), hot = focusLinks.has(r.id);
      if (ratioAt(r.id, i) == null) continue;
      const wd = (main ? 15 : 8) * grow;
      if (hot) { g.globalAlpha = 0.55 * focus * (0.75 + 0.25 * Math.sin(t * 6)); stroke(r, wd + 30, '#ffe27a'); g.globalAlpha = 1; }
      // raised off the paper: a soft shadow under it, a cream rim, the colour on top
      g.save(); g.translate(0, 6 * grow); stroke(r, wd + 10, 'rgba(40,34,22,.28)'); g.restore();
      stroke(r, wd + 7, '#fffdf6'); stroke(r, wd, colorNow(r.id));
    }
    for (const c of CROSSINGS) { if (named?.r.c !== c) { const [px, py] = at(spot.get(c.name)); bullet(g, c.name, px, py, 17 * lerp(1, 1.15, cam.z - 1), true); } }
    if (named?.hook) bullet(g, named.r.c.name, ...at(spot.get(named.r.c.name)), 30, true);
    else if (named) {
      const [px, py] = at(spot.get(named.r.c.name)), name = named.r.c.name.replace(/ Br\.$/, ' Bridge');
      bullet(g, named.r.c.name, px, py, 24, true);
      g.font = font(36, 700);
      const tw = Math.max(g.measureText(name).width + 84, 400) + 24, th = 138;
      const left = Math.max(x + 22, Math.min(x + w - tw - 22, px - tw / 2)), top = named.above ? py - th - 62 : py + 62;
      g.globalAlpha = focus; g.translate(0, (1 - focus) * 16);
      g.strokeStyle = ENAMEL; g.lineWidth = 6; g.beginPath(); g.moveTo(px, py + (top > py ? 30 : -30)); g.lineTo(px, top > py ? top + 4 : top + th - 4); g.stroke();
      enamel(g, left, top, tw, th, { r: 9, bolts: false });
      bullet(g, named.r.c.name, left + 46, top + 60, 24);
      g.fillStyle = INK; g.font = font(36, 700); g.fillText(name, left + 84, top + 73);
      g.fillStyle = '#ffcc00'; g.font = font(30, 700); g.fillText(`${fmtDelay(named.r.peak.delay)} at ${clockText(named.r.peak.slot * SLOT_MIN)} PM`, left + 84, top + 114);
    }
    g.restore();
    // glass glare and credit
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    const gl = g.createLinearGradient(x, y, x + w * 0.8, y + h * 0.8);
    gl.addColorStop(0, 'rgba(255,255,255,.20)'); gl.addColorStop(0.22, 'rgba(255,255,255,.05)'); gl.addColorStop(0.221, 'rgba(255,255,255,0)');
    g.fillStyle = gl; g.fillRect(x, y, w, h);
    g.font = font(16, 500); const credit = '© OpenStreetMap contributors, © CARTO', cw = g.measureText(credit).width;
    g.fillStyle = 'rgba(255,253,246,.85)'; g.fillRect(x + w - cw - 20, y + h - 28, cw + 20, 28);
    g.fillStyle = '#5b574b'; g.fillText(credit, x + w - cw - 10, y + h - 9);
    g.restore();
  }

  function drawCaption(t) {
    pole(g, 210, 0, 250); pole(g, SW - 210, 0, 250);
    enamel(g, 60, 235, 960, 222);
    const c = captions.filter((c) => t >= c.start - 0.12).at(-1); if (!c) return;
    const n = c.lines.length;
    c.lines.forEach((line, i) => { for (const w of line) {
      g.font = font(58, 700); g.fillStyle = mixHex(DIM, INK, ease((t - w.start + 0.08) / 0.14));
      g.fillText(w.text, 100 + w.x, n === 1 ? 378 : 342 + i * 74);
    } });
  }

  function drawClock(slot) {
    const y = 1440, min = slot * SLOT_MIN, cx = 176, cy = y + 116;
    enamel(g, 60, y, 960, 212);
    g.fillStyle = '#c8cbcf'; g.beginPath(); g.arc(cx, cy, 78, 0, 7); g.fill();
    g.fillStyle = '#fbfaf4'; g.beginPath(); g.arc(cx, cy, 70, 0, 7); g.fill();
    for (let k = 0; k < 12; k++) { g.save(); g.translate(cx, cy); g.rotate((k * Math.PI) / 6); g.fillStyle = '#16171a'; g.fillRect(-2.5, -64, 5, k % 3 ? 9 : 16); g.restore(); }
    const hand = (a, len, wd, col) => { g.save(); g.translate(cx, cy); g.rotate(a); g.strokeStyle = col; g.lineWidth = wd; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 12); g.lineTo(0, -len); g.stroke(); g.restore(); };
    hand(((min % 720) / 720) * 2 * Math.PI, 38, 9, '#16171a'); hand(((min % 60) / 60) * 2 * Math.PI, 56, 6, '#16171a');
    g.fillStyle = '#e2452f'; g.beginPath(); g.arc(cx, cy, 7, 0, 7); g.fill();
    const txt = clockText(Math.floor(min / 5) * 5); g.fillStyle = INK; g.font = font(88, 800); g.fillText(txt, 286, y + 122);
    const tw = g.measureText(txt).width; g.font = font(40, 700); g.fillStyle = '#b9bcc1'; g.fillText('PM', 286 + tw + 14, y + 122);
    const n = slowCount(Math.round(slot));
    g.textAlign = 'right'; g.fillStyle = INK; g.font = font(44, 800); g.fillText(`${n} of ${reporting}`, 972, y + 88);
    g.fillStyle = '#b9bcc1'; g.font = font(27, 600); g.fillText('ways out slow', 972, y + 124); g.textAlign = 'left';
    const bx = 286, bw = 686, by = y + 152;
    // the evening as a strip, 3 to 8, coloured by how many ways out were slow
    const sw = bw / (to - from);
    for (let s = from; s < to; s++) {
      const k = slowCount(s);
      g.fillStyle = s > slot ? '#3a3c41' : k === 0 ? TRAFFIC.g : k <= 2 ? TRAFFIC.y : k <= 4 ? TRAFFIC.r : TRAFFIC.rr;
      g.fillRect(bx + (s - from) * sw, by - 8, sw - 2, 22);
    }
    g.fillStyle = INK; g.fillRect(bx + clamp01((slot - from) / (to - from)) * bw - 2, by - 14, 4, 34);
    g.font = font(21, 600);
    for (let k = 0; k <= 5; k++) { const px = bx + (bw * k) / 5; g.fillStyle = '#b9bcc1'; g.textAlign = k === 0 ? 'left' : k === 5 ? 'right' : 'center'; g.fillText(`${3 + k}`, px, by + 38); }
    g.textAlign = 'left';
  }

  const jamMin = (() => { let n = 0; for (let s = from; s < last; s++) { const v = crossingAt(worst.c, s); if (v && (v.closed || v.delay >= 300)) n++; } return n * SLOT_MIN; })();
  const dur = (m) => (m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m} min`);
  function drawEndCard(t) {
    const k = (t - endStart) / 0.75; if (k <= 0) return;
    const drop = 1 - (1 - clamp01(k)) ** 3, bounce = k < 1 ? 0 : Math.sin((k - 1) * 9) * 9 * Math.exp(-(k - 1) * 3.2);
    g.fillStyle = `rgba(14,12,8,${0.42 * clamp01(k)})`; g.fillRect(0, 480, SW, SH - 480);
    const top = lerp(SH + 60, 500, drop) - bounce, x = 60, w = 960, h = 1150;
    enamel(g, x, top, w, h, { r: 14 });
    g.fillStyle = INK; g.font = font(66, 800); g.fillText('Leaving ', x + 50, top + 118); const a = g.measureText('Leaving ').width; g.fillStyle = '#ffcc00'; g.fillText('NYC', x + 50 + a, top + 118);
    g.fillStyle = '#b9bcc1'; g.font = font(34, 600); g.fillText(`${weekday}, ${dateText}`, x + 50, top + 168);
    const rule = (yy) => { g.fillStyle = 'rgba(246,245,240,.28)'; g.fillRect(x + 50, yy, w - 100, 2); };
    const label = (s, px, yy) => { g.fillStyle = '#b9bcc1'; g.font = font(29, 600); g.fillText(s, px, yy); };
    const route = (r, yy) => { bullet(g, r.c.name, x + 92, yy - 19, 40); g.fillStyle = INK; g.font = font(54, 700); g.fillText(r.c.name.replace(/ Br\.$/, ' Bridge'), x + 156, yy); };
    rule(top + 210);
    label('Worst way out', x + 50, top + 264); route(worst, top + 342);
    const stat = (name, val, px, yy) => { label(name, px, yy); g.fillStyle = INK; g.font = font(76, 800); g.fillText(val, px, yy + 80); };
    stat('Peak delay', fmtDelay(worst.peak.delay), x + 50, top + 432); stat('At', `${clockText(worst.peak.slot * SLOT_MIN)} PM`, x + 510, top + 432);
    stat('Stayed slow for', dur(jamMin), x + 50, top + 582); stat('Ways out slow at peak', `${slowCount(worst.peak.slot)} of ${reporting}`, x + 510, top + 582);
    rule(top + 712); label('Smoothest way out', x + 50, top + 766); route(best, top + 844);
    rule(top + 900);
    g.fillStyle = '#ffcc00'; g.font = font(46, 800); g.fillText(HANDLE, x + 50, top + 980);
    label('Live map: link in bio', x + 50, top + 1026);
    g.fillStyle = '#8b8e94'; g.font = font(22, 500); g.fillText('Traffic data: NYC DOT and TomTom', x + 50, top + 1092);
  }

  function drawAt(t) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.letterSpacing = '0px';
    const p = (t - (openEnd - 0.8)) / 1.05, tx = lerp(SW + 40, -train.width - 40, clamp01(p));
    // the train sweeps the opening away; the replay is behind it
    const hook = tx > -900, slot = hook ? worst.peak.slot : slotAt(t);
    g.drawImage(wall, 0, 0);
    drawMap(t, slot, hook); drawClock(slot);
    if (hook) drawHook(t); else { drawEndCard(t); drawCaption(t); }
    if (festive) stringLights(g, t);
    if (p > 0 && p < 1) g.drawImage(train, tx, 0);
  }
  return { canvas: cv, total, drawAt, info: { openEnd, endStart, total, mentions: mentions.map((m) => [m.r.c.name, m.t]), keys } };
}
