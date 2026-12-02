// audio.js — suara mesin + selip via WebAudio, tanpa aset eksternal.
// Semua node dibuat setelah gestur pengguna; mode demo tetap senyap.

export class RaceAudio {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.skidGain = null;
    this.muted = false;
  }
  ensure() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = "sawtooth";
      this.engineOsc.frequency.value = 60;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass"; filter.frequency.value = 900;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(filter).connect(this.engineGain).connect(this.ctx.destination);
      this.engineOsc.start();
      // Noise selip: buffer deterministik (pola sinus, bukan acak).
      const len = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.sin(i * 0.7) * Math.sin(i * 0.023) * 0.5;
      const src = this.ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass"; bp.frequency.value = 1400; bp.Q.value = 0.8;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      src.connect(bp).connect(this.skidGain).connect(this.ctx.destination);
      src.start();
    } catch (e) { this.ctx = null; }
  }
  setEngine(speedRatio, racing) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(racing ? 0.05 + speedRatio * 0.05 : 0, t, 0.1);
    this.engineOsc.frequency.setTargetAtTime(55 + speedRatio * 190, t, 0.08);
  }
  setSkid(on) {
    if (!this.ctx || this.muted) return;
    this.skidGain.gain.setTargetAtTime(on ? 0.06 : 0, this.ctx.currentTime, 0.05);
  }
  beep(freq, dur) {
    if (!this.ctx || this.muted) return;
    try {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = "sine"; o.frequency.value = freq;
      g.gain.setValueAtTime(0.18, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
      o.connect(g).connect(this.ctx.destination);
      o.start(); o.stop(this.ctx.currentTime + dur);
    } catch (e) { /* senyap */ }
  }
  toggleMute() { this.muted = !this.muted; if (this.ctx) { this.setEngine(0, false); this.setSkid(false); } return this.muted; }
}
