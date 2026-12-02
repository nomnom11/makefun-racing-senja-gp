// cars.js — tiga mobil dengan siluet & handling berbeda + gambar top-down.
// KANCIL: hatchback grip tinggi, top speed rendah. GARUDA: coupe drift.
// PANTHER: formula top speed tinggi, grip rendah, wajib rem awal.
// Siluet digambar sebagai path canvas — beda bentuk terlihat dari screenshot.

export const CAR_DEFS = [
  {
    id: "kancil",
    name: "KANCIL",
    full: "Kancil GT — Grip",
    color: "#19b5a6",
    dark: "#0e7a70",
    accel: 430,      // world unit / detik^2
    topSpeed: 560,   // ~200 km/h tampilan
    grip: 9.5,       // seberapa cepat kecepatan lateral dibunuh
    driftGrip: 3.4,
    turn: 3.1,       // rad/detik pada kecepatan penuh
    brake: 760,
    body: "hatch",
  },
  {
    id: "garuda",
    name: "GARUDA",
    full: "Garuda S — Drift",
    color: "#ff7a1a",
    dark: "#b34d00",
    accel: 470,
    topSpeed: 610,
    grip: 7.2,
    driftGrip: 1.6,
    turn: 3.4,
    brake: 720,
    body: "coupe",
  },
  {
    id: "panther",
    name: "PANTHER",
    full: "Panther F1 — Top Speed",
    color: "#8b5cf6",
    dark: "#5b21b6",
    accel: 520,
    topSpeed: 700,
    grip: 6.0,
    driftGrip: 2.2,
    turn: 3.0,
    brake: 860,
    body: "formula",
  },
];

export const RIVAL_NAMES = ["BAYU", "SARI", "RIZKY", "DEWI", "AGUS"];
export const RIVAL_COLORS = ["#e63946", "#2a9df4", "#f4d35e", "#ef476f", "#06d6a0"];

// Gambar mobil top-down menghadap +X. Panjang ~46, lebar ~24 world unit.
export function drawCarShape(ctx, def, x, y, angle, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.ellipse(2, 3, 25, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  if (def.body === "formula") {
    // Open-wheel: sayap depan/belakang + 4 roda terekspos + monocoque ramping.
    ctx.fillStyle = "#101418";
    ctx.fillRect(-24, -13, 9, 6); ctx.fillRect(-24, 7, 9, 6);
    ctx.fillRect(14, -13, 9, 6); ctx.fillRect(14, 7, 9, 6);
    ctx.fillStyle = def.dark;
    ctx.fillRect(-26, -15, 5, 30);            // sayap depan
    ctx.fillRect(20, -15, 5, 30);             // sayap belakang
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.moveTo(-20, -5); ctx.lineTo(16, -7); ctx.lineTo(22, 0); ctx.lineTo(16, 7); ctx.lineTo(-20, 5);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#101418";
    ctx.beginPath(); ctx.ellipse(2, 0, 9, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-8, -2, 5, 4);
  } else if (def.body === "coupe") {
    // Coupe: kap panjang, kabin mundur, ekor ramping.
    ctx.fillStyle = "#101418";
    ctx.fillRect(-19, -13, 8, 5); ctx.fillRect(-19, 8, 8, 5);
    ctx.fillRect(13, -13, 8, 5); ctx.fillRect(13, 8, 8, 5);
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.moveTo(-24, -10); ctx.lineTo(6, -12); ctx.lineTo(22, -7);
    ctx.lineTo(24, 0); ctx.lineTo(22, 7); ctx.lineTo(6, 12); ctx.lineTo(-24, 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#101418";
    ctx.beginPath();
    ctx.moveTo(-4, -9); ctx.lineTo(8, -8); ctx.lineTo(12, 0); ctx.lineTo(8, 8); ctx.lineTo(-4, 9);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = def.dark;
    ctx.fillRect(-24, -11, 4, 22);
    ctx.fillStyle = "#ffe9a8";
    ctx.fillRect(22, -8, 2, 5); ctx.fillRect(22, 3, 2, 5);
  } else {
    // Hatchback: kotak membulat, atap besar di tengah.
    ctx.fillStyle = "#101418";
    ctx.fillRect(-19, -13, 8, 5); ctx.fillRect(-19, 8, 8, 5);
    ctx.fillRect(13, -13, 8, 5); ctx.fillRect(13, 8, 8, 5);
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.roundRect(-24, -12, 48, 24, 9);
    ctx.fill();
    ctx.fillStyle = "#101418";
    ctx.beginPath();
    ctx.roundRect(-8, -9, 20, 18, 5);
    ctx.fill();
    ctx.fillStyle = def.dark;
    ctx.fillRect(-24, -12, 5, 24);
    ctx.fillStyle = "#ffe9a8";
    ctx.fillRect(22, -8, 2, 5); ctx.fillRect(22, 3, 2, 5);
  }
  ctx.restore();
}
