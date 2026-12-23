// «Осмотр платы» — free inspector of both real boards: pan/zoom, layer toggles, net list (tap → highlight and
// from → to), tap a part → encyclopedia card, tap a pad → name, net, voltage, what it talks to.
import { CONFIG, NET_ORDER, netColor } from './config.js';
import { t, num, L } from './i18n.js';
import { freeRect } from './camera.js';
import { netName } from './tasks.js';
import { PART_CATALOG } from './partsart.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Inspector {
  constructor(eng) { this.e = eng; this.el = document.getElementById('inspector'); this.sw = true; }
  open() {
    const e = this.e; this.el.classList.remove('hidden'); e.view.setSwitch(this.sw); e.view.setPower(this.sw);
    this.render(); this.fit();
    const ptrs = new Map(); let pan = null, pinch = null;
    e.modeInput = {
      down: (ev) => { ptrs.set(ev.pointerId, [ev.clientX, ev.clientY]); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) }; pan = null; } else pan = [ev.clientX, ev.clientY]; },
      move: (ev) => {
        if (!ptrs.has(ev.pointerId)) return; ptrs.set(ev.pointerId, [ev.clientX, ev.clientY]);
        if (pinch && ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); e.cam.zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / pinch.d); pinch.d = d; return; }
        if (pan) { e.cam.pan(ev.clientX - pan[0], ev.clientY - pan[1]); pan = [ev.clientX, ev.clientY]; }
      },
      up: (ev) => { ptrs.delete(ev.pointerId); if (ptrs.size < 2) pinch = null; if (!ptrs.size) pan = null; },
      wheel: (ev) => e.cam.zoomAt(ev.clientX, ev.clientY, ev.deltaY < 0 ? 1.15 : 1 / 1.15),
      tap: (x, y) => this.tap(x, y),
      resize: () => this.fit(),
    };
  }
  close() { this.el.classList.add('hidden'); this.el.innerHTML = ''; this.e.modeInput = null; }
  fit() {
    const e = this.e; const r = this.el.getBoundingClientRect(); const top = document.getElementById('topbar').getBoundingClientRect();
    const fr = freeRect([{ x: r.left, y: r.top, w: r.width, h: r.height }, { x: 0, y: 0, w: innerWidth, h: top.bottom }], innerWidth, innerHeight, 36 / 90);
    e.cam.focus([-1, -1, e.model.w + 1, e.model.h + 1], fr, { instant: true, pad: 0.03 });
  }
  render() {
    const e = this.e; const m = e.model; const v = e.view;
    const nets = NET_ORDER.filter((n) => m.nets.includes(n));
    this.el.innerHTML = `<div class="panel insp"><div class="ip-h"><span class="eyebrow">${esc(t('insp.title'))}</span></div>
      <div class="seg small"><button data-b="bh1750">${esc(t('board.bh1750'))}</button><button data-b="mpu6050">${esc(t('board.mpu6050'))}</button></div>
      <div class="seg small views"><button data-v="front">${esc(t('lab.layers.front'))}</button><button data-v="back">${esc(t('lab.layers.back'))}</button><button data-v="xray">${esc(t('lab.layers.xray'))}</button></div>
      <div class="toggles">${['parts', 'silk', 'labels', 'copperF', 'copperB'].map((k) => `<label><input type="checkbox" data-l="${k}" ${v.layerOn(k) ? 'checked' : ''}><span>${esc(t('lab.layers.' + k))}</span></label>`).join('')}
      <label><input type="checkbox" data-sw ${this.sw ? 'checked' : ''}><span>${esc(t('insp.power'))}</span></label></div>
      <div class="sub">${esc(t('insp.nets'))}</div><div class="netbtns">${nets.map((n) => `<button data-net="${n}" style="--nc:${netColor(n)}"><i></i>${esc(netName(n))}</button>`).join('')}</div>
      <div class="ip-info"><p class="muted">${esc(t('insp.tap'))}</p></div></div>`;
    const q = (s) => this.el.querySelectorAll(s);
    q('[data-b]').forEach((b) => { b.setAttribute('aria-pressed', b.dataset.b === e.boardId ? 'true' : 'false'); b.addEventListener('click', () => { e.setBoard(b.dataset.b); e.view.setSwitch(this.sw); e.view.setPower(this.sw); this.render(); this.fit(); }); });
    q('[data-v]').forEach((b) => { b.setAttribute('aria-pressed', b.dataset.v === v.view ? 'true' : 'false'); b.addEventListener('click', () => { e.audio.click(); v.setView(b.dataset.v); this.render(); }); });
    q('[data-l]').forEach((x) => x.addEventListener('change', () => v.setLayer(x.dataset.l, x.checked)));
    q('[data-sw]').forEach((x) => x.addEventListener('change', () => { this.sw = x.checked; v.setSwitch(this.sw); v.setPower(this.sw); e.audio.switchClick(); }));
    q('[data-net]').forEach((b) => b.addEventListener('click', () => { e.audio.click(); this.showNet(b.dataset.net); }));
  }
  showNet(net, key = null) {
    const e = this.e, m = e.model, v = e.view; v.clearHL(); v.highlightNet(net, { flow: !m.isNC(net) });
    this.el.querySelectorAll('[data-net]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.net === net ? 'true' : 'false'));
    const vv = m.voltage(net, { sw: this.sw }); const ends = m.endpoints(net);
    this.info(`<h4><i class="chip" style="background:${m.isNC(net) ? 'transparent' : netColor(net)}"></i>${esc(netName(net))}</h4>
      <p>${esc(t('insp.voltage'))}: <b>${vv == null ? esc(t('mm.float')) : num(vv, 2) + ' ' + t('u.V')}</b></p>
      <p>${esc(t('insp.fromTo'))}: ${ends.map((p) => `<span class="pill2${p.key === key ? ' cur' : ''}">${esc(p.ref)} · ${esc(p.label)}</span>`).join(' ')}</p>
      <p class="muted">${esc(t('insp.net.' + (m.isNC(net) ? 'NC' : net)))}</p>`);
  }
  tap(x, y) {
    const e = this.e, m = e.model; const p = e.view.pickPad(x, y, null, 1.0);
    if (p) { this.showNet(p.net, p.key); const info = this.el.querySelector('.ip-info'); info.insertAdjacentHTML('afterbegin', `<div class="eyebrow">${esc(p.ref)} · ${esc(p.label)}</div>`); e.view.clearMarks(); e.view.markPad(p.key, { cls: 'target' }); return; }
    const part = e.view.pickPart(x, y); if (!part) return;
    const id = part.ref === 'U2' ? CONFIG.boards[e.boardId].sensorId : PART_CATALOG[part.ref]; const mod = id && e.catalog.byId.get(id);
    e.view.clearMarks(); e.view.markRect(part.bbox, 'target'); e.audio.click();
    this.info(`<div class="eyebrow">${esc(part.ref)} · ${esc(part.value)}</div><h4>${esc(t('part.' + (part.ref.startsWith('C') ? (/CP_/.test(part.fp) ? 'elec' : 'cer') : { J1: 'jst', SW1: 'switch', U1: 'esp32', U3: 'bmp280', U2: 'sensor', U4: 'sd' }[part.ref])))}</h4>
      <p>${esc(t('insp.part.' + part.ref + (part.ref === 'U2' ? '.' + e.boardId : '')))}</p>${mod ? `<button class="btn small" id="ipCard">${esc(t('insp.card'))}</button>` : ''}`);
    this.el.querySelector('#ipCard')?.addEventListener('click', () => e.ui.openEncyclopedia(id));
  }
  info(html) { const el = this.el.querySelector('.ip-info'); if (el) el.innerHTML = html; }
}
