// Ported from the WSO CubeSat simulator. Synthesised Web Audio sound (no files, no network): sound effects + quiet
// generative "cosmic" background music with a soft limiter. No synthesised voice. Hook for recorded mentor clips:
// audio/manifest.json maps a string key → file (empty for now); playClip(key) plays it if listed.
// Graph:  sfx bus ─┐
//         music ───┴─► compressor (soft limiter) ─► master ─► destination
// Everything is feature-detected and fails silently (no AudioContext → no sound, no errors).
// The same graph-building code (buildBus / Music / the named effects) runs in an OfflineAudioContext for
// measurement: tools/measure-audio.mjs.

// ---------------------------------------------------------------- levels (tuned by offline measurement, see NOTES.md)
export const LEVELS = {
  master: 0.7,          // default master volume (settings slider)
  sfx: 1.0,             // effects bus
  musicMax: 0.85,       // music bus gain at music volume 100 %; default music volume is 35 %
  musicDefault: 0.35,
  duckDb: -4, duckSec: 0.8, fadeIn: 3, fadeOut: 1.5,
};
const dB = (x) => Math.pow(10, x / 20);

// soft limiter shared by every bus
export function buildBus(ctx, dest = ctx.destination) {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 6; comp.knee.value = 6; comp.attack.value = 0.003; comp.release.value = 0.25;
  const master = ctx.createGain(); master.gain.value = LEVELS.master;
  const sfx = ctx.createGain(); sfx.gain.value = LEVELS.sfx;
  const music = ctx.createGain(); music.gain.value = 0;
  sfx.connect(comp); music.connect(comp); comp.connect(master); master.connect(dest);
  return { comp, master, sfx, music };
}

// ---------------------------------------------------------------- generative music (D major, slow, consonant)
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI → Hz
// Dmaj9 → Bm9 → Gmaj9 → A6/9 (voicings from the v3b spec), MIDI numbers
const CHORDS = [
  [50, 57, 66, 73, 76], // D3 A3 F#4 C#5 E5
  [47, 54, 62, 69, 73], // B2 F#3 D4 A4 C#5
  [43, 50, 59, 66, 69], // G2 D3 B3 F#4 A4
  [45, 52, 61, 66, 71], // A2 E3 C#4 F#4 B4
];
const ROOTS = [38, 35, 31, 33]; // sub: an octave below the chord root (D2 B1 G1 A1)
const STARS = [74, 76, 78, 81, 83, 86, 88, 90, 93, 95]; // D major pentatonic, octaves 5–6
export const MUSIC = { chordSec: 16, fade: 5, release: 6, lookAhead: 1.0, tickMs: 250, starMin: 3, starMax: 8, starGap: 1.5 };

