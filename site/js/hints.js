// Hints in three levels (same rule as in the CubeSat simulator):
//   1 — what to do (text of the task + how much is left); 2 — where and how: the pointer hand shows the gesture on the
//   exact target; 3 — the whole action step by step, one line at a time, the hand moves along.
// The hint never does the action for the learner. The level resets as soon as he makes progress.
// steps(e) returns the actions that are still to be done: [{ k, v, el | pad | box, to, g }], g: tap | hold | drag | wait.
import { t, has, num } from './i18n.js';
import { CONFIG } from './config.js';
import { U1_FEATURES } from './partsart.js';

const $ = (s) => document.querySelector('#lab ' + s);
const $$ = (s) => [...document.querySelectorAll('#lab ' + s)];
const label = (el) => (el ? el.textContent.trim() : '');
const press = (el, k = 'g.btn', v = {}) => (el ? [{ k, v: { b: label(el), ...v }, el, g: 'tap' }] : []);
const wait = () => ({ k: 'g.wait', g: 'wait' });
const sw1 = (e) => ({ k: 'g.sw1', box: e.model.part('SW1').bbox, g: 'tap' });
const padStep = (e, key, k = 'g.pad') => { const p = e.model.pad(key); return { k, v: { pad: `${p.ref} · ${p.label}` }, pad: key, g: 'tap' }; };
// a slider: the hand drags from the thumb to the value
const slide = (el, val, k, v) => {
  const at = (x) => { const r = el.getBoundingClientRect(); const f = (x - el.min) / (el.max - el.min); return [r.left + 10 + f * (r.width - 20), r.top + r.height / 2]; };
  return { k, v: { v }, el, from: () => at(+el.value), to: () => at(val), g: 'drag' };
};
const usb = (e) => { const on = $('.ug-sw').classList.contains('on'), plugged = $('.ug-usb').classList.contains('on'); return plugged ? [] : [...(on ? press($('.ug-sw'), 'g.off') : []), ...press($('.ug-usb'))]; };

