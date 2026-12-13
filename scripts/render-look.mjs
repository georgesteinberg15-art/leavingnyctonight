// Draws the subway-look video for a past day: voice (cached in --out) and every frame as a JPEG.
//   ELEVENLABS_API_KEY=... node scripts/render-look.mjs --date 2026-12-12 --out dir [--stills 0.5,4,9]
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { eventsFor } from './events.mjs';

const VOICE_ID = 'dqbqOZM4uhsyx1WtTAgT', LEAD = 0.4, FPS = 30;
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const date = arg('date'), out = resolve(arg('out')), stills = arg('stills');
const siteDir = resolve(new URL('..', import.meta.url).pathname);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
    const body = await readFile(join(siteDir, p));
    res.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
await mkdir(join(out, 'frames'), { recursive: true });

async function voice(text) {
  const file = join(out, 'voice.json');
  try { const v = JSON.parse(await readFile(file, 'utf8')); if (v.text === text) return v; } catch {}
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}/with-timestamps?output_format=mp3_44100_128`, {
    method: 'POST', headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.3, use_speaker_boost: true } }),
  });
  if (!r.ok) throw new Error(`voice ${r.status} ${(await r.text()).slice(0, 200)}`);
  const d = await r.json();
  await writeFile(join(out, 'voice.mp3'), Buffer.from(d.audio_base64, 'base64'));
  const v = { text, alignment: d.alignment }; await writeFile(file, JSON.stringify(v)); return v;
}
// character timings -> words, shifted by the quiet lead-in
function wordsOf({ characters: c, character_start_times_seconds: s, character_end_times_seconds: e }) {
  const words = []; let w = null;
  c.forEach((ch, i) => { if (/\s/.test(ch)) { w = null; return; } if (!w) words.push(w = { text: '', start: s[i] + LEAD }); w.text += ch; w.end = e[i] + LEAD; });
  return words;
}

const browser = await chromium.launch({ ...(process.env.CHROME ? { channel: 'chrome' } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('console', (m) => m.type() === 'error' && console.log('page error:', m.text()));
  page.on('pageerror', (e) => console.log('page exception:', e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/?date=${date}&data=local`);
  await page.waitForFunction(() => window.leavingReady === true, null, { timeout: 480_000 });
  await page.evaluate((c) => { window.CITY_EVENTS = c; }, await eventsFor(date));
  const script = await page.evaluate(() => spokenScript());
  console.log('script:', script);
  const words = wordsOf((await voice(script)).alignment);
  await page.addScriptTag({ path: join(siteDir, 'subway.js') });
  const info = await page.evaluate(async (a) => { window.__vid = await prepareSubwayVideo(a); return window.__vid.info; }, { words, voiceEnd: words.at(-1).end });
  console.log(JSON.stringify(info));
  const shot = (t, q) => page.evaluate(([t, q]) => { __vid.drawAt(t); return __vid.canvas.toDataURL('image/jpeg', q).split(',')[1]; }, [t, q]);
  if (stills) {
    for (const t of stills.split(',')) await writeFile(join(out, `still-${t}.jpg`), Buffer.from(await shot(+t, 0.9), 'base64'));
  } else {
    const n = Math.round(info.total * FPS);
    for (let i = 0; i < n; i++) await writeFile(join(out, 'frames', `${String(i).padStart(5, '0')}.jpg`), Buffer.from(await shot(i / FPS, 0.94), 'base64'));
    console.log('frames', n);
  }
} finally { await browser.close(); server.close(); }
