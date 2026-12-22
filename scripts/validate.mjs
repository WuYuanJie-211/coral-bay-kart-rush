// Automated validator for Coral Bay Kart Rush (outside game/ so dossier source stays pure).
// Verifies:
//   1. Exact staging-table arithmetic & monotonicity (frames 441 / 3252 / 5418 / 5591)
//   2. Live 60 Hz deterministic simulation invariants (8 karts, P5 start, no NaN, wall clamp <= 9.0m, step <= 1.2m)
//   3. Zero pure black (#000000 / #000 / rgb(0,0,0)) in game/ source & zero legacy branding
//   4. 4 screenshots under screenshots/ at 1280x720, <= 256 KiB each
//   5. Exact Rec.709 mean luminance >= 0.62 on gameplay screenshots 1-3 (measured via headless Chrome canvas)

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createKartRaceGame, formatFramesCentiseconds } from '../game/src/game.js';
import { STAGING_SPEC } from '../game/src/config.js';

const REPO_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const GAME_DIR = join(REPO_ROOT, 'game');
const SHOTS_DIR = join(REPO_ROOT, 'screenshots');

function assert(cond, msg) {
  if (!cond) throw new Error(`VALIDATION FAILED: ${msg}`);
}

function parseCs(timeStr) {
  const m = /^(\d{2}):(\d{2})\.(\d{2})$/.exec(timeStr);
  assert(m, `Invalid time string: ${timeStr}`);
  return Number(m[1]) * 6000 + Number(m[2]) * 100 + Number(m[3]);
}

function readJpegDims(buf) {
  assert(buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff, 'Not a valid JPEG header');
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) break;
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  throw new Error('Could not parse JPEG SOF dimensions');
}

function walkFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function verifyStagingAndPhysics() {
  const shots = [];
  for (const n of [1, 2, 3, 4]) {
    const g = createKartRaceGame(STAGING_SPEC.seed, null);
    g.runAutoplayToShot(String(n));
    shots.push(g.getTelemetry());
  }

  const [s1, s2, s3, s4] = shots;

  // Shot 1 checks
  assert(s1.frame === 441 && s1.raceTime === '00:07.35', `Shot 1 time mismatch: ${JSON.stringify(s1)}`);
  assert(s1.lap === 1 && s1.pos === 5 && s1.totalKarts === 8, `Shot 1 lap/pos mismatch`);
  assert(s1.lap1 === '00:07.35' && s1.bestLap === '--:--.--', `Shot 1 split mismatch`);
  assert(s1.speedKmh === 128 && s1.boostPct === 0 && s1.heldItem === null && s1.itemsUsed === 0, `Shot 1 hud mismatch`);

  // Shot 2 checks: 31.02 + 23.18 == 54.20
  assert(s2.frame === 3252 && s2.raceTime === '00:54.20', `Shot 2 time mismatch`);
  assert(parseCs(s2.lap1) + parseCs(s2.lap2) === parseCs(s2.raceTime), `Shot 2 sum mismatch: ${s2.lap1} + ${s2.lap2} != ${s2.raceTime}`);
  assert(s2.bestLap === '00:31.02' && s2.lap === 2 && s2.pos === 3, `Shot 2 rank/best mismatch`);
  assert(s2.speedKmh === 172 && s2.boostPct === 78 && s2.heldItem?.id === 'NITRO' && s2.heldItem?.count === 1 && s2.itemsUsed === 1, `Shot 2 boost/item mismatch`);
  assert(s2.drifting && s2.driftCharge >= 1.15, `Shot 2 drift charge < 1.15s: ${s2.driftCharge}`);

  // Shot 3 checks: 31.02 + 31.40 + 27.88 == 90.30
  assert(s3.frame === 5418 && s3.raceTime === '01:30.30', `Shot 3 time mismatch`);
  assert(parseCs(s3.lap1) + parseCs(s3.lap2) + parseCs(s3.lap3) === parseCs(s3.raceTime), `Shot 3 sum mismatch`);
  assert(s3.bestLap === '00:31.02' && s3.lap === 3 && s3.pos === 2, `Shot 3 rank/best mismatch`);
  assert(s3.speedKmh === 150 && s3.boostPct === 0 && s3.heldItem?.id === 'MISSILE' && s3.heldItem?.count === 1 && s3.itemsUsed === 2, `Shot 3 missile mismatch`);

  // Shot 4 checks: frame 5591 = 01:33.18 > 01:30.30, P1, new best 00:30.77
  assert(s4.frame === 5591 && s4.raceTime === '01:33.18', `Shot 4 time mismatch`);
  assert(parseCs(s4.raceTime) > parseCs(s3.raceTime), `Shot 4 not after Shot 3`);
  assert(s4.pos === 1 && s4.bestLap === '00:30.77' && s4.phase === 'finished', `Shot 4 finish mismatch`);

  // Monotonicity checks
  assert(s1.lap < s2.lap && s2.lap < s3.lap, 'Laps not strictly increasing 1->2->3');
  assert(s1.pos > s2.pos && s2.pos > s3.pos && s3.pos > s4.pos, 'Position not monotonically improving 5->3->2->1');
  assert(s1.itemsUsed < s2.itemsUsed && s2.itemsUsed < s3.itemsUsed && s3.itemsUsed < s4.itemsUsed, 'Items used not monotonically increasing');
  assert(parseCs(s1.raceTime) < parseCs(s2.raceTime) && parseCs(s2.raceTime) < parseCs(s3.raceTime) && parseCs(s3.raceTime) < parseCs(s4.raceTime), 'Times not monotonic');

  // 60-second headless live physics stability test (no NaN, wall clamp <= 9.01m, max step <= 1.2m)
  const sim = createKartRaceGame(7, null);
  sim.resetRace('racing', 7, false);
  const startPlayer = sim.getPlayerKart();
  assert(sim.state.karts.length === 8 && startPlayer.rank === 5, 'Initial grid must be 8 karts with player at P5');
  const prevDist = new Map(sim.state.karts.map((k) => [k.id, k.totalDistanceM]));
  for (let f = 0; f < 3600; f++) {
    sim.stepSimulation(sim.FIXED_DT, { throttle: 1, brake: 0, steer: 0, drift: false, useItem: f % 240 === 120 });
    for (const k of sim.state.karts) {
      assert(Number.isFinite(k.s) && Number.isFinite(k.x) && Number.isFinite(k.speed), `NaN detected on kart ${k.id} frame ${f}`);
      assert(Math.abs(k.x) <= 9.01, `Wall clamp violated on ${k.id}: x=${k.x}`);
      const stepM = k.totalDistanceM - prevDist.get(k.id);
      assert(stepM <= 1.201, `Teleport detected on ${k.id}: step=${stepM}m`);
      prevDist.set(k.id, k.totalDistanceM);
    }
  }
  console.log('PASS staging_arithmetic_and_monotonicity: 31.02+23.18=54.20 | 31.02+31.40+27.88=90.30 | finish=01:33.18 (frame 5591, P1, best 00:30.77)');
  console.log('PASS headless_60s_physics: 8 karts, P5 start, zero NaN, |x|<=9.0m, step<=1.2m/frame');
}