const LAB = {
  closed: () => press($('.lab-b > .btn')),
  both: (e) => ['on', 'off'].flatMap((k, i) => (e.lab.seen().has(k) ? [] : press($$('.btnrow .btn')[i]))),
  range: (e) => { const i = $('input[type=range]'); const s = []; if (+i.value < 4) s.push(slide(i, 4.4, 'g.right', num(4, 1) + ' ' + t('u.V'))); s.push(slide(i, 3.0, 'g.left', num(3.3, 1) + ' ' + t('u.V'))); if (+i.value >= 4 && +i.value > 3.35) return s.slice(-1); return +i.value <= 3.35 ? s.slice(0, 1) : s; },
  toggle: (e) => [true, false].flatMap((k, i) => (e.lab.seen().has(k) ? [] : press($$('.btnrow .btn')[i]))),
  low: () => press($('.btnrow .btn')),
  scan(e) {
    const S2 = CONFIG.boards[e.boardId]; const btn = (a) => $(`[data-a="${a}"]`); const s = [];
    for (const [a, chip] of [[CONFIG.bmp280.addr, 'BMP280'], [S2.addr, S2.id === 'bh1750' ? 'BH1750' : 'MPU-6050']]) if (!btn(a).classList.contains('ok')) s.push(...press(btn(a), 'g.scanYes', { chip }));
    if (!$('.addr.bad')) s.push(...press(btn(0x3C), 'g.scanNo'));
    return s;
  },
  wave: () => { const n = $$('.wv-l').length - $$('.wv-l.on').length; return n ? press($('.btnrow .btn'), 'g.btnN', { n }) : []; },
  reg: () => press($('.btnrow .btn')),
  climb: () => { const i = $('input[type=range]'); return +i.value >= 300 ? [] : [slide(i, 400, 'g.right', '300 ' + t('u.m'))]; },
  scenes(e) { const seen = e.lab.seen(); const need = ['sun', 'night', 'shade', 'room'].filter((s) => !seen.has(s)); const n = 3 - seen.size; return (seen.has('sun') ? need.slice(0, n) : ['sun', ...need.filter((s) => s !== 'sun').slice(0, Math.max(0, n - 1))]).flatMap((s) => press($(`[data-s="${s}"]`))); },
  moves: (e) => { const D = e.lab.did(); const b = $('.imu-board'); const c = (dx) => () => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2 + dx * r.width, r.top + r.height * 0.4]; }; return [...(D.tilted ? [] : [{ k: 'g.tilt', el: b, from: c(0), to: c(0.35), g: 'drag' }]), ...(D.fell ? [] : press($('[data-m="fall"]')))]; },
  byte(e) { const cs = $('.cs'); const n = e.lab.left?.() ?? 8; return [...(cs.classList.contains('on') ? [] : press(cs, 'g.csLow')), ...(n ? press($('.clk'), 'g.btnN', { n }) : [])]; },
  file: () => [...press($('.wr')), wait()],
  pop: () => [...press($('.rev')), wait()],
  scope(e) {
    const off = (c) => $(`[data-c="${c}"]`).getAttribute('aria-pressed') === 'false';
    if (!e.lab.sawReset?.()) { const s = ['C1', 'C4'].filter((c) => !off(c)).flatMap((c) => press($(`[data-c="${c}"]`), 'g.capOff')); return [...s, { k: 'g.watchReset', v: { w: t('lab.scope.reset') }, el: $('.scopesvg'), g: 'wait' }, ...(s.length ? press($('[data-c="C1"]'), 'g.capOn') : [])]; }
    return ['C1', 'C2', 'C3', 'C4'].filter(off).flatMap((c) => press($(`[data-c="${c}"]`), 'g.capOn'));
  },
  views: (e) => ['back', 'xray'].filter((v) => !e.lab.seen().has(v)).flatMap((v) => press($(`[data-v="${v}"]`))),
  precheck(e) {
    const d = (k) => $(`li[data-k="${k}"]`).classList.contains('done'); const s = []; const mode = $('.mm-mode [aria-pressed="true"]').dataset.m;
    if (!d('usb')) s.push(...press($('li[data-k="usb"] button')));
    if (!d('pol')) { if (mode !== 'v') s.push(...press($('.mm-mode [data-m="v"]'))); s.push(padStep(e, 'J1:1', 'g.probe')); }
    if (!d('short')) { if (mode !== 'cont' || !d('pol')) s.push(...press($('.mm-mode [data-m="cont"]'))); s.push(padStep(e, 'U1:3.3', 'g.probe')); }
    return s;
  },
  usbrule: usb,
  boot: (e) => [...usb(e), wait()],
  landed: () => [...($('.go').disabled ? [] : press($('.go'))), wait()],
};

const TASK = {
  tapZones: (e, L) => L.map((z) => ({ k: 'g.frame', v: { name: t('zone.' + z.id) }, box: e.model.bboxOfParts(z.parts, 0.8), g: 'tap' })),
  pickBoard: () => [{ k: 'g.card', el: $('.pickcard'), g: 'tap' }],
  tapPads: (e, L) => L.map((k) => padStep(e, k)),
  tapFeatures: (e, L) => L.map((f) => ({ k: 'g.frame', v: { name: t('feat.' + f) }, box: U1_FEATURES[f], g: 'tap' })),
  tapParts: (e, L) => L.map((r) => ({ k: 'g.frame', v: { name: r }, box: e.model.part(r).bbox, g: 'tap' })),
  switch: (e) => [sw1(e)],
  probe(e, L) { const s = e.beat.task.switchOn && !e.view.sw ? [sw1(e)] : []; return [...s, ...L.map((net) => padStep(e, (e.model.padsOf(net).find((p) => (net === 'GND' ? p.ref === 'J1' : p.ref === 'U1')) || e.model.padsOf(net)[0]).key, 'g.probe'))]; },
  findPin: (e, L) => L.slice(0, 1).map((k) => padStep(e, k)),
  traceAll: (e, L) => L.map((k) => padStep(e, k)),
  traceQuest: (e) => [padStep(e, 'U1:4')],
  place(e, L) {
    return L.map(({ ref, src, kind, rot }) => {
      const el = $(`.titem[data-ref="${src}"]`); const part = t('part.' + kind); const b = e.model.part(ref).bbox; const out = [];
      if (rot) out.push({ k: 'g.rotate', v: { part, b: t('lab.tray.rotate') }, el: el?.querySelector('.rot') || el, g: 'tap' });
      out.push({ k: 'g.drag', v: { part }, el, toBox: b, g: 'drag' }); return out;
    }).flat();
  },
  solder: (e, L) => (L.keys.length && L.n ? [{ k: 'g.hold', pad: L.keys[0], g: 'hold' }, { k: 'g.handLeft', v: { n: L.n }, pad: L.keys[0], g: 'hold' }] : [wait()]),
  inspect: (e, L) => L.map((b) => ({ k: 'g.' + b.kind, pad: b.keys[0], g: 'tap' })),
  fault: (e) => [{ k: 'g.monitor', el: $('.mon'), g: 'wait' }, { ...padStep(e, 'J1:1', 'g.probe') }, { ...padStep(e, 'U1:3.3', 'g.probe') }, ...press($('.ans'))],
};

