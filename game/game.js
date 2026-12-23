// Mango Monsoon Kart Cup — a complete top-down kart racer in one canvas.
// 8 karts, 3 themed circuits, item crates, drifting with boost charge,
// AI rivals with rubber-banding, laps, positions, minimap and a podium.

import { TRACKS, RACERS, ITEMS } from './tracks.js';
import { sfx, startEngine, enginePitch, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot'); // start | play | end — staged real renders

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
let seed = Number(params.get('seed') || 7);
function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

// ---------- track geometry ----------
function buildCentreline(track) {
  const pts = track.points;
  const samples = [];
  const per = 26;
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[(i + pts.length - 1) % pts.length];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    const p3 = pts[(i + 2) % pts.length];
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      const cat = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t +
        (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      samples.push({ x: cat(p0[0], p1[0], p2[0], p3[0]), y: cat(p0[1], p1[1], p2[1], p3[1]) });
    }
  }
  let length = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 1) % samples.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    a.seg = Math.hypot(b.x - a.x, b.y - a.y);
    length += a.seg;
    a.dist = length;
  }
  return { samples, length };
}

function nearestSample(line, x, y, hint) {
  const n = line.samples.length;
  let best = hint, bestD = Infinity;
  for (let k = -70; k <= 90; k++) {
    const i = ((hint + k) % n + n) % n;
    const s = line.samples[i];
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// ---------- state ----------
let trackIndex = 0;
let track = TRACKS[0];
let line = buildCentreline(track);
let decor = [];
let crates = [];
let peels = [];
let particles = [];
let skids = [];
let karts = [];
let state = 'menu'; // menu | countdown | race | finished
let countdown = 0;
let raceTime = 0;
let camera = { x: 0, y: 0, zoom: 1 };
let banner = '';
let bannerUntil = 0;
let paused = false;
let finishOrder = [];

const keys = {};
addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault();
  if (e.key.toLowerCase() === 'p' && state === 'race') paused = !paused;
  if (e.key.toLowerCase() === 'm') setMuted(!isMuted());
  if ((e.key === 'Enter' || e.key === ' ') && state === 'menu') startRace();
});
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
document.querySelectorAll('#touch button').forEach((btn) => {
  const map = { left: 'a', right: 'd', up: 'w', down: 's', drift: ' ', item: 'e' };
  const key = map[btn.dataset.key];
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); keys[key] = true; });
  btn.addEventListener('pointerup', () => { keys[key] = false; });
  btn.addEventListener('pointerleave', () => { keys[key] = false; });
});

function makeDecor() {
  decor = [];
  const n = line.samples.length;
  for (let i = 0; i < 260; i++) {
    const s = line.samples[Math.floor(rand() * n)];
    const side = rand() < 0.5 ? -1 : 1;
    const off = track.width / 2 + 60 + rand() * 520;
    const x = s.x + Math.cos(s.angle + Math.PI / 2) * side * off + (rand() - 0.5) * 160;
    const y = s.y + Math.sin(s.angle + Math.PI / 2) * side * off + (rand() - 0.5) * 160;
    const near = nearestSample(line, x, y, Math.floor(rand() * n));
    if (near.dist < track.width / 2 + 34) continue;
    const kind = rand();
    decor.push({
      x, y, r: 16 + rand() * 30,
      kind: kind < 0.62 ? 'tree' : kind < 0.8 ? 'stand' : kind < 0.92 ? 'pond' : 'lamp',
      hue: rand(),
    });
  }
}

function makeCrates() {
  crates = [];
  const n = line.samples.length;
  for (let row = 0; row < 7; row++) {
    const idx = Math.floor((row + 0.55) / 7 * n) % n;
    const s = line.samples[idx];
    for (const off of [-0.3, 0, 0.3]) {
      crates.push({
        x: s.x + Math.cos(s.angle + Math.PI / 2) * off * track.width,
        y: s.y + Math.sin(s.angle + Math.PI / 2) * off * track.width,
        index: idx, taken: 0, bob: rand() * Math.PI * 2,
      });
    }
  }
}

function gridSlot(i) {
  const n = line.samples.length;
  const row = Math.floor(i / 2);
  const idx = ((n - 14 - row * 7) % n + n) % n;
  const s = line.samples[idx];
  const off = (i % 2 === 0 ? -0.24 : 0.24) * track.width;
  return {
    x: s.x + Math.cos(s.angle + Math.PI / 2) * off,
    y: s.y + Math.sin(s.angle + Math.PI / 2) * off,
    angle: s.angle, index: idx,
  };
}

function resetRace() {
  line = buildCentreline(track);
  makeDecor();
  makeCrates();
  peels = []; particles = []; skids = []; finishOrder = [];
  raceTime = 0; paused = false;
  karts = RACERS.map((r, i) => {
    const slot = gridSlot(i === 0 ? 5 : i < 5 ? i - 1 : i);
    return {
      ...r, isPlayer: i === 0,
      x: slot.x, y: slot.y, angle: slot.angle, vx: 0, vy: 0,
      sample: slot.index, progress: -slot.index / line.samples.length,
      lap: 1, lapStart: 0, bestLap: null, lastLap: null,
      item: null, itemRoll: 0, boost: 0, spin: 0, shield: 0, slow: 0,
      drift: 0, driftDir: 0, offroad: false, finished: false, finishTime: 0,
      lane: (rand() - 0.5) * 0.7, wobble: rand() * Math.PI * 2, place: i + 1,
    };
  });
  updatePlaces();
  const p = player();
  camera = { x: p.x, y: p.y, zoom: 1 };
}

