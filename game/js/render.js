// render.js — semua gambar: langit senja di latar, sirkuit, zona rem,
// garis finis, jejak drift, asap, mobil, HUD (lap/speed/posisi/minimap),
// menu pilih mobil/track/mode, countdown, dan layar hasil.

import { drawCarShape } from "./cars.js";
import { trackPoint, trackTangent } from "./tracks.js";

const VIEW_W = 1280, VIEW_H = 720;

// Hash deterministik dari indeks (untuk dekorasi, tanpa Math.random).
function hash01(i) {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function makeDecor(track) {
  const decor = [];
  for (let i = 0; i < 90; i++) {
    const x = 120 + hash01(i * 3 + 1) * 2560;
    const y = 120 + hash01(i * 3 + 2) * 1760;
    // Jauhkan dari aspal: cek jarak ke centerline kasar tiap 20 sampel.
    let near = false;
    for (let s = 0; s < track.count; s += 20) {
      const p = track.points[s];
      if ((p.x - x) * (p.x - x) + (p.y - y) * (p.y - y) < 190 * 190) { near = true; break; }
    }
    if (near) continue;
    decor.push({ x, y, kind: hash01(i * 3 + 3) > 0.45 ? "tree" : "tent", r: 14 + hash01(i * 7) * 16 });
  }
  return decor;
}

function drawTrackShape(ctx, track, cam) {
  const pts = track.points, n = track.count;
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  // Badan aspal.
  ctx.strokeStyle = "#3a3f4a";
  ctx.lineWidth = track.width;
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath(); ctx.stroke();
  // Tepi putih.
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath(); ctx.stroke();
  // Garis tengah putus-putus.
  ctx.strokeStyle = "#f5d76a";
  ctx.lineWidth = 4;
  ctx.setLineDash([30, 34]);
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath(); ctx.stroke();
  ctx.setLineDash([]);
  // Zona rem: strip merah-putih di KEDUA tepi aspal sebelum tikungan —
  // penanda pengereman, bukan garis melintang (agar tidak terbaca tembok).
  for (let i = 0; i < n; i += 4) {
    if (!track.braking[i]) continue;
    const p = pts[i], t = trackTangent(track, i);
    const col = (Math.floor(i / 4) % 2 === 0) ? "#e63946" : "#ffffff";
    ctx.strokeStyle = col;
    ctx.lineWidth = 7;
    for (const s of [-1, 1]) {
      const ox = p.x + t.y * s * (track.width / 2 - 6);
      const oy = p.y - t.x * s * (track.width / 2 - 6);
      ctx.beginPath();
      ctx.moveTo(ox - t.x * 12, oy - t.y * 12);
      ctx.lineTo(ox + t.x * 12, oy + t.y * 12);
      ctx.stroke();
    }
  }
  // Curb merah-putih di tikungan tajam: segmen pendek di tepi luar.
  for (let i = 0; i < n; i += 2) {
    if (Math.abs(track.curve[i]) < 0.0016) continue;
    const a = pts[i], b = pts[(i + 2) % n];
    const t = trackTangent(track, i);
    const side = track.curve[i] > 0 ? 1 : -1;
    ctx.strokeStyle = (Math.floor(i / 4) % 2 === 0) ? "#e63946" : "#ffffff";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(a.x + t.y * side * (track.width / 2 - 2), a.y - t.x * side * (track.width / 2 - 2));
    ctx.lineTo(b.x + t.y * side * (track.width / 2 - 2), b.y - t.x * side * (track.width / 2 - 2));
    ctx.stroke();
  }
  // Garis finis: kotak catur di sampel 0.
  const fp = pts[0], ft = trackTangent(track, 0);
  ctx.save();
  ctx.translate(fp.x, fp.y);
  ctx.rotate(Math.atan2(ft.y, ft.x));
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 ? "#111111" : "#ffffff";
      ctx.fillRect(-track.width / 2 + c * (track.width / 8), -14 + r * 14, track.width / 8, 14);
    }
  }
  ctx.restore();
  ctx.restore();
}

function drawDecor(ctx, decor, cam) {
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const d of decor) {
    if (d.kind === "tree") {
      ctx.fillStyle = "#2c5a2e";
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#3c7a3a";
      ctx.beginPath(); ctx.arc(d.x - 4, d.y - 4, d.r * 0.6, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = "#e8e0c8";
      ctx.beginPath(); ctx.arc(d.x, d.y, d.r, Math.PI, 0); ctx.fill();
      ctx.fillRect(d.x - d.r, d.y, d.r * 2, 4);
    }
  }
  ctx.restore();
}

