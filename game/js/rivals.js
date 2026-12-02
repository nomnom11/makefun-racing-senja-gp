// rivals.js — pengemudi AI: ikuti centerline dengan lookahead, rem sebelum
// tikungan dari kurvatur, dan rubber-banding agar field tetap rapat:
// AI di depan pemain melambat, AI di belakang mendapat dorongan.

import { trackPoint, trackTangent, targetSpeedAt } from "./tracks.js";
import { CAR_DEFS, RIVAL_NAMES, RIVAL_COLORS } from "./cars.js";
import { makeRacer, raceProgress } from "./physics.js";

export function makeRivals(track) {
  const rivals = [];
  for (let i = 0; i < 5; i++) {
    const def = CAR_DEFS[i % CAR_DEFS.length];
    const car = makeRacer(def, track, i + 1, RIVAL_COLORS[i], RIVAL_NAMES[i]);
    car.skill = 0.86 + i * 0.035;      // 0.86 .. 1.00
    car.lane = (i % 2 === 0 ? -1 : 1) * (22 + (i % 3) * 15);
    car.aiSteer = 0;
    rivals.push(car);
  }
  return rivals;
}

// Satu langkah AI. playerProgress dipakai untuk rubber-banding.
export function stepRival(track, car, playerProgress, dt) {
  const speed = Math.hypot(car.vx, car.vy);
  // Keluar trek: bidik langsung titik centerline terdekat untuk kembali.
  const look = car.offTrack ? 2 : Math.round(6 + speed * 0.045);
  const aimIdx = car.sample + look;
  const aim = trackPoint(track, aimIdx);
  const tan = trackTangent(track, aimIdx);
  // Target: titik di centerline + offset jalur pribadi (nol saat keluar
  // trek, supaya mobil kembali ke tengah, bukan ke jalur samping).
  const laneEff = car.offTrack ? 0 : car.lane;
  const tx = aim.x - tan.y * laneEff;
  const ty = aim.y + tan.x * laneEff;
  const want = Math.atan2(ty - car.y, tx - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Target speed dari kurvatur + skill + rubber-banding.
  let target = targetSpeedAt(track, aimIdx, car.def.topSpeed) * car.skill;
  const myProg = raceProgress(car, track);
  const gap = playerProgress - myProg;   // >0: pemain di depan AI
  if (gap > 500) target *= 1.10;          // tertinggal jauh -> kejar
  else if (gap > 150) target *= 1.05;
  else if (gap < -500) target *= 0.90;    // jauh di depan -> tahan
  else if (gap < -150) target *= 0.95;

  const gas = speed < target ? 1 : 0;
  const brake = speed > target * 1.12 ? 1 : 0;
  const drift = Math.abs(steer) > 0.9 && speed > 380;
  car.aiSteer = steer;
  return { steer, gas, brake, drift };
}
