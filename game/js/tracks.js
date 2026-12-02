// tracks.js — definisi tiga sirkuit Senja GP + pembangunan centerline.
// Tiap track: control point Catmull-Rom tertutup -> sampel halus -> kurvatur
// per sampel (untuk zona rem) dan jarak kumulatif (untuk progres balapan).
// Semua angka ditulis tangan untuk bentuk yang mudah diingat dari screenshot.

export const TRACK_WIDTH = 150;
export const SAMPLES_PER_SPAN = 26;

export const TRACK_DEFS = [
  {
    id: "senja",
    name: "CINCIN SENJA",
    tagline: "Oval cepat senja — tikungan lebar, full throttle",
    difficulty: "MUDAH",
    laps: 3,
    control: [
      [420, 1000], [720, 540], [1400, 430], [2080, 540],
      [2440, 1000], [2080, 1470], [1400, 1580], [720, 1470],
    ],
    grass: "#4d7a3d",
    sand: "#c9a86a",
  },
  {
    id: "kota",
    name: "KOTA TUA",
    tagline: "Hairpin + chicane — rem awal atau ke tembok",
    difficulty: "SEDANG",
    laps: 3,
    control: [
      [520, 620], [1180, 460], [1880, 500], [2280, 820],
      [2240, 1320], [1780, 1560], [1280, 1420], [1020, 1080],
      [620, 1220], [460, 900],
    ],
    grass: "#557a44",
    sand: "#b9a06a",
  },
  {
    id: "gunung",
    name: "GUNUNG PASS",
    tagline: "Serpentine S — ritme kiri-kanan tanpa henti",
    difficulty: "SULIT",
    laps: 3,
    control: [
      [420, 1520], [920, 940], [640, 520], [1420, 440],
      [1960, 880], [1560, 1340], [2140, 1520], [2420, 1020],
      [2020, 620], [1180, 700], [820, 1180],
    ],
    grass: "#3f7046",
    sand: "#a8905a",
  },
];

// Interpolasi Catmull-Rom satu span (p1->p2, tetangga p0 dan p3).
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export function buildTrack(def) {
  const ctrl = def.control;
  const n = ctrl.length;
  const points = [];
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n], p1 = ctrl[i], p2 = ctrl[(i + 1) % n], p3 = ctrl[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SPAN; s++) {
      const t = s / SAMPLES_PER_SPAN;
      points.push({
        x: catmull(p0[0], p1[0], p2[0], p3[0], t),
        y: catmull(p0[1], p1[1], p2[1], p3[1], t),
      });
    }
  }
  const count = points.length;
  // Jarak kumulatif + panjang total.
  const cum = new Array(count + 1);
  cum[0] = 0;
  for (let i = 0; i < count; i++) {
    const a = points[i], b = points[(i + 1) % count];
    cum[i + 1] = cum[i] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const length = cum[count];
  // Kurvatur: perubahan sudut tangen per meter (untuk target speed AI + zona rem).
  const curve = new Array(count);
  for (let i = 0; i < count; i++) {
    const a = points[(i - 6 + count) % count], b = points[i], c = points[(i + 6) % count];
    const a1 = Math.atan2(b.y - a.y, b.x - a.x);
    const a2 = Math.atan2(c.y - b.y, c.x - b.x);
    let d = a2 - a1;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const segLen = Math.max(1, (cum[Math.min(count, i + 6)] - cum[Math.max(0, i - 6)]) || 1);
    curve[i] = d / segLen;
  }
  // Zona rem: sampel dengan |kurvatur| tinggi, plus 90 meter sebelum masuknya.
  const braking = new Array(count).fill(false);
  const zoneAt = new Array(count).fill(false);
  for (let i = 0; i < count; i++) {
    if (Math.abs(curve[i]) > 0.0016) zoneAt[i] = true;
  }
  for (let i = 0; i < count; i++) {
    if (!zoneAt[i]) continue;
    // Tandai ~90 meter sebelum tikungan sebagai zona rem.
    const stepLen = length / count;
    let dist = 0, j = i;
    while (dist < 90) {
      braking[j] = true;
      j = (j - 1 + count) % count;
      dist += stepLen;
    }
  }
  return {
    def, points, cum, length, count, curve, braking,
    width: TRACK_WIDTH,
    // Batas dunia untuk kamera (dengan margin).
    bounds: { x: 60, y: 60, w: 2680, h: 1880 },
  };
}

export function trackPoint(track, index) {
  const i = ((Math.round(index) % track.count) + track.count) % track.count;
  return track.points[i];
}

export function trackTangent(track, index) {
  const i = ((Math.round(index) % track.count) + track.count) % track.count;
  const a = track.points[(i - 2 + track.count) % track.count];
  const b = track.points[(i + 2) % track.count];
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
}

// Kecepatan target AI (world unit/detik) dari kurvatur di depan.
export function targetSpeedAt(track, index, baseTop) {
  let worst = 0;
  for (let k = 0; k < 26; k++) {
    const c = Math.abs(track.curve[((Math.round(index) + k) % track.count + track.count) % track.count]);
    if (c > worst) worst = c;
  }
  if (worst <= 0.0009) return baseTop;
  if (worst <= 0.0016) return baseTop * 0.80;
  if (worst <= 0.0026) return baseTop * 0.65;
  return baseTop * 0.50;
}