const player = () => karts[0];

function totalProgress(k) {
  return (k.lap - 1) + k.sample / line.samples.length;
}

function updatePlaces() {
  const sorted = [...karts].sort((a, b) =>
    (b.finished - a.finished) || (totalProgress(b) - totalProgress(a)));
  sorted.forEach((k, i) => { k.place = i + 1; });
  return sorted;
}

// ---------- items ----------
function giveItem(k) {
  // Comeback weighting: karts at the back draw stronger items.
  const pool = k.place <= 2
    ? ['peel', 'peel', 'umbrella', 'chili']
    : k.place <= 5
      ? ['chili', 'peel', 'horn', 'umbrella', 'cloud']
      : ['chili', 'chili', 'cloud', 'horn', 'umbrella'];
  k.item = ITEMS.find((it) => it.id === pool[Math.floor(rand() * pool.length)]);
  k.itemRoll = 0.7;
  if (k.isPlayer) sfx.pickup();
}

function hitKart(k, kind) {
  if (k.shield > 0) {
    k.shield = 0;
    burst(k.x, k.y, '#a8dadc', 14);
    if (k.isPlayer) showBanner('☂️ Shield saved you!');
    return;
  }
  if (kind === 'spin') { k.spin = 1.15; if (k.isPlayer) sfx.spin(); }
  if (kind === 'slow') { k.slow = 2.6; }
  burst(k.x, k.y, '#ffd166', 16);
}

function useItem(k) {
  if (!k.item || k.itemRoll > 0 || k.finished) return;
  const id = k.item.id;
  k.item = null;
  if (id === 'chili') {
    k.boost = Math.max(k.boost, 1.6);
    if (k.isPlayer) { sfx.boost(); showBanner('🌶️ Chili Boost!'); }
  } else if (id === 'peel') {
    peels.push({
      x: k.x - Math.cos(k.angle) * 34, y: k.y - Math.sin(k.angle) * 34,
      owner: k, age: 0,
    });
    if (k.isPlayer) showBanner('🥭 Mango peel dropped');
  } else if (id === 'horn') {
    if (k.isPlayer) sfx.horn();
    burst(k.x, k.y, '#ffe66d', 22);
    for (const other of karts) {
      if (other !== k && Math.hypot(other.x - k.x, other.y - k.y) < 190) hitKart(other, 'spin');
    }
    if (k.isPlayer) showBanner('📯 Rickshaw Horn!');
  } else if (id === 'umbrella') {
    k.shield = 12;
    if (k.isPlayer) showBanner('☂️ Umbrella Shield up');
  } else if (id === 'cloud') {
    const leader = updatePlaces()[0];
    if (leader && leader !== k) {
      hitKart(leader, 'slow');
      if (k.isPlayer) showBanner(`🌧️ Monsoon cloud on ${leader.name}!`);
    } else {
      k.boost = Math.max(k.boost, 1.1);
      if (k.isPlayer) showBanner('🌧️ Cloud boost!');
    }
  }
}

function burst(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2, sp = 40 + rand() * 190;
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.5 + rand() * 0.5, color, r: 2 + rand() * 4 });
  }
}

function showBanner(text) {
  banner = text;
  bannerUntil = raceTime + 2.2;
}

