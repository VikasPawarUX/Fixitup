// Tiny WebAudio synth: soft mallet notes for feedback and a slow generative lullaby.
const SCALES = [
  [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25],  // C
  [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33],   // Am
  [174.61, 196.0, 220.0, 261.63, 293.66, 349.23, 392.0, 440.0],    // F
  [196.0, 220.0, 246.94, 293.66, 329.63, 392.0, 440.0, 493.88],    // G
];
const BASS = [130.81, 110.0, 87.31, 98.0];

export const audio = {
  ctx: null, musicOn: true, sfxOn: true, paused: false, ad: false, timer: null, next: 0, beat: 0, walk: 3,

  init() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain();
    this.master.gain.value = this.paused || this.ad ? 0 : 1;
    this.master.connect(c.destination);
    // separate buses so music and sound effects can be switched off on their own
    this.mus = c.createGain(); this.mus.gain.value = this.musicOn ? 1 : 0;
    this.sfx = c.createGain(); this.sfx.gain.value = this.sfxOn ? 1 : 0;
    // a simple echo for a sense of space
    const delay = c.createDelay(1); delay.delayTime.value = 0.36;
    const fb = c.createGain(); fb.gain.value = 0.34;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1700;
    this.send = c.createGain(); this.send.gain.value = 0.5;
    this.send.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(this.master);
    for (const bus of [this.mus, this.sfx]) { bus.connect(this.master); bus.connect(this.send); }
    this.next = c.currentTime + 0.3;
    this.timer = setInterval(() => this._music(), 200);
  },

  _apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.paused || this.ad ? 0 : 1, t, 0.05);
    this.mus.gain.setTargetAtTime(this.musicOn ? 1 : 0, t, 0.05);
    this.sfx.gain.setTargetAtTime(this.sfxOn ? 1 : 0, t, 0.05);
  },
  setMusic(on) { this.musicOn = on; this._apply(); },
  setSfx(on) { this.sfxOn = on; this._apply(); },
  setPaused(p) { this.paused = p; this._apply(); },
  setAd(a) { this.ad = a; this._apply(); },

  note(f, t, vol = 0.2, dur = 0.6, type = 'sine', bus = this.sfx) {
    const c = this.ctx; if (!c) return;
    t = t ?? c.currentTime;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    const o = c.createOscillator(); o.type = type; o.frequency.value = f;
    const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 3;
    const g2 = c.createGain(); g2.gain.value = 0.12;
    o.connect(g); o2.connect(g2); g2.connect(g);
    g.connect(bus);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  },

  pick() { this.note(660, null, 0.09, 0.15); },
  miss() { this.note(196, null, 0.1, 0.25, 'triangle'); },
  place(i) { const s = SCALES[0]; const f = s[i % s.length] * (1 + Math.floor(i / s.length) % 2); this.note(f, null, 0.24, 0.7, 'triangle'); },
  snap(i) {
    if (!this.ctx || !this.sfxOn || this.paused || this.ad) return;
    const scale = SCALES[0];
    const pitch = scale[i % scale.length] * (0.98 + Math.random() * 0.04);
    const t = this.ctx.currentTime;
    this.note(pitch, t, .16, .16, 'triangle');
    this.note(pitch * 2.6, t, .055, .036);
  },
  step() { if (!this.ctx) return; const t = this.ctx.currentTime; [523.25, 659.25, 783.99].forEach((f, i) => this.note(f, t + i * 0.09, 0.16, 0.6)); },
  win(short = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const notes = short ? [523.25, 659.25, 783.99] : [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => this.note(f, t + i * (short ? .075 : .12), short ? .12 : .2, short ? .22 : 1.4, 'triangle'));
  },
  tap() { this.note(880, null, 0.06, 0.1); },
  nextClick() {
    if (!this.sfxOn || this.paused || this.ad) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.note(470, t, 0.16, 0.05, 'triangle');
    this.note(1480, t + 0.012, 0.085, 0.065, 'triangle');
  },
  selectObject() {
    if (!this.ctx || !this.sfxOn || this.paused || this.ad) return;
    this.note(784, null, 0.14, 0.15, 'triangle');
  },
  enterBuild() {
    if (this.ctx?.state !== 'running' || !this.sfxOn || this.paused || this.ad) return;
    const t = this.ctx.currentTime;
    this.note(523.25, t, 0.11, 0.17);
    this.note(783.99, t + 0.07, 0.13, 0.2);
  },

  _music() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    while (this.next < c.currentTime + 0.5) {
      const bar = Math.floor(this.beat / 8) % 4, s = SCALES[bar];
      if (this.beat % 8 === 0) this._pad(BASS[bar], this.next);
      if (Math.random() < (this.beat % 2 === 0 ? 0.8 : 0.35)) {
        this.walk = Math.max(0, Math.min(s.length - 1, this.walk + Math.round((Math.random() - 0.5) * 4)));
        this.note(s[this.walk] * 2, this.next, 0.035, 1.6, 'sine', this.mus);
      }
      this.beat++; this.next += 0.56;
    }
  },
  _pad(f, t) {
    const c = this.ctx;
    for (const m of [1, 1.5, 2]) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f * m;
      const g = c.createGain();
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.04 / m, t + 1.6); g.gain.linearRampToValueAtTime(0, t + 5.2);
      o.connect(g); g.connect(this.mus); o.start(t); o.stop(t + 5.3);
    }
  },
};