export function steps(e) {
  const spec = e.beat?.task; if (!spec || !e.task) return [];
  try { return (spec.type === 'lab' ? LAB[spec.goal]?.(e) : TASK[spec.type]?.(e, e.task.left?.() || [])) || []; } catch (er) { console.error(er); return []; }
}

// where the explanation of a question was given (a mentor line or a lab line the learner has already seen)
const REF = {
  a_mission: 'm.a_flight', a_zones: 'm.a_zones.memory', a_size: 'm.a_hello', a_box: 'm.a_flight',
  b_loop: 'm.b_gnd', b_swnc: 'm.b_switch', b_33: 'm.b_ldo', b_pred: 'm.b_switch', b_5v: 'm.b_cell', b_usb: 'm.b_usb', b_ldo: 'm.b_ldo', b_why37: 'm.b_5vpin',
  c_mcu: 'm.c_mcu', c_gpio: 'm.c_gpio', c_strap: 'm.c_strap', c_5v: 'm.c_33', c_matrix: 'm.c_matrix', c_used: 'm.c_used',
  d_addr: 'm.d_addr', d_sdo: 'm.d_sdo', d_bh: 'm.d_bhaddr', d_mpu: 'm.d_mpuaddr', d_twins: 'm.d_addr', d_pull: 'm.d_pullup',
  e_alt: 'm.e_baro', e_temp: 'm.e_temp', e_flick: 'm.e_flick', e_lux: 'lab.light.sat', e_freefall: 'lab.imu.n.fall', e_rest: 'lab.imu.n.rest',
  f_cs: 'm.f_cs', f_box: 'm.f_box', f_miso: 'm.f_spi', f_speed: 'm.f_spi', g_pol: 'm.g_pol.ok', g_pred: 'm.g_why', g_near: 'm.g_why', g_bulk: 'm.g_where.C2', g_cer: 'm.g_pol',
  h_width: 'm.h_width', h_vias: 'm.h_via', h_nc: 'm.h_nc', h_pour: 'm.h_pour', h_pad1: 'm.g_pol.ok', i_order: 'm.i_rule', i_joint: 'sol.good', i_esp: 'asm.ok.esp32', i_gndpad: 'insp.cold', j_data: 'm.a_flight',
  fault_sda_cold: 'm.d_bus', fault_sensor_rev: 'asm.wrong.bmp280', fault_sdo_open: 'm.d_sdo', fault_cs_bridge: 'm.f_spi', fault_sw_off: 'm.b_switch', fault_dead_cell: 'm.b_cell',
};
export const REFS = REF;
export const recall = (e, id) => { const k = REF[id]; if (has(`q.${id}.hint`)) return t(`q.${id}.hint`); return k && has(e.boardKey(k)) ? t('quiz.recall') + ' ' + t(e.boardKey(k)) : t('quiz.tryAgain'); };

