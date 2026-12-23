// Board model (nets, connectivity, voltages) + SVG renderer of the real WSO CanSat PCB from boards.json.
// Units: mm, origin top-left, y down. Layers are separate <g> groups so the inspector can toggle them.
import { CONFIG, netColor } from './config.js';
import { drawPart, PART_KIND } from './partsart.js';

export const SVGNS = 'http://www.w3.org/2000/svg';
export function S(tag, attrs = {}, parent = null, text = null) {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}
const r2 = (v) => Math.round(v * 1000) / 1000;

// ------------------------------------------------------------------------------------------------ model
export class BoardModel {
  constructor(raw) {
    this.raw = raw; this.id = raw.name; this.w = raw.w; this.h = raw.h;
    this.parts = new Map(); this.pads = []; this.padByKey = new Map();
    for (const p of raw.parts) {
      const part = { ref: p.ref, value: p.value, fp: p.fp, x: p.x, y: p.y, rot: p.rot, bbox: p.bbox, silk: p.silk, pads: [] };
      for (const d of p.pads) {
        const net = this.friendly(d.net, p.ref, d.n);
        const pad = { ...d, ref: p.ref, key: `${p.ref}:${d.n}`, kicad: d.net, net, label: this.padLabel(p.ref, d) };
        part.pads.push(pad); this.pads.push(pad); this.padByKey.set(pad.key, pad);
      }
      this.parts.set(p.ref, part);
    }
    this.segs = raw.segs.map((s, i) => ({ ...s, i, kicad: s.net, net: this.friendly(s.net) }));
    this.vias = raw.vias.map((v, i) => ({ ...v, i, kicad: v.net, net: this.friendly(v.net) }));
    this.nets = [...new Set(this.pads.map((p) => p.net).concat(this.segs.map((s) => s.net)))];
    this.buildGraph();
  }
  friendly(kicad, ref, n) {
    if (CONFIG.netMap[kicad]) return CONFIG.netMap[kicad];
    if (String(kicad).startsWith('unconnected')) return ref ? `NC:${ref}:${n}` : 'NC';
    return kicad;
  }
  padLabel(ref, d) {
    if (d.fn === 'SD0') return 'SDO';
    if (ref.startsWith('C')) { const elec = /CP_/.test(this.raw.parts.find((p) => p.ref === ref).fp); return elec ? (d.n === '1' ? '+' : '−') : d.n; }
    if (ref === 'J1') return d.n === '1' ? '+' : '−';
    if (ref === 'U1') return d.fn;
    return d.fn || d.n;
  }
  isNC(net) { return String(net).startsWith('NC'); }
  part(ref) { return this.parts.get(ref); }
  pad(key) { return this.padByKey.get(key); }
  padsOf(net) { return this.pads.filter((p) => p.net === net); }
  segsOf(net) { return this.segs.filter((s) => s.net === net); }
  viasOf(net) { return this.vias.filter((v) => v.net === net); }
  bboxOfPads(keys, pad = 1.2) {
    const ps = keys.map((k) => this.pad(k)).filter(Boolean); if (!ps.length) return null;
    return [Math.min(...ps.map((p) => p.x)) - pad, Math.min(...ps.map((p) => p.y)) - pad, Math.max(...ps.map((p) => p.x)) + pad, Math.max(...ps.map((p) => p.y)) + pad];
  }
  bboxOfNet(net) {
    const xs = [], ys = [];
    for (const p of this.padsOf(net)) { xs.push(p.x); ys.push(p.y); }
    for (const s of this.segsOf(net)) { xs.push(s.x1, s.x2); ys.push(s.y1, s.y2); }
    if (!xs.length) return null;
    return [Math.min(...xs) - 1.5, Math.min(...ys) - 1.5, Math.max(...xs) + 1.5, Math.max(...ys) + 1.5];
  }
  bboxOfParts(refs, pad = 0.6) {
    const bs = refs.map((r) => this.part(r)?.bbox).filter(Boolean); if (!bs.length) return null;
    return [Math.min(...bs.map((b) => b[0])) - pad, Math.min(...bs.map((b) => b[1])) - pad, Math.max(...bs.map((b) => b[2])) + pad, Math.max(...bs.map((b) => b[3])) + pad];
  }
  // connectivity graph per net: points merged by tolerance, pads and vias join points; used to orient flow animations
  buildGraph() {
    this.flow = {};
    for (const net of this.nets) {
      if (this.isNC(net) || net === 'GND') continue;
      const segs = this.segsOf(net); const pads = this.padsOf(net); const vias = this.viasOf(net);
      const pts = []; // {x,y,g}
      const node = (x, y) => {
        for (const p of pts) if (Math.hypot(p.x - x, p.y - y) < 0.12) return p;
        const p = { x, y, adj: [] }; pts.push(p); return p;
      };
      const edges = segs.map((s) => { const a = node(s.x1, s.y1), b = node(s.x2, s.y2); const e = { s, a, b, len: Math.hypot(s.x2 - s.x1, s.y2 - s.y1) }; a.adj.push(e); b.adj.push(e); return e; });
      // joints through pads / vias: link all points inside the same pad or via
      const groups = [...pads.map((p) => ({ x: p.x, y: p.y, r: Math.max(p.sx, p.sy) / 2 + 0.05, pad: p })), ...vias.map((v) => ({ x: v.x, y: v.y, r: v.d / 2 + 0.05 }))];
      for (const g of groups) {
        const inside = pts.filter((p) => Math.abs(p.x - g.x) <= g.r && Math.abs(p.y - g.y) <= g.r);
        g.pts = inside;
        for (let i = 1; i < inside.length; i++) { const e = { s: null, a: inside[0], b: inside[i], len: 0 }; inside[0].adj.push(e); inside[i].adj.push(e); }
      }
      const srcKey = CONFIG.netSource[net]; const src = groups.find((g) => g.pad && g.pad.key === srcKey) || groups.find((g) => g.pad);
      const dist = new Map(); const queue = [];
      for (const p of src?.pts || []) { dist.set(p, 0); queue.push(p); }
      if (!queue.length && pts.length) { dist.set(pts[0], 0); queue.push(pts[0]); }
      while (queue.length) { // Dijkstra-lite (small graphs)
        queue.sort((a, b) => dist.get(a) - dist.get(b)); const p = queue.shift();
        for (const e of p.adj) { const q = e.a === p ? e.b : e.a; const d = dist.get(p) + e.len; if (!dist.has(q) || d < dist.get(q) - 1e-6) { dist.set(q, d); queue.push(q); } }
      }
      this.flow[net] = edges.map((e) => {
        const da = dist.get(e.a) ?? 0, db = dist.get(e.b) ?? 0; const fwd = da <= db;
        return { seg: e.s, x1: fwd ? e.s.x1 : e.s.x2, y1: fwd ? e.s.y1 : e.s.y2, x2: fwd ? e.s.x2 : e.s.x1, y2: fwd ? e.s.y2 : e.s.y1, d0: Math.min(da, db) };
      });
      this.flow[net].reachable = [...dist.keys()].length;
    }
  }
  // voltage model for the multimeter lab (SPEC §3)
  voltage(net, st = {}) {
    const cell = st.cell ?? CONFIG.cell.v; const on = !!st.sw; const usb = !!st.usb;
    const v5 = usb ? 5.0 : on ? cell : 0;
    const v33 = v5 <= 0 ? 0 : Math.min(CONFIG.ldo.vout, Math.max(0, v5 - CONFIG.ldo.dropoutAt100mA));
    switch (net) {
      case 'BAT+': return usb && on ? 5.0 : cell;
      case '5V_PIN': return v5;
      case '3V3': return v33;
      case 'GND': return 0;
      case 'SDA': case 'SCL': case 'CS': return v33 > 0 ? v33 : 0; // idle high (pull-ups / CS idles high)
      case 'MISO': case 'MOSI': case 'SCK': return 0;
      default: return null; // NC: floating
    }
  }
  // which parts/pads a net talks to: list of "REF pin" labels, skipping capacitors
  endpoints(net) { return this.padsOf(net).map((p) => ({ ref: p.ref, label: p.label, key: p.key })); }
}