function verifySourceColorsAndBranding() {
  const files = walkFiles(GAME_DIR);
  const pureBlackRe = /#000000\b|#000(?![0-9a-fA-F])|rgb\(\s*0\s*,\s*0\s*,\s*0\s*\)|rgba\(\s*0\s*,\s*0\s*,\s*0\s*,/i;
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    assert(!pureBlackRe.test(text), `Pure black found in ${file}`);
    assert(!/solaris/i.test(text), `Legacy Solaris branding found in ${file}`);
  }
  console.log(`PASS zero_pure_black_and_branding: scanned ${files.length} files under game/ (zero #000000, zero legacy names)`);
}

function findChrome() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  throw new Error('No Chromium browser found for exact JPEG luminance measurement');
}

async function measureJpegLuminances(shotEntries) {
  const chrome = findChrome();
  const userDataDir = mkdtempSync(join(tmpdir(), 'cbkr-lum-'));
  let proc = null;
  let ws = null;
  try {
    const wsUrl = await new Promise((res, rej) => {
      proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${userDataDir}`, '--mute-audio', 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
      let errBuf = '';
      const t = setTimeout(() => rej(new Error('Chrome launch timeout')), 15000);
      proc.stderr.on('data', (c) => {
        errBuf += c.toString('utf8');
        const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(errBuf);
        if (m) {
          clearTimeout(t);
          res(m[1]);
        }
      });
    });

    ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => {
      ws.addEventListener('open', res);
      ws.addEventListener('error', rej);
    });
    let idCounter = 1;
    const pending = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) p.rej(new Error(msg.error.message));
        else p.res(msg.result);
      }
    });
    const send = (method, params = {}, sessionId = undefined) => new Promise((res, rej) => {
      const id = idCounter++;
      pending.set(id, { res, rej });
      ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
    });

    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await send('Runtime.enable', {}, sessionId);

    const results = [];
    for (const entry of shotEntries) {
      const b64 = entry.buf.toString('base64');
      const expr = `new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = img.width; c.height = img.height;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0);
          const d = ctx.getImageData(0, 0, c.width, c.height).data;
          let sum = 0;
          const n = d.length / 4;
          for (let i = 0; i < d.length; i += 4) {
            sum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
          }
          resolve({ meanLuminance: sum / n, width: img.width, height: img.height });
        };
        img.onerror = reject;
        img.src = 'data:image/jpeg;base64,${b64}';
      })`;
      const ev = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }, sessionId);
      results.push({ name: entry.name, ...ev.result.value });
    }
    return results;
  } finally {
    if (ws) ws.close();
    if (proc) proc.kill();
    try { rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
}

async function verifyScreenshots() {
  const files = readdirSync(SHOTS_DIR).filter((f) => !f.startsWith('.')).sort();
  assert(files.length === 4, `Expected 4 screenshots, found ${files.length}: ${files.join(', ')}`);
  const entries = files.map((name) => {
    const full = join(SHOTS_DIR, name);
    const buf = readFileSync(full);
    const dims = readJpegDims(buf);
    assert(buf.length <= 262144, `${name} exceeds 256 KiB (${buf.length} bytes)`);
    assert(dims.width === 1280 && dims.height === 720, `${name} expected 1280x720, got ${dims.width}x${dims.height}`);
    return { name, full, buf, dims };
  });

  const lums = await measureJpegLuminances(entries);
  for (let i = 0; i < lums.length; i++) {
    const l = lums[i];
    const bytes = entries[i].buf.length;
    console.log(`SHOT ${l.name} | ${l.width}x${l.height} | ${bytes} bytes | mean_luminance=${l.meanLuminance.toFixed(4)}`);
    if (i < 3) {
      assert(l.meanLuminance >= 0.62, `Gameplay shot ${l.name} luminance ${l.meanLuminance.toFixed(4)} < 0.62`);
    }
  }
  console.log('PASS screenshots_and_luminance: all 4 shots 1280x720 <= 256 KiB; gameplay shots 1-3 mean luminance >= 0.62');
}

async function main() {
  verifyStagingAndPhysics();
  verifySourceColorsAndBranding();
  await verifyScreenshots();
  console.log('ALL VALIDATIONS PASSED.');
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
