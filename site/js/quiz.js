// Pop-up questions (modal card in the free area, the mentor stays visible below it).
// Keys: q.<id> (question), q.<id>.a0 (right), q.<id>.a1..a3 (wrong), q.<id>.hint (after the 1st miss),
// q.<id>.why (after a right answer or the 2nd miss). Easy/hard variants via key@easy / key@hard.
// Everything about a question lives in ONE card: question, answers, verdict with the explanation and the yellow button.
// Wrong → a reminder where it was explained, try again; 2nd wrong → the right answer, why, and «Понятно».
// Three wrong clicks within 10 s → "Давай не наугад" pause. Hints have three levels (hint()).
import { t, has } from './i18n.js';
import { CONFIG } from './config.js';
import { recall } from './hints.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function shuffle(a, rnd = Math.random) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function answerCount(id) { let n = 0; while (has(`q.${id}.a${n}`)) n++; return n; }

export class Quiz {
  constructor(eng) { this.e = eng; this.el = document.getElementById('quiz'); this.wrongTimes = []; this.cur = null; }
  get open() { return !!this.cur; }
  ask(id, opts = {}) {
    const e = this.e; const lv = CONFIG.level[e.level];
    const avail = answerCount(id); const n = Math.max(2, Math.min(lv.opts, avail));
    const wrong = shuffle(Array.from({ length: avail - 1 }, (_, i) => i + 1)).slice(0, n - 1);
    const order = shuffle([0, ...wrong]);
    return new Promise((resolve) => {
      this.cur = { id, order, tries: 0, hints: 0, resolve, predict: !!opts.predict, revealed: false, done: false };
      const eyebrow = opts.predict ? t('quiz.predict') : opts.check ? t('quiz.check') : opts.fault ? t('quiz.fault') : t('quiz.q');
      this.el.innerHTML = `<div class="q-card panel" tabindex="-1" role="dialog" aria-modal="true"><div class="q-top"><div class="eyebrow">${esc(eyebrow)}</div>${opts.predict ? '' : `<button class="q-hint" type="button">${esc(t('ui.hint'))}<i class="dots"><b></b><b></b><b></b></i></button>`}</div><div class="eyebrow-rule"></div>
        <p class="q-text">${esc(t('q.' + id, opts.vars))}</p><div class="q-opts">${order.map((i) => `<button class="q-opt" data-i="${i}"><span class="q-mk"></span><span>${esc(t(`q.${id}.a${i}`, opts.vars))}</span></button>`).join('')}</div><div class="q-fb hidden" role="status"><p></p><button class="btn primary q-ok" type="button">${esc(t('ui.ok'))}</button></div></div>`;
      this.el.classList.remove('hidden'); document.body.classList.add('quiz-open'); this.el.classList.toggle('many', order.length > 3);
      this.el.querySelectorAll('.q-opt').forEach((b) => b.addEventListener('click', () => this.pick(+b.dataset.i, b)));
      this.el.querySelector('.q-hint')?.addEventListener('click', () => { e.audio.click(); this.hint(); });
      this.el.querySelector('.q-ok').addEventListener('click', () => { e.audio.click(); this.close({ ok: false, tries: this.cur?.tries }); });
      e.audio.pop(); e.layout();
      setTimeout(() => this.el.querySelector('.q-card')?.focus({ preventScroll: true }), 50);
    });
  }
  pick(i, btn) {
    const c = this.cur; const e = this.e; if (!c || c.done || this.el.classList.contains('slow')) return;
    e.audio.click();
    if (c.predict) { // any answer is a commitment; the truth comes from the lab
      c.done = true; c.pick = i; btn.classList.add('picked');
      e.mentor.say(i === 0 ? 'quiz.predictGood' : 'quiz.predictSee', { mood: 'thinking' });
      setTimeout(() => this.close({ ok: i === 0, pick: i }), 650); return;
    }
    if (i === 0) {
      c.done = true; btn.classList.add('good'); e.audio.good();
      e.mentor.say(`q.${c.id}.why`, { mood: 'happy' });
      if (c.tries > 0) e.recheck('q.' + c.id);
      setTimeout(() => this.close({ ok: true, tries: c.tries }), 700); return;
    }
    // wrong
    c.tries++; btn.classList.add('bad'); btn.disabled = true; e.audio.bad(); e.mentor.setMood('warning');
    if (c.tries >= 2 || this.open_().length <= 1) { e.recheck('q.' + c.id); this.reveal(t('quiz.showRight')); return; }
    const now = performance.now() / 1000; this.wrongTimes = this.wrongTimes.filter((x) => now - x < CONFIG.antiSpam.windowSec); this.wrongTimes.push(now);
    if (this.wrongTimes.length >= CONFIG.antiSpam.clicks) { this.wrongTimes = []; this.slow(); return; }
    this.say(t('quiz.tryAgain') + '\n' + recall(e, c.id), 'bad');
  }
  open_() { return [...this.el.querySelectorAll('.q-opt:not(:disabled)')]; }
  // the verdict line inside the card; ok = with the yellow button
  say(text, cls = '', ok = false) {
    const f = this.el.querySelector('.q-fb'); f.className = 'q-fb ' + cls + (ok ? ' ok' : ''); f.querySelector('p').textContent = text;
    this.e.layout(); f.scrollIntoView({ block: 'nearest' }); if (ok) f.querySelector('.q-ok').focus({ preventScroll: true });
  }
  reveal(lead) {
    const c = this.cur; c.done = true; c.revealed = true; this.el.querySelectorAll('.q-opt').forEach((b) => { b.disabled = true; });
    this.el.querySelector('.q-opt[data-i="0"]')?.classList.add('reveal'); this.el.querySelector('.q-hint')?.classList.add('hidden');
    this.say(lead + '\n' + t(`q.${c.id}.why`), 'why', true);
  }
  // 1 — where this was explained; 2 — one wrong answer goes away (or the explanation when only two are left); 3 — the
  // explanation and the right answer marked: the learner still picks it himself
  hint() {
    const c = this.cur; const e = this.e; if (!c || c.done || c.predict) return; c.hints = Math.min(3, c.hints + 1); this.wrongTimes = [];
    this.el.querySelectorAll('.q-hint .dots b').forEach((x, i) => x.classList.toggle('on', i < c.hints)); e.mentor.setMood('pointing');
    if (c.hints === 1) { this.say(recall(e, c.id), 'tip'); return; }
    if (c.hints === 2) {
      const w = this.open_().filter((b) => b.dataset.i !== '0');
      if (w.length > 1) { w[0].disabled = true; w[0].classList.add('gone'); this.say(t('quiz.hint2'), 'tip'); } else this.say(t(`q.${c.id}.why`), 'tip');
      return;
    }
    e.recheck('q.' + c.id); this.el.querySelector('.q-opt[data-i="0"]').classList.add('reveal'); this.say(t(`q.${c.id}.why`) + '\n' + t('quiz.hint3'), 'why');
  }
  slow() {
    this.el.classList.add('slow'); this.say(t('quiz.slow'), 'bad');
    clearTimeout(this._st); this._st = setTimeout(() => { this.el.classList.remove('slow'); if (this.cur && !this.cur.done) this.say(recall(this.e, this.cur.id), 'tip'); }, CONFIG.antiSpam.pauseSec * 1000);
  }
  close(res) {
    const c = this.cur; if (!c) return; this.cur = null; clearTimeout(this._st);
    this.el.classList.add('hidden'); this.el.classList.remove('slow'); this.el.innerHTML = ''; document.body.classList.remove('quiz-open');
    c.resolve(res); this.e.layout();
  }
  // test helper: answer as a correct learner would
  complete() { const c = this.cur; if (!c) return; c.done = true; if (!c.predict) this.e.mentor.say(`q.${c.id}.why`, { mood: 'happy' }); this.close({ ok: true, tries: 0, pick: 0 }); }
}