// ---------- driving ----------
function driveKart(k, dt, input) {
  const near = nearestSample(line, k.x, k.y, k.sample);
  const prevSample = k.sample;
  k.sample = near.index;
  k.offroad = near.dist > track.width / 2;

  // Lap crossing: sample wraps from the end of the loop to the start.
  const n = line.samples.length;
  if (state === 'race' && !k.finished && prevSample > n * 0.8 && k.sample < n * 0.2) {
    const lapTime = raceTime - k.lapStart;
    k.lapStart = raceTime;
    if (k.lap >= 1 && lapTime > 5) {
      k.lastLap = lapTime;
      if (!k.bestLap || lapTime < k.bestLap) k.bestLap = lapTime;
    }
    k.lap += 1;
    if (k.lap > track.laps) {
      k.finished = true;
      k.finishTime = raceTime;
      finishOrder.push(k);
      if (k.isPlayer) finishRace();
    } else if (k.isPlayer) {
      sfx.lap();
      showBanner(k.lap === track.laps ? '🏁 Final lap!' : `Lap ${k.lap} / ${track.laps}`);
    }
  }

  const speed = Math.hypot(k.vx, k.vy);
  const forward = Math.cos(k.angle) * k.vx + Math.sin(k.angle) * k.vy;
  let maxSpeed = 430 * (k.isPlayer ? 1 : k.skill);
  if (k.offroad) maxSpeed *= 0.46;
  if (k.slow > 0) maxSpeed *= 0.55;
  if (k.boost > 0) maxSpeed *= 1.45;

  if (k.spin > 0) {
    k.spin -= dt;
    k.angle += dt * 11;
    k.vx *= Math.pow(0.12, dt);
    k.vy *= Math.pow(0.12, dt);
  } else {
    const steerAuthority = clamp(Math.abs(forward) / 150, 0, 1);
    const drifting = input.drift && Math.abs(forward) > 190 && input.steer !== 0;
    if (drifting) {
      if (k.drift === 0) k.driftDir = input.steer;
      k.drift += dt;
      k.angle += k.driftDir * 2.55 * dt * steerAuthority;
      if (rand() < 0.75) {
        particles.push({
          x: k.x - Math.cos(k.angle) * 16, y: k.y - Math.sin(k.angle) * 16,
          vx: -k.vx * 0.15 + (rand() - 0.5) * 60, vy: -k.vy * 0.15 + (rand() - 0.5) * 60,
          life: 0.55, color: k.drift > 0.9 ? '#ff9f1c' : '#e9ecef', r: 4 + rand() * 5,
        });
      }
      skids.push({ x: k.x, y: k.y, angle: k.angle, life: 5 });
      if (skids.length > 420) skids.shift();
    } else {
      if (k.drift > 0.55) { // release the drift, collect the boost
        k.boost = Math.max(k.boost, k.drift > 1.1 ? 1.15 : 0.65);
        if (k.isPlayer) { sfx.boost(); showBanner('💨 Drift boost!'); }
      }
      k.drift = 0;
      k.angle += input.steer * 2.35 * dt * steerAuthority * (forward < 0 ? -1 : 1);
    }

    const accel = k.boost > 0 ? 560 : 385;
    if (input.throttle > 0) {
      k.vx += Math.cos(k.angle) * accel * dt;
      k.vy += Math.sin(k.angle) * accel * dt;
    } else if (input.throttle < 0) {
      const brake = forward > 30 ? 620 : 240;
      k.vx -= Math.cos(k.angle) * brake * dt;
      k.vy -= Math.sin(k.angle) * brake * dt;
    }
    // Grip: kill sideways velocity, less of it while drifting.
    const fx = Math.cos(k.angle), fy = Math.sin(k.angle);
    const fwd = fx * k.vx + fy * k.vy;
    const sideX = k.vx - fx * fwd, sideY = k.vy - fy * fwd;
    const grip = Math.pow(drifting ? 0.32 : 0.012, dt);
    k.vx = fx * fwd + sideX * grip;
    k.vy = fy * fwd + sideY * grip;
    const drag = Math.pow(k.offroad ? 0.32 : 0.72, dt);
    k.vx *= drag; k.vy *= drag;
    const sp = Math.hypot(k.vx, k.vy);
    if (sp > maxSpeed) { k.vx *= maxSpeed / sp; k.vy *= maxSpeed / sp; }
  }

  k.x += k.vx * dt;
  k.y += k.vy * dt;
  k.boost = Math.max(0, k.boost - dt);
  k.slow = Math.max(0, k.slow - dt);
  k.shield = Math.max(0, k.shield - dt);
  k.itemRoll = Math.max(0, k.itemRoll - dt);
  if (k.boost > 0 && rand() < 0.9) {
    particles.push({
      x: k.x - Math.cos(k.angle) * 22, y: k.y - Math.sin(k.angle) * 22,
      vx: -Math.cos(k.angle) * 160, vy: -Math.sin(k.angle) * 160,
      life: 0.34, color: rand() < 0.5 ? '#ff8500' : '#ffd60a', r: 5 + rand() * 6,
    });
  }
  return speed;
}

function aiInput(k, dt) {
  const n = line.samples.length;
  const speed = Math.hypot(k.vx, k.vy);
  const look = Math.floor(10 + speed / 16);
  const target = line.samples[(k.sample + look) % n];
  k.wobble += dt * 0.7;
  const lane = clamp(k.lane + Math.sin(k.wobble) * 0.16, -0.38, 0.38);
  const tx = target.x + Math.cos(target.angle + Math.PI / 2) * lane * track.width;
  const ty = target.y + Math.sin(target.angle + Math.PI / 2) * lane * track.width;
  const want = Math.atan2(ty - k.y, tx - k.x);
  let diff = (want - k.angle) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  // Rubber-banding keeps the pack honest but beatable.
  const gap = totalProgress(player()) - totalProgress(k);
  const catchUp = clamp(gap * 0.22, -0.07, 0.1);
  const corner = Math.abs(diff) > 0.85 ? 0.45 : Math.abs(diff) > 0.5 ? 0.72 : 1;
  const throttle = speed > 430 * k.skill * corner * (1 + catchUp) ? 0 : 1;
  if (k.item && k.itemRoll === 0 && rand() < dt * 0.55) useItem(k);
  return {
    steer: clamp(diff * 2.4, -1, 1),
    throttle,
    drift: Math.abs(diff) > 0.62 && speed > 250,
  };
}

function playerInput() {
  const steer = (keys['a'] || keys['arrowleft'] ? -1 : 0) + (keys['d'] || keys['arrowright'] ? 1 : 0);
  const throttle = (keys['w'] || keys['arrowup'] ? 1 : 0) + (keys['s'] || keys['arrowdown'] ? -1 : 0);
  if (keys['e'] || keys['shift']) { useItem(player()); keys['e'] = false; keys['shift'] = false; }
  return { steer, throttle, drift: !!keys[' '] };
}

function collideKarts() {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < 40) {
        const push = (40 - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          a.vx += nx * rel * 0.55; a.vy += ny * rel * 0.55;
          b.vx -= nx * rel * 0.55; b.vy -= ny * rel * 0.55;
          burst((a.x + b.x) / 2, (a.y + b.y) / 2, '#ffffff', 5);
        }
      }
    }
  }
}