// ------------------------------------------------------------------------------------------------ the pointer hand
const HAND = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle class="h-ring" cx="20" cy="14" r="11"/><g class="h-hand"><path d="M20 14c0-3 5-3 5 0v17l3-1c1-2 5-2 6 1 2-2 5-1 6 1 2-1 5 0 5 3v9c0 8-4 13-12 13-6 0-9-2-12-7l-8-13c-2-3 2-6 5-3l2 3z" fill="#fff" stroke="#0A1245" stroke-width="2.6" stroke-linejoin="round"/></g></svg>';
export class Hints {
  constructor(e) { this.e = e; this.level = 0; this.sig = ''; this.cur = null; this.el = document.getElementById('hand'); this.el.innerHTML = HAND; this.btn = document.getElementById('btnHint'); }
  signature() { const e = this.e; if (e.mode !== 'mission' || !e.beat) return ''; const s = steps(e)[0]; const L = e.task?.left?.(); return e.beat.id + '|' + (s ? s.k + JSON.stringify(s.v || 0) + (s.pad || '') : '') + '|' + (Array.isArray(L) ? L.length : '') + '|' + e.cond.task; }
  // called every ~200 ms and before a press: progress resets the level and hides the hand
  sync() { const s = this.signature(); if (s !== this.sig) { this.sig = s; this.level = 0; this.hide(); this.paint(); } }
  paint() {
    const n = this.level; const on = this.e.mode === 'mission'; this.btn.classList.toggle('hidden', !on);
    const h = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg><span>${t('ui.hint')}</span><i class="dots">${[0, 1, 2].map((i) => `<b class="${i < n ? 'on' : ''}"></b>`).join('')}</i>`;
    if (this._h !== h) { this._h = h; this.btn.innerHTML = h; this.btn.setAttribute('aria-label', t('ui.hint')); }
  }
  show(step) { this.cur = step && (step.el || step.pad || step.box) ? step : null; if (step?.el?.scrollIntoView) step.el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); this.el.className = this.cur ? 'g-' + step.g : 'hidden'; this.t0 = performance.now(); this.place(); }
  hide() { this.cur = null; this.el.className = 'hidden'; }
  world(b) { const w = this.e.view.bboxWorld(b); return this.e.cam.toScreen((w[0] + w[2]) / 2, (w[1] + w[3]) / 2); }
  point(s = this.cur) {
    if (!s) return null; if (s.from) return s.from();
    if (s.el) { const r = s.el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }
    if (s.pad) { const p = this.e.model.pad(s.pad); return this.world([p.x, p.y, p.x, p.y]); }
    return s.box ? this.world(s.box) : null;
  }
  place(now = performance.now()) {
    const s = this.cur; if (!s) return; if (s.el && !s.el.isConnected) { this.hide(); return; }
    let [x, y] = this.point(s); const to = s.to ? s.to() : s.toBox ? this.world(s.toBox) : null;
    if (to) { const k = ((now - this.t0) / 1800) % 1; const f = Math.min(1, Math.max(0, (k - 0.15) / 0.6)); const q = f * f * (3 - 2 * f); x += (to[0] - x) * q; y += (to[1] - y) * q; }
    this.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }
  update(now) { if (!this._t || now - this._t > 200) { this._t = now; this.sync(); this.paint(); } this.place(now); }
  // the button / the H key
  press() {
    const e = this.e; if (e.mode !== 'mission' || e.paused) return; if (e.quiz.open) { e.quiz.hint(); return; }
    e.touch(); e.hintGiven = true; this.sync(); this.level = Math.min(3, this.level + 1); this.paint();
    const next = { k: 'g.next', v: { b: t(e.idx >= e.beats.length - 1 ? 'ui.finish' : 'ui.next') }, el: document.getElementById('btnNext'), g: 'tap' };
    if (e.cond.task) { this.say([next]); return; }
    const S = steps(e); const left = e.task?.left?.(); const n = Array.isArray(left) && left.length > 1 ? ' ' + t('g.left1', { n: left.length }) : '';
    if (this.level === 1 || !S.length) { const k = e.task?.hintKey?.() || 'hint.locked'; e.mentor.say([{ k: null, text: t(k) + n }], { mood: 'pointing' }); e.showTargets(true); if (!S.length) this.hide(); return; }
    if (this.level === 2) { this.say(S.slice(0, 1), false, S[0].k === 'g.btn' ? ' ' + t('g.hand') : ''); e.showTargets(true); return; }
    const list = S.slice(0, 4); if (S.length > 4) list.push({ k: 'g.more', v: { n: S.length - 4 }, ...(S[4].pad ? { pad: S[4].pad } : S[4].box ? { box: S[4].box } : { el: S[4].el }), g: 'tap' });
    this.say([{ k: 'g.start' }, ...list, next], true);
  }
  say(list, hold = false, tail = '') { this.e.mentor.say(list.map((s) => ({ k: null, text: t(s.k, s.v) + tail, on: () => this.show(s) })), { mood: 'pointing', hold }); }
}
