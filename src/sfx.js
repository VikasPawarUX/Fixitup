// Repair sounds, synthesised on the shared Build It Up! audio bus (so the sound toggle covers them).
import { audio } from './audio.js';
import { haptics } from './haptics.js';

const ok = () => audio.ctx && audio.ctx.state === 'running' && audio.sfxOn && !audio.paused && !audio.ad;
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
let buf = null;
function noiseBuf() {
  if (buf) return buf;
  const c = audio.ctx;
  buf = c.createBuffer(1, c.sampleRate * 0.6, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}
function noise(t, dur, vol, f = 2500, q = 1.2, type = 'bandpass', f1 = null, output = audio.sfx) {
  const c = audio.ctx, s = c.createBufferSource();
  s.buffer = noiseBuf();
  const bf = c.createBiquadFilter(); bf.type = type; bf.frequency.setValueAtTime(f, t); bf.Q.value = q;
  if (f1) bf.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.01, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  s.connect(bf); bf.connect(g); g.connect(output);
  s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.02);
}
function sweep(f0, f1, t, dur, vol, type = 'sine', output = audio.sfx) {
  const c = audio.ctx, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  o.connect(g); g.connect(output); o.start(t); o.stop(t + dur + 0.02);
}
const now = () => audio.ctx.currentTime;