function stepRace(dt) {
  raceTime += dt;
  for (const k of karts) {
    const input = k.finished
      ? aiInput(k, dt)
      : k.isPlayer ? playerInput() : aiInput(k, dt);
    driveKart(k, dt, input);
  }
  collideKarts();
  for (const crate of crates) {
    crate.taken = Math.max(0, crate.taken - dt);
    if (crate.taken > 0) continue;
    for (const k of karts) {
      if (!k.item && !k.finished && Math.hypot(k.x - crate.x, k.y - crate.y) < 42) {
        crate.taken = 6;
        giveItem(k);
        burst(crate.x, crate.y, '#80ffdb', 12);
        break;
      }
    }
  }
  for (const peel of peels) peel.age += dt;
  peels = peels.filter((peel) => {
    if (peel.age > 26) return false;
    for (const k of karts) {
      if (k === peel.owner && peel.age < 1.4) continue;
      if (Math.hypot(k.x - peel.x, k.y - peel.y) < 34) {
        hitKart(k, 'spin');
        if (k.isPlayer) showBanner('🥭 Mango peel!');
        return false;
      }
    }
    return true;
  });
  updatePlaces();
  const p = player();
  camera.x = lerp(camera.x, p.x + p.vx * 0.42, 1 - Math.pow(0.0018, dt));
  camera.y = lerp(camera.y, p.y + p.vy * 0.42, 1 - Math.pow(0.0018, dt));
  const speedRatio = Math.hypot(p.vx, p.vy) / 430;
  camera.zoom = lerp(camera.zoom, 1.06 - speedRatio * 0.16, 1 - Math.pow(0.01, dt));
  enginePitch(speedRatio, p.drift > 0);
}

// ---------- rendering ----------
function worldToScreen(x, y) {
  return [
    W / 2 + (x - camera.x) * camera.zoom,
    H / 2 + (y - camera.y) * camera.zoom,
  ];
}

function drawGround() {
  const t = track.theme;
  ctx.fillStyle = t.ground;
  ctx.fillRect(0, 0, W, H);
  // Mown stripes in world space so speed reads on the grass.
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
  ctx.fillStyle = t.groundAlt;
  const stripe = 190;
  const x0 = Math.floor((camera.x - W / camera.zoom) / stripe) * stripe;
  const x1 = camera.x + W / camera.zoom;
  for (let x = x0; x < x1; x += stripe * 2) {
    ctx.fillRect(x, camera.y - H / camera.zoom, stripe, H * 2 / camera.zoom);
  }
  ctx.restore();
}