function drawSkids(ctx, skids, cam) {
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const s of skids) {
    ctx.strokeStyle = "rgba(20,20,24," + (s.life * 0.55).toFixed(2) + ")";
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
  }
  ctx.restore();
}

function drawSmoke(ctx, puffs, cam) {
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const p of puffs) {
    ctx.fillStyle = "rgba(220,220,225," + (p.life * 0.35).toFixed(2) + ")";
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawMinimap(ctx, track, racers, playerIdx, x, y, w, h) {
  ctx.fillStyle = "rgba(8,10,16,0.78)";
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = "#8a93a6";
  ctx.lineWidth = 3;
  ctx.beginPath();
  track.points.forEach((p, i) => {
    const px = x + 8 + (p.x * (w - 16)) / 2800;
    const py = y + 8 + (p.y * (h - 16)) / 2000;
    i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
  racers.forEach((r, i) => {
    ctx.fillStyle = i === playerIdx ? "#ffffff" : r.color;
    ctx.beginPath();
    ctx.arc(x + 8 + (r.x * (w - 16)) / 2800, y + 8 + (r.y * (h - 16)) / 2000, i === playerIdx ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  });
}

function fmtTime(t) {
  if (!t || t <= 0) return "--:--.-";
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return m + ":" + String(s).padStart(2, "0") + "." + Math.floor((t % 1) * 10);
}

export function drawHUD(ctx, state) {
  const { track, racers, playerIdx, mode, raceTime } = state;
  const player = racers[playerIdx];
  const speedKmh = Math.round(Math.hypot(player.vx, player.vy) * 0.36);
  // Bar atas.
  ctx.fillStyle = "rgba(8,10,18,0.82)";
  ctx.fillRect(0, 0, VIEW_W, 62);
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd76a";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText("SENJA GP  •  " + track.def.name, 18, 40);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 26px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("LAP " + Math.min(player.lap, track.def.laps) + "/" + track.def.laps, VIEW_W / 2 - 190, 41);
  ctx.fillStyle = "#ffd76a";
  ctx.font = "bold 34px sans-serif";
  ctx.fillText(speedKmh + " km/h", VIEW_W / 2 + 30, 44);
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 26px sans-serif";
  ctx.fillText("POS " + state.position + "/" + racers.length, VIEW_W - 230, 41);
  ctx.font = "bold 22px sans-serif";
  ctx.fillText(fmtTime(raceTime), VIEW_W - 18, 40);
  // Panel klasemen kiri.
  ctx.fillStyle = "rgba(8,10,18,0.72)";
  ctx.beginPath(); ctx.roundRect(14, 76, 208, 34 + racers.length * 26, 10); ctx.fill();
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd76a";
  ctx.font = "bold 15px sans-serif";
  ctx.fillText("STANDINGS  •  " + mode.name, 26, 100);
  const order = state.standings;
  order.forEach((r, i) => {
    const y = 122 + i * 26;
    ctx.fillStyle = r.isPlayer ? "#ffffff" : "#c8cdd8";
    ctx.font = (r.isPlayer ? "bold " : "") + "16px sans-serif";
    ctx.fillText((i + 1) + ". " + r.name, 26, y);
    ctx.textAlign = "right";
    ctx.fillText(r.isPlayer ? "YOU" : "+" + r.gapToPlayer.toFixed(1) + "s", 206, y);
    ctx.textAlign = "left";
  });
  // Minimap kanan bawah + info mode.
  drawMinimap(ctx, track, racers, playerIdx, VIEW_W - 238, VIEW_H - 158, 224, 144);
  ctx.fillStyle = "rgba(8,10,18,0.72)";
  ctx.beginPath(); ctx.roundRect(14, VIEW_H - 52, 460, 38, 8); ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "15px sans-serif";
  ctx.fillText("WASD/Arrows drive  •  SPACE drift  •  S brake  •  R restart  •  P pause", 26, VIEW_H - 27);
  if (player.offTrack) {
    ctx.fillStyle = "#ff5a5a";
    ctx.font = "bold 22px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("OFF TRACK — SLOW!", VIEW_W / 2, 108);
  }
  if (state.message) {
    ctx.fillStyle = state.messageColor || "#ffd76a";
    ctx.font = "bold 44px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(state.message, VIEW_W / 2, 175);
    if (state.subMessage) {
      ctx.fillStyle = "#ffffff";
      ctx.font = "24px sans-serif";
      ctx.fillText(state.subMessage, VIEW_W / 2, 214);
    }
  }
}

export function drawMenu(ctx, state) {
  const { carIdx, trackIdx, modeIdx } = state;
  // Latar: gradasi senja + siluet sirkuit.
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, "#241145"); g.addColorStop(0.55, "#7a2d5e"); g.addColorStop(1, "#ff7a3c");
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = "#ffd76a";
  ctx.beginPath(); ctx.arc(1060, 130, 58, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.10)";
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 10;
  ctx.beginPath();
  const pts = state.menuTrack.points;
  pts.forEach((p, i) => {
    const x = 120 + (p.x / 2800) * 1040, y = 300 + (p.y / 2000) * 300;
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.closePath(); ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd76a";
  ctx.font = "bold 84px sans-serif";
  ctx.fillText("SENJA GP", VIEW_W / 2, 128);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText("3 CARS  •  3 TRACKS  •  3 MODES  •  6 RACERS  •  DRIFT & BRAKE ZONES", VIEW_W / 2, 168);
  // Kartu mobil.
  state.carDefs.forEach((def, i) => {
    const x = 240 + i * 400, y = 240;
    ctx.fillStyle = i === carIdx ? "rgba(255,215,106,0.28)" : "rgba(8,10,18,0.55)";
    ctx.beginPath(); ctx.roundRect(x - 170, y - 40, 340, 190, 14); ctx.fill();
    ctx.strokeStyle = i === carIdx ? "#ffd76a" : "rgba(255,255,255,0.25)";
    ctx.lineWidth = 3;
    ctx.stroke();
    drawCarShape(ctx, def, x, y + 30, 0, 1.7);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 26px sans-serif";
    ctx.fillText("[" + (i + 1) + "]  " + def.name, x, y + 92);
    ctx.font = "16px sans-serif";
    ctx.fillStyle = "#d8dce6";
    ctx.fillText(def.full, x, y + 118);
    ctx.fillText("Top " + Math.round(def.topSpeed * 0.36) + " km/h  •  Grip " + def.grip.toFixed(1), x, y + 140);
  });
  // Kartu track + mode.
  state.trackDefs.forEach((def, i) => {
    const x = 240 + i * 400, y = 500;
    ctx.fillStyle = i === trackIdx ? "rgba(255,215,106,0.28)" : "rgba(8,10,18,0.55)";
    ctx.beginPath(); ctx.roundRect(x - 170, y - 30, 340, 104, 14); ctx.fill();
    ctx.strokeStyle = i === trackIdx ? "#ffd76a" : "rgba(255,255,255,0.25)";
    ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 22px sans-serif";
    ctx.fillText(def.name, x, y + 8);
    ctx.font = "15px sans-serif";
    ctx.fillStyle = "#d8dce6";
    ctx.fillText(def.difficulty + "  •  " + def.laps + " laps", x, y + 32);
    ctx.fillText(def.tagline, x, y + 56);
  });
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 20px sans-serif";
  ctx.fillText("TRACK: Q / E   •   MODE: M cycles " + state.modes[modeIdx].name + "   •   ENTER to race", VIEW_W / 2, 640);
  ctx.font = "16px sans-serif";
  ctx.fillStyle = "#d8dce6";
  ctx.fillText("Brake early into red-white zones — drift with SPACE through the corners.", VIEW_W / 2, 672);
}

export function drawScene(ctx, state) {
  const { track, decor, racers, cam } = state;
  const zoom = state.zoom || 1;
  // Langit senja di luar dunia + rumput.
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, "#ff9a4d"); g.addColorStop(1, "#c65a7a");
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Bagian dunia digambar dalam koordinat dunia, diskala zoom.
  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  ctx.fillStyle = track.def.grass;
  ctx.fillRect(track.bounds.x - 200, track.bounds.y - 200, track.bounds.w + 400, track.bounds.h + 400);
  ctx.fillStyle = track.def.sand;
  ctx.fillRect(track.bounds.x - 200, track.bounds.y - 200, track.bounds.w + 400, 60);
  ctx.restore();
  drawDecor(ctx, decor, cam);
  drawTrackShape(ctx, track, cam);
  drawSkids(ctx, state.skids, cam);
  drawSmoke(ctx, state.puffs, cam);
  // Mobil (rival dulu, pemain terakhir).
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  const order = [...racers].sort((a, b) => (a === racers[state.playerIdx] ? 1 : 0) - (b === racers[state.playerIdx] ? 1 : 0));
  for (const r of order) {
    drawCarShape(ctx, r.def, r.x, r.y, r.angle, 1);
    ctx.fillStyle = r === racers[state.playerIdx] ? "#ffffff" : "#e8ecf2";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(r === racers[state.playerIdx] ? "YOU" : r.name, r.x, r.y - 24);
  }
  ctx.restore();
  ctx.restore();
  drawHUD(ctx, state);
}
