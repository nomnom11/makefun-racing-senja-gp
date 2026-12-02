// physics.js — fisika mobil top-down: akselerasi, grip lateral, drift,
// rumput (off-track), tabrakan antar mobil, dan pelacakan progres/lap.
// Deterministik: tanpa Date.now / Math.random di jalur ini.

import { trackPoint, trackTangent } from "./tracks.js";

// Cari sampel centerline terdekat dari (x, y), mulai dari tebakan hint.
// Jendela SEMPIT (±12) disengaja: kaki-kaki trek yang berdekatan (hairpin /
// chicane) bisa saling menempel — jendela lebar membuat sampel "melompat"
// ke kaki trek yang salah dan mobil memotong infield.
export function nearestSample(track, x, y, hint) {
  const n = track.count;
  let best = ((Math.round(hint) % n) + n) % n;
  let bestD = Infinity;
  for (let k = -12; k <= 12; k++) {
    const i = (((best + k) % n) + n) % n;
    const p = track.points[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// Satu langkah fisika untuk satu mobil. input: {steer(-1..1), gas(0/1),
// brake(0/1), drift(bool)}. Mengembalikan event visual (skid/smoke).
export function stepCar(track, car, input, dt) {
  const def = car.def;
  const speed = Math.hypot(car.vx, car.vy);
  const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
  const forwardSpeed = car.vx * fx + car.vy * fy;
  const near = nearestSample(track, car.x, car.y, car.sample);
  car.sample = near.index;
  const halfW = track.width / 2;
  const offTrack = near.dist > halfW + 6;
  car.offTrack = offTrack;

  // Kemudi: makin cepat makin kecil efeknya, nol saat diam.
  const steerAuthority = Math.min(1, Math.abs(forwardSpeed) / 130);
  const dir = forwardSpeed >= 0 ? 1 : -1;
  car.angle += input.steer * def.turn * steerAuthority * dir * dt;

  // Akselerasi / rem / mundur.
  const nfx = Math.cos(car.angle), nfy = Math.sin(car.angle);
  const top = offTrack ? def.topSpeed * 0.65 : def.topSpeed;
  if (input.gas && forwardSpeed < top) {
    car.vx += nfx * def.accel * dt;
    car.vy += nfy * def.accel * dt;
  }
  if (input.brake) {
    const bs = def.brake * dt;
    if (forwardSpeed > 20) {
      car.vx -= nfx * bs; car.vy -= nfy * bs;
    } else {
      car.vx -= nfx * def.accel * 0.45 * dt;
      car.vy -= nfy * def.accel * 0.45 * dt;
    }
  }
  // Grip lateral: bunuh komponen kecepatan tegak lurus arah mobil.
  // Saat drift (handbrake / belok keras di kecepatan tinggi) grip runtuh.
  const wantDrift = input.drift || (Math.abs(input.steer) > 0.85 && Math.abs(forwardSpeed) > 320);
  const gripRate = wantDrift ? def.driftGrip : def.grip;
  const fvx = car.vx * nfx + car.vy * nfy;
  let lvx = car.vx - fvx * nfx;
  let lvy = car.vy - fvx * nfy;
  const keep = Math.exp(-gripRate * dt);
  lvx *= keep; lvy *= keep;
  car.vx = fvx * nfx + lvx;
  car.vy = fvx * nfy + lvy;
  car.drifting = wantDrift && Math.hypot(lvx, lvy) > 60;

  // Drag + batas kecepatan.
  const drag = offTrack ? Math.exp(-0.8 * dt) : Math.exp(-0.22 * dt);
  car.vx *= drag; car.vy *= drag;
  const sp2 = Math.hypot(car.vx, car.vy);
  const cap = offTrack ? top : def.topSpeed * 1.06;
  if (sp2 > cap) { car.vx *= cap / sp2; car.vy *= cap / sp2; }

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Progres: indeks sampel + 4 gerbang kuarter untuk validasi lap.
  if (car.sample > car.lastSample + 40 && car.lastSample < 60) car.wrapped = true;
  const prev = car.lastSample;
  car.lastSample = car.sample;
  // Gerbang kuarter dilewati? Empat gerbang interior (1/8, 3/8, 5/8, 7/8 lap)
  // — gerbang di garis start sendiri tidak pernah terlewati sebagai sampel.
  for (let g = 0; g < 4; g++) {
    const gateIdx = Math.floor(track.count * (2 * g + 1) / 8);
    if (prev < gateIdx && car.sample >= gateIdx && car.sample - prev < 200) car.gates[g] = true;
  }
  // Garis start dilewati setelah semua gerbang -> lap sah.
  if (car.wrapped || (prev > track.count - 60 && car.sample < 60)) {
    if (car.gates.every(Boolean)) {
      car.lap++;
      car.lapJustDone = true;
    }
    car.gates = [false, false, false, false];
    car.wrapped = false;
  }
  // Dorong mobil kembali bila keluar jauh dari dunia (pengaman).
  if (car.x < 0 || car.y < 0 || car.x > 2800 || car.y > 2000) {
    const p = trackPoint(track, car.sample);
    const t = trackTangent(track, car.sample);
    car.x = p.x; car.y = p.y;
    car.angle = Math.atan2(t.y, t.x);
    car.vx = t.x * 60; car.vy = t.y * 60;
  }
  return { offTrack, drifting: car.drifting, speed: Math.hypot(car.vx, car.vy) };
}

// Tabrakan lingkaran: dorong posisi berlawanan + tukarkan hanya komponen
// kecepatan yang saling mendekat (restitusi kecil) — kecepatan tangensial
// dipertahankan supaya rombongan tidak saling mengerem sampai merangkak.
export function collideCars(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 42;
  if (d > 0.01 && d < min) {
    const push = (min - d) / 2;
    const nx = dx / d, ny = dy / d;
    a.x -= nx * push; a.y -= ny * push;
    b.x += nx * push; b.y += ny * push;
    const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rel < 0) {
      const impulse = -rel * 0.4;
      a.vx -= nx * impulse; a.vy -= ny * impulse;
      b.vx += nx * impulse; b.vy += ny * impulse;
    }
  }
}

// Mobil baru di grid start: berbaris 2 kolom di belakang garis finis.
export function makeRacer(def, track, slot, color, name) {
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const startIdx = 0;
  const p = trackPoint(track, startIdx - row * 4.5);
  const t = trackTangent(track, startIdx - row * 4.5);
  const nx = -t.y, ny = t.x;
  const off = (col === 0 ? -30 : 30);
  return {
    def, color, name,
    x: p.x + nx * off, y: p.y + ny * off,
    angle: Math.atan2(t.y, t.x),
    vx: t.x * 0, vy: t.y * 0,
    sample: 0, lastSample: 0, gates: [false, false, false, false],
    lap: 1, lapJustDone: false, wrapped: false,
    offTrack: false, drifting: false,
    progress: 0, lapTime: 0, bestLap: 0, finishTime: 0,
  };
}

// Skor progres untuk peringkat: lap dulu, lalu jarak tempuh.
export function raceProgress(car, track) {
  return (car.lap - 1) * track.length + car.sample * (track.length / track.count);
}