function traceCentreline() {
  const s = line.samples;
  ctx.beginPath();
  s.forEach((p, i) => {
    const [x, y] = worldToScreen(p.x, p.y);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

function drawTrack() {
  const t = track.theme;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Kerbs: alternating segments under the road edge.
  const s = line.samples;
  for (let i = 0; i < s.length; i += 4) {
    ctx.strokeStyle = Math.floor(i / 4) % 2 ? t.kerbA : t.kerbB;
    ctx.lineWidth = (track.width + 26) * camera.zoom;
    ctx.beginPath();
    for (let j = 0; j <= 4; j++) {
      const p = s[(i + j) % s.length];
      const [x, y] = worldToScreen(p.x, p.y);
      if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  traceCentreline();
  ctx.strokeStyle = t.road;
  ctx.lineWidth = track.width * camera.zoom;
  ctx.stroke();
  // Wet sheen / centre dashes.
  traceCentreline();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 4 * camera.zoom;
  ctx.setLineDash([34 * camera.zoom, 42 * camera.zoom]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Shortcut ribbon.
  const a = s[Math.floor(track.shortcut.from / track.points.length * s.length)];
  const b = s[Math.floor(track.shortcut.to / track.points.length * s.length)];
  const [ax, ay] = worldToScreen(a.x, a.y);
  const [bx, by] = worldToScreen(b.x, b.y);
  ctx.strokeStyle = 'rgba(233,196,106,0.55)';
  ctx.lineWidth = track.width * 0.52 * camera.zoom;
  ctx.beginPath(); ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 - 60 * camera.zoom, bx, by);
  ctx.stroke();
  // Start / finish checker line.
  const start = s[0];
  const [sx, sy] = worldToScreen(start.x, start.y);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(start.angle);
  ctx.scale(camera.zoom, camera.zoom);
  const cell = track.width / 8;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#111' : '#fff';
      ctx.fillRect(-cell / 2 + r * cell / 2, -track.width / 2 + c * cell, cell / 2, cell);
    }
  }
  ctx.restore();
  // Gantry banner over the line.
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(start.angle + Math.PI / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.fillStyle = '#14213d';
  ctx.fillRect(-track.width / 2 - 26, -46, track.width + 52, 34);
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 21px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★ MANGO MONSOON CUP ★', 0, -22);
  ctx.restore();
}

function drawDecor() {
  const t = track.theme;
  for (const d of decor) {
    const [x, y] = worldToScreen(d.x, d.y);
    if (x < -160 || x > W + 160 || y < -160 || y > H + 160) continue;
    const r = d.r * camera.zoom;
    if (d.kind === 'pond') {
      ctx.fillStyle = t.water;
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.7, r, d.hue * 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.ellipse(x - r * 0.4, y - r * 0.3, r * 0.7, r * 0.32, -0.5, 0, Math.PI * 2); ctx.fill();
    } else if (d.kind === 'stand') {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(x - r + 4, y - r * 0.6 + 6, r * 2, r * 1.2);
      ctx.fillStyle = t.stand;
      ctx.fillRect(x - r, y - r * 0.6, r * 2, r * 1.2);
      ctx.fillStyle = '#e63946';
      for (let i = 0; i < 4; i++) ctx.fillRect(x - r + i * r / 2, y - r * 0.6, r / 4, r * 1.2);
      ctx.fillStyle = '#fff8e7';
      ctx.font = `900 ${Math.max(9, r * 0.42)}px Trebuchet MS, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('TEA', x, y + r * 0.16);
    } else if (d.kind === 'lamp') {
      ctx.strokeStyle = '#495057';
      ctx.lineWidth = 4 * camera.zoom;
      ctx.beginPath(); ctx.moveTo(x, y + r); ctx.lineTo(x, y - r); ctx.stroke();
      const glow = ctx.createRadialGradient(x, y - r, 2, x, y - r, r * 2.4);
      glow.addColorStop(0, 'rgba(255,230,150,0.85)');
      glow.addColorStop(1, 'rgba(255,230,150,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y - r, r * 2.4, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(x + 6, y + 8, r, r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = t.tree;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = t.treeTop;
      ctx.beginPath(); ctx.arc(x - r * 0.28, y - r * 0.3, r * 0.62, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,209,102,0.9)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x + Math.cos(d.hue * 9 + i * 2.1) * r * 0.55, y + Math.sin(d.hue * 7 + i * 2.1) * r * 0.55, 3 * camera.zoom, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawCratesAndPeels(time) {
  for (const crate of crates) {
    if (crate.taken > 0) continue;
    const [x, y] = worldToScreen(crate.x, crate.y);
    if (x < -60 || x > W + 60 || y < -60 || y > H + 60) continue;
    const bob = Math.sin(time * 3.4 + crate.bob) * 4;
    const s = 30 * camera.zoom;
    ctx.save();
    ctx.translate(x, y + bob * camera.zoom);
    ctx.rotate(Math.sin(time * 2 + crate.bob) * 0.16);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(-s / 2 + 3, -s / 2 + 6, s, s);
    const grad = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
    grad.addColorStop(0, '#80ffdb'); grad.addColorStop(0.55, '#06d6a0'); grad.addColorStop(1, '#118ab2');
    ctx.fillStyle = grad;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.strokeStyle = '#fff8e7'; ctx.lineWidth = 3 * camera.zoom;
    ctx.strokeRect(-s / 2, -s / 2, s, s);
    ctx.fillStyle = '#073b4c';
    ctx.font = `900 ${s * 0.72}px Trebuchet MS, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 2);
    ctx.restore();
  }
  ctx.textBaseline = 'alphabetic';
  for (const peel of peels) {
    const [x, y] = worldToScreen(peel.x, peel.y);
    ctx.font = `${30 * camera.zoom}px serif`;
    ctx.textAlign = 'center';
    ctx.fillText('🥭', x, y + 10 * camera.zoom);
  }
}

function drawKart(k, time) {
  const [x, y] = worldToScreen(k.x, k.y);
  if (x < -90 || x > W + 90 || y < -90 || y > H + 90) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(k.angle);
  ctx.scale(camera.zoom, camera.zoom);
  // Shadow + wheels.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(3, 7, 27, 19, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#15181d';
  for (const [wx, wy] of [[15, -17], [15, 17], [-16, -18], [-16, 18]]) {
    ctx.save(); ctx.translate(wx, wy); ctx.rotate(k.isPlayer ? (keys['a'] ? -0.4 : keys['d'] ? 0.4 : 0) : 0);
    ctx.fillRect(-8, -5, 16, 10); ctx.restore();
  }
  // Body with nose, side pods and rear wing.
  ctx.fillStyle = k.color;
  ctx.beginPath();
  ctx.moveTo(30, 0); ctx.lineTo(16, -13); ctx.lineTo(-8, -15); ctx.lineTo(-22, -10);
  ctx.lineTo(-22, 10); ctx.lineTo(-8, 15); ctx.lineTo(16, 13); ctx.closePath(); ctx.fill();
  ctx.fillStyle = k.trim;
  ctx.fillRect(-27, -19, 8, 38);
  ctx.fillRect(8, -5, 18, 10);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(19, -4, 7, 3.4, -0.3, 0, Math.PI * 2); ctx.fill();
  // Driver: helmet + visor.
  ctx.fillStyle = k.trim;
  ctx.beginPath(); ctx.arc(-4, 0, 10.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = k.color;
  ctx.beginPath(); ctx.arc(-4, 0, 10.5, -0.9, 0.9); ctx.fill();
  ctx.fillStyle = '#14213d';
  ctx.fillRect(1, -6, 6, 12);
  ctx.restore();

  if (k.shield > 0) {
    ctx.strokeStyle = 'rgba(168,218,220,0.9)';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(x, y, 42 * camera.zoom, 0, Math.PI * 2); ctx.stroke();
    ctx.font = `${24 * camera.zoom}px serif`;
    ctx.textAlign = 'center';
    ctx.fillText('☂️', x, y - 44 * camera.zoom);
  }
  if (k.slow > 0) {
    ctx.font = `${30 * camera.zoom}px serif`;
    ctx.textAlign = 'center';
    ctx.fillText('🌧️', x, y - 46 * camera.zoom);
  }
  // Name plate.
  ctx.font = '800 13px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  const label = k.isPlayer ? '▼ YOU' : k.name;
  const w = ctx.measureText(label).width + 14;
  ctx.fillStyle = k.isPlayer ? '#ffd166' : 'rgba(7,25,40,0.72)';
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - 58 * camera.zoom, w, 19, 9); ctx.fill();
  ctx.fillStyle = k.isPlayer ? '#3a2200' : '#fff8e7';
  ctx.fillText(label, x, y - 58 * camera.zoom + 14);
  void time;
}

function fmtTime(sec) {
  if (sec == null) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function panel(x, y, w, h, r = 16) {
  ctx.fillStyle = 'rgba(7,25,40,0.78)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.55)';
  ctx.lineWidth = 2; ctx.stroke();
}

function drawHud() {
  const p = player();
  const sorted = updatePlaces();
  // Position + lap, top left.
  panel(18, 16, 286, 118);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 52px Trebuchet MS, sans-serif';
  const suffix = ['st', 'nd', 'rd'][p.place - 1] || 'th';
  ctx.fillText(`${p.place}${suffix}`, 36, 72);
  ctx.fillStyle = '#fff8e7';
  ctx.font = '800 21px Trebuchet MS, sans-serif';
  ctx.fillText(`LAP ${Math.min(p.lap, track.laps)}/${track.laps}`, 150, 56);
  ctx.font = '700 16px Trebuchet MS, sans-serif';
  ctx.fillText(`⏱ ${fmtTime(raceTime)}`, 150, 82);
  ctx.fillText(`Best ${fmtTime(p.bestLap)}`, 36, 112);
  ctx.fillStyle = 'rgba(255,248,231,0.75)';
  ctx.font = '700 13px Trebuchet MS, sans-serif';
  ctx.fillText(track.name, 150, 108);

  // Live standings, top right.
  panel(W - 216, 16, 198, 34 + sorted.length * 25);
  ctx.font = '900 15px Trebuchet MS, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('🏆 STANDINGS', W - 196, 42);
  sorted.forEach((k, i) => {
    const y = 70 + i * 25;
    ctx.fillStyle = k.color;
    ctx.beginPath(); ctx.arc(W - 188, y - 5, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = k.isPlayer ? '#ffd166' : '#fff8e7';
    ctx.font = `${k.isPlayer ? '900' : '700'} 16px Trebuchet MS, sans-serif`;
    ctx.fillText(`${i + 1}. ${k.name}${k.finished ? ' 🏁' : ''}`, W - 172, y);
  });

  // Item slot, bottom left.
  panel(18, H - 128, 112, 112, 20);
  ctx.textAlign = 'center';
  if (p.item) {
    const rolling = p.itemRoll > 0;
    const shown = rolling ? ITEMS[Math.floor(raceTime * 14) % ITEMS.length] : p.item;
    ctx.font = '54px serif';
    ctx.fillText(shown.icon, 74, H - 62);
    ctx.fillStyle = '#fff8e7';
    ctx.font = '800 13px Trebuchet MS, sans-serif';
    ctx.fillText(rolling ? '...' : p.item.name, 74, H - 34);
  } else {
    ctx.fillStyle = 'rgba(255,248,231,0.55)';
    ctx.font = '900 30px Trebuchet MS, sans-serif';
    ctx.fillText('🎁', 74, H - 66);
    ctx.font = '700 12px Trebuchet MS, sans-serif';
    ctx.fillText('grab a crate', 74, H - 40);
  }
  ctx.fillStyle = 'rgba(255,248,231,0.8)';
  ctx.font = '700 12px Trebuchet MS, sans-serif';
  ctx.fillText('Shift / E', 74, H - 20);

  // Speedometer + drift charge, bottom right.
  const speedKmh = Math.round(Math.hypot(p.vx, p.vy) * 0.36);
  panel(W - 196, H - 128, 178, 112, 20);
  ctx.textAlign = 'center';
  ctx.fillStyle = p.boost > 0 ? '#ff9f1c' : '#fff8e7';
  ctx.font = '900 46px Trebuchet MS, sans-serif';
  ctx.fillText(String(speedKmh), W - 107, H - 70);
  ctx.font = '800 14px Trebuchet MS, sans-serif';
  ctx.fillText(p.boost > 0 ? '🔥 BOOST km/h' : 'km/h', W - 107, H - 46);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath(); ctx.roundRect(W - 176, H - 36, 138, 12, 6); ctx.fill();
  if (p.drift > 0) {
    ctx.fillStyle = p.drift > 1.1 ? '#ff8500' : p.drift > 0.55 ? '#ffd60a' : '#80ffdb';
    ctx.beginPath(); ctx.roundRect(W - 176, H - 36, 138 * clamp(p.drift / 1.2, 0, 1), 12, 6); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,248,231,0.85)';
  ctx.font = '700 11px Trebuchet MS, sans-serif';
  ctx.fillText('DRIFT', W - 107, H - 12);

  drawMinimap(sorted);

  if (banner && raceTime < bannerUntil) {
    ctx.textAlign = 'center';
    ctx.font = '900 40px Trebuchet MS, sans-serif';
    const w = ctx.measureText(banner).width + 56;
    panel(W / 2 - w / 2, 92, w, 62, 31);
    ctx.fillStyle = '#fff3b0';
    ctx.fillText(banner, W / 2, 135);
  }
  if (paused) {
    ctx.fillStyle = 'rgba(4,18,32,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff3b0';
    ctx.font = '900 64px Trebuchet MS, sans-serif';
    ctx.fillText('⏸ PAUSED', W / 2, H / 2);
    ctx.font = '700 20px Trebuchet MS, sans-serif';
    ctx.fillStyle = '#fff8e7';
    ctx.fillText('Press P to keep racing', W / 2, H / 2 + 42);
  }
}

function drawMinimap(sorted) {
  const mw = 196, mh = 150, mx = W / 2 - mw / 2, my = H - mh - 14;
  panel(mx, my, mw, mh, 16);
  const s = line.samples;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of s) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const scale = Math.min((mw - 26) / (maxX - minX), (mh - 26) / (maxY - minY));
  const ox = mx + mw / 2 - (minX + maxX) / 2 * scale;
  const oy = my + mh / 2 - (minY + maxY) / 2 * scale;
  ctx.beginPath();
  s.forEach((p, i) => {
    const x = ox + p.x * scale, y = oy + p.y * scale;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,248,231,0.85)';
  ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = '#3a4152';
  ctx.lineWidth = 4; ctx.stroke();
  for (const k of [...sorted].reverse()) {
    ctx.fillStyle = k.color;
    ctx.strokeStyle = k.isPlayer ? '#fff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = k.isPlayer ? 2.5 : 1;
    ctx.beginPath();
    ctx.arc(ox + k.x * scale, oy + k.y * scale, k.isPlayer ? 6.5 : 5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

function drawWeather(time) {
  const t = track.theme;
  if (t.rain) {
    ctx.strokeStyle = 'rgba(174,226,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const x = ((i * 173 + time * 620) % (W + 80)) - 40;
      const y = ((i * 291 + time * 980) % (H + 80)) - 40;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 7, y + 22);
    }
    ctx.stroke();
  }
  if (t.night) {
    for (let i = 0; i < 46; i++) {
      const x = (i * 271 + Math.sin(time * 0.9 + i) * 26 + W) % W;
      const y = (i * 197 + Math.cos(time * 0.7 + i * 1.7) * 20 + H) % H;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 2.2 + i * 2.4));
      ctx.fillStyle = `rgba(190,255,160,${0.75 * tw})`;
      ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    const p = player();
    const [px, py] = worldToScreen(p.x, p.y);
    const beam = ctx.createRadialGradient(px, py, 60, px, py, 560);
    beam.addColorStop(0, 'rgba(0,0,0,0)');
    beam.addColorStop(1, 'rgba(2,6,18,0.52)');
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, W, H);
  }
}

function render(time) {
  drawGround();
  drawDecor();
  drawTrack();
  // Skid marks under the karts.
  ctx.strokeStyle = 'rgba(10,10,14,0.5)';
  ctx.lineWidth = 7 * camera.zoom;
  ctx.lineCap = 'round';
  for (const skid of skids) {
    const [x, y] = worldToScreen(skid.x, skid.y);
    ctx.globalAlpha = clamp(skid.life / 5, 0, 1) * 0.8;
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(skid.angle) * 9 * camera.zoom, y - Math.sin(skid.angle) * 9 * camera.zoom);
    ctx.lineTo(x + Math.cos(skid.angle) * 9 * camera.zoom, y + Math.sin(skid.angle) * 9 * camera.zoom);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  drawCratesAndPeels(time);
  for (const k of [...karts].sort((a, b) => a.y - b.y)) drawKart(k, time);
  for (const part of particles) {
    const [x, y] = worldToScreen(part.x, part.y);
    ctx.globalAlpha = clamp(part.life * 1.8, 0, 1);
    ctx.fillStyle = part.color;
    ctx.beginPath(); ctx.arc(x, y, part.r * camera.zoom, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawWeather(time);
  if (state !== 'menu') drawHud();
  if (state === 'countdown') {
    const num = Math.ceil(countdown);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(4,18,32,0.35)';
    ctx.fillRect(0, 0, W, H);
    ctx.font = '900 150px Trebuchet MS, sans-serif';
    ctx.fillStyle = num === 0 ? '#06d6a0' : '#ffd166';
    ctx.strokeStyle = '#14213d'; ctx.lineWidth = 12;
    const label = countdown <= 0.05 ? 'GO!' : String(num);
    ctx.strokeText(label, W / 2, H / 2 + 30);
    ctx.fillText(label, W / 2, H / 2 + 30);
    ctx.font = '800 24px Trebuchet MS, sans-serif';
    ctx.fillStyle = '#fff8e7';
    ctx.fillText(`${track.name} · ${track.laps} laps · shortcut: ${track.shortcut.name}`, W / 2, H / 2 + 92);
  }
}

// ---------- flow ----------
const menuEl = document.getElementById('menu');
const resultsEl = document.getElementById('results');
const cardsEl = document.getElementById('trackCards');

TRACKS.forEach((t, i) => {
  const card = document.createElement('button');
  card.className = 'track-card' + (i === 0 ? ' selected' : '');
  card.setAttribute('role', 'radio');
  card.innerHTML = `<strong>${['🌧️', '🌅', '🌌'][i]} ${t.name}</strong><span>${t.blurb}<br>${t.laps} laps · shortcut: ${t.shortcut.name}</span>`;
  card.addEventListener('click', () => {
    trackIndex = i;
    track = t;
    seed = 7 + i * 131;
    resetRace();
    document.querySelectorAll('.track-card').forEach((c, j) =>
      c.classList.toggle('selected', j === i));
    sfx.click();
  });
  cardsEl.appendChild(card);
});

function startRace() {
  seed = 1000 + trackIndex * 977 + Math.floor(Math.random() * 500);
  resetRace();
  menuEl.classList.add('hidden');
  resultsEl.classList.add('hidden');
  state = 'countdown';
  countdown = 3.2;
  startEngine();
  sfx.count(false);
}

function finishRace() {
  state = 'finished';
  sfx.finish();
  const sorted = updatePlaces();
  const p = player();
  document.getElementById('resultKicker').textContent =
    `${track.name} · your time ${fmtTime(p.finishTime)} · best lap ${fmtTime(p.bestLap)}`;
  document.getElementById('resultTitle').textContent =
    p.place === 1 ? '🏆 You win the cup!' :
    p.place <= 3 ? `🥈 Podium! ${p.place}${['st', 'nd', 'rd'][p.place - 1]} place` :
    `🏁 Finished ${p.place}th`;
  document.getElementById('resultList').innerHTML = sorted.map((k) =>
    `<li class="${k.isPlayer ? 'me' : ''}">${k.name}` +
    `${k.finished ? ` — ${fmtTime(k.finishTime)}` : ` — lap ${Math.min(k.lap, track.laps)}`}</li>`).join('');
  setTimeout(() => resultsEl.classList.remove('hidden'), 900);
  for (let i = 0; i < 5; i++) {
    burst(p.x + (rand() - 0.5) * 260, p.y + (rand() - 0.5) * 200,
      ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#ff9f1c'][i], 26);
  }
}

document.getElementById('startBtn').addEventListener('click', startRace);
document.getElementById('againBtn').addEventListener('click', startRace);
document.getElementById('menuBtn').addEventListener('click', () => {
  resultsEl.classList.add('hidden');
  menuEl.classList.remove('hidden');
  state = 'menu';
  resetRace();
});

// Staged scenes for screenshots: the real game, driven by its own AI.
function stageShot(kind) {
  seed = 4242;
  track = TRACKS[kind === 'end' ? 1 : 0];
  trackIndex = kind === 'end' ? 1 : 0;
  resetRace();
  menuEl.classList.add('hidden');
  if (kind === 'start') {
    state = 'countdown';
    countdown = 2.4;
    camera.zoom = 0.92;
    return;
  }
  state = 'race';
  const steps = kind === 'end' ? 60 * 26 : 60 * 13;
  for (let i = 0; i < steps; i++) {
    // Player kart is AI-driven in shots so the pack stays together.
    const p = player();
    const input = aiInput(p, 1 / 60);
    raceTime += 1 / 60;
    for (const k of karts) driveKart(k, 1 / 60, k.isPlayer ? input : aiInput(k, 1 / 60));
    collideKarts();
    for (const crate of crates) {
      crate.taken = Math.max(0, crate.taken - 1 / 60);
      if (crate.taken > 0) continue;
      for (const k of karts) {
        if (!k.item && Math.hypot(k.x - crate.x, k.y - crate.y) < 42) {
          crate.taken = 6; giveItem(k); break;
        }
      }
    }
    updatePlaces();
  }
  const p = player();
  if (kind === 'play') {
    p.item = ITEMS[0];
    p.boost = 1.2;
    p.lap = 2;
    showBanner('🌶️ Chili Boost!');
    bannerUntil = raceTime + 99;
  } else {
    p.lap = 3;
    p.item = ITEMS[2];
    showBanner('🏁 Final lap!');
    bannerUntil = raceTime + 99;
  }
  camera.x = p.x; camera.y = p.y; camera.zoom = 1.02;
  // A peel and a shield in frame tell the item story at a glance.
  const rival = karts[1];
  rival.shield = 9;
  peels.push({ x: p.x - Math.cos(p.angle) * 90, y: p.y - Math.sin(p.angle) * 90, owner: rival, age: 2 });
}

resetRace();
if (SHOT) stageShot(SHOT);

let last = performance.now();
let menuOrbit = 0;
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  const time = now / 1000;
  if (state === 'menu') {
    menuOrbit += dt * 0.055;
    const s = line.samples[Math.floor(menuOrbit * line.samples.length) % line.samples.length];
    camera.x = s.x; camera.y = s.y; camera.zoom = 0.62;
    for (const k of karts) driveKart(k, dt, aiInput(k, dt));
    collideKarts();
  } else if (state === 'countdown') {
    const before = Math.ceil(countdown);
    countdown -= dt;
    if (Math.ceil(countdown) !== before && countdown > 0) sfx.count(false);
    if (countdown <= 0) {
      state = 'race';
      raceTime = 0;
      for (const k of karts) k.lapStart = 0;
      sfx.count(true);
      showBanner('🏁 GO!');
    }
    const p = player();
    camera.x = lerp(camera.x, p.x, 0.08);
    camera.y = lerp(camera.y, p.y, 0.08);
    camera.zoom = lerp(camera.zoom, 1.0, 0.05);
  } else if (state === 'race' && !paused && !SHOT) {
    // Fixed substeps keep collisions stable at any frame rate.
    const sub = 2;
    for (let i = 0; i < sub; i++) stepRace(dt / sub);
  } else if (state === 'finished') {
    for (const k of karts) driveKart(k, dt, aiInput(k, dt));
    collideKarts();
    const p = player();
    camera.x = lerp(camera.x, p.x, 0.05);
    camera.y = lerp(camera.y, p.y, 0.05);
  }
  for (const part of particles) {
    part.x += part.vx * dt; part.y += part.vy * dt;
    part.vx *= Math.pow(0.1, dt); part.vy *= Math.pow(0.1, dt);
    part.life -= dt;
  }
  particles = particles.filter((p) => p.life > 0);
  for (const skid of skids) skid.life -= dt;
  skids = skids.filter((s) => s.life > 0);
  render(time);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
