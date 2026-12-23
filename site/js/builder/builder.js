// «Конструктор» — the learner designs a flight computer from the catalog and wires it pin to pin.
// Bench (pan/zoom SVG in mm) · parts drawer · wires (tap-tap or drag) · rule engine (erc.js) explained by the mentor ·
// pin table · sketch skeleton (code.js) · budgets · «Включить» power-on story · presets · challenges · 6 slots.
import { CONFIG, netColor } from '../config.js';
import { t, L, num, getLevel, has } from '../i18n.js';
import { freeRect, rectOf } from '../camera.js';
import { moduleSvg, moduleThumb, pinPos, rotPt, rotN } from '../modart.js';
import { analyse, compatible, pinRef, HELPERS } from './erc.js';
import { sketch, mcuPinOf } from './code.js';

const { isMcu, isBattery, isSwitch, isRadio, hexs, switchOff, switchToggle, switchInfo } = HELPERS;
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const IC = {
  parts: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><path d="M16.5 13v7M13 16.5h7"/>',
  preset: '<path d="M5 4h14v16l-7-4-7 4z"/>', task: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8"/>',
  slot: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M8 5v5h8V5"/>', check: '<path d="M4 12l5 5L20 6"/>', power: '<path d="M12 3v9"/><path d="M6.5 7a8 8 0 1 0 11 0"/>',
  rot: '<path d="M19 12a7 7 0 1 1-2-5"/><path d="M19 4v4h-4"/>', book: '<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h10"/>',
  magic: '<path d="M4 20L16 8"/><path d="M15 3v3M19 5l-2 2M21 9h-3M13 5l1 1"/>', opts: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  del: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', hint: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>', fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  sw: '<rect x="3" y="8" width="18" height="8" rx="4"/><circle cx="8" cy="12" r="2.5"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
const HINTS = { easy: Infinity, medium: 5, hard: 2 };
const AVOID = ['strap', 'boot', 'led', 'usb_serial', 'in_only', 'flash'];

export class Builder {
  constructor(eng) {
    this.e = eng; this.cat = eng.catalog; this.el = $('#builder'); this.built = false;
    this.cam = { s: 6, tx: 0, ty: 0 }; this.sel = null; this.pending = null; this.tab = 'erc'; this.filter = 'all'; this.q = '';
    this.ptr = new Map(); this.drawerOpen = false; this.panelOpen = false; this.run = null; this.lastErr = new Set();
    this.api = this.makeApi();
  }
  get st() { const s = this.e.state; if (!s.builder || !Array.isArray(s.builder.slots)) s.builder = { slot: 0, slots: Array(CONFIG.builder.slots).fill(null), intro: false }; return s.builder; }
  get d() { if (this._dOverride) return this._dOverride; const b = this.st; if (!b.slots[b.slot]) b.slots[b.slot] = this.blank(b.slot); return b.slots[b.slot]; }
  blank(i) { return { name: t('b.slotName', { n: i + 1 }), modules: [], wires: [], challenge: null, hints: 0 }; }
  mod(uid) { return this.d.modules.find((m) => m.uid === uid); }
  cm(uid) { const d = this.mod(uid); return d && this.cat.byId.get(d.id); }

  // ------------------------------------------------------------------ DOM
  build() {
    if (this.built) return; this.built = true;
    this.el.innerHTML = `<svg class="b-svg" aria-label="bench"><defs><pattern id="bgrid" width="2.54" height="2.54" patternUnits="userSpaceOnUse"><circle cx="1.27" cy="1.27" r="0.16" fill="rgba(185,198,255,.35)"/></pattern></defs>
      <g class="b-cam"><rect class="b-grid" x="-2000" y="-2000" width="4000" height="4000" fill="url(#bgrid)"/><g class="b-wires"></g><g class="b-mods"></g><g class="b-over"></g></g></svg>
      <div class="b-bar">
        <button class="b-tb" id="bParts">${icon('parts')}<span data-i="b.parts"></span></button>
        <button class="b-tb" id="bPresets">${icon('preset')}<span data-i="b.presets"></span></button>
        <button class="b-tb" id="bTasks">${icon('task')}<span data-i="b.tasks"></span></button>
        <button class="b-tb" id="bSlots">${icon('slot')}<span class="b-slotname"></span></button>
        <span class="b-sp"></span>
        <button class="b-tb" id="bFit" data-ia="b.fit">${icon('fit')}</button>
        <button class="b-tb" id="bCheck">${icon('check')}<span data-i="b.check"></span><b class="b-badge"></b></button>
        <button class="b-tb primary" id="bRun">${icon('power')}<span data-i="b.run"></span></button>
      </div>
      <aside class="b-drawer"><div class="b-dhead"><input class="b-search" type="search" autocomplete="off" spellcheck="false"><button class="b-x" data-ia="ui.close">${icon('x')}</button></div><div class="b-cats"></div><div class="b-list"></div></aside>
      <aside class="b-panel"><div class="b-tabs"><button data-tab="erc"></button><button data-tab="pins"></button><button data-tab="code"></button><button data-tab="budget"></button><button class="b-x" data-ia="ui.close">${icon('x')}</button></div><div class="b-pbody"></div></aside>
      <div class="b-tool hidden"></div>
      <div class="b-run hidden" role="dialog"><div class="b-runhead"><b data-i="b.monitor"></b><span class="b-runstate"></span><button class="b-x" data-ia="ui.close">${icon('x')}</button></div><pre class="b-mon"></pre></div>`;
    this.svg = $('.b-svg', this.el); this.camG = $('.b-cam', this.el); this.gW = $('.b-wires', this.el); this.gM = $('.b-mods', this.el); this.gO = $('.b-over', this.el);
    const click = (sel, fn) => $(sel, this.el).addEventListener('click', (ev) => { this.e.audio.click(); fn(ev); });
    click('#bParts', () => this.toggleDrawer()); click('#bPresets', () => this.presetsModal()); click('#bTasks', () => this.tasksModal());
    click('#bSlots', () => this.slotsModal()); click('#bCheck', () => this.togglePanel(true, 'erc')); click('#bRun', () => this.powerOn()); click('#bFit', () => this.fit());
    click('.b-drawer .b-x', () => this.toggleDrawer(false)); click('.b-panel .b-x', () => this.togglePanel(false)); click('.b-run .b-x', () => this.stopRun());
    $('.b-search', this.el).addEventListener('input', (ev) => { this.q = ev.target.value.trim().toLowerCase(); this.renderList(); });
    this.el.querySelectorAll('.b-tabs [data-tab]').forEach((b) => b.addEventListener('click', () => { this.e.audio.click(); this.tab = b.dataset.tab; this.renderPanel(); }));
    this.bindBench();
    addEventListener('resize', () => { if (this.isOpen) { this.applyLayout(); this.setCam(); } });
  }
  get isOpen() { return this.built && !this.el.classList.contains('hidden'); }
  open() {
    this.build(); this.el.classList.remove('hidden'); this.analyse(); this.applyLayout(); this.applyLang();
    this.render(); this.fit(true);
    if (!this.st.intro) { this.st.intro = true; this.e.save(); this.say(['b.intro1', 'b.intro2', getLevel() === 'easy' ? 'b.intro3@easy' : 'b.intro3'], 'happy'); }
  }
  close() { if (!this.built) return; this.stopRun(); this.el.classList.add('hidden'); this.hideMentor(true); document.body.classList.remove('b-talk'); document.body.style.setProperty('--bdl', '8px'); document.body.style.setProperty('--bdr', '8px'); }
  applyLang() {
    if (!this.built) return;
    this.el.querySelectorAll('[data-i]').forEach((x) => { x.textContent = t(x.dataset.i); });
    this.el.querySelectorAll('[data-ia]').forEach((x) => { x.setAttribute('aria-label', t(x.dataset.ia)); x.title = t(x.dataset.ia); });
    this.el.querySelectorAll('.b-tabs [data-tab]').forEach((b) => { b.textContent = t('b.tab.' + b.dataset.tab); });
    $('.b-search', this.el).placeholder = t('b.search');
    this.renderCats(); this.renderList(); this.renderPanel(); this.renderTool(); this.updateBar();
  }
  applyLayout() {
    const narrow = innerWidth < 1100 || innerHeight < 560; this.narrow = narrow;
    this.el.classList.toggle('narrow', narrow);
    if (!narrow) { this.drawerOpen = true; this.panelOpen = true; }
    this.applyLayoutClasses();
  }
  toggleDrawer(on = !this.drawerOpen) { this.drawerOpen = on; if (on && this.narrow) this.panelOpen = false; this.applyLayoutClasses(); }
  togglePanel(on = !this.panelOpen, tab) { if (tab) this.tab = tab; this.panelOpen = on; if (on && this.narrow) this.drawerOpen = false; this.applyLayoutClasses(); this.renderPanel(); }
  applyLayoutClasses() {
    this.el.classList.toggle('drawer-open', this.drawerOpen); this.el.classList.toggle('panel-open', this.panelOpen);
    // the mentor, toolbar and monitor sit in the bench between the drawer and the panel
    const dr = this.drawerOpen && !this.narrow ? $('.b-drawer', this.el).getBoundingClientRect() : null; const pr = this.panelOpen && !this.narrow ? $('.b-panel', this.el).getBoundingClientRect() : null;
    const st = document.body.style; st.setProperty('--bdl', (dr ? Math.round(dr.right + 8) : 8) + 'px'); st.setProperty('--bdr', (pr ? Math.round(innerWidth - pr.left + 8) : 8) + 'px');
  }
  updateBar() {
    const n = this.A ? this.A.findings.filter((f) => f.sev === 'error').length : 0; const w = this.A ? this.A.findings.filter((f) => f.sev === 'warn').length : 0;
    const b = $('#bCheck .b-badge', this.el); b.textContent = n ? String(n) : w ? String(w) : ''; b.className = 'b-badge ' + (n ? 'err' : w ? 'warn' : 'ok');
    $('.b-slotname', this.el).textContent = this.d.name;
  }

  // ------------------------------------------------------------------ drawer
  renderCats() {
    const cats = [{ id: 'all', title: null }, ...this.cat.CATEGORIES];
    $('.b-cats', this.el).innerHTML = cats.map((c) => `<button data-c="${esc(c.id)}" aria-pressed="${this.filter === c.id}">${esc(c.title ? L(c.title) : t('b.all'))}</button>`).join('');
    this.el.querySelectorAll('.b-cats button').forEach((b) => b.addEventListener('click', () => { this.e.audio.click(); this.filter = b.dataset.c; this.renderCats(); this.renderList(); }));
  }
  renderList() {
    const q = this.q; const list = this.cat.MODULES.filter((m) => (this.filter === 'all' || m.cat === this.filter) && (!q || (m.name + ' ' + m.id + ' ' + L(m.title) + ' ' + m.variant).toLowerCase().includes(q)));
    const box = $('.b-list', this.el);
    box.innerHTML = list.length ? list.map((m) => `<button class="b-item" data-id="${esc(m.id)}"><span class="b-thumb">${moduleThumb(m, { labels: false, pad: 1 })}</span><span class="b-it"><b>${esc(m.name)}</b><small>${esc(L(m.title))}</small></span>${m.verified === false ? '<i class="b-unv" title="unverified"></i>' : ''}</button>`).join('') : `<p class="b-empty">${esc(t('b.nothing'))}</p>`;
    box.querySelectorAll('.b-item').forEach((b) => b.addEventListener('click', () => { this.e.audio.click(); const uid = this.addModule(b.dataset.id); if (this.narrow) this.toggleDrawer(false); this.select({ kind: 'mod', uid }); this.focusOn(this.bboxMods([uid]), true); }));
  }

  // ------------------------------------------------------------------ design ops
  addModule(id, at) {
    const m = this.cat.byId.get(id); if (!m) return null; const d = this.d;
    const base = (m.cat === 'mcu' ? 'mcu' : m.id.replace(/[^a-z0-9]/g, '').slice(0, 6)) || 'm'; let uid = base, k = 2; while (d.modules.some((x) => x.uid === uid)) uid = base + k++;
    let x, y;
    if (at) ({ x, y } = at);
    else {
      const b = this.bboxMods(); const fr = this.freeWorld();
      if (!d.modules.length) { x = fr.x + fr.w / 2 - m.look.w / 2; y = fr.y + fr.h / 2 - m.look.h / 2; }
      else { x = b.x + b.w + 8; y = b.y; if (x + m.look.w > fr.x + fr.w && b.y + b.h + 8 + m.look.h < fr.y + fr.h + 40) { x = b.x; y = b.y + b.h + 8; } }
    }
    const opts = {}; for (const o of m.options || []) opts[o.id] = o.default;
    if (at?.uid && !d.modules.some((q) => q.uid === at.uid)) uid = at.uid;
    d.modules.push({ uid, id, x: snap(x), y: snap(y), rot: at?.rot || 0, options: { ...opts, ...(at?.options || {}) } });
    this.changed(); return uid;
  }
  removeModule(uid) { const d = this.d; d.modules = d.modules.filter((m) => m.uid !== uid); d.wires = d.wires.filter((w) => !w.some((s) => pinRef(s)[0] === uid)); this.sel = null; this.pending = null; this.changed(); }
  connect(a, b, quiet) {
    if (!a || !b || a === b) return false; const d = this.d;
    if (d.wires.some(([p, q]) => (p === a && q === b) || (p === b && q === a))) return false;
    if (this.A && this.A.netOf(a) === this.A.netOf(b) && !quiet) { this.say('b.sameNet', 'thinking'); return false; }
    d.wires.push([a, b]); this.changed(); if (!quiet) { this.e.audio.snap(); this.reactTo([a, b]); }
    return true;
  }
  disconnect(i) { this.d.wires.splice(i, 1); this.sel = null; this.changed(); }
  changed() { this.analyse(); this.render(); this.e.save(); }
  analyse() {
    this.A = analyse(this.d, this.cat);
    if (this.built) { this.updateBar(); this.renderPanel(); }
    return this.A;
  }
  // mentor reacts to a new error caused by the wire just made
  reactTo(pins) {
    const f = this.A.findings.find((x) => x.sev === 'error' && x.pins.some((p) => pins.includes(p) || pins.some((q) => this.A.netOf(q) === this.A.netOf(p))));
    if (f) { this.say({ text: this.ft(f, 'x') }, 'warning'); this.flash(f); }
  }
  ft(f, part) {
    const vars = {}; for (const [k, v] of Object.entries(f.vars || {})) vars[k] = v == null ? '' : v === '@power' ? t('erc.need.power') : typeof v === 'object' ? L(v) : v;
    return t(`erc.${f.id}.${part}`, vars);
  }

  // ------------------------------------------------------------------ geometry
  pinWorld(s) {
    const [uid, pid] = pinRef(s); const d = this.mod(uid); const m = d && this.cat.byId.get(d.id); if (!m) return null;
    const p = m.pins.find((q) => q.id === pid); if (!p) return null; const q = pinPos(m, p); const r = rotPt(m, q.x, q.y, d.rot); const n = rotN(q.nx, q.ny, d.rot);
    return { x: d.x + r.x, y: d.y + r.y, nx: n.nx, ny: n.ny };
  }
  modBox(d) { const m = this.cat.byId.get(d.id); const sw = d.rot % 180 ? m.look.h : m.look.w, sh = d.rot % 180 ? m.look.w : m.look.h; return { x: d.x + (m.look.w - sw) / 2, y: d.y + (m.look.h - sh) / 2, w: sw, h: sh }; }
  bboxMods(uids) {
    const ms = this.d.modules.filter((m) => !uids || uids.includes(m.uid)); if (!ms.length) return { x: -40, y: -30, w: 80, h: 60 };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const d of ms) { const b = this.modBox(d); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y - 4); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  bboxPins(pins) {
    const ps = pins.map((s) => this.pinWorld(s)).filter(Boolean); if (!ps.length) return null;
    const xs = ps.map((p) => p.x), ys = ps.map((p) => p.y); return { x: Math.min(...xs) - 4, y: Math.min(...ys) - 4, w: Math.max(...xs) - Math.min(...xs) + 8, h: Math.max(...ys) - Math.min(...ys) + 8 };
  }

  // ------------------------------------------------------------------ camera
  obstacles() {
    const sel = ['#topbar', '.b-bar', '.b-tool', '.b-run', '#mentor', '#dialog']; if (this.drawerOpen) sel.push('.b-drawer'); if (this.panelOpen) sel.push('.b-panel');
    return sel.map((s) => rectOf(s.startsWith('#') ? $(s) : $(s, this.el))).filter(Boolean);
  }
  free() { const r = freeRect(this.obstacles(), innerWidth, innerHeight, null, 8); return r && r.w > 80 && r.h > 80 ? r : { x: 0, y: 60, w: innerWidth, h: innerHeight - 60 }; }
  freeWorld() { const r = this.free(); const c = this.cam; return { x: (r.x - c.tx) / c.s, y: (r.y - c.ty) / c.s, w: r.w / c.s, h: r.h / c.s }; }
  setCam() { const c = this.cam; this.camG.setAttribute('transform', `matrix(${c.s} 0 0 ${c.s} ${c.tx} ${c.ty})`); this.el.classList.toggle('far', c.s < 5); this.placeTool(); }
  focusOn(b, keepZoom, maxS = 14) {
    if (!b) return; const r = this.free(); const c = this.cam;
    let s = keepZoom ? c.s : Math.min(maxS, Math.min(r.w / (b.w + 10), r.h / (b.h + 10)));
    if (keepZoom && (b.w * s > r.w || b.h * s > r.h)) s = Math.min(r.w / (b.w + 10), r.h / (b.h + 10));
    s = Math.max(1.2, s); this.animCam({ s, tx: r.x + r.w / 2 - (b.x + b.w / 2) * s, ty: r.y + r.h / 2 - (b.y + b.h / 2) * s });
  }
  fit(instant) { const b = this.bboxMods(); this.focusOn(b, false, this.d.modules.length ? 12 : 8); if (instant) this.camFinish(); }
  animCam(to) {
    const from = { ...this.cam }; const t0 = performance.now(); const dur = this.e.reduced ? 0 : 380; this._anim = { from, to, t0, dur };
    const step = (now) => { if (this._anim?.to !== to) return; const k = dur ? Math.min(1, (now - t0) / dur) : 1; const e = 1 - Math.pow(1 - k, 3);
      this.cam = { s: from.s + (to.s - from.s) * e, tx: from.tx + (to.tx - from.tx) * e, ty: from.ty + (to.ty - from.ty) * e }; this.setCam(); if (k < 1) requestAnimationFrame(step); else this._anim = null; };
    requestAnimationFrame(step); if (!dur) { this.cam = { ...to }; this.setCam(); }
  }
  camFinish() { if (this._anim) { this.cam = { ...this._anim.to }; this._anim = null; this.setCam(); } }
  zoomAt(px, py, f) { this._anim = null; const c = this.cam; const s = Math.max(1.2, Math.min(40, c.s * f)); const k = s / c.s; this.cam = { s, tx: px - (px - c.tx) * k, ty: py - (py - c.ty) * k }; this.setCam(); }
  toWorld(px, py) { const c = this.cam; return { x: (px - c.tx) / c.s, y: (py - c.ty) / c.s }; }
  toScreen(x, y) { const c = this.cam; return { x: x * c.s + c.tx, y: y * c.s + c.ty }; }

  // ------------------------------------------------------------------ render
  render() {
    if (!this.built) return; const d = this.d; const A = this.A; const fx = new Map();
    for (const f of A.findings) for (const u of f.mods) if (!fx.has(u) || f.sev === 'error') fx.set(u, f.sev);
    this.gM.innerHTML = d.modules.map((md) => {
      const m = this.cat.byId.get(md.id); if (!m) return '';
      const st = A.status.get(md.uid); const cls = [fx.has(md.uid) ? 'f-' + fx.get(md.uid) : '', this.sel?.kind === 'mod' && this.sel.uid === md.uid ? 'sel' : '', st?.burnt ? 'burnt' : '', this.run ? 'run-' + (this.runState?.[md.uid] || 'off') : ''].join(' ');
      const sw = isSwitch(m) ? `<text class="b-swlbl" x="${m.look.w / 2}" y="${m.look.h + 3.2}" font-size="1.8">${esc(t(switchOff(m, md.options) ? 'b.swOff' : 'b.swOn'))}</text>` : '';
      return `<g class="b-mod ${cls}" data-uid="${esc(md.uid)}" transform="translate(${md.x} ${md.y}) rotate(${md.rot} ${m.look.w / 2} ${m.look.h / 2})">${moduleSvg(m)}${sw}<rect class="b-selbox" x="-1" y="-1" width="${m.look.w + 2}" height="${m.look.h + 2}" rx="1.6"/></g>`;
    }).join('');
    // wires
    this.gW.innerHTML = d.wires.map(([a, b], i) => {
      const p = this.pinWorld(a), q = this.pinWorld(b); if (!p || !q) return '';
      const kind = this.wireKind(a, b); const col = netColor(kind); const path = wirePath(p, q);
      const sel = this.sel?.kind === 'wire' && this.sel.i === i ? ' sel' : '';
      return `<g class="b-wire${sel}" data-w="${i}"><path class="bw-hit" d="${path}"/><path class="bw-out" d="${path}"/><path class="bw-in" d="${path}" stroke="${col}"/><circle class="bw-end" cx="${p.x}" cy="${p.y}" r="0.55" fill="${col}"/><circle class="bw-end" cx="${q.x}" cy="${q.y}" r="0.55" fill="${col}"/></g>`;
    }).join('');
    this.renderOver();
  }
  renderOver() {
    let h = ''; const A = this.A;
    const mark = (s, cls) => { const p = this.pinWorld(s); if (p) h += `<circle class="b-mk ${cls}" cx="${p.x}" cy="${p.y}" r="1.5"/>`; };
    if (this.focusF) for (const s of this.focusF.pins) mark(s, 'f-' + this.focusF.sev);
    if (this.pending) {
      mark(this.pending, 'pend');
      if (this.showLegal) for (const md of this.d.modules) { const m = this.cat.byId.get(md.id); for (const p of m.pins) { const s = md.uid + '.' + p.id; if (s !== this.pending && this.legal(this.pending, s)) mark(s, 'legal'); } }
    }
    if (this.rubber) { const p = this.pinWorld(this.rubber.from); if (p) h += `<path class="b-rubber" d="M${p.x} ${p.y} L${this.rubber.x} ${this.rubber.y}"/>`; }
    if (this.ripples) for (const r of this.ripples) h += `<circle class="b-ripple" cx="${r.x}" cy="${r.y}" r="${r.r}" opacity="${Math.max(0, 1 - r.r / 40)}"/>`;
    if (this.smokes) for (const s of this.smokes) h += `<g class="b-smoke" transform="translate(${s.x} ${s.y})"><circle r="${2 + s.k * 3}" cy="${-s.k * 8}" opacity="${0.7 * (1 - s.k)}"/><circle r="${1.5 + s.k * 2}" cx="2" cy="${-2 - s.k * 10}" opacity="${0.5 * (1 - s.k)}"/></g>`;
    this.gO.innerHTML = h; void A;
  }
  wireKind(a, b) {
    const A = this.A; const r = A.netOf(a); const pins = A.pinsOn(r).map((x) => x.p.type);
    if (A.GND.has(r) || pins.includes('gnd')) return 'GND';
    if (A.V.has(r)) { const v = A.V.get(r); return v >= 4.5 ? '5V' : v > 3.45 ? 'BAT+' : '3V3'; }
    if (pins.some((x) => x === 'pwr_in' || x === 'pwr_out')) return 'BAT+';
    const map = { i2c_sda: 'SDA', i2c_scl: 'SCL', spi_sck: 'SCK', spi_mosi: 'MOSI', spi_miso: 'MISO', spi_cs: 'CS', uart_tx: 'UART', uart_rx: 'UART' };
    for (const x of pins) if (map[x]) return map[x];
    return 'OTHER';
  }
  legal(a, b) {
    const [ua, pa] = pinRef(a), [ub, pb] = pinRef(b); if (ua === ub) return false;
    const A = this.A.inst.get(ua), B = this.A.inst.get(ub); if (!A || !B) return false;
    const P = A.m.pins.find((p) => p.id === pa), Q = B.m.pins.find((p) => p.id === pb);
    if (isMcu(B.m) && Q.type === 'gpio' && this.A.isWired(b) && !this.A.pinsOn(this.A.netOf(b)).some((x) => x.p.type === P.type)) return false;
    return compatible(P, Q, A, B);
  }

  // ------------------------------------------------------------------ input
  bindBench() {
    const sv = this.svg;
    sv.addEventListener('pointerdown', (ev) => this.down(ev));
    sv.addEventListener('pointermove', (ev) => this.move(ev));
    sv.addEventListener('pointerup', (ev) => this.up(ev));
    sv.addEventListener('pointercancel', (ev) => { this.ptr.delete(ev.pointerId); this.drag = null; this.rubber = null; this.renderOver(); });
    sv.addEventListener('wheel', (ev) => { ev.preventDefault(); this.zoomAt(ev.clientX, ev.clientY, Math.exp(-ev.deltaY * 0.0015)); }, { passive: false });
  }
  pickPin(px, py) {
    const w = this.toWorld(px, py); const R = Math.max(1.5, 18 / this.cam.s); let best = null, bd = R;
    for (const md of this.d.modules) { const m = this.cat.byId.get(md.id); if (!m) continue; for (const p of m.pins) { const s = md.uid + '.' + p.id; const q = this.pinWorld(s); const dd = Math.hypot(q.x - w.x, q.y - w.y); if (dd < bd) { bd = dd; best = s; } } }
    return best;
  }
  pickMod(px, py) { const w = this.toWorld(px, py); for (const md of [...this.d.modules].reverse()) { const b = this.modBox(md); if (w.x >= b.x && w.x <= b.x + b.w && w.y >= b.y - 3 && w.y <= b.y + b.h) return md.uid; } return null; }
  down(ev) {
    this.e.audio.unlock(); this.svg.setPointerCapture?.(ev.pointerId); this.ptr.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (this.ptr.size === 2) { const [a, b] = [...this.ptr.values()]; this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) }; this.drag = null; this.rubber = null; return; }
    const x = ev.clientX, y = ev.clientY; const pin = this.pickPin(x, y); const wEl = ev.target.closest?.('[data-w]');
    if (pin) this.drag = { kind: 'pin', pin, x0: x, y0: y, moved: false };
    else if (wEl) this.drag = { kind: 'wire', i: +wEl.dataset.w, x0: x, y0: y, moved: false };
    else { const uid = this.pickMod(x, y); if (uid) { const md = this.mod(uid); const w = this.toWorld(x, y); this.drag = { kind: 'mod', uid, dx: w.x - md.x, dy: w.y - md.y, x0: x, y0: y, moved: false }; } else this.drag = { kind: 'pan', x0: x, y0: y, tx: this.cam.tx, ty: this.cam.ty, moved: false }; }
  }
  move(ev) {
    if (!this.ptr.has(ev.pointerId)) return; this.ptr.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (this.pinch && this.ptr.size === 2) { const [a, b] = [...this.ptr.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); this.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / this.pinch.d); this.pinch.d = d; return; }
    const g = this.drag; if (!g) return; const x = ev.clientX, y = ev.clientY;
    if (!g.moved && Math.hypot(x - g.x0, y - g.y0) > 6) g.moved = true; if (!g.moved) return;
    if (g.kind === 'pan') { this._anim = null; this.cam.tx = g.tx + x - g.x0; this.cam.ty = g.ty + y - g.y0; this.setCam(); }
    else if (g.kind === 'mod') { const md = this.mod(g.uid); const w = this.toWorld(x, y); md.x = snap(w.x - g.dx); md.y = snap(w.y - g.dy); this.render(); }
    else if (g.kind === 'pin') { const w = this.toWorld(x, y); this.rubber = { from: g.pin, x: w.x, y: w.y }; if (!this.pending || this.pending !== g.pin) { this.pending = g.pin; this.showLegal = getLevel() === 'easy'; } this.renderOver(); }
  }
  up(ev) {
    this.ptr.delete(ev.pointerId); if (this.pinch) { if (this.ptr.size < 2) this.pinch = null; this.drag = null; return; }
    const g = this.drag; this.drag = null; if (!g) return; this.e.touch?.();
    if (g.kind === 'pin') {
      if (g.moved) { this.rubber = null; const to = this.pickPin(ev.clientX, ev.clientY); if (to && to !== g.pin) { this.pending = null; this.connect(g.pin, to); this.select(null); } else this.renderOver(); return; }
      // phones: pins too small on screen → zoom to them first
      if ((this.e.ui?.lay === 'lay-phonep' || this.e.ui?.lay === 'lay-phonel') && this.cam.s * 2.54 < 26 && !this.pending) { const k = 30 / 2.54 / this.cam.s; this.animZoom(ev.clientX, ev.clientY, k); return; }
      this.pinTap(g.pin); return;
    }
    if (g.kind === 'mod') { if (g.moved) { this.e.save(); this.analyse(); this.render(); } else { if (this.pending) { this.pending = null; this.renderOver(); } this.select({ kind: 'mod', uid: g.uid }); } return; }
    if (g.kind === 'wire' && !g.moved) { this.select({ kind: 'wire', i: g.i }); return; }
    if (g.kind === 'pan' && !g.moved) { this.pending = null; this.select(null); }
  }
  animZoom(px, py, k) { const c = this.cam; const s = Math.min(40, c.s * k); const kk = s / c.s; this.animCam({ s, tx: px - (px - c.tx) * kk, ty: py - (py - c.ty) * kk }); }
  pinTap(s) {
    this.e.audio.click();
    if (this.pending && this.pending !== s) { const a = this.pending; this.pending = null; this.connect(a, s); this.select(null); return; }
    if (this.pending === s) { this.pending = null; this.select(null); return; }
    this.pending = s; this.showLegal = getLevel() === 'easy'; this.select({ kind: 'pin', s });
  }
  select(sel) { this.sel = sel; if (sel?.kind !== 'pin') this.pending = sel ? this.pending : null; this.render(); this.renderTool(); }

  // ------------------------------------------------------------------ context toolbar
  renderTool() {
    if (!this.built) return; const box = $('.b-tool', this.el); const s = this.sel;
    if (!s) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    const b = (id, ic, key, extra = '') => `<button class="b-tb" data-a="${id}">${icon(ic)}<span>${esc(t(key))}${extra}</span></button>`;
    let h = '';
    if (s.kind === 'mod') {
      const md = this.mod(s.uid); const m = md && this.cat.byId.get(md.id); if (!m) { this.sel = null; box.classList.add('hidden'); return; }
      const left = HINTS[getLevel()] - (this.d.hints || 0);
      h = `<div class="b-tinfo"><b>${esc(m.name)}</b><small>${esc(L(m.title))}</small></div>` + b('rot', 'rot', 'b.rotate') + b('ency', 'book', 'b.ency') + (isMcu(m) ? '' : b('auto', 'magic', 'b.auto', Number.isFinite(left) ? ` <i class="b-cnt">${Math.max(0, left)}</i>` : '')) + (m.options?.length ? b('opts', 'opts', 'b.options') : '') + (isSwitch(m) ? b('sw', 'sw', switchOff(m, md.options) ? 'b.swTurnOn' : 'b.swTurnOff') : '') + b('del', 'del', 'b.delete');
    } else if (s.kind === 'pin') {
      const [uid, pid] = pinRef(s.s); const md = this.mod(uid); const m = md && this.cat.byId.get(md.id); const p = m?.pins.find((q) => q.id === pid); if (!p) { this.sel = null; box.classList.add('hidden'); return; }
      const v = this.A.V.get(this.A.netOf(s.s)); const note = p.note ? L(p.note) : p.warn ? L(p.warn) : t('ptype.' + p.type);
      h = `<div class="b-tinfo"><b>${esc(m.name)} · ${esc(p.label)}</b><small>${esc(note)}${v != null ? ' · ' + num(v, 1) + ' ' + t('u.V') : ''}</small></div>` + b('legal', 'hint', 'b.legal') + b('cancel', 'x', 'ui.cancel');
    } else if (s.kind === 'wire') {
      const w = this.d.wires[s.i]; if (!w) { this.sel = null; box.classList.add('hidden'); return; }
      h = `<div class="b-tinfo"><b>${esc(this.pinName(w[0]))} → ${esc(this.pinName(w[1]))}</b><small>${esc(t('net.kind.' + this.wireKind(w[0], w[1])))}</small></div>` + b('wdel', 'del', 'b.delete');
    }
    box.innerHTML = h; box.classList.remove('hidden');
    box.querySelectorAll('[data-a]').forEach((x) => x.addEventListener('click', () => { this.e.audio.click(); this.toolAction(x.dataset.a); }));
    this.placeTool();
  }
  placeTool() { /* toolbar is laid out by CSS (bottom-centre of the bench); nothing to do per frame */ }
  toolAction(a) {
    const s = this.sel; if (!s) return;
    if (a === 'rot') { const md = this.mod(s.uid); md.rot = (md.rot + 90) % 360; this.changed(); this.renderTool(); }
    else if (a === 'ency') this.e.ui.openEncyclopedia(this.mod(s.uid).id);
    else if (a === 'auto') this.autoWire(s.uid);
    else if (a === 'opts') this.optionsModal(s.uid);
    else if (a === 'sw') { const md = this.mod(s.uid); md.options = switchToggle(this.cat.byId.get(md.id), md.options); this.changed(); this.renderTool(); }
    else if (a === 'del') this.removeModule(s.uid);
    else if (a === 'legal') { this.showLegal = true; this.renderOver(); const n = this.countLegal(this.pending); this.say({ text: t(n ? 'b.legalSay' : 'b.legalNone', { n }) }, 'pointing'); }
    else if (a === 'cancel') { this.pending = null; this.select(null); }
    else if (a === 'wdel') this.disconnect(s.i);
    this.renderTool();
  }
  countLegal(a) { let n = 0; if (!a) return 0; for (const md of this.d.modules) { const m = this.cat.byId.get(md.id); for (const p of m.pins) if (this.legal(a, md.uid + '.' + p.id)) n++; } return n; }
  pinName(s) { const [u, p] = pinRef(s); const md = this.mod(u); const m = md && this.cat.byId.get(md.id); const pin = m?.pins.find((q) => q.id === p); return m ? `${m.name} ${pin?.label ?? p}` : s; }

  // ------------------------------------------------------------------ "connect for me"
  plan(uid) {
    const A = this.A; const md = this.mod(uid); const m = this.cat.byId.get(md.id); const mcu = [...A.inst.values()].find((I) => isMcu(I.m) && I.uid !== uid);
    const out = []; const used = new Set(); const wired = (s) => A.isWired(s);
    const mcuPin = (fn) => { if (!mcu) return null; const c = mcu.m.pins.filter((p) => p.type === 'gpio' && !wired(mcu.uid + '.' + p.id) && !used.has(p.id) && fn(p)); c.sort((a, b) => score(a) - score(b)); return c[0] ? mcu.uid + '.' + c[0].id : null; };
    const score = (p) => (p.caps || []).filter((c) => AVOID.includes(c)).length * 10 + (p.def?.length ? 1 : 0);
    const gndPin = () => { const I = mcu || [...A.inst.values()].find((J) => isBattery(J.m)); const g = I?.m.pins.find((p) => p.type === 'gnd'); return g ? I.uid + '.' + g.id : null; };
    const supply = (p) => {
      const lo = m.vcc?.min ?? 0, hi = p.vmax ?? m.vcc?.max ?? 5.5; const nets = [...A.V.entries()].filter(([r, v]) => v >= lo - 0.05 && v <= hi + 0.05 && A.srcOf.get(r) && pinRef(A.srcOf.get(r))[0] !== uid);
      nets.sort((a, b) => Math.abs(a[1] - 3.3) - Math.abs(b[1] - 3.3)); if (m.vcc?.min > 3.6) nets.sort((a, b) => b[1] - a[1]);
      return nets[0] ? A.srcOf.get(nets[0][0]) : null;
    };
    const bus = (type) => { for (const I of A.inst.values()) { if (I.uid === uid || isMcu(I.m)) continue; for (const p of I.m.pins) if (p.type === type && wired(I.uid + '.' + p.id)) { const mp = mcuPinOf(A, I.uid + '.' + p.id); if (mp) return mp.uid + '.' + mp.pin.id; } } return null; };
    const defPin = (type) => { const d = mcu?.m.mcu; if (!d) return null; const map = { i2c_sda: d.i2cDefault?.sda, i2c_scl: d.i2cDefault?.scl, spi_sck: d.spiDefault?.sck, spi_miso: d.spiDefault?.miso, spi_mosi: d.spiDefault?.mosi, spi_cs: d.spiDefault?.cs }; const g = map[type]; if (g == null) return null; const p = mcu.m.pins.find((q) => q.gpio === g && q.type === 'gpio'); return p && !wired(mcu.uid + '.' + p.id) && !used.has(p.id) ? mcu.uid + '.' + p.id : null; };
    const push = (a, b, why) => { if (a && b) { out.push([a, b, why]); const [u, p] = pinRef(b); if (mcu && u === mcu.uid) used.add(p); } };
    if (isBattery(m)) {
      const plus = m.pins.find((p) => p.type === 'pwr_out'), minus = m.pins.find((p) => p.type === 'gnd'); const sw = [...A.inst.values()].find((I) => isSwitch(I.m) && !I.m.pins.some((p) => wired(I.uid + '.' + p.id)));
      const vin = mcu?.m.pins.filter((p) => p.type === 'pwr_in').find((p) => (plus.vout ?? 3.7) <= (p.vmax ?? 99) && (plus.vout ?? 3.7) >= (mcu.m.vcc?.min ?? 0) - 0.5);
      if (sw && vin) { const si = switchInfo(sw.m); push(uid + '.' + plus.id, sw.uid + '.' + si.com, 'b.why.sw'); push(sw.uid + '.' + si.on, mcu.uid + '.' + vin.id, 'b.why.vin'); }
      else if (vin) push(uid + '.' + plus.id, mcu.uid + '.' + vin.id, 'b.why.vin');
      if (minus) push(uid + '.' + minus.id, gndPin(), 'b.why.gnd');
      return out;
    }
    const iRx = (p) => (p.caps || []).includes('uart_rx') && !(p.caps || []).includes('usb_serial');
    const iTx = (p) => (p.caps || []).includes('uart_tx') && !(p.caps || []).includes('usb_serial');
    for (const p of m.pins) {
      const s = uid + '.' + p.id; if (wired(s)) continue; const T = p.type;
      if (T === 'pwr_in') { if (!m.pins.filter((q) => q.type === 'pwr_in').some((q) => out.some((o) => o[0] === uid + '.' + q.id))) push(s, supply(p), 'b.why.vcc'); }
      else if (T === 'gnd') { if (!out.some((o) => o[2] === 'b.why.gnd')) push(s, gndPin(), 'b.why.gnd'); }
      else if (T === 'i2c_sda' || T === 'i2c_scl') push(s, bus(T) || defPin(T) || mcuPin((q) => q.caps.includes(T)), 'b.why.' + T);
      else if (T === 'spi_sck' || T === 'spi_mosi' || T === 'spi_miso') push(s, bus(T) || defPin(T) || mcuPin((q) => q.caps.includes(T)), 'b.why.' + T);
      else if (T === 'spi_cs') push(s, defPin(T) && !bus('spi_cs') ? defPin(T) : mcuPin((q) => q.caps.includes('spi_cs') || q.caps.includes('gpio')), 'b.why.spi_cs');
      else if (T === 'uart_tx') push(s, mcuPin(iRx), 'b.why.uart_tx');
      else if (T === 'uart_rx') push(s, mcuPin(iTx), 'b.why.uart_rx');
      else if (T === 'cfg' && p.role === 'addr_sel') { const c = m.i2c || {}; const hiAddr = md.options?.addr && parseInt(md.options.addr, 16) === c.selHigh; push(s, hiAddr ? supply({}) : gndPin(), hiAddr ? 'b.why.addrHi' : 'b.why.addrLo'); }
      else if (T === 'cfg' && p.tie) push(s, p.tie === 'GND' ? gndPin() : supply({}), 'b.why.tie' + p.tie);
      else if (p.need === 'required' || p.need === 'recommended') {
        if (T === 'analog_out') push(s, mcuPin((q) => q.caps.includes('adc')), 'b.why.adc');
        else if (T === 'pwm_in') push(s, mcuPin((q) => q.caps.includes('pwm')), 'b.why.pwm');
        else if (T === 'digital_out' || T === 'digital_in' || T === 'onewire') push(s, mcuPin((q) => q.caps.includes('gpio') && !(T !== 'digital_out' && q.caps.includes('in_only'))), 'b.why.gpio');
      }
    }
    return out;
  }
  autoWire(uid) {
    const lv = getLevel(); const left = HINTS[lv] - (this.d.hints || 0);
    if (left <= 0) { this.say('b.noHints', 'thinking'); return []; }
    const plan = this.plan(uid); if (!plan.length) { this.say('b.autoNone', 'thinking'); return []; }
    if (Number.isFinite(HINTS[lv])) this.d.hints = (this.d.hints || 0) + 1;
    const lines = []; const fast = this.e.fastText || this.e.reduced;
    plan.forEach(([a, b, why], i) => {
      const go = () => { this.connect(a, b, true); this.e.audio.click(); if (i === plan.length - 1) { this.renderTool(); const errs = this.A.findings.filter((f) => f.sev === 'error' && f.mods.includes(uid)); if (errs.length) setTimeout(() => this.say({ text: this.ft(errs[0], 'x') }, 'warning'), fast ? 0 : 400); } };
      if (fast) go(); else setTimeout(go, 500 + i * 700);
      lines.push({ text: t('b.autoLine', { a: this.pinName(a), b: this.pinName(b) }) + ' ' + t(has(why) ? why : 'b.why.gpio') });
    });
    this.say(lines, 'pointing');
    return plan.map(([a, b]) => [a, b]);
  }

  // typical wiring of module `modId` to controller `mcuId` (used by the encyclopedia): the same auto-wiring rules,
  // run on a scratch design with a battery that can power that controller
  typical(mcuId, modId) {
    const cat = this.cat; const saveA = this.A; const rows = [];
    try {
      const bats = cat.MODULES.filter((m) => isBattery(m)); let d = null;
      for (const b of [...bats, null]) {
        d = { modules: [{ uid: 'mcu', id: mcuId, x: 0, y: 0, rot: 0, options: {} }, { uid: 'm', id: modId, x: 40, y: 0, rot: 0, options: {} }], wires: [] };
        if (b) d.modules.push({ uid: 'bat', id: b.id, x: -40, y: 0, rot: 0, options: {} });
        this._dOverride = d; this.A = analyse(d, cat);
        if (b) { for (const [a, c] of this.plan('bat')) d.wires.push([a, c]); this.A = analyse(d, cat); if (this.A.status.get('mcu') && !this.A.status.get('mcu').under) break; }
      }
      const pl = this.plan('m');
      for (const [a, b] of pl) rows.push({ pin: this.pinName(a).replace(/^\S+\s/, '').trim() || a, to: this.pinName(b) });
      const m = cat.byId.get(modId); const fix = (s) => { const p = m.pins.find((q) => q.id === s.split('.')[1]); return p ? p.label : s; };
      rows.forEach((r, i) => { r.pin = fix(pl[i][0]); });
    } finally { this._dOverride = null; this.A = saveA; }
    return rows;
  }

  // ------------------------------------------------------------------ panel
  renderPanel() {
    if (!this.built) return; const box = $('.b-pbody', this.el);
    this.el.querySelectorAll('.b-tabs [data-tab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === this.tab ? 'true' : 'false'));
    if (this.tab === 'erc') box.innerHTML = this.ercHtml(); else if (this.tab === 'pins') box.innerHTML = this.pinsHtml(); else if (this.tab === 'code') box.innerHTML = this.codeHtml(); else box.innerHTML = this.budgetHtml();
    box.querySelectorAll('[data-f]').forEach((x) => x.addEventListener('click', () => { this.e.audio.click(); this.explain(+x.dataset.f); }));
    box.querySelector('#bCopy')?.addEventListener('click', () => { const txt = this.code(); try { navigator.clipboard.writeText(txt).then(() => this.e.ui.toast(t('b.copied'), 'ok')).catch(() => this.e.ui.toast(t('b.copyFail'))); } catch (e) { this.e.ui.toast(t('b.copyFail')); } });
  }
  ercHtml() {
    const A = this.A; const F = A.findings; const ch = this.d.challenge && this.cat.CHALLENGES.find((c) => c.id === this.d.challenge);
    let h = '';
    if (ch) h += `<div class="b-chal"><b>${esc(L(ch.title))}</b><ul>${(A.challenge?.items || []).filter((x) => x.need).map((x) => `<li class="${x.ok ? 'ok' : 'no'}">${esc(x.need.why ? L(x.need.why) : this.ft({ id: 'ch_need', vars: { what: x.what } }, 't'))}</li>`).join('')}</ul></div>`;
    if (!this.d.modules.length) return h + `<p class="b-empty">${esc(t('b.emptyBench'))}</p>`;
    const cnt = (s) => F.filter((f) => f.sev === s).length;
    h += `<div class="b-sum"><span class="err">${esc(t('erc.sev.error'))}: ${cnt('error')}</span><span class="warn">${esc(t('erc.sev.warn'))}: ${cnt('warn')}</span><span class="tip">${esc(t('erc.sev.tip'))}: ${cnt('tip')}</span></div>`;
    if (!F.length) h += `<p class="b-allok">${esc(t('b.allOk'))}</p>`;
    h += F.map((f, i) => `<button class="b-f sev-${f.sev}" data-f="${i}"><i class="b-dot"></i><span><b>${esc(this.ft(f, 't'))}</b><small>${esc(t('erc.sev.' + f.sev))}</small></span></button>`).join('');
    return h;
  }
  explain(i) {
    const f = this.A.findings[i]; if (!f) return; this.focusF = f; this.renderOver();
    if (this.narrow) this.togglePanel(false);
    const b = this.bboxPins(f.pins) || (f.mods.length ? this.bboxMods(f.mods) : null); if (b) this.focusOn(b, false, 12);
    this.say({ text: this.ft(f, 'x') }, f.sev === 'error' ? 'warning' : f.sev === 'warn' ? 'thinking' : 'happy');
    this.flash(f);
  }
  flash(f) { this.focusF = f; this.renderOver(); clearTimeout(this._ft); this._ft = setTimeout(() => { this.focusF = null; this.renderOver(); }, 6000); }
  table() {
    const A = this.A; const rows = [];
    for (const md of this.d.modules) {
      const m = this.cat.byId.get(md.id); if (!m || isMcu(m)) continue;
      for (const p of m.pins) {
        if (p.type === 'nc' || p.type === 'ant') continue; const s = md.uid + '.' + p.id; const w = A.isWired(s);
        if (!w && p.need === 'optional') continue;
        const mp = w ? mcuPinOf(A, s) : null; const r = A.netOf(s); const v = A.V.get(r);
        const other = w && !mp ? A.pinsOn(r).filter((x) => x.s !== s).map((x) => `${x.I.name} ${x.p.label}`).slice(0, 2).join(', ') : '';
        rows.push({ mod: m.name, uid: md.uid, pin: p.label, mcu: mp ? `${mp.label}${mp.gpio != null && !String(mp.label).includes(String(mp.gpio)) ? ' (GPIO' + mp.gpio + ')' : ''}` : other || '', kind: w ? this.wireKind(s, s) : null, v, wired: w, need: p.need });
      }
    }
    return rows;
  }
  pinsHtml() {
    const rows = this.table(); if (!rows.length) return `<p class="b-empty">${esc(t('b.noPins'))}</p>`;
    return `<p class="b-note">${esc(t('b.pinsAbout'))}</p><table class="b-ptab"><thead><tr><th>${esc(t('b.col.module'))}</th><th>${esc(t('b.col.mcu'))}</th><th>${esc(t('b.col.net'))}</th></tr></thead><tbody>${rows.map((r) => `<tr class="${r.wired ? '' : 'miss'}"><td><b>${esc(r.mod)}</b> ${esc(r.pin)}</td><td>${r.wired ? esc(r.mcu || '—') : `<span class="miss">${esc(t('b.notWired'))}</span>`}</td><td>${r.kind ? `<i class="b-sw" style="background:${netColor(r.kind)}"></i>${esc(t('net.kind.' + r.kind))}${r.v != null ? ' ' + num(r.v, 1) + ' ' + t('u.V') : ''}` : ''}</td></tr>`).join('')}</tbody></table>`;
  }
  code() { return sketch(this.A, this.d, this.cat, (k) => t(k)); }
  codeHtml() { return `<div class="b-codehead"><span class="b-skel">${esc(t('b.skeleton'))}</span><button class="btn small" id="bCopy">${icon('copy')}<span>${esc(t('b.copy'))}</span></button></div><pre class="b-code">${esc(this.code())}</pre>`; }
  budgetHtml() {
    const A = this.A; const B = A.budget; const bar = (label, v, max, unit, sub = '') => { const k = max ? Math.min(1, v / max) : 0; const cls = max && v > max ? 'over' : k > 0.8 ? 'near' : ''; return `<div class="b-bud ${cls}"><div class="b-budl"><span>${esc(label)}</span><b>${esc(fmtN(v))} / ${esc(max ? fmtN(max) : '—')} ${esc(unit)}</b></div><div class="b-meter"><i style="width:${Math.round(k * 100)}%"></i></div>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`; };
    let h = '';
    for (const r of A.rails.filter((x) => !x.battery)) h += bar(t('b.bud.rail', { name: r.name, v: num(r.v, 1) }), r.peak, r.imax, t('u.mA'), t('b.bud.idle', { n: fmtN(r.idle) }));
    h += bar(t('b.bud.total'), B.peak, B.battPeak || 0, t('u.mA'), t('b.bud.idle', { n: fmtN(B.idle) }));
    h += bar(t('b.bud.mass'), B.mass, CONFIG.builder.massMax, t('u.g'), t('b.bud.massNote'));
    h += `<div class="b-bud"><div class="b-budl"><span>${esc(t('b.bud.runtime'))}</span><b>${B.runtime == null ? '—' : esc(num(B.runtime, 1) + ' ' + t('u.h'))}</b></div><small>${esc(t('b.bud.runtimeNote', { cap: fmtN(B.cap), avg: fmtN(B.avg) }))}</small></div>`;
    return h;
  }

  // ------------------------------------------------------------------ modals: presets, tasks, slots, options
  presetsModal() {
    const P = this.cat.PRESETS; const ui = this.e.ui;
    ui.modal(`<h3>${esc(t('b.presets'))}</h3><p>${esc(t('b.presetsAbout'))}</p><div class="b-mlist">${P.map((p) => `<button class="b-mitem" data-p="${esc(p.id)}"><b>${esc(L(p.title))}</b><small>${esc(L(p.about))}</small></button>`).join('')}</div><div class="btnrow"><button class="btn ghost" id="mClose">${esc(t('ui.close'))}</button></div>`, (m, close) => {
      m.querySelector('#mClose').addEventListener('click', close);
      m.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => { this.e.audio.click(); close(); const go = () => this.loadPreset(b.dataset.p, true); if (this.d.modules.length) ui.confirm(t('b.replaceT'), t('b.replaceX'), t('b.load'), go); else go(); }));
    });
  }
  loadPreset(id, talk) {
    const p = this.cat.PRESETS.find((x) => x.id === id); if (!p) return false;
    const d = this.d; d.modules = p.modules.map((m) => ({ rot: 0, options: {}, ...structuredClone(m) })); d.wires = p.wires.map((w) => [...w]); d.name = L(p.title); d.hints = 0;
    for (const md of d.modules) { const m = this.cat.byId.get(md.id); if (m) for (const o of m.options || []) if (md.options[o.id] == null) md.options[o.id] = o.default; }
    this.sel = null; this.pending = null; this.changed(); this.fit(); if (talk) this.say([{ text: L(p.about) }, 'b.presetSay'], 'happy'); return true;
  }
  tasksModal() {
    const C = this.cat.CHALLENGES; const ui = this.e.ui;
    ui.modal(`<h3>${esc(t('b.tasks'))}</h3><div class="b-mlist">${C.map((c) => `<button class="b-mitem${this.d.challenge === c.id ? ' cur' : ''}" data-c="${esc(c.id)}"><b>${esc(L(c.title))}</b><small>${esc(L(c.brief))}</small></button>`).join('')}${this.d.challenge ? `<button class="b-mitem" data-c=""><b>${esc(t('b.noTask'))}</b></button>` : ''}</div><div class="btnrow"><button class="btn ghost" id="mClose">${esc(t('ui.close'))}</button></div>`, (m, close) => {
      m.querySelector('#mClose').addEventListener('click', close);
      m.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { this.e.audio.click(); close(); this.setChallenge(b.dataset.c || null, true); }));
    });
  }
  setChallenge(id, talk) {
    this.d.challenge = id; this.changed(); this.togglePanel(true, 'erc');
    const c = id && this.cat.CHALLENGES.find((x) => x.id === id); if (c && talk) this.say([{ text: L(c.brief) }, ...(getLevel() === 'easy' ? ['b.taskEasy'] : []), ...(c.hint ? [{ text: L(c.hint) }] : [])], 'pointing');
  }
  slotsModal() {
    const st = this.st; const ui = this.e.ui;
    const row = (d, i) => `<div class="b-slot${i === st.slot ? ' cur' : ''}"><button class="b-mitem" data-s="${i}"><b>${esc(d ? d.name : t('b.slotEmpty', { n: i + 1 }))}</b><small>${d ? esc(t('b.slotInfo', { m: d.modules.length, w: d.wires.length })) : ''}</small></button>${d && d.modules.length ? `<button class="b-x" data-clr="${i}" aria-label="${esc(t('b.clear'))}">${icon('del')}</button>` : ''}</div>`;
    ui.modal(`<h3>${esc(t('b.slots'))}</h3><label class="row"><span>${esc(t('b.name'))}</span><input id="bName" type="text" maxlength="40" value="${esc(this.d.name)}"></label><div class="b-mlist">${st.slots.map(row).join('')}</div><div class="btnrow"><button class="btn ghost" id="mClose">${esc(t('ui.close'))}</button></div>`, (m, close) => {
      m.querySelector('#mClose').addEventListener('click', close);
      m.querySelector('#bName').addEventListener('input', (ev) => { this.d.name = ev.target.value.slice(0, 40) || this.blank(st.slot).name; this.updateBar(); this.e.save(); });
      m.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => { this.e.audio.click(); close(); this.useSlot(+b.dataset.s); }));
      m.querySelectorAll('[data-clr]').forEach((b) => b.addEventListener('click', () => { this.e.audio.click(); close(); ui.confirm(t('b.clearT'), t('b.clearX'), t('b.clear'), () => { st.slots[+b.dataset.clr] = null; if (+b.dataset.clr === st.slot) this.useSlot(st.slot); this.e.save(); }); }));
    });
  }
  useSlot(i) { this.st.slot = i; this.sel = null; this.pending = null; this.stopRun(); this.analyse(); this.render(); this.fit(); this.updateBar(); this.e.save(); }
  optionsModal(uid) {
    const md = this.mod(uid); const m = this.cat.byId.get(md.id); const ui = this.e.ui;
    ui.modal(`<h3>${esc(m.name)}</h3>${(m.options || []).map((o) => `<div class="row"><span>${esc(L(o.title))}</span><div class="seg small">${o.values.map((v) => `<button data-o="${esc(o.id)}" data-v="${esc(v.id)}" aria-pressed="${md.options?.[o.id] === v.id}">${esc(L(v.title))}</button>`).join('')}</div></div>`).join('')}<div class="btnrow"><button class="btn primary" id="mClose">${esc(t('ui.ok'))}</button></div>`, (mm, close) => {
      mm.querySelector('#mClose').addEventListener('click', close);
      mm.querySelectorAll('[data-o]').forEach((b) => b.addEventListener('click', () => { this.e.audio.click(); md.options = { ...(md.options || {}), [b.dataset.o]: b.dataset.v }; mm.querySelectorAll(`[data-o="${b.dataset.o}"]`).forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false')); this.changed(); }));
    });
  }

  // ------------------------------------------------------------------ mentor
  say(items, mood = 'neutral', vars) {
    const M = this.e.mentor; document.body.classList.add('b-talk'); M.show(true); clearTimeout(this._mh);
    const p = M.say(items, { mood, vars }); const tok = (this._sayTok = (this._sayTok || 0) + 1);
    p.then(() => { if (tok === this._sayTok) this._mh = setTimeout(() => { if (tok === this._sayTok && this.isOpen) this.hideMentor(); }, 9000); });
    return p;
  }
  hideMentor(now) { clearTimeout(this._mh); if (this.e.mode === 'builder' || now) { this.e.mentor.show(false); document.body.classList.remove('b-talk'); } }

  // ------------------------------------------------------------------ «Включить»
  story() {
    const A = this.A; const L2 = []; const line = (k, cls = '', vars) => L2.push({ text: t(k, vars), cls }); const raw = (text, cls = '') => L2.push({ text, cls });
    const st = {}; const mods = [...A.inst.values()]; const mcu = mods.find((I) => isMcu(I.m));
    for (const I of mods) st[I.uid] = A.status.get(I.uid) ? (A.status.get(I.uid).burnt ? 'burnt' : A.status.get(I.uid).under ? 'weak' : 'ok') : isBattery(I.m) || isSwitch(I.m) ? 'ok' : 'off';
    if (!mods.length) { line('run.empty', 'dim'); return { lines: L2, st }; }
    if (!mods.some((I) => isBattery(I.m))) { line('run.noSource', 'err'); return { lines: L2, st }; }
    const sw = mods.find((I) => isSwitch(I.m)); if (sw && switchOff(sw.m, sw.opts)) line('run.switchOff', 'warn');
    for (const I of mods) if (st[I.uid] === 'burnt') line('run.burnt', 'err', { m: I.name, v: num(A.status.get(I.uid).vin, 1) });
    if (!mcu) { line('run.noMcu', 'err'); return { lines: L2, st }; }
    if (st[mcu.uid] === 'off') { line('run.mcuOff', 'err'); return { lines: L2, st }; }
    if (st[mcu.uid] === 'burnt') { line('run.mcuBurnt', 'err'); return { lines: L2, st }; }
    if (st[mcu.uid] === 'weak') { line('run.brownout', 'err', { v: num(A.status.get(mcu.uid).vin, 1) }); return { lines: L2, st }; }
    const rail = A.findings.find((f) => f.id === 'rail_over'); if (rail) { line('run.railSag', 'err', rail.vars); raw('rst:0xf (BROWNOUT_RST)', 'err'); }
    if (/esp32c3/.test(mcu.m.id)) raw('ESP-ROM:esp32c3-api1-20210207', 'dim'); else if (/esp32/.test(mcu.m.id)) raw('rst:0x1 (POWERON_RESET),boot:0x13 (SPI_FAST_FLASH_BOOT)', 'dim'); else raw(mcu.m.name + ' — setup()', 'dim');
    line('run.boot', 'ok', { m: mcu.name });
    // I2C scan
    const bad = new Set(A.findings.filter((f) => f.sev === 'error').flatMap((f) => f.mods));
    if (A.i2cDevs.length || mods.some((I) => I.m.iface.includes('i2c') && !isMcu(I.m))) {
      line('run.i2cScan', '');
      const seen = new Set();
      for (const d of A.i2cDevs) {
        const ok = st[d.uid] === 'ok' && !A.findings.some((f) => f.sev === 'error' && f.mods.includes(d.uid) && /^i2c|level|pin_/.test(f.id));
        if (ok && !seen.has(d.addr)) { seen.add(d.addr); line('run.i2cFound', 'ok', { a: hexs(d.addr), m: d.name }); }
        else if (ok) line('run.i2cClash', 'err', { a: hexs(d.addr) }); else line('run.i2cMissing', 'err', { m: d.name });
      }
      for (const I of mods) if (I.m.iface.includes('i2c') && !isMcu(I.m) && !A.i2cDevs.some((d) => d.uid === I.uid)) line('run.i2cMissing', 'err', { m: I.name });
    }
    for (const d of A.spiDevs) { const ok = d.ok && st[d.uid] === 'ok' && !bad.has(d.uid); const I = A.inst.get(d.uid); const k = I.m.cat === 'storage' ? 'sd' : isRadio(I.m) ? 'lora' : 'spi'; line(`run.${k}.${ok ? 'ok' : 'fail'}`, ok ? 'ok' : 'err', { m: d.name }); if (!ok) st[d.uid] = st[d.uid] === 'ok' ? 'silent' : st[d.uid]; }
    for (const d of A.uartDevs) { const ok = d.ok && st[d.uid] === 'ok'; line(ok ? 'run.uart.ok' : 'run.uart.fail', ok ? 'ok' : 'err', { m: d.name }); if (!ok && st[d.uid] === 'ok') st[d.uid] = 'silent'; }
    for (const I of mods) if (isRadio(I.m) && I.opts.antenna === 'none') line('run.noAnt', 'err', { m: I.name });
    // readings
    const sensors = mods.filter((I) => I.m.sim?.kind && st[I.uid] === 'ok' && !bad.has(I.uid));
    const sd = mods.find((I) => I.m.cat === 'storage' && st[I.uid] === 'ok' && !bad.has(I.uid)); const radio = mods.find((I) => isRadio(I.m) && st[I.uid] === 'ok' && !bad.has(I.uid) && I.opts.antenna !== 'none');
    const gps = sensors.find((I) => I.m.sim.kind === 'gps');
    if (sensors.length) line('run.readings', '');
    for (let k = 0; k < 4; k++) {
      const vals = sensors.map((I) => reading(I.m.sim.kind, k, gps && k < 3 && I === gps)).filter(Boolean);
      if (gps && I_is(gps, sensors)) raw(k < 3 ? t('run.gpsSearch', { n: k * 2, s: 30 - k * 10 }) : t('run.gpsFix', { n: 7 }), k < 3 ? 'dim' : 'ok');
      if (vals.length) raw(`${(k + 1) * 1000},${vals.join(',')}`, 'csv');
      if (sd) raw(t('run.sdWrite', { n: k + 1 }), 'dim'); if (radio) raw(t('run.loraTx', { n: k + 1 }), 'lora');
    }
    if (!sd && sensors.length) line('run.noLog', 'warn');
    const errs = A.findings.filter((f) => f.sev === 'error').length; line(errs ? 'run.endErr' : 'run.endOk', errs ? 'err' : 'ok', { n: errs });
    return { lines: L2, st, radio: radio?.uid, smoke: mods.filter((I) => st[I.uid] === 'burnt').map((I) => I.uid) };
  }
  powerOn() {
    this.stopRun(); const S = this.story(); this.run = S; this.runState = S.st; this.render();
    const box = $('.b-run', this.el); box.classList.remove('hidden'); const mon = $('.b-mon', this.el); mon.innerHTML = '';
    $('.b-runstate', this.el).textContent = '';
    if (this.narrow) { this.togglePanel(false); this.toggleDrawer(false); }
    this.e.audio.powerOn?.();
    const fast = this.e.fastText || this.e.reduced; let i = 0;
    const add = () => {
      if (this.run !== S) return; const l = S.lines[i++]; if (!l) { this.runEnd(S); return; }
      const div = document.createElement('div'); div.className = 'ml ' + l.cls; div.textContent = l.text; mon.appendChild(div); mon.scrollTop = mon.scrollHeight;
      if (l.cls === 'lora' && S.radio) { this.ripple(S.radio); this.e.audio.lora?.(); } if (l.cls === 'err') this.e.audio.bad?.(); else if (l.cls === 'ok') this.e.audio.bit?.(1);
      if (fast) add(); else this._rt = setTimeout(add, l.cls === 'csv' ? 520 : 300);
    };
    if (S.smoke?.length) this.smoke(S.smoke);
    if (fast) add(); else this._rt = setTimeout(add, 450);
    return S.lines.map((l) => l.text);
  }
  runEnd(S) {
    const errs = this.A.findings.filter((f) => f.sev === 'error'); $('.b-runstate', this.el).textContent = errs.length ? t('run.stateErr') : t('run.stateOk');
    if (errs.length) this.say([{ text: t('run.mentorErr', { n: errs.length }) }, { text: this.ft(errs[0], 'x') }], 'warning'); else this.say('run.mentorOk', 'happy');
    this.e.audio.good?.();
  }
  stopRun() { clearTimeout(this._rt); this.run = null; this.runState = null; this.ripples = null; this.smokes = null; if (this.built) { $('.b-run', this.el).classList.add('hidden'); this.render(); } }
  ripple(uid) {
    const md = this.mod(uid); const m = md && this.cat.byId.get(md.id); if (!m) return; const b = this.modBox(md); const c = { x: b.x + b.w, y: b.y, r: 1 };
    this.ripples = [...(this.ripples || []), c]; const t0 = performance.now();
    const step = (now) => { c.r = 1 + Math.max(0, now - t0) / 25; if (c.r > 40 || !this.run) { this.ripples = (this.ripples || []).filter((x) => x !== c); this.renderOver(); return; } this.renderOver(); requestAnimationFrame(step); };
    if (!this.e.reduced) requestAnimationFrame(step);
  }
  smoke(uids) {
    const t0 = performance.now(); const pts = uids.map((u) => { const b = this.modBox(this.mod(u)); return { x: b.x + b.w / 2, y: b.y + b.h / 3, k: 0 }; }); this.smokes = pts;
    const step = (now) => { if (!this.run) return; const k = (Math.max(0, now - t0) / 1600) % 1; pts.forEach((p) => { p.k = k; }); this.renderOver(); requestAnimationFrame(step); };
    if (!this.e.reduced) requestAnimationFrame(step); else this.renderOver();
  }

  // ------------------------------------------------------------------ test API
  makeApi() {
    const B = this;
    const ensure = () => { if (!B.isOpen) B.e.ui.openBuilder(); };
    return {
      loadPreset(id) { ensure(); return B.loadPreset(id, false); },
      clear() { ensure(); const d = B.d; d.modules = []; d.wires = []; d.challenge = null; d.hints = 0; B.stopRun(); B.changed(); return true; },
      add(id, at) { ensure(); return B.addModule(id, at); },
      connect(a, b) { ensure(); return B.connect(a, b, true); },
      wires: () => B.d.wires.map((w) => [...w]), modules: () => B.d.modules.map((m) => ({ ...m })),
      check() { B.analyse(); return B.A.findings.map((f) => ({ id: f.id, sev: f.sev, pins: f.pins, mods: f.mods })); },
      ids() { B.analyse(); return B.A.findings.map((f) => f.id); },
      errors() { B.analyse(); return B.A.findings.filter((f) => f.sev === 'error').map((f) => f.id); },
      texts() { return B.A.findings.map((f) => [B.ft(f, 't'), B.ft(f, 'x')]); },
      run() { ensure(); return B.powerOn(); },
      stop() { B.stopRun(); },
      autowire(uid) { ensure(); return B.autoWire(uid); },
      plan(uid) { return B.plan(uid).map(([a, b]) => [a, b]); },
      code: () => B.code(), table: () => B.table(), budget: () => ({ ...B.A.budget }),
      setOption(uid, k, v) { const md = B.mod(uid); md.options = { ...(md.options || {}), [k]: v }; B.changed(); },
      challenge(id) { B.setChallenge(id, false); return B.A.challenge; },
      slot(i) { B.useSlot(i); return B.d.name; },
      select(uid) { B.select({ kind: 'mod', uid }); },
      explain(i) { B.explain(i); },
      tab(name) { B.togglePanel(true, name); },
      pinScreen(s) { B.camFinish(); const p = B.pinWorld(s); return p ? B.toScreen(p.x, p.y) : null; },
      modScreen(uid) { B.camFinish(); const b = B.modBox(B.mod(uid)); const p = B.toScreen(b.x + b.w / 2, b.y + b.h / 2); return p; },
      fit() { B.fit(true); }, cam: () => ({ ...B.cam }), free: () => B.free(),
      state: () => ({ pending: B.pending, sel: B.sel, slot: B.st.slot, name: B.d.name, hints: B.d.hints, drawer: B.drawerOpen, panel: B.panelOpen, tab: B.tab }),
    };
  }
}
function I_is(a, list) { return list.includes(a); }
function snap(v) { const g = CONFIG.builder.gridMm / 2; return Math.round(v / g) * g; }
function fmtN(v) { return v >= 100 ? String(Math.round(v)) : v >= 10 ? (Math.round(v * 10) / 10).toString() : (Math.round(v * 100) / 100).toString(); }
function wirePath(p, q) {
  const d = Math.max(4, Math.min(18, Math.hypot(q.x - p.x, q.y - p.y) * 0.35));
  return `M${p.x} ${p.y} C${p.x + p.nx * d} ${p.y + p.ny * d} ${q.x + q.nx * d} ${q.y + q.ny * d} ${q.x} ${q.y}`;
}
// simulated readings per sensor model (plausible ground values, tiny drift)
function reading(kind, k, searching) {
  const j = (a, s) => (a + Math.sin(k * 1.7 + a) * s);
  switch (kind) {
    case 'pressure': return `${j(1013.2, 0.08).toFixed(2)},${j(22.4, 0.1).toFixed(1)}`;
    case 'light': return `${Math.round(j(412, 9))}`;
    case 'imu': return `${j(0.02, 0.03).toFixed(2)},${j(-0.01, 0.03).toFixed(2)},${j(9.81, 0.05).toFixed(2)}`;
    case 'accel': return `${j(0.01, 0.02).toFixed(2)},${j(0.02, 0.02).toFixed(2)},${j(1.0, 0.01).toFixed(2)}`;
    case 'temp_hum': return `${j(22.6, 0.1).toFixed(1)},${Math.round(j(41, 1))}`;
    case 'temp': return `${j(22.1, 0.06).toFixed(2)}`;
    case 'gps': return searching ? '0,0' : '43.2380,76.9450';
    case 'mag': return `${Math.round(j(18, 2))},${Math.round(j(-4, 2))},${Math.round(j(42, 2))}`;
    case 'current': return `${j(3.92, 0.01).toFixed(2)},${Math.round(j(92, 4))}`;
    case 'uv': return `${j(0.4, 0.05).toFixed(2)}`;
    case 'gas': return `${Math.round(j(180, 6))}`;
    default: return null;
  }
}
