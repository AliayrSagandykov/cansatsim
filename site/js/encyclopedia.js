// «Справочник» — every catalog module as a card: pinout illustration, what it does, how it works (by level),
// power and logic levels, interface and address, typical wiring to each controller (computed by the Builder's own
// auto-wiring rules, so it always agrees with the rule engine), common mistakes and a self-check question.
import { t, L, num, getLevel } from './i18n.js';
import { moduleThumb } from './modart.js';
import { shuffle } from './quiz.js';
import { HELPERS } from './builder/erc.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';

export class Ency {
  constructor(eng) { this.e = eng; this.cat = eng.catalog; this.el = $('#ency'); this.cur = null; this.back = 'menu'; this.filter = 'all'; this.q = ''; this.mcu = null; }
  open(id, back) {
    this.back = back || this.back || 'menu'; this.el.classList.remove('hidden'); this.el.classList.toggle('overlay', ['builder', 'inspect', 'mission'].includes(this.back));
    if (this.back === 'mission') this.e.pause?.();
    if (id && this.cat.byId.has(id)) this.card(id); else this.grid();
  }
  close() { this.el.classList.add('hidden'); this.el.innerHTML = ''; this.cur = null; }
  leave() {
    const b = this.back; this.close();
    if (b === 'builder' || b === 'inspect') return; if (b === 'mission') { this.e.resume?.(); return; }
    this.e.ui.openMenu();
  }
  head(title, sub) {
    return `<div class="en-head"><button class="btn ghost en-back" id="enBack">${BACK}<span>${esc(t('ui.back'))}</span></button><div class="en-title"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div></div>`;
  }
  grid() {
    this.cur = null; const cats = [{ id: 'all', title: null }, ...this.cat.CATEGORIES];
    const q = this.q; const list = this.cat.MODULES.filter((m) => (this.filter === 'all' || m.cat === this.filter) && (!q || (m.name + ' ' + L(m.title) + ' ' + m.id).toLowerCase().includes(q)));
    const groups = this.cat.CATEGORIES.map((c) => ({ c, ms: list.filter((m) => m.cat === c.id) })).filter((g) => g.ms.length);
    this.el.innerHTML = `<div class="en-in">${this.head(t('ency.title'), t('ency.sub', { n: this.cat.MODULES.length }))}
      <div class="en-tools"><input class="b-search" id="enQ" type="search" autocomplete="off" spellcheck="false" placeholder="${esc(t('b.search'))}" value="${esc(this.q)}"><div class="b-cats">${cats.map((c) => `<button data-c="${esc(c.id)}" aria-pressed="${this.filter === c.id}">${esc(c.title ? L(c.title) : t('b.all'))}</button>`).join('')}</div></div>
      <div class="en-scroll">${groups.map((g) => `<h4 class="en-cat">${esc(L(g.c.title))}</h4><div class="en-grid">${g.ms.map((m) => `<button class="en-tile" data-id="${esc(m.id)}"><span class="en-pic">${moduleThumb(m, { labels: false, pad: 2 })}</span><b>${esc(m.name)}</b><small>${esc(L(m.title))}</small></button>`).join('')}</div>`).join('') || `<p class="b-empty">${esc(t('b.nothing'))}</p>`}</div></div>`;
    $('#enBack', this.el).addEventListener('click', () => { this.e.audio.click(); this.leave(); });
    const qi = $('#enQ', this.el); qi.addEventListener('input', () => { this.q = qi.value.trim().toLowerCase(); const pos = qi.selectionStart; this.grid(); const n = $('#enQ', this.el); n.focus(); n.setSelectionRange(pos, pos); });
    this.el.querySelectorAll('.b-cats button').forEach((b) => b.addEventListener('click', () => { this.e.audio.click(); this.filter = b.dataset.c; this.grid(); }));
    this.el.querySelectorAll('.en-tile').forEach((b) => b.addEventListener('click', () => { this.e.audio.click(); this.card(b.dataset.id); }));
  }
  card(id) {
    const m = this.cat.byId.get(id); if (!m) return this.grid(); this.cur = id; const lv = getLevel();
    const lang = document.documentElement.lang || 'ru'; const A = (o) => (o && (o[lang] || o.ru)) || [];
    const how = lv === 'easy' && L(m.simple) ? [L(m.simple)] : A(m.how);
    const deep = A(m.deep).filter(Boolean);
    const pins = m.pins.map((p) => `<tr><td><b>${esc(p.label)}</b></td><td>${esc(t('ptype.' + p.type))}${p.vmax != null && (p.type === 'pwr_in') ? ' · ≤ ' + num(p.vmax, 1) + ' ' + t('u.V') : ''}${p.vout != null ? ' · ' + num(p.vout, 1) + ' ' + t('u.V') : ''}${p.imax ? ' · ' + p.imax + ' ' + t('u.mA') : ''}${p.gpio != null ? ' · GPIO' + p.gpio : ''}</td><td>${esc(p.note ? L(p.note) : p.warn ? L(p.warn) : '')}</td></tr>`).join('');
    const vcc = m.vcc ? `${num(m.vcc.min, 1)}–${num(m.vcc.max, 1)} ${t('u.V')}` : '—';
    const logic = m.mcu?.logic ?? m.logic; const iface = (m.iface || []).filter((x) => x !== 'none' && x !== 'power').map((x) => x.toUpperCase()).join(', ');
    const addr = m.i2c ? `${(m.i2c.addrs || []).map(HELPERS.hexs).join(' / ')}${m.i2c.selPin ? ' · ' + t('ency.addrPin', { pin: m.i2c.selPin, lo: HELPERS.hexs(m.i2c.selLow ?? m.i2c.default), hi: HELPERS.hexs(m.i2c.selHigh ?? m.i2c.default) }) : ''}${m.i2c.pullups != null ? ' · ' + t(m.i2c.pullups ? 'ency.pullYes' : 'ency.pullNo') : ''}` : '';
    const rows = [
      [t('ency.vcc'), vcc], [t('ency.logic'), logic == null ? '—' : typeof logic === 'number' ? num(logic, 1) + ' ' + t('u.V') : t('ency.logicVcc')], [t('ency.tol5'), t(m.tolerant5v ? 'ui.yes' : 'ui.no')],
      [t('ency.current'), `${fmt(m.current.idle)} / ${fmt(m.current.peak)} ${t('u.mA')}`], [t('ency.mass'), m.mass ? `${num(m.mass, m.mass < 10 ? 1 : 0)} ${t('u.g')}` : '—'],
      ...(iface ? [[t('ency.iface'), iface]] : []), ...(addr ? [[t('ency.addr'), addr]] : []), ...(m.spi ? [[t('ency.spi'), `mode ${m.spi.mode ?? 0}, ≤ ${m.spi.maxMHz ?? '?'} MHz`]] : []), ...(m.uart ? [[t('ency.uart'), `${m.uart.baud} baud`]] : []),
      ...(m.mcu ? [[t('ency.core'), `${m.mcu.core}, ${m.mcu.mhz} MHz, ${m.mcu.flash || ''}`], [t('ency.radio'), [m.mcu.wifi && 'Wi-Fi', m.mcu.ble && 'BLE'].filter(Boolean).join(', ') || '—']] : []),
      ...(m.specs || []).map((s) => [L(s.k), L(s.v)]),
    ];
    const mcus = this.cat.MODULES.filter((x) => HELPERS.isMcu(x)); if (!this.mcu || !mcus.some((x) => x.id === this.mcu)) this.mcu = mcus[0]?.id;
    const wiring = HELPERS.isMcu(m) ? '' : this.wiringHtml(m);
    const gotchas = A(m.gotchas).filter(Boolean); const quiz = (m.quiz || [])[0];
    this.el.innerHTML = `<div class="en-in">${this.head(m.name, L(m.title))}<div class="en-scroll en-card">
      <div class="en-top"><div class="en-art">${moduleThumb(m, { labels: true, pad: 3 })}</div>
        <div class="en-lead"><p class="en-variant">${esc(m.variant)}${m.verified === false ? ` <span class="en-unv">${esc(t('ency.unverified'))}</span>` : ''}</p><p class="en-measures">${esc(L(m.measures))}</p><p>${esc(L(m.why))}</p>
          <div class="btnrow left"><button class="btn primary small" id="enAdd">${esc(t('ency.toBuilder'))}</button></div></div></div>
      <section><h4>${esc(t('ency.how'))}</h4>${how.map((p) => `<p>${esc(p)}</p>`).join('')}${deep.length ? `<details class="en-deep"${lv === 'hard' ? ' open' : ''}><summary>${esc(t('ency.deep'))}</summary>${deep.map((p) => `<p>${esc(p)}</p>`).join('')}</details>` : ''}</section>
      <section><h4>${esc(t('ency.params'))}</h4><table class="en-tab">${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table></section>
      <section><h4>${esc(t('ency.pins'))}</h4><p class="b-note">${esc(t('ency.pinsNote'))}</p><table class="en-tab en-pins">${pins}</table></section>
      ${wiring}
      ${gotchas.length ? `<section><h4>${esc(t('ency.gotchas'))}</h4><ul class="en-ul">${gotchas.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></section>` : ''}
      ${quiz ? `<section class="en-quiz"><h4>${esc(t('ency.quiz'))}</h4><p><b>${esc(L(quiz.q))}</b></p><div class="en-opts"></div><p class="en-why hidden"></p></section>` : ''}
    </div></div>`;
    $('#enBack', this.el).addEventListener('click', () => { this.e.audio.click(); if (this.back === 'builder' || this.back === 'inspect' || this.back === 'mission') this.leave(); else this.grid(); });
    $('#enAdd', this.el).addEventListener('click', () => { this.e.audio.click(); const b = this.back; this.close(); if (b !== 'builder') this.e.ui.openBuilder(); const B = this.e.builder; const uid = B.addModule(id); B.select({ kind: 'mod', uid }); B.focusOn(B.bboxMods([uid]), true); });
    this.el.querySelectorAll('[data-mcu]').forEach((b) => b.addEventListener('click', () => { this.e.audio.click(); this.mcu = b.dataset.mcu; const sc = $('.en-scroll', this.el).scrollTop; this.card(id); $('.en-scroll', this.el).scrollTop = sc; }));
    if (quiz) this.quiz(quiz);
  }
  wiringHtml(m) {
    const mcus = this.cat.MODULES.filter((x) => HELPERS.isMcu(x)); if (!mcus.length) return '';
    let rows = [];
    try { rows = this.e.builder.typical(this.mcu, m.id); } catch (e) { console.error(e); }
    return `<section><h4>${esc(t('ency.wiring'))}</h4><div class="seg small en-mcus">${mcus.map((x) => `<button data-mcu="${esc(x.id)}" aria-pressed="${x.id === this.mcu}">${esc(x.name)}</button>`).join('')}</div>
      ${rows.length ? `<table class="en-tab">${rows.map((r) => `<tr><th>${esc(r.pin)}</th><td>${esc(r.to)}</td></tr>`).join('')}</table>` : `<p class="b-note">${esc(t('ency.noWiring'))}</p>`}
      <p class="b-note">${esc(t('ency.wiringNote'))}</p></section>`;
  }
  quiz(q) {
    const box = $('.en-opts', this.el); const why = $('.en-why', this.el); let tries = 0;
    const opts = shuffle(q.a.map((a, i) => ({ a, i })));
    box.innerHTML = opts.map((o) => `<button class="q-opt" data-i="${o.i}">${esc(L(o.a))}</button>`).join('');
    box.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      const ok = +b.dataset.i === (q.correct ?? 0); tries++;
      b.classList.add(ok ? 'right' : 'wrong'); this.e.audio[ok ? 'good' : 'bad']?.();
      if (ok || tries >= 2) { box.querySelectorAll('button').forEach((x) => { x.disabled = true; if (+x.dataset.i === (q.correct ?? 0)) x.classList.add('right'); }); why.textContent = (ok ? t('quiz.right') : t('quiz.showRight')) + ' ' + L(q.why); why.classList.remove('hidden'); }
      else { why.textContent = t('quiz.tryAgain'); why.classList.remove('hidden'); }
    }));
  }
}
function fmt(v) { return v == null ? '?' : num(v, v === 0 ? 0 : v < 0.01 ? 3 : v < 1 ? 2 : v < 20 ? 1 : 0); }
