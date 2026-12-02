// game.js — mesin balapan Senja GP: menu, countdown, balapan, hasil.
// Mode: GRAND PRIX (3 lap, 5 rival), SPRINT (1 lap, 5 rival), TIME TRIAL
// (solo, best lap). Plus mode demo/shot untuk screenshot deterministik:
// ?demo=1 (autopilot) dan ?shot=cover|drift|finish|menu (fast-forward).

import { TRACK_DEFS, buildTrack, targetSpeedAt } from "./tracks.js";
import { CAR_DEFS } from "./cars.js";
import { stepCar, collideCars, makeRacer, raceProgress } from "./physics.js";
import { makeRivals, stepRival } from "./rivals.js";
import { makeDecor, drawScene, drawMenu } from "./render.js";
import { RaceAudio } from "./audio.js";

export const MODES = [
  { id: "gp", name: "GRAND PRIX", laps: 3, rivals: 5 },
  { id: "sprint", name: "SPRINT", laps: 1, rivals: 5 },
  { id: "trial", name: "TIME TRIAL", laps: 3, rivals: 0 },
];

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.audio = new RaceAudio();
    this.params = new URLSearchParams(location.search);
    this.demo = this.params.get("demo") === "1";
    this.shot = this.params.get("shot") || "";
    this.carIdx = 1;    // GARUDA default: drift terbaca di cover
    this.trackIdx = 1;  // KOTA TUA default: hairpin + chicane mudah diingat
    this.modeIdx = 0;
    this.phase = "menu"; // menu | countdown | racing | finished
    this.countdownT = 0;
    this.raceTime = 0;
    this.racers = [];
    this.skids = [];
    this.puffs = [];
    this.cam = { x: 0, y: 0 };
    this.zoom = 1; // cover memakai zoom-out 0.72 agar trek terbaca
    this.keys = {};
    this.message = "";
    this.subMessage = "";
    this.messageColor = "#ffd76a";
    this.position = 1;
    this.standings = [];
    this.menuTrack = buildTrack(TRACK_DEFS[this.trackIdx]);
    this.decor = [];
    this.track = null;
    this.playerIdx = 0;
    this.finishedAt = 0;
    this.lastBeep = -1;
    this.attachInput();
    if (this.shot) this.stageShot();
  }

  attachInput() {
    addEventListener("keydown", (e) => {
      this.keys[e.key.toLowerCase()] = true;
      this.audio.ensure();
      if (e.key === " " || e.key.startsWith("Arrow")) e.preventDefault();
      if (this.phase === "menu") this.menuKey(e.key.toLowerCase());
      else if (e.key.toLowerCase() === "r") this.startRace();
      else if (e.key.toLowerCase() === "p") this.paused = !this.paused;
      else if (e.key.toLowerCase() === "m") this.audio.toggleMute();
    });
    addEventListener("keyup", (e) => { this.keys[e.key.toLowerCase()] = false; });
    this.canvas.addEventListener("mousedown", (e) => {
      this.audio.ensure();
      if (this.phase === "menu") this.menuClick(e);
    });
  }

  menuKey(k) {
    if (k === "1" || k === "2" || k === "3") this.carIdx = Number(k) - 1;
    if (k === "q") { this.trackIdx = (this.trackIdx + 2) % 3; this.menuTrack = buildTrack(TRACK_DEFS[this.trackIdx]); }
    if (k === "e") { this.trackIdx = (this.trackIdx + 1) % 3; this.menuTrack = buildTrack(TRACK_DEFS[this.trackIdx]); }
    if (k === "m") this.modeIdx = (this.modeIdx + 1) % MODES.length;
    if (k === "enter") this.startRace();
  }

  menuClick(e) {
    const r = this.canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * (1280 / r.width);
    const y = (e.clientY - r.top) * (720 / r.height);
    // Klik kartu mobil / track.
    for (let i = 0; i < 3; i++) {
      if (x > 70 + i * 400 && x < 410 + i * 400 && y > 200 && y < 390) this.carIdx = i;
      if (x > 70 + i * 400 && x < 410 + i * 400 && y > 470 && y < 574) {
        this.trackIdx = i;
        this.menuTrack = buildTrack(TRACK_DEFS[i]);
      }
    }
    if (y > 610 && y < 660) this.startRace();
  }

  startRace() {
    const def = TRACK_DEFS[this.trackIdx];
    this.track = buildTrack(def);
    this.decor = makeDecor(this.track);
    this.mode = MODES[this.modeIdx];
    this.racers = [];
    const player = makeRacer(CAR_DEFS[this.carIdx], this.track, 0, CAR_DEFS[this.carIdx].color, "YOU");
    this.racers.push(player);
    this.playerIdx = 0;
    if (this.mode.rivals > 0) {
      for (const r of makeRivals(this.track)) this.racers.push(r);
    }
    this.skids = [];
    this.puffs = [];
    this.raceTime = 0;
    this.phase = "countdown";
    this.countdownT = 3.2;
    this.lastBeep = -1;
    this.message = "3";
    this.subMessage = def.name + "  •  " + this.mode.name + "  •  " + def.laps + " LAPS";
    this.paused = false;
    this.finishedAt = 0;
  }

  // Autopilot untuk pemain (mode demo + staging screenshot): kejar target
  // di centerline, rem sebelum tikungan — sama seperti AI tapi tanpa rubber-band.
  aiLikeInput(car, look) {
    const speed = Math.hypot(car.vx, car.vy);
    // Keluar trek: bidik langsung titik centerline terdekat untuk kembali.
    const aimIdx = car.offTrack ? car.sample + 2 : car.sample + look;
    const aim = this.track.points[((aimIdx % this.track.count) + this.track.count) % this.track.count];
    const want = Math.atan2(aim.y - car.y, aim.x - car.x);
    let diff = want - car.angle;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    const steer = Math.max(-1, Math.min(1, diff * 2.6));
    const target = targetSpeedAt(this.track, aimIdx, car.def.topSpeed) * 0.98;
    return {
      steer,
      gas: speed < target ? 1 : 0,
      brake: speed > target * 1.15 ? 1 : 0,
      drift: Math.abs(steer) > 0.9 && speed > 400,
    };
  }

  // Staging deterministik untuk screenshot: jalankan simulasi fixed-dt
  // dari kode game yang sama, lalu bekukan di momen yang diinginkan.
  stageShot() {
    if (this.shot === "cover") this.zoom = 0.72; // zoom-out: trek terbaca
    this.startRace();
    const dt = 1 / 60;
    if (this.shot === "menu") { this.phase = "menu"; return; }
    // Lewati countdown.
    this.phase = "racing";
    this.message = "";
    this.subMessage = "";
    let seconds = 6;
    if (this.shot === "drift") seconds = 12;
    if (this.shot === "finish") seconds = 150;
    if (this.shot === "cover") seconds = 1.4;
    const steps = Math.round(seconds / dt);
    for (let i = 0; i < steps; i++) {
      this.fixedStep(dt, true);
      if (this.phase === "finished") break; // jangan teruskan waktu setelah finis
    }
    if (this.shot === "cover" || this.shot === "drift") {
      this.message = "";
      this.subMessage = "";
    }
  }

  fixedStep(dt, staged) {
    if (this.phase !== "racing" && !staged) return;
    this.raceTime += dt;
    const player = this.racers[this.playerIdx];
    const playerProg = raceProgress(player, this.track);
    // Input pemain: demo/autopilot atau keyboard.
    let input;
    if (this.demo || staged) input = this.aiLikeInput(player, Math.round(6 + Math.hypot(player.vx, player.vy) * 0.05));
    else {
      input = {
        steer: (this.keys.arrowleft || this.keys.a ? -1 : 0) + (this.keys.arrowright || this.keys.d ? 1 : 0),
        gas: (this.keys.arrowup || this.keys.w) ? 1 : 0,
        brake: (this.keys.arrowdown || this.keys.s) ? 1 : 0,
        drift: !!this.keys[" "],
      };
    }
    const prevX = player.x, prevY = player.y;
    const res = stepCar(this.track, player, input, dt);
    if (res.drifting) this.addSkid(player, prevX, prevY);
    // Rival AI.
    for (let i = 1; i < this.racers.length; i++) {
      const r = this.racers[i];
      const ri = stepRival(this.track, r, playerProg, dt);
      const rx = r.x, ry = r.y;
      const rr = stepCar(this.track, r, ri, dt);
      if (rr.drifting) this.addSkid(r, rx, ry);
    }
    // Tabrakan.
    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) collideCars(this.racers[i], this.racers[j]);
    }
    // Lap pemain selesai -> catat waktu lap.
    if (player.lapJustDone) {
      player.lapJustDone = false;
      const lapT = this.raceTime - (player.lastLapMark || 0);
      player.lastLapMark = this.raceTime;
      if (!player.bestLap || lapT < player.bestLap) player.bestLap = lapT;
      if (player.lap > this.track.def.laps) {
        player.finishTime = this.raceTime;
        this.phase = "finished";
        this.finishedAt = this.raceTime;
        this.message = "FINISH!";
        this.messageColor = "#ffd76a";
        this.subMessage = "POS " + this.position + "/" + this.racers.length + "  •  " + this.fmt(this.raceTime) + "  •  BEST LAP " + this.fmt(player.bestLap);
        this.audio.beep(880, 0.5);
      } else if (player.lap === this.track.def.laps) {
        this.message = "FINAL LAP";
        this.subMessage = "";
        setTimeout(() => { if (this.message === "FINAL LAP") this.message = ""; }, 1800);
      }
    }
    // Peringkat + gap.
    const ranked = [...this.racers].sort((a, b) => raceProgress(b, this.track) - raceProgress(a, this.track));
    this.position = ranked.indexOf(player) + 1;
    this.standings = ranked.map((r) => ({
      name: r.name, color: r.color,
      isPlayer: r === player,
      gapToPlayer: r === player ? 0 : Math.abs(raceProgress(player, this.track) - raceProgress(r, this.track)) / 500,
    }));
    // Partikel asap saat drift.
    for (const r of this.racers) {
      if (r.drifting && this.puffs.length < 240) {
        this.puffs.push({ x: r.x - Math.cos(r.angle) * 20, y: r.y - Math.sin(r.angle) * 20, r: 8, life: 1 });
      }
    }
    for (const p of this.puffs) { p.life -= dt * 1.4; p.r += dt * 22; }
    this.puffs = this.puffs.filter((p) => p.life > 0);
    for (const s of this.skids) s.life -= dt * 0.08;
    this.skids = this.skids.filter((s) => s.life > 0.15);
    if (this.skids.length > 500) this.skids.splice(0, this.skids.length - 500);
    // Kamera mengikuti pemain, dijepit ke batas dunia.
    const tx = player.x - 640 / this.zoom, ty = player.y - 360 / this.zoom;
    this.cam.x += (tx - this.cam.x) * Math.min(1, dt * 5);
    this.cam.y += (ty - this.cam.y) * Math.min(1, dt * 5);
    // Audio mesin.
    const ratio = Math.hypot(player.vx, player.vy) / player.def.topSpeed;
    this.audio.setEngine(ratio, this.phase === "racing");
    this.audio.setSkid(player.drifting);
  }

  addSkid(car, px, py) {
    const bx = car.x - Math.cos(car.angle) * 18, by = car.y - Math.sin(car.angle) * 18;
    const nx = -Math.sin(car.angle), ny = Math.cos(car.angle);
    this.skids.push({ x1: px - Math.cos(car.angle) * 18 + nx * 10, y1: py - Math.sin(car.angle) * 18 + ny * 10, x2: bx + nx * 10, y2: by + ny * 10, life: 1 });
    this.skids.push({ x1: px - Math.cos(car.angle) * 18 - nx * 10, y1: py - Math.sin(car.angle) * 18 - ny * 10, x2: bx - nx * 10, y2: by - ny * 10, life: 1 });
  }

  fmt(t) {
    if (!t || t <= 0) return "--:--.-";
    const m = Math.floor(t / 60), s = Math.floor(t % 60);
    return m + ":" + String(s).padStart(2, "0") + "." + Math.floor((t % 1) * 10);
  }

  frame(now) {
    const dt = Math.min(0.05, (now - this.lastNow) / 1000 || 0.016);
    this.lastNow = now;
    if (this.phase === "countdown") {
      this.countdownT -= dt;
      const n = Math.ceil(this.countdownT);
      if (this.countdownT <= 0) {
        this.phase = "racing";
        this.message = "GO!";
        this.subMessage = "";
        this.audio.beep(880, 0.4);
        setTimeout(() => { if (this.message === "GO!") this.message = ""; }, 900);
      } else if (n !== this.lastBeep) {
        this.lastBeep = n;
        this.message = String(n);
        this.audio.beep(440, 0.15);
      }
    } else if (this.phase === "racing" && !this.paused) {
      this.fixedStep(dt, false);
    }
    if (this.phase === "menu") {
      drawMenu(this.ctx, {
        carIdx: this.carIdx, trackIdx: this.trackIdx, modeIdx: this.modeIdx,
        carDefs: CAR_DEFS, trackDefs: TRACK_DEFS, modes: MODES, menuTrack: this.menuTrack,
      });
    } else {
      drawScene(this.ctx, {
        track: this.track, decor: this.decor, racers: this.racers,
        playerIdx: this.playerIdx, cam: this.cam, zoom: this.zoom,
        skids: this.skids, puffs: this.puffs,
        position: this.position, standings: this.standings, mode: this.mode,
        raceTime: this.raceTime, message: this.message, subMessage: this.subMessage,
        messageColor: this.messageColor,
      });
      if (this.paused) {
        this.ctx.fillStyle = "rgba(0,0,0,0.55)";
        this.ctx.fillRect(0, 0, 1280, 720);
        this.ctx.fillStyle = "#ffffff";
        this.ctx.font = "bold 52px sans-serif";
        this.ctx.textAlign = "center";
        this.ctx.fillText("PAUSED — press P", 640, 360);
      }
    }
  }

  run() {
    this.lastNow = performance.now();
    const loop = (now) => { this.frame(now); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
}