export class Music {
  // out: the music bus gain node. rnd: random source (seedable for measurement)
  constructor(ctx, out, rnd = Math.random) {
    this.ctx = ctx; this.rnd = rnd; this.live = new Set(); this.running = false; this.k = 0;
    const c = ctx;
    // fixed part of the graph (≈ 12 nodes)
    this.fade = c.createGain(); this.fade.gain.value = 0;          // fade-in / fade-out on pause
    this.duckG = c.createGain(); this.duckG.gain.value = 1;          // ducking under effects / new coach bubble
    this.fade.connect(this.duckG); this.duckG.connect(out);
    this.dry = c.createGain(); this.dry.gain.value = 0.65; this.dry.connect(this.fade);
    // space: generated impulse response (decaying filtered noise, 3.5 s)
    this.verb = c.createConvolver(); this.verb.buffer = Music.impulse(c, 3.5); this.wet = c.createGain(); this.wet.gain.value = 0.35;
    this.verb.connect(this.wet); this.wet.connect(this.fade);
    // pad low-pass with a slow sweep
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 1400;   // lead: opened from 900 Hz so the pad is audible on laptop/phone speakers this.lp.Q.value = 0.5;
    this.lfo = c.createOscillator(); this.lfo.frequency.value = 0.05; this.lfoG = c.createGain(); this.lfoG.gain.value = 250;
    this.lfo.connect(this.lfoG); this.lfoG.connect(this.lp.frequency); this.lfo.start();
    this.lp.connect(this.dry); this.lp.connect(this.verb);
    // stars: feedback delay, low-passed
    this.starIn = c.createGain(); this.starIn.gain.value = 1;
    this.delay = c.createDelay(2); this.delay.delayTime.value = 0.42; this.fb = c.createGain(); this.fb.gain.value = 0.4;
    this.dlp = c.createBiquadFilter(); this.dlp.type = 'lowpass'; this.dlp.frequency.value = 2500;
    this.starIn.connect(this.dry); this.starIn.connect(this.verb); this.starIn.connect(this.delay);
    this.delay.connect(this.dlp); this.dlp.connect(this.fb); this.fb.connect(this.delay); this.dlp.connect(this.dry); this.dlp.connect(this.verb);
    // sub tremolo
    this.sub = c.createGain(); this.sub.gain.value = 1; this.trem = c.createOscillator(); this.trem.frequency.value = 0.11;
    this.tremG = c.createGain(); this.tremG.gain.value = 0.25; this.trem.connect(this.tremG); this.tremG.connect(this.sub.gain); this.trem.start();
    this.sub.connect(this.dry);
    // a soft waveform: sine + a very quiet triangle (odd harmonics at 1/n², scaled down)
    const N = 8, re = new Float32Array(N), im = new Float32Array(N); im[1] = 1;
    for (let h = 3; h < N; h += 2) im[h] = (h % 4 === 1 ? 1 : -1) * 0.06 / (h * h);
    this.wave = c.createPeriodicWave(re, im, { disableNormalization: true });
    const bi = new Float32Array(3); bi[1] = 1; bi[2] = 0.12; this.bell = c.createPeriodicWave(new Float32Array(3), bi, { disableNormalization: true }); // sine + faint octave
    this.nextChord = 0; this.nextStar = 0; this.lastStar = -10;
  }
  static impulse(c, sec) {
    const n = Math.floor(c.sampleRate * sec); const b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let lp = 0;
      for (let i = 0; i < n; i++) { const x = Math.random() * 2 - 1; lp += (x - lp) * 0.25; d[i] = lp * Math.pow(1 - i / n, 2.4) * 0.6; }
    }
    return b;
  }
  get nodeCount() { let n = 15; for (const r of this.live) n += r.nodes.length; return n; } // fixed music nodes + live voice nodes
  track(nodes, end) { const rec = { nodes, end }; this.live.add(rec); return rec; }
  reap(now) { for (const r of this.live) if (r.end < now - 0.1) { for (const n of r.nodes) { try { n.disconnect(); } catch (e) { /* */ } } this.live.delete(r); } }
  // one chord: per note two sines ±4 cents (soft wave) into one shared envelope; plus a sub note
  chord(t0, i) {
    const c = this.ctx; const M = MUSIC; const end = t0 + M.chordSec + M.release;
    const env = c.createGain(); env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.068, t0 + M.fade); env.gain.setValueAtTime(0.068, t0 + M.chordSec);
    env.gain.linearRampToValueAtTime(0.0001, end); env.connect(this.lp);
    const nodes = [env];
    for (const m of CHORDS[i]) for (const det of [-4, 4]) {
      const o = c.createOscillator(); o.setPeriodicWave(this.wave); o.frequency.value = NOTE(m); o.detune.value = det;
      o.connect(env); o.start(t0); o.stop(end + 0.05); nodes.push(o);
    }
    const se = c.createGain(); se.gain.setValueAtTime(0.0001, t0); se.gain.linearRampToValueAtTime(0.035, t0 + M.fade);
    se.gain.setValueAtTime(0.035, t0 + M.chordSec); se.gain.linearRampToValueAtTime(0.0001, end); se.connect(this.sub);
    const so = c.createOscillator(); so.frequency.value = NOTE(ROOTS[i]); so.connect(se); so.start(t0); so.stop(end + 0.05);
    nodes.push(se, so);
    this.track(nodes, end);
  }
  star(t0) {
    const c = this.ctx; const m = STARS[Math.floor(this.rnd() * STARS.length)]; const end = t0 + 2.6;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.065, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0003, end); g.connect(this.starIn);
    const o = c.createOscillator(); o.setPeriodicWave(this.bell); o.frequency.value = NOTE(m); o.connect(g); o.start(t0); o.stop(end + 0.05);
    this.track([g, o], end);
  }
  // look-ahead scheduler: everything that starts before `until` gets scheduled now
  schedule(now, until) {
    if (!this.running) return;
    this.reap(now);
    if (this.nextChord < now - MUSIC.chordSec) this.nextChord = now; // never pile up after a long gap
    while (this.nextChord < until) { this.chord(Math.max(this.nextChord, now), this.k % CHORDS.length); this.k++; this.nextChord += MUSIC.chordSec; }
    if (this.nextStar < now) this.nextStar = now + MUSIC.starMin * this.rnd();
    while (this.nextStar < until) {
      if (this.nextStar - this.lastStar >= MUSIC.starGap) { this.star(this.nextStar); this.lastStar = this.nextStar; }
      this.nextStar += MUSIC.starMin + (MUSIC.starMax - MUSIC.starMin) * this.rnd();
    }
  }
  start(now, fadeIn = LEVELS.fadeIn) {
    if (this.running) return; this.running = true;
    if (this.nextChord < now) this.nextChord = now + 0.05;
    const g = this.fade.gain; g.cancelScheduledValues(now); g.setValueAtTime(Math.max(0.0001, g.value), now); g.linearRampToValueAtTime(1, now + fadeIn);
  }
  stop(now, fadeOut = LEVELS.fadeOut) {
    this.running = false;
    const g = this.fade.gain; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + fadeOut);
  }
  duck(now) {
    const g = this.duckG.gain; const low = dB(LEVELS.duckDb);
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(low, now + 0.08);
    g.setValueAtTime(low, now + LEVELS.duckSec); g.linearRampToValueAtTime(1, now + LEVELS.duckSec + 0.6);
  }
  dispose() { this.running = false; for (const r of this.live) for (const n of r.nodes) { try { n.stop?.(); n.disconnect(); } catch (e) { /* */ } } this.live.clear(); try { this.lfo.stop(); this.trem.stop(); } catch (e) { /* */ } }
}

