// The mentor — the same engineer-coach as in the CubeSat simulator, shown as a visual-novel bust.
// He speaks in short lines in the dialog box: typed-on text, tap completes the line, tap again goes on.
import { t, getLang } from './i18n.js';
import { CONFIG } from './config.js';

import { coachSVG, setFace } from './coach_art.js';

// the drawing is shared with the CubeSat simulator (coach_art.js); here only: which face and pose each mood has
const MOODS = {
  neutral: { mood: 'calm', pose: 'explain' },
  happy: { mood: 'pleased', pose: 'pleased' },
  thinking: { mood: 'thinking', pose: 'thinking' },
  warning: { mood: 'concerned', pose: 'concerned' },
  pointing: { mood: 'calm', pose: 'point' },
};
const TALK = ['h', 'o', 'c', 'o', 'h', 'c'];

export class Mentor {
  constructor(eng) {
    this.e = eng; this.cur = null; this.mood = 'neutral'; this.blinkT = 2; this.log = [];
    this.el = document.getElementById('mentor'); this.dlg = document.getElementById('dialog');
    this.el.innerHTML = '<div class="m-glow"></div>' + coachSVG('30 48 230 252', 'm-svg'); this.svg = this.el.querySelector('svg'); this.mouth = 'c'; this.blink = false;
    this.dlg.innerHTML = '<button class="d-skip" type="button"></button><div class="d-name"></div><p class="d-text"></p><div class="d-more" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></div>';
    this.textEl = this.dlg.querySelector('.d-text'); this.nameEl = this.dlg.querySelector('.d-name');
    this.dlg.addEventListener('click', () => { this.e.audio.unlock(); this.tap(); });
    this.skipEl = this.dlg.querySelector('.d-skip');
    this.skipEl.addEventListener('click', (ev) => { ev.stopPropagation(); this.e.audio.unlock(); this.e.audio.click(); this.finish(); });
    this.el.addEventListener('click', () => this.tap());
    this.setMood('neutral');
  }
  show(on) { this.el.classList.toggle('hidden', !on); this.dlg.classList.toggle('hidden', !on); }
  get visible() { return !this.dlg.classList.contains('hidden'); }
  setMood(m) { this.mood = MOODS[m] ? m : 'neutral'; this.face(); this.el.dataset.mood = this.mood; this.dlg.dataset.mood = this.mood; }
  face() { setFace(this.svg, { ...MOODS[this.mood], mouth: this.mouth, blink: this.blink }); }
  // items: i18n keys or {text}; opts: {mood, raw}
  say(items, opts = {}) {
    if (!Array.isArray(items)) items = [items];
    const list = items.filter(Boolean).map((x) => (typeof x === 'string' ? (opts.raw ? { k: null, text: x } : { k: x, text: t(x, opts.vars) }) : x)).filter((x) => x.text);
    if (!list.length) return Promise.resolve();
    if (this.cur && !this.cur.resolved) this.finish(this.cur);
    return new Promise((resolve) => {
      this.cur = { items: list, i: 0, resolve, mood: opts.mood || 'neutral', hold: !!opts.hold, resolved: false };
      this.show(true); this.setMood(this.cur.mood);
      this.nameEl.textContent = CONFIG.coach.name[getLang()] || t('coach.name'); this.skipEl.textContent = t('ui.skip');
      this.start(); this.e.audio.pop(); this.e.audio.duck();
    });
  }
  start() {
    const m = this.cur; const it = m.items[m.i]; m.full = it.text; m.typed = 0; m.t0 = performance.now() / 1000;
    this.textEl.textContent = ''; this.dlg.classList.add('typing'); this.el.classList.add('talking'); this.dlg.classList.remove('more');
    it.on?.(); this.log.push(it.text); if (this.log.length > 40) this.log.shift();
    if (it.k) this.e.audio.playClip?.(it.k + '|' + getLang());
    if (this.e.reduced || this.e.fastText) { m.typed = m.full.length; this.render(); }
  }
  render() {
    const m = this.cur; if (!m) return;
    this.textEl.textContent = m.full.slice(0, Math.floor(m.typed));
    const typed = m.typed >= m.full.length; const last = m.i >= m.items.length - 1;
    if (typed) { this.dlg.classList.remove('typing'); this.el.classList.remove('talking'); }
    this.dlg.classList.toggle('more', typed && !last); this.dlg.classList.toggle('skippable', !(typed && last));
    if (typed && last && !m.resolved) { m.resolved = true; m.resolve(); this.e.onMentorDone?.(); }
  }
  update(now) {
    const n = now / 1000;
    const m0 = this.cur; const talking = !!m0 && !this.e.paused && m0.typed < m0.full.length;
    const mouth = talking ? TALK[Math.floor(n * 9) % TALK.length] : 'c'; const blink = n > this.blinkT && n < this.blinkT + 0.13;
    if (n > this.blinkT + 0.13) this.blinkT = n + 2.5 + Math.random() * 3.5;
    if (mouth !== this.mouth || blink !== this.blink) { this.mouth = mouth; this.blink = blink; this.face(); }
    const m = this.cur; if (!m || this.e.paused) return;
    if (m.typed < m.full.length) { m.typed = Math.min(m.full.length, (n - m.t0) * CONFIG.text.cps); this.render(); return; }
    const last = m.i >= m.items.length - 1;
    if (!last && !m.hold && n - m.t0 > m.full.length / CONFIG.text.cps + 1.6 + m.full.length * 0.035) { m.i++; this.start(); }
  }
  tap() {
    const m = this.cur; if (!m) return;
    if (m.typed < m.full.length) { m.typed = m.full.length; this.render(); return; }
    if (m.i < m.items.length - 1) { m.i++; this.start(); }
  }
  get done() { const m = this.cur; return !m || (m.i >= m.items.length - 1 && m.typed >= m.full.length); }
  shift(sec) { if (this.cur) this.cur.t0 += sec; }
  finish(m = this.cur) { if (!m) return; m.i = m.items.length - 1; m.full = m.items[m.i].text; m.typed = m.full.length; if (m === this.cur) this.render(); if (!m.resolved) { m.resolved = true; m.resolve(); } }
  flush() { this.finish(); }
  clear() { this.finish(); this.cur = null; this.textEl.textContent = ''; }
  get text() { return this.textEl.textContent; }
}