export const sfx = {
  pick() { haptics.pick(); if (!ok()) return; const t = now(); audio.note(660, t, 0.08, 0.14); noise(t, 0.04, 0.08, 1800, 1); },
  back() { if (!ok()) return; sweep(420, 300, now(), 0.16, 0.08, 'triangle'); },
  click(t, vol = 0.35) { if (!ok()) return; t ??= now(); noise(t, 0.035, vol, 3400, 2.4); audio.note(2200, t, 0.035, 0.03, 'square'); },
  // a part locks in: mechanical click plus a rising musical note
  snap(i = 0) {
    if (!ok()) return;
    const t = now();
    this.click(t);
    const f = SCALE[i % SCALE.length];
    audio.note(f, t + 0.02, 0.17, 0.5, 'triangle');
    audio.note(f * 1.5, t + 0.09, 0.07, 0.4, 'triangle');
  },
  // screwdriver ratchet: quick clicks, pitch rising as the screw comes out (falling as it goes in)
  ratchet(dur = 0.7, out = true) {
    if (!ok()) return;
    const t = now(), n = Math.round(dur / 0.065);
    for (let k = 0; k < n; k++) {
      const p = k / n;
      noise(t + k * 0.065, 0.03, 0.22, out ? 2200 + p * 1800 : 4000 - p * 1800, 3);
      if (k % 2 === 0) audio.note(out ? 900 + p * 500 : 1400 - p * 500, t + k * 0.065, 0.02, 0.03, 'square');
    }
    audio.note(out ? 1568 : 784, t + dur, 0.09, 0.25, 'triangle');
  },
  // the same ratchet, one click at a time, for a turn the player drives (p: 0..1 through the turn)
  ratchetTick(p, out = true) {
    haptics.tick();
    if (!ok()) return;
    const t = now(), k = Math.round(p * 100);
    noise(t, 0.03, 0.22, out ? 2200 + p * 1800 : 4000 - p * 1800, 3);
    if (k % 2 === 0 || Math.random() < 0.5) audio.note(out ? 900 + p * 500 : 1400 - p * 500, t, 0.02, 0.03, 'square');
  },
  ratchetEnd(out = true) { if (!ok()) return; audio.note(out ? 1568 : 784, now(), 0.09, 0.25, 'triangle'); },
  unplug() { if (!ok()) return; const t = now(); sweep(820, 210, t, 0.16, 0.26); noise(t, 0.06, 0.18, 1400, 1.5); },
  plug() { if (!ok()) return; const t = now(); this.click(t, 0.4); audio.note(1318.5, t + 0.04, 0.09, 0.22, 'triangle'); },
  whoosh() { if (!ok()) return; noise(now(), 0.28, 0.16, 600, 0.8, 'bandpass', 2400); },
  drop() { if (!ok()) return; const t = now(); sweep(260, 140, t, 0.12, 0.16, 'triangle'); noise(t, 0.05, 0.12, 700, 1); },
  press() { if (!ok()) return; const t = now(); this.click(t, 0.4); sweep(520, 380, t + 0.02, 0.08, 0.08, 'triangle'); },
  open() { if (!ok()) return; const t = now(); noise(t, 0.08, 0.16, 1100, 2); sweep(300, 520, t + 0.05, 0.22, 0.1, 'triangle'); },
  close() { if (!ok()) return; const t = now(); sweep(520, 300, t, 0.18, 0.1, 'triangle'); this.click(t + 0.2, 0.45); },
  slide() { if (!ok()) return; noise(now(), 0.32, 0.08, 900, 0.7, 'lowpass', 400); },
  television() {
    const c = audio.ctx;
    if (c?.state !== 'running') return null;
    const speaker = bus => {
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1050;
      filter.Q.value = 0.58;
      filter.channelCount = 1;
      filter.channelCountMode = 'explicit';
      filter.connect(bus);
      return filter;
    };
    const effects = speaker(audio.sfx), music = speaker(audio.mus);
    const tone = (a, b, t, dur, vol, shape = 'triangle') => sweep(a, b, t, dur, vol, shape, effects);
    const hiss = (t, dur, vol, hz, end = null) => noise(t, dur, vol, hz, 0.9, 'bandpass', end, effects);
    const phrase = (notes, bass, step) => {
      const t = now();
      notes.forEach((hz, i) => {
        const beat = t + i * step;
        const length = i === notes.length - 1 ? 0.26 : 0.13;
        sweep(hz, hz, beat, length, 0.16, 'triangle', music);
        sweep(hz * 2, hz * 2, beat, length, 0.036, 'sine', music);
        if (i % 2 === 0) sweep(bass, bass, beat, 0.17, 0.15, 'triangle', music);
      });
    };
    return {
      power() {
        const t = now();
        tone(470, 170, t + 0.02, 0.16, 0.22);
        hiss(t + 0.055, 0.37, 0.24, 2900, 1200);
      },
      rings() { phrase([392, 523.25, 659.25, 783.99, 698.46, 783.99], 196, 0.132); },
      footstep(i) {
        const t = now();
        if (i % 4 === 3) tone(310, 610, t, 0.10, 0.11, 'sine');
        else hiss(t, 0.049, 0.12, i % 2 ? 950 : 1450);
      },
      crash() {
        const t = now();
        hiss(t, 0.14, 0.22, 1470);
        tone(480, 150, t, 0.19, 0.18);
        tone(310, 670, t + 0.13, 0.15, 0.11);
      },
      title() { phrase([587.33, 698.46, 880, 783.99, 698.46, 523.25, 587.33], 146.83, 0.13); },
      powerOff() {
        const t = now();
        tone(380, 1560, t, 0.17, 0.15, 'sine');
        hiss(t, 0.084, 0.11, 1800);
      },
      stop() { effects.disconnect(); music.disconnect(); },
    };
  },
  antennaExtend() {
    if (!ok()) return;
    const t = now();
    noise(t, 0.18, 0.13, 1700, 2.1, 'bandpass', 3100);
    this.click(t + 0.18, 0.16);
  },
  scrub() { if (!ok()) return; noise(now(), 0.09, 0.08, 3000 + Math.random() * 1500, 1.5); },
  // a cloth wiping dust off: one held sound that follows the hand. `set(v)` with the rub speed (0..1) swells it
  // and brightens it a little; it settles to silence by itself a moment after the hand stops, so each stroke
  // reads as a soft "shff" and a change of direction as a dip. `stop()` fades it out.
  wipe() {
    if (!ok()) return null;
    const c = audio.ctx, t0 = now();
    const src = c.createBufferSource(); src.buffer = noiseBuf(); src.loop = true;
    // the cloth: broad, soft noise in the low mids
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 280;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6;
    const body = c.createGain(); body.gain.value = 0.0001;
    // the dust: a faint fine grain on top
    const gp = c.createBiquadFilter(); gp.type = 'bandpass'; gp.frequency.value = 4200; gp.Q.value = 2.2;
    const grit = c.createGain(); grit.gain.value = 0.0001;
    src.connect(hp); hp.connect(bp); bp.connect(body); body.connect(audio.sfx);
    src.connect(gp); gp.connect(grit); grit.connect(audio.sfx);
    src.start(t0, Math.random() * 0.5);
    let dead = false;
    return {
      set(v) {
        if (dead || !ok()) return;
        const t = now(); v = Math.max(0, Math.min(1, v));
        for (const p of [body.gain, grit.gain, bp.frequency]) p.cancelScheduledValues(t);
        body.gain.setTargetAtTime(0.2 * Math.pow(v, 0.8), t, 0.03);
        grit.gain.setTargetAtTime(0.035 * v * (0.6 + Math.random() * 0.8), t, 0.02);
        bp.frequency.setTargetAtTime(700 + 1300 * v, t, 0.05);
        // nothing new for a moment: the stroke ends
        body.gain.setTargetAtTime(0.0001, t + 0.08, 0.06);
        grit.gain.setTargetAtTime(0.0001, t + 0.06, 0.04);
      },
      stop() {
        if (dead) return; dead = true;
        const t = now();
        body.gain.cancelScheduledValues(t); grit.gain.cancelScheduledValues(t);
        body.gain.setTargetAtTime(0.0001, t, 0.05); grit.gain.setTargetAtTime(0.0001, t, 0.03);
        src.stop(t + 0.4);
      },
    };
  },
  // a letter opener slitting a paper edge: a crisp, dry hiss that follows the blade (`set(v)` with its speed, 0..1),
  // with a few tiny fibre ticks as it goes; `stop()` lets it fall silent
  slit() {
    if (!ok()) return null;
    const c = audio.ctx, t0 = now();
    const src = c.createBufferSource(); src.buffer = noiseBuf(); src.loop = true;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1600;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3400; bp.Q.value = 1.1;
    const g = c.createGain(); g.gain.value = 0.0001;
    src.connect(hp); hp.connect(bp); bp.connect(g); g.connect(audio.sfx);
    src.start(t0, Math.random() * 0.5);
    let dead = false, lastTick = 0;
    return {
      set(v) {
        if (dead || !ok()) return;
        const t = now(); v = Math.max(0, Math.min(1, v));
        g.gain.cancelScheduledValues(t); bp.frequency.cancelScheduledValues(t);
        g.gain.setTargetAtTime(0.03 + 0.16 * Math.pow(v, 0.7), t, 0.02);
        bp.frequency.setTargetAtTime(2800 + 1800 * v, t, 0.04);
        g.gain.setTargetAtTime(0.0001, t + 0.07, 0.05);
        if (t - lastTick > 0.05 + Math.random() * 0.06) { lastTick = t; noise(t, 0.012, 0.05 + 0.07 * v, 5200 + Math.random() * 1800, 3); }
      },
      stop() {
        if (dead) return; dead = true;
        const t = now(); g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0.0001, t, 0.04); src.stop(t + 0.3);
      },
    };
  },
  // the blade runs out of the end of the cut: a short bright zip and a soft paper flap
  slitDone() { if (!ok()) return; const t = now(); noise(t, 0.14, 0.2, 4200, 1.2, 'bandpass', 2200); noise(t + 0.1, 0.12, 0.08, 900, 0.8); },
  // paper being handled or unfolded: a soft, low crinkle in two or three little rustles
  rustle() {
    if (!ok()) return;
    const t = now();
    for (let i = 0; i < 3; i++) noise(t + i * 0.07 + Math.random() * 0.03, 0.12 + Math.random() * 0.06, 0.05 + Math.random() * 0.03, 1300 + Math.random() * 900, 0.9);
    noise(t, 0.3, 0.035, 600, 0.7, 'lowpass', 300);
  },
  paperSlide() {
    if (!ok()) return;
    const t = now();
    noise(t, 0.42, 0.06, 1950, 0.85, 'bandpass', 980);
    noise(t + 0.34, 0.13, 0.035, 720, 1);
  },
  sparkle() { if (!ok()) return; const t = now(); [1568, 2093, 2637].forEach((f, i) => audio.note(f, t + i * 0.05, 0.05, 0.3)); },
  // 8-bit start-up chime
  boot() {
    if (!ok()) return;
    const t = now();
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => audio.note(f, t + i * 0.085, 0.06, 0.12, 'square'));
    audio.note(1567.98, t + 0.38, 0.07, 0.5, 'square');
    audio.note(2093, t + 0.38, 0.03, 0.5, 'square');
  },
  // the little game: a jump blip
  blip() { if (!ok()) return; sweep(440, 880, now(), 0.09, 0.05, 'square'); },
  coin() { if (!ok()) return; const t = now(); audio.note(987.77, t, 0.05, 0.08, 'square'); audio.note(1318.5, t + 0.07, 0.05, 0.2, 'square'); },
  // short square-wave tune for showing off the console
  chip() {
    if (!ok()) return;
    const t = now();
    const tune = [[659, 1], [784, 1], [988, 1], [784, 1], [880, 2], [698, 1], [880, 1], [1047, 2]];
    let k = 0;
    for (const [f, d] of tune) { audio.note(f, t + k * 0.11, 0.045, d * 0.11 + 0.05, 'square'); k += d; }
    [131, 165, 196, 175].forEach((f, i) => audio.note(f, t + i * 0.44, 0.06, 0.4, 'triangle'));
  },
  // tape music: a warm little melody on triangle waves with a soft bass
  tape(bars = 2) {
    if (!ok()) return;
    const t = now();
    const mel = [523, 659, 784, 659, 698, 880, 784, 659, 587, 698, 659, 523, 587, 494, 523, 0];
    mel.forEach((f, i) => f && audio.note(f, t + i * 0.18, 0.09, 0.32, 'triangle'));
    [131, 175, 147, 131].forEach((f, i) => audio.note(f, t + i * 0.72, 0.12, 0.7, 'sine'));
    if (bars > 1) mel.forEach((f, i) => f && audio.note(f * 1.5, t + 2.88 + i * 0.18, 0.05, 0.3, 'triangle'));
  },
  solderHeat(progress) {
    if (!ok()) return;
    const t = now();
    noise(t, 0.12, 0.034 + progress * 0.021, 1650 + progress * 1200, 1.8);
    sweep(210 + progress * 140, 180 + progress * 120, t, 0.09, 0.017, 'sine');
  },
  solderJoin() {
    if (!ok()) return;
    const t = now();
    noise(t, 0.18, 0.085, 4500, 1.2, 'bandpass', 2100);
    audio.note(784, t + 0.13, 0.09, 0.21, 'triangle');
    audio.note(1174.66, t + 0.19, 0.055, 0.23, 'triangle');
  },
  computerBootAudio() {
    const c = audio.ctx;
    if (c?.state !== 'running') return null;
    const effects = c.createGain(), music = c.createGain();
    effects.connect(audio.sfx);
    music.connect(audio.mus);
    return {
      startup() {
        if (!ok()) return;
        const t = now();
        sweep(330, 105, t, 0.21, 0.12, 'triangle', effects);
        noise(t + 0.018, 0.20, 0.07, 2200, 1.3, 'bandpass', 850, effects);
      },
      floppy() {
        if (!ok()) return;
        const t = now();
        for (const offset of [0, 0.17, 0.38, 0.54, 0.74, 0.97]) {
          noise(t + offset, 0.085, 0.13, 1070 + offset * 420, 1.9, 'bandpass', null, effects);
          sweep(155, 123, t + offset + 0.012, 0.06, 0.055, 'triangle', effects);
        }
      },
      beep() {
        if (!ok()) return;
        sweep(1046.5, 1046.5, now(), 0.09, 0.08, 'square', effects);
      },
      jingle() {
        if (!audio.musicOn || audio.paused || audio.ad) return;
        const t = now();
        [523.25, 659.25, 783.99, 698.46, 880, 1046.5].forEach((hz, i) => {
          const beat = t + i * 0.142;
          sweep(hz, hz, beat, i === 5 ? 0.3 : 0.12, 0.16, 'triangle', music);
          if (i % 2 === 0) {
            const bass = i < 2 ? 261.63 : 349.23;
            sweep(bass, bass, beat, 0.17, 0.1, 'sine', music);
          }
        });
      },
      stop() { effects.disconnect(); music.disconnect(); },
    };
  },
  typing() {
    if (!ok()) return;
    const t = now();
    noise(t, 0.045, 0.2, 2100, 2);
    this.click(t + 0.013, 0.45);
  },
  carriageReturn() { this.ding(); this.slide(); },
  cassetteLoad() {
    if (!ok()) return;
    const t = now();
    this.click(t, 0.8);
    noise(t + 0.14, 0.68, 0.11, 750, 1, 'lowpass', 460);
    this.click(t + 0.83, 0.65);
  },
  rewind() { if (!ok()) return; noise(now(), 0.12, 0.05, 2600, 4); audio.note(1700 + Math.random() * 300, now(), 0.012, 0.05, 'square'); },
  // a detent clicking past as something is turned (k: how far through the turn)
  tick(k = 0) { if (!ok()) return; const t = now(); noise(t, 0.025, 0.2, 3600 + k * 1200, 3); audio.note(1200 + k * 600, t, 0.02, 0.03, 'square'); },
  // The fan builds a broad wash of air with a faint flutter from the blades.
  fanWind(dur = 2.2) {
    if (!ok()) return;
    const c = audio.ctx, t = now();
    const air = c.createBufferSource(), filter = c.createBiquadFilter(), volume = c.createGain();
    const flutter = c.createOscillator(), depth = c.createGain(), flow = c.createGain();
    air.buffer = noiseBuf();
    air.loop = true;
    filter.type = 'lowpass';
    filter.Q.value = 0.45;
    filter.frequency.setValueAtTime(320, t);
    filter.frequency.exponentialRampToValueAtTime(1150, t + dur * 0.52);
    filter.frequency.exponentialRampToValueAtTime(420, t + dur);
    volume.gain.setValueAtTime(0.001, t);
    volume.gain.linearRampToValueAtTime(0.17, t + dur * 0.55);
    volume.gain.exponentialRampToValueAtTime(0.001, t + dur);
    flutter.frequency.setValueAtTime(9, t);
    flutter.frequency.linearRampToValueAtTime(22, t + dur * 0.62);
    depth.gain.value = 0.07;
    flutter.connect(depth);
    depth.connect(flow.gain);
    air.connect(filter);
    filter.connect(flow);
    flow.connect(volume);
    volume.connect(audio.sfx);
    air.start(t);
    flutter.start(t);
    air.stop(t + dur);
    flutter.stop(t + dur);
  },
  // a little electric motor revving up, holding and winding down (dur seconds)
  motor(dur = 2) {
    if (!ok()) return;
    const c = audio.ctx, t = now(), o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o2.type = 'square';
    for (const [x, k] of [[o, 1], [o2, 0.5]]) {
      x.frequency.setValueAtTime(70 * k, t); x.frequency.exponentialRampToValueAtTime(260 * k, t + 0.35);
      x.frequency.setValueAtTime(260 * k, t + dur - 0.4); x.frequency.exponentialRampToValueAtTime(60 * k, t + dur);
    }
    f.type = 'lowpass'; f.frequency.value = 1400; f.Q.value = 2;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.07, t + 0.15); g.gain.setValueAtTime(0.07, t + dur - 0.3); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(f); o2.connect(f); f.connect(g); g.connect(audio.sfx);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  },
  // the flash charging up: a thin rising whine
  charge() { if (!ok()) return; sweep(900, 5200, now(), 0.5, 0.035, 'sine'); },
  // the shutter: a sharp mechanical clack with a puff of noise
  shutter() { if (!ok()) return; const t = now(); noise(t, 0.05, 0.4, 2600, 1.4); this.click(t + 0.05, 0.5); sweep(180, 90, t, 0.1, 0.18, 'triangle'); },
  // a print or a pack being driven by a small geared motor
  whirr(dur = 0.6) { if (!ok()) return; const t = now(); for (let i = 0; i < dur / 0.05; i++) noise(t + i * 0.05, 0.05, 0.07, 1500 + (i % 2) * 300, 3); sweep(320, 300, t, dur, 0.03, 'square'); },
  // the record's tune (an original little swing number): melody, walking bass and a soft crackle
  vinyl(short = false) {
    if (!ok()) return;
    const track = audio.ctx.createGain();
    track.connect(audio.sfx);
    const t = now(), b = 0.27;          // one beat
    const N = { C: 523.25, D: 587.33, E: 659.25, F: 698.46, G: 783.99, A: 880, Bb: 932.33, C2: 1046.5, _: 0 };
    const mel = ['E', 'G', 'A', 'G', 'E', 'D', 'C', '_', 'D', 'E', 'G', 'E', 'D', 'C', 'A', '_', 'C', 'E', 'G', 'C2', 'A', 'G', 'E', 'G', 'F', 'E', 'D', 'C', 'D', 'C', '_', '_'];
    const bass = [130.81, 164.81, 196, 220, 174.61, 220, 261.63, 220, 146.83, 174.61, 220, 174.61, 196, 246.94, 293.66, 246.94];
    const n = short ? 8 : 24;
    for (let i = 0; i < n; i++) {
      const at = t + i * b * 0.5 + (i % 2 ? b * 0.09 : 0);      // swung eighths
      const f = N[mel[i]]; if (f) audio.note(f, at, 0.1, 0.32, 'triangle', track);
    }
    for (let i = 0; i < n / 2; i++) audio.note(bass[i % bass.length], t + i * b, 0.13, b * 0.9, 'sine', track);
    for (let i = 0; i < n / 2; i += 2) { audio.note(f2(i), t + i * b + b, 0.04, 0.4, 'triangle', track); }
    function f2(i) { return [261.63, 329.63, 293.66, 349.23][(i / 2) % 4] * 1.5; }
    for (let i = 0; i < n * 2; i++) if (Math.random() < 0.45) noise(t + Math.random() * n * b * 0.5, 0.01, 0.05, 4000, 2, 'bandpass', null, track);
    return {
      fade(seconds) { track.gain.setTargetAtTime(0, now(), seconds / 5); },
      stop() { track.disconnect(); },
    };
  },
  // the radio: a live mix of static and a station. set(k) tunes across the band (1 = right on the station);
  // stop(secs) fades it all out. While sounds are off it hands back a silent stand-in.
  radio() {
    const quiet = { set() {}, stop() {} };
    if (!ok()) return quiet;
    const c = audio.ctx, t = now();
    const src = c.createBufferSource(); src.buffer = noiseBuf(); src.loop = true;
    const bf = c.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 1900; bf.Q.value = 0.5;
    const gs = c.createGain(); gs.gain.value = 0.0001;
    src.connect(bf); bf.connect(gs); gs.connect(audio.sfx); src.start(t);
    gs.gain.setTargetAtTime(0.11, t, 0.15);
    const gm = c.createGain(); gm.gain.value = 0.0001; gm.connect(audio.sfx);
    // the station plays an original little waltz (melody over oom-pah-pah), scheduled for about 20 s
    const b = 0.3, mel = [659.25, 783.99, 880, 783.99, 659.25, 587.33, 523.25, 587.33, 659.25, 659.25, 587.33, 0, 698.46, 880, 1046.5, 987.77, 880, 783.99, 698.46, 659.25, 587.33, 523.25, 523.25, 0];
    const bass = [130.81, 196, 174.61, 130.81, 146.83, 196, 174.61, 130.81];
    for (let rep = 0; rep < 3; rep++) {
      const t0 = t + rep * mel.length * b;
      mel.forEach((f, i) => { if (f) audio.note(f, t0 + i * b, 0.16, b * 1.6, 'triangle', gm); });
      for (let bar = 0; bar < mel.length / 3; bar++) {
        const at = t0 + bar * 3 * b, root = bass[bar % bass.length];
        audio.note(root, at, 0.2, b * 1.2, 'sine', gm);
        for (const k of [1, 2]) audio.note(root * 2.5, at + k * b, 0.06, b * 0.6, 'triangle', gm);
      }
    }
    let alive = true;
    return {
      set(k) {
        if (!alive) return;
        k = Math.max(0, Math.min(1, k));
        const on = Math.max(0, Math.min(1, (k - 0.55) / 0.45)), tn = now();
        // the static thins steadily all the way along the band (and whistles), the station swells towards the end
        gs.gain.setTargetAtTime(Math.max(0.0001, 0.11 * Math.pow(1 - k, 0.7) * (0.7 + 0.3 * Math.abs(Math.sin(k * 23)))), tn, 0.05);
        bf.frequency.setTargetAtTime(1200 + k * 1800, tn, 0.05);
        gm.gain.setTargetAtTime(Math.max(0.0001, on * on), tn, 0.08);
      },
      stop(secs = 0.4) {
        if (!alive) return; alive = false;
        const tn = now();
        gs.gain.setTargetAtTime(0.0001, tn, secs / 4); gm.gain.setTargetAtTime(0.0001, tn, secs / 4);
        src.stop(tn + secs + 0.2);
        setTimeout(() => { gm.disconnect(); gs.disconnect(); }, (secs + 0.4) * 1000);
      },
    };
  },
  // a music box playing an original little lullaby (plucked comb tones; it slows a touch at the end). stop() fades it
  musicbox(phrases = 2) {
    if (!ok()) return { stop() {} };
    const c = audio.ctx, t = now(), gm = c.createGain(); gm.gain.value = 1; gm.connect(audio.sfx);
    const N = { C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880, B5: 987.77, C6: 1046.5, D6: 1174.66, E6: 1318.5, G6: 1567.98 };
    const mel = ['G5', 'C6', 'E6', 'D6', 'C6', 'G5', 'A5', 'C6', 'B5', 'G5', 'E5', 0, 'F5', 'A5', 'D6', 'C6', 'B5', 'A5', 'G5', 'E6', 'D6', 'C6', 0, 0];
    const low = ['C5', 'E5', 'F5', 'D5', 'C5', 'E5', 'D5', 'C5'];
    let at = t;
    for (let rep = 0; rep < phrases; rep++) mel.forEach((n, i) => {
      const last = rep === phrases - 1, b = 0.24 * (last && i > 16 ? 1 + (i - 16) * 0.06 : 1);
      if (n) { const f = N[n]; audio.note(f, at, 0.13, 1.1, 'sine', gm); audio.note(f * 3.01, at, 0.025, 0.35, 'sine', gm); }
      if (i % 3 === 0) audio.note(N[low[(i / 3) % low.length]] / 2, at, 0.07, 0.9, 'sine', gm);
      at += b;
    });
    let alive = true;
    return { stop(secs = 0.5) { if (!alive) return; alive = false; gm.gain.setTargetAtTime(0.0001, now(), secs / 4); setTimeout(() => gm.disconnect(), (secs + 0.3) * 1000); } };
  },
  // a desk telephone's bell: the striker rattling between two gongs, ring-ring ... ring-ring (secs). stop() silences it
  ring(secs = 7) {
    if (!ok()) return { stop() {} };
    const c = audio.ctx, t = now(), gm = c.createGain(); gm.gain.value = 1; gm.connect(audio.sfx);
    for (let at = t; at < t + secs; at += 2.2) for (const on of [0, 0.55]) {
      for (let i = 0; i < 16; i++) { const tt = at + on + i * 0.025; audio.note(i % 2 ? 1568 : 1975.5, tt, 0.06, 0.12, 'triangle', gm); audio.note(i % 2 ? 3136 : 3951, tt, 0.015, 0.06, 'sine', gm); }
    }
    let alive = true;
    return { stop(s2 = 0.1) { if (!alive) return; alive = false; gm.gain.setTargetAtTime(0.0001, now(), s2 / 3); setTimeout(() => gm.disconnect(), (s2 + 0.3) * 1000); } };
  },
  // a bell struck once (a bell set on its post)
  ding() { if (!ok()) return; const t = now(); this.click(t, 0.3); [2093, 3136, 4186].forEach((f, i) => audio.note(f, t + 0.01, 0.07 / (i + 1), 0.6, 'sine')); },
  // the clock's alarm: a fast hammer rattling between two bells (secs)
  alarm(secs = 1.5) {
    if (!ok()) return;
    const t = now();
    for (let i = 0; i < secs / 0.045; i++) { const at = t + i * 0.045, f = i % 2 ? 2637 : 2349; audio.note(f, at, 0.035, 0.09, 'triangle'); noise(at, 0.02, 0.06, 5200, 3); }
  },
  beep() { if (!ok()) return; const t = now(); audio.note(1760, t, 0.06, 0.1, 'square'); audio.note(2349, t + 0.09, 0.06, 0.12, 'square'); },
  win() { if (!ok()) return; audio.win(); },
  // a tiny high glint as each finishing star lights, stepping up the scale (the last a touch brighter), quiet under
  // the win tune
  glint(k = 0, last = false) {
    if (!ok()) return;
    const t = now(), f = [2093, 2349.3, 2637, 3136, 3520, 3951][Math.min(5, k)];
    audio.note(f, t, last ? 0.032 : 0.022, last ? 0.55 : 0.3);
  },
  step() { if (!ok()) return; audio.step(); },
};