// ------------------------------------------------------------------------------------------------ renderer
export class BoardView {
  constructor(parent, model, opts = {}) {
    this.m = model; this.opts = opts;
    this.root = S('g', { class: 'board', 'data-board': model.id }, parent);
    this.flip = S('g', { class: 'b-flip' }, this.root); // mirrored for the back view
    const C = { ...CONFIG.pcb, ...CONFIG.pcbBy[model.id] }; const W = model.w, H = model.h; const id = 'b' + model.id;
    this.root.style.setProperty('--trkF', C.trkF); this.root.style.setProperty('--trkB', C.trkB);
    const defs = S('defs', {}, this.flip);
    const clip = S('clipPath', { id: id + 'clip' }, defs); S('rect', { x: 0, y: 0, width: W, height: H, rx: 0.5 }, clip);

    this.L = {};
    const layer = (name) => (this.L[name] = S('g', { class: 'L-' + name }, this.flip));
    // substrate
    const sub = layer('substrate');
    S('rect', { x: -0.2, y: -0.2, width: W + 0.4, height: H + 0.4, rx: 0.6, fill: C.edge }, sub);
    S('rect', { x: 0, y: 0, width: W, height: H, rx: 0.5, fill: C.gap, class: 'pcb' }, sub);
    // back copper + pour
    const bc = layer('copperB');
    S('path', { d: model.raw.pour['B.Cu'].join(''), fill: C.copper, class: 'pour pourB' }, bc);
    for (const s of model.segs) if (s.layer === 'B.Cu') S('line', { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, 'stroke-width': s.w, class: 'trk trkB', 'data-net': s.net }, bc);
    // front copper + pour
    const fc = layer('copperF');
    S('path', { d: model.raw.pour['F.Cu'].join(''), fill: C.copper, class: 'pour pourF' }, fc); // the real GND fill from KiCad
    for (const s of model.segs) if (s.layer === 'F.Cu') S('line', { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, 'stroke-width': s.w, class: 'trk trkF', 'data-net': s.net }, fc);
    // vias
    const vl = layer('vias');
    for (const v of model.vias) { S('circle', { cx: v.x, cy: v.y, r: v.d / 2 + 0.15, class: 'via', 'data-net': v.net }, vl); S('circle', { cx: v.x, cy: v.y, r: 0.15, fill: C.padHole }, vl); }
    // silkscreen
    const sl = layer('silk');
    for (const p of model.parts.values()) {
      const g = S('g', { 'data-silk': p.ref }, sl);
      for (const s of p.silk) silkPrim(s, g);
    }
    for (const tx of model.raw.texts || []) S('text', { x: tx.t === 'VCC' ? tx.x - 2 : tx.x, /* whole word under the module, no «CC» tail */ y: tx.y, class: 'silktxt', 'font-size': 1.1, 'text-anchor': 'middle' }, sl, tx.t);
    S('path', { d: model.raw.logo.d, class: 'silklogo', 'fill-rule': 'evenodd' }, sl); // Rocket Rise Engineering logo from the KiCad file
    for (const p of model.parts.values()) {
      const rr = model.raw.refs?.[p.ref]; // printed position; the modules' own labels would be hidden under the parts
      if (rr && !p.ref.startsWith('U')) { S('text', { x: rr.x, y: rr.y + 0.4, class: 'silkref', 'font-size': 1.25, 'text-anchor': 'middle' }, sl, p.ref); continue; }
      const [x0, y0, x1] = p.bbox; const ty = p.ref === 'J1' || p.ref === 'SW1' ? p.bbox[3] + 1.3 : y0 - 0.5;
      S('text', { x: p.ref === 'U4' ? 27.5 : (x0 + x1) / 2, y: Math.max(1.6, ty), class: 'silkref', 'font-size': 1.15, 'text-anchor': 'middle' }, sl, p.ref);
    }
    // pads (THT: on both sides)
    const pl = layer('pads');
    for (const p of model.pads) {
      const g = S('g', { class: 'pad', 'data-pad': p.key, 'data-net': p.net }, pl);
      if (p.shape === 'rect') S('rect', { x: p.x - p.sx / 2, y: p.y - p.sy / 2, width: p.sx, height: p.sy, class: 'cu' }, g);
      else if (p.shape === 'roundrect') S('rect', { x: p.x - p.sx / 2, y: p.y - p.sy / 2, width: p.sx, height: p.sy, rx: Math.min(p.sx, p.sy) * 0.25, class: 'cu' }, g);
      else if (p.shape === 'oval') S('rect', { x: p.x - p.sx / 2, y: p.y - p.sy / 2, width: p.sx, height: p.sy, rx: Math.min(p.sx, p.sy) / 2, class: 'cu' }, g);
      else S('circle', { cx: p.x, cy: p.y, r: p.sx / 2, class: 'cu' }, g);
      S('circle', { cx: p.x, cy: p.y, r: p.drill / 2, class: 'drill' }, g);
    }
    // mounting holes
    const hl = layer('holes');
    for (const h of model.raw.holes) { S('circle', { cx: h.x, cy: h.y, r: h.r + 0.55, class: 'hole-ring' }, hl); S('circle', { cx: h.x, cy: h.y, r: h.r, class: 'hole' }, hl); }
    // solder joints (back view)
    this.L.joints = S('g', { class: 'L-joints' }, this.flip);
    // component bodies
    const pa = layer('parts'); this.partEls = new Map();
    for (const p of model.parts.values()) { const g = drawPart(pa, p, model); this.partEls.set(p.ref, g); }
    // pin labels (shown when zoomed in)
    const lb = layer('labels');
    for (const p of model.pads) {
      if (p.ref.startsWith('C') || p.ref === 'SW1') continue;
      const part = model.part(p.ref); const cx = (part.bbox[0] + part.bbox[2]) / 2; const cy = (part.bbox[1] + part.bbox[3]) / 2;
      let dx = 0, dy = 0, anchor = 'middle';
      if (p.ref === 'U1') { dx = p.x < cx ? 1.25 : -1.25; anchor = p.x < cx ? 'start' : 'end'; }
      else if (p.ref === 'U3' || p.ref === 'U4') { dx = p.x < cx ? 1.15 : -1.15; anchor = p.x < cx ? 'start' : 'end'; }
      else if (p.ref === 'J1') { dy = 2.35; }
      else { dy = p.y > cy ? -1.35 : 1.75; }
      const txt = p.ref === 'U1' ? p.label.replace('GPIO', '') : p.label;
      S('text', { x: r2(p.x + dx), y: r2(p.y + dy + 0.35), 'text-anchor': anchor, class: 'pinlbl', 'font-size': p.ref === 'U1' ? 0.95 : 0.85, 'data-for': p.key }, lb, txt);
    }
    // overlays: net highlight, flow, markers, probes, hit targets
    this.L.hl = S('g', { class: 'L-hl' }, this.flip);
    this.L.flow = S('g', { class: 'L-flow' }, this.flip);
    this.L.marks = S('g', { class: 'L-marks' }, this.flip);
    this.L.probes = S('g', { class: 'L-probes' }, this.root); // not mirrored text
    this.view = 'front'; this.setView('front');
    this.sw = false; this.setSwitch(false);
  }
  // ---- views and layers
  setView(v) {
    this.view = v; const back = v === 'back';
    this.flip.setAttribute('transform', back ? `translate(${this.m.w} 0) scale(-1 1)` : '');
    this.root.classList.toggle('v-back', back);
    this.root.classList.toggle('v-xray', v === 'xray');
  }
  setLayer(name, on) { this.L[name]?.classList.toggle('off', !on); }
  layerOn(name) { return !this.L[name]?.classList.contains('off'); }
  showParts(refs) { // null = all
    for (const [ref, g] of this.partEls) g.classList.toggle('absent', !!refs && !refs.has(ref));
  }
  partEl(ref) { return this.partEls.get(ref); }
  setSwitch(on) { this.sw = !!on; const g = this.partEls.get('SW1'); g?.classList.toggle('on', this.sw); }
  setLed(on) { this.partEls.get('U1')?.classList.toggle('led-on', !!on); }
  setPower(on) { this.root.classList.toggle('powered', !!on); }
  // world coords of a board point (respecting mirror)
  toWorld(x, y) { return this.view === 'back' ? [this.m.w - x, y] : [x, y]; }
  bboxWorld(b) { if (!b) return null; if (this.view !== 'back') return b; return [this.m.w - b[2], b[1], this.m.w - b[0], b[3]]; }
  // ---- highlighting
  clearHL() { this.L.hl.innerHTML = ''; this.L.flow.innerHTML = ''; this.root.classList.remove('dimcu'); }
  highlightNet(net, { flow = false, color = null, dim = true, reverse = false, speed = 1 } = {}) {
    const col = color || netColor(net); const m = this.m; const g = S('g', { class: 'hlnet', 'data-net': net }, this.L.hl);
    if (dim) this.root.classList.add('dimcu');
    for (const s of m.segsOf(net)) S('line', { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, 'stroke-width': s.w + 0.75, class: 'hlcase' }, g); // keeps red/orange nets readable on the red board
    for (const p of m.padsOf(net)) S('circle', { cx: p.x, cy: p.y, r: Math.max(p.sx, p.sy) / 2 + 0.35, 'stroke-width': 0.85, class: 'hlcase' }, g);
    for (const s of m.segsOf(net)) S('line', { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, stroke: col, 'stroke-width': s.w + 0.25, class: 'hlseg' + (s.layer === 'B.Cu' ? ' back' : ''), 'stroke-linecap': 'round' }, g);
    for (const v of m.viasOf(net)) S('circle', { cx: v.x, cy: v.y, r: v.d / 2 + 0.35, fill: 'none', stroke: col, 'stroke-width': 0.3, class: 'hlvia' }, g);
    for (const p of m.padsOf(net)) S('circle', { cx: p.x, cy: p.y, r: Math.max(p.sx, p.sy) / 2 + 0.35, fill: 'none', stroke: col, 'stroke-width': 0.35, class: 'hlpad' }, g);
    if (flow && m.flow[net]) {
      const fg = S('g', { class: 'flownet' + (reverse ? ' rev' : ''), style: `--fs:${(1.2 / speed).toFixed(2)}s` }, this.L.flow);
      for (const f of m.flow[net]) {
        const off = -(f.d0 % 2.4);
        S('line', { x1: f.x1, y1: f.y1, x2: f.x2, y2: f.y2, stroke: '#fff', 'stroke-width': Math.max(0.22, (f.seg?.w || 0.3) * 0.55), 'stroke-dasharray': '0.7 1.7', 'stroke-dashoffset': off.toFixed(2), 'stroke-linecap': 'round', class: 'flowseg' }, fg);
      }
    }
    return g;
  }
  // pulse rings for tap targets / markers (board coords)
  clearMarks() { this.L.marks.innerHTML = ''; }
  mark(x, y, { r = 1.3, cls = '', label = null } = {}) {
    const g = S('g', { class: 'mk ' + cls, transform: `translate(${x} ${y})` }, this.L.marks);
    S('circle', { r, class: 'mk-ring' }, g); S('circle', { r, class: 'mk-pulse' }, g);
    if (label) { const t = S('text', { y: -r - 0.6, 'text-anchor': 'middle', class: 'mk-lbl', transform: this.view === 'back' ? 'scale(-1 1)' : '' }, g, label); t.setAttribute('font-size', 1.2); }
    return g;
  }
  markRect(b, cls = '') { return S('rect', { x: b[0], y: b[1], width: b[2] - b[0], height: b[3] - b[1], rx: 0.8, class: 'mk-rect ' + cls }, this.L.marks); }
  markPad(key, opts = {}) { const p = this.m.pad(key); if (!p) return null; const g = this.mark(p.x, p.y, { r: Math.max(p.sx, p.sy) / 2 + 0.5, ...opts }); g.dataset.pad = key; return g; }
  // ---- multimeter probes: lines from off-board to the pad (world coords; drawn in root so they are not mirrored)
  setProbe(color, key) {
    const old = this.L.probes.querySelector(`[data-probe="${color}"]`); old?.remove();
    if (!key) return;
    const p = this.m.pad(key); if (!p) return; const [x, y] = this.toWorld(p.x, p.y);
    const g = S('g', { 'data-probe': color, class: 'probe ' + color }, this.L.probes);
    const ox = color === 'red' ? 1 : -1; const tx = x + ox * 9, ty = y - 14;
    S('line', { x1: tx, y1: ty, x2: x + ox * 1.2, y2: y - 1.6, class: 'probe-body' }, g);
    S('line', { x1: x + ox * 1.2, y1: y - 1.6, x2: x, y2: y, class: 'probe-tip' }, g);
    S('circle', { cx: x, cy: y, r: 0.45, class: 'probe-dot' }, g);
  }
  // ---- solder joints
  clearJoints() { this.L.joints.innerHTML = ''; }
  setJoint(key, kind) { // kind: null | 'good' | 'cold' | 'hot'
    this.L.joints.querySelector(`[data-j="${key}"]`)?.remove(); if (!kind) return;
    const p = this.m.pad(key); if (!p) return; const r = Math.max(p.sx, p.sy) / 2 + 0.1;
    const g = S('g', { class: 'joint ' + kind, 'data-j': key }, this.L.joints);
    S('circle', { cx: p.x, cy: p.y, r, class: 'j-base' }, g);
    S('circle', { cx: p.x - r * 0.25, cy: p.y - r * 0.3, r: r * 0.35, class: 'j-shine' }, g);
    S('circle', { cx: p.x, cy: p.y, r: 0.22, class: 'j-pin' }, g);
  }
  setBridge(k1, k2) {
    const a = this.m.pad(k1), b = this.m.pad(k2); if (!a || !b) return;
    S('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: 'j-bridge', 'data-j': 'bridge' }, this.L.joints);
  }
  setPins(keys) { // protruding pin ends on the back side
    for (const k of keys) { const p = this.m.pad(k); if (p) S('circle', { cx: p.x, cy: p.y, r: 0.3, class: 'pin-end', 'data-pin': k }, this.L.joints); }
  }
  // nearest pad to a board point (for forgiving taps)
  pickPad(x, y, filter = null, maxD = 1.7) {
    let best = null, bd = maxD;
    for (const p of this.m.pads) { if (filter && !filter(p)) continue; const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  pickPart(x, y) {
    let best = null, area = Infinity;
    for (const p of this.m.parts.values()) { const b = p.bbox; if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) { const a = (b[2] - b[0]) * (b[3] - b[1]); if (a < area) { area = a; best = p; } } }
    return best;
  }
}

function silkPrim(s, g) {
  const pt = (k) => s.p.find((q) => q[0] === k);
  if (s.k === 'line') { const a = pt('start'), b = pt('end'); S('line', { x1: a[1], y1: a[2], x2: b[1], y2: b[2], class: 'silk' }, g); }
  else if (s.k === 'rect') { const a = pt('start'), b = pt('end'); S('rect', { x: Math.min(a[1], b[1]), y: Math.min(a[2], b[2]), width: Math.abs(b[1] - a[1]), height: Math.abs(b[2] - a[2]), class: 'silk' }, g); }
  else if (s.k === 'circle') { const c = pt('center'), e = pt('end'); S('circle', { cx: c[1], cy: c[2], r: Math.hypot(e[1] - c[1], e[2] - c[2]), class: 'silk' }, g); }
  else if (s.k === 'arc') { const a = pt('start'), m = pt('mid'), b = pt('end'); S('path', { d: arcPath(a, m, b), class: 'silk' }, g); }
  else if (s.k === 'poly') { S('polygon', { points: s.p.map((q) => q[1] + ',' + q[2]).join(' '), class: 'silk' }, g); }
}
function arcPath(a, m, b) {
  const [x1, y1] = [a[1], a[2]], [x2, y2] = [m[1], m[2]], [x3, y3] = [b[1], b[2]];
  const d = 2 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2)); if (Math.abs(d) < 1e-9) return `M${x1} ${y1}L${x3} ${y3}`;
  const ux = ((x1 * x1 + y1 * y1) * (y2 - y3) + (x2 * x2 + y2 * y2) * (y3 - y1) + (x3 * x3 + y3 * y3) * (y1 - y2)) / d;
  const uy = ((x1 * x1 + y1 * y1) * (x3 - x2) + (x2 * x2 + y2 * y2) * (x1 - x3) + (x3 * x3 + y3 * y3) * (x2 - x1)) / d;
  const r = Math.hypot(x1 - ux, y1 - uy); const cross = (x2 - x1) * (y3 - y1) - (y2 - y1) * (x3 - x1);
  return `M${x1} ${y1}A${r} ${r} 0 0 ${cross > 0 ? 1 : 0} ${x3} ${y3}`;
}
export { PART_KIND };