// ---------------------------------------------------------------- tiny silent WAV for the iOS silent switch (built in code)
function silentWav(sec = 0.5, rate = 8000) {
  const n = Math.floor(sec * rate); const buf = new Uint8Array(44 + n); const v = new DataView(buf.buffer);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) buf[o + i] = s.charCodeAt(i); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
  buf.fill(128, 44); // 8-bit PCM silence
  let s = ''; for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i]);
  return 'data:audio/wav;base64,' + btoa(s);
}

// ---------------------------------------------------------------- the game's audio
export class Audio {
  constructor() {
    this.enabled = true; this.volume = LEVELS.master; this.musicOn = true; this.musicVolume = LEVELS.musicDefault;
    this.ctx = null; this.bus = null; this.music = null; this.loops = new Map(); this.suspended = false; this.timer = null; this.keep = null; this.failed = false;
  }
  // called from every first gesture (capture-phase listeners in ui.js) and on visibility return
  unlock() {
    if (this.failed) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { this.failed = true; return; }
      try { this.attach(new AC()); } catch (e) { this.failed = true; this.ctx = null; return; }
    }
    if (this.ctx.state !== 'running' && this.ctx.state !== 'closed' && this.enabled) { try { this.ctx.resume()?.catch?.(() => {}); } catch (e) { /* */ } }
    if (this.enabled) this.keepAlive(true);
    this.applyMusic();
  }
  // build the graph on a context (live or offline)
  attach(ctx) {
    this.ctx = ctx; this.bus = buildBus(ctx); this.bus.master.gain.value = this.enabled ? this.volume : 0;
    this.music = new Music(ctx, this.bus.music); this.setMusicVolume(this.musicVolume);
    return this;
  }
  // iOS: a looping real silent buffer in an <audio> element moves Web Audio to the media channel (ignores the silent switch)
  keepAlive(on) {
    try {
      if (on) {
        if (!this.keep) { const a = document.createElement('audio'); a.setAttribute('playsinline', ''); a.setAttribute('webkit-playsinline', ''); a.loop = true; a.preload = 'auto'; a.src = silentWav(); this.keep = a; }
        if (this.keep.paused) this.keep.play()?.catch?.(() => {});
      } else if (this.keep && !this.keep.paused) this.keep.pause();
    } catch (e) { /* */ }
  }
  setEnabled(on) {
    this.enabled = on; if (!on) this.stopAll();
    if (this.bus) { const g = this.bus.master.gain; const t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(on ? this.volume : 0, t + 0.05); }
    this.keepAlive(on && !!this.ctx && !this.suspended); this.applyMusic();
  }
  setVolume(v) { this.volume = v; if (this.bus && this.enabled) this.bus.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02); }
  setMusic(on) { this.musicOn = on; this.applyMusic(); }
  setMusicVolume(v) { this.musicVolume = v; if (this.bus) this.bus.music.gain.setTargetAtTime(LEVELS.musicMax * v, this.ctx.currentTime, 0.05); }
  get musicPlaying() { return !!this.music?.running; }
  // music runs while: context alive, sound on, music on, not paused
  applyMusic() {
    if (!this.music || !this.ctx) return; const now = this.ctx.currentTime;
    const want = this.enabled && this.musicOn && !this.suspended && this.ctx.state !== 'closed';
    if (want && !this.music.running) { this.music.start(now); this.music.schedule(now, now + MUSIC.lookAhead); clearInterval(this.timer); this.timer = setInterval(() => this.musicTick(), MUSIC.tickMs); }
    else if (!want && this.music.running) { this.music.stop(now); clearInterval(this.timer); this.timer = null; }
  }
  // NB: must not be called tick() — the effect tick(v) below would silently override it
  musicTick() { if (!this.music?.running || !this.ctx || this.ctx.state !== 'running') return; const now = this.ctx.currentTime; this.music.schedule(now, now + MUSIC.lookAhead); }
  // pause: effects stop, music fades out (the context keeps running so the fade is heard); resume fades back in
  suspend(s) {
    this.suspended = s; if (s) this.stopAll();
    if (!this.ctx) return;
    if (!s && this.ctx.state !== 'running') { try { this.ctx.resume()?.catch?.(() => {}); } catch (e) { /* */ } }
    this.keepAlive(!s && this.enabled); this.applyMusic();
  }
  duck() { if (this.music?.running) this.music.duck(this.ctx.currentTime); }
  ok() { return this.enabled && !this.suspended && !!this.ctx && this.ctx.state !== 'closed'; }
  // one soft-edged oscillator note: short linear attack, exponential decay, no clicks
  tone(f, { type = 'sine', dur = 0.12, vol = 0.3, at = 0, slide = 0, attack = 0.006 } = {}) {
    if (!this.ok()) return; const c = this.ctx; const t0 = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f + slide), t0 + dur);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.bus.sfx); o.start(t0); o.stop(t0 + dur + 0.03);
  }
  noise(dur, { vol = 0.3, hp = 2000, lp = 12000, at = 0 } = {}) {
    if (!this.ok()) return null; const c = this.ctx; const t0 = c.currentTime + at;
    const n = Math.max(1, Math.floor(c.sampleRate * dur)); const b = c.createBuffer(1, n, c.sampleRate); const d = b.getChannelData(0);
    const fadeIn = Math.min(n, Math.floor(c.sampleRate * 0.003));
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 1.5) * Math.min(1, i / Math.max(1, fadeIn));
    const s = c.createBufferSource(); s.buffer = b;
    const f1 = c.createBiquadFilter(); f1.type = 'highpass'; f1.frequency.value = hp;
    const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = lp;
    const g = c.createGain(); g.gain.value = vol; s.connect(f1); f1.connect(f2); f2.connect(g); g.connect(this.bus.sfx); s.start(t0);
    return s;
  }
  // continuous loop (sizzle while the iron rests on a pad, fast-forward whirr)
  loop(name, kind) {
    if (!this.ok() || this.loops.has(name)) return; const c = this.ctx;
    const n = c.sampleRate * 1; const b = c.createBuffer(1, n, c.sampleRate); const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = kind === 'beep' ? Math.sin(i * 2 * Math.PI * 2000 / c.sampleRate) * 0.6 : (Math.random() * 2 - 1) * (kind === 'sizzle' ? (Math.random() < 0.08 ? 1 : 0.25) : 0.5);
    const s = c.createBufferSource(); s.buffer = b; s.loop = true;
    const f = c.createBiquadFilter(); f.type = kind === 'sizzle' ? 'highpass' : kind === 'beep' ? 'lowpass' : 'bandpass'; f.frequency.value = kind === 'sizzle' ? 4500 : kind === 'beep' ? 6000 : 900; f.Q.value = 0.8;
    const g = c.createGain(); const t = c.currentTime; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(kind === 'sizzle' ? 0.16 : kind === 'beep' ? 0.18 : 0.12, t + 0.05);
    s.connect(f); f.connect(g); g.connect(this.bus.sfx); s.start();
    let lfo = null;
    if (kind === 'whirr') { lfo = c.createOscillator(); lfo.frequency.value = 7; const lg = c.createGain(); lg.gain.value = 500; lfo.connect(lg); lg.connect(f.frequency); lfo.start(); }
    this.loops.set(name, { s, lfo, g });
  }
  stop(name) {
    const l = this.loops.get(name); if (!l) return; this.loops.delete(name);
    try { const t = this.ctx.currentTime; l.g.gain.cancelScheduledValues(t); l.g.gain.setValueAtTime(l.g.gain.value, t); l.g.gain.linearRampToValueAtTime(0, t + 0.04); l.s.stop(t + 0.06); l.lfo?.stop(t + 0.06); } catch (e) { /* */ }
  }
  stopAll() { for (const k of [...this.loops.keys()]) this.stop(k); }

  // ---- named sounds (levels: typical peaks about −12…−9 dBFS, loudest about −6 dBFS at default volume; see NOTES.md)
  click() { this.tone(1500, { type: 'triangle', dur: 0.05, vol: 0.85 }); }
  tick(v = 1) { this.tone(1300, { type: 'triangle', dur: 0.035, vol: 0.5 * v }); }
  snap() { this.noise(0.05, { vol: 0.75, hp: 1500 }); this.tone(520, { type: 'triangle', dur: 0.08, vol: 0.4 }); }
  sizzle(on) { on ? this.loop('sizzle', 'sizzle') : this.stop('sizzle'); }
  tss() { this.noise(0.38, { vol: 0.7, hp: 3200 }); }
  hiss() { this.tss(); }
  good() { this.tone(1320, { dur: 0.12, vol: 0.75 }); this.tone(1980, { dur: 0.1, vol: 0.15 }); }
  thud() { this.tone(120, { dur: 0.22, vol: 0.9, slide: -40 }); }
  warn() { this.duck(); this.tone(660, { type: 'triangle', dur: 0.18, vol: 0.34 }); this.tone(520, { type: 'triangle', dur: 0.22, vol: 0.34, at: 0.17 }); }
  snip() { this.noise(0.06, { vol: 0.7, hp: 2500 }); this.tone(2400, { type: 'triangle', dur: 0.03, vol: 0.12 }); }
  ratchet() { for (let i = 0; i < 3; i++) this.noise(0.025, { vol: 0.4, hp: 2600, at: i * 0.07 }); }
  seated() { this.tone(240, { type: 'triangle', dur: 0.12, vol: 0.45 }); this.noise(0.04, { vol: 0.5, hp: 1200 }); }
  zap() { this.duck(); this.noise(0.32, { vol: 0.85, hp: 700 }); this.tone(70, { dur: 0.42, vol: 0.55, slide: -30 }); }
  buzz() { this.thud(); }
  beep() { this.tone(2000, { dur: 0.1, vol: 0.75 }); }
  switchClick() { this.noise(0.03, { vol: 0.85, hp: 900 }); this.tone(900, { type: 'triangle', dur: 0.03, vol: 0.18 }); }
  powerOn() { this.duck(); this.tone(220, { dur: 0.9, vol: 0.4, slide: 660, attack: 0.05 }); this.tone(330, { type: 'triangle', dur: 0.9, vol: 0.2, slide: 990, attack: 0.08 }); }
  lora() { this.tone(2600, { dur: 0.06, vol: 0.25 }); this.tone(3100, { dur: 0.06, vol: 0.25, at: 0.07 }); }
  whirr(on) { on ? this.loop('whirr', 'whirr') : this.stop('whirr'); }
  pop() { this.tone(700, { dur: 0.08, vol: 0.75, slide: 300 }); }
  unlockNext() { this.tone(988, { dur: 0.14, vol: 0.3 }); this.tone(1480, { dur: 0.22, vol: 0.26, at: 0.08 }); }
  done() { this.duck(); this.tone(880, { dur: 0.16, vol: 0.34 }); this.tone(1320, { dur: 0.24, vol: 0.32, at: 0.09 }); }
  melody() { this.duck(); [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, { type: 'triangle', dur: i === 3 ? 0.5 : 0.2, vol: 0.36, at: i * 0.14 })); }
  bad() { this.tone(330, { type: 'triangle', dur: 0.16, vol: 0.4 }); this.tone(262, { type: 'triangle', dur: 0.22, vol: 0.36, at: 0.12 }); }
  contBeep(on) { on ? this.loop('cont', 'beep') : this.stop('cont'); }
  bit(v) { this.tone(v ? 1760 : 1320, { dur: 0.04, vol: 0.22 }); }
  // ---- recorded mentor clips (optional): manifest {key: "file.mp3"}; nothing is synthesised
  setManifest(m) { this.manifest = m && typeof m === 'object' ? m : {}; }
  playClip(key) {
    const f = this.manifest?.[key]; if (!f || !this.ok()) return null;
    try { const a = new window.Audio('./audio/' + f); a.play()?.catch?.(() => {}); return a; } catch (e) { return null; }
  }
}
Audio.prototype.levels = LEVELS;
export const EFFECTS = ['bad', 'bit', 'click', 'tick', 'snap', 'tss', 'good', 'thud', 'warn', 'snip', 'ratchet', 'seated', 'zap', 'beep', 'switchClick', 'powerOn', 'lora', 'pop', 'unlockNext', 'done', 'melody'];
