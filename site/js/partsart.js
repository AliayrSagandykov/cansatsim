// Procedural top-view illustrations of the parts on the real board (board coords, mm).
// Recognisable, not photographic: ESP32-C3 SuperMini with USB-C, chip, crystal, antenna, BOOT/RST, LED, LDO;
// purple/blue breakouts with chip and labelled header; SD module with the card; electrolytic cans with the minus
// stripe; yellow ceramic discs; slide switch with the lever; white JST.
import { S } from './board.js';

// what kind of part each reference is (used by assembly + encyclopedia mapping)
export const PART_KIND = { J1: 'jst', SW1: 'switch', U1: 'esp32', C1: 'elec', C4: 'elec', C2: 'cer', C3: 'cer', U3: 'bmp280', U2: 'sensor', U4: 'sd' };
// encyclopedia/catalog id of each board part (U2 depends on the board)
export const PART_CATALOG = { J1: 'cell_18650', SW1: 'ss12d00', U1: 'esp32c3_supermini', U3: 'bmp280', U4: 'microsd_3v3' };

// feature zones of the SuperMini (absolute board coords, both boards identical)
export const U1_FEATURES = {
  usb: [10.0, 9.7, 18.96, 17.2], boot: [8.2, 18.4, 10.6, 21.0], rst: [18.4, 18.4, 20.8, 21.0], ldo: [11.1, 18.5, 13.6, 20.2],
  led: [15.0, 18.6, 16.8, 19.9], chip: [12.0, 21.4, 17.0, 26.4], xtal: [17.7, 22.4, 20.3, 24.6], ant: [9.6, 28.4, 19.4, 32.6],
};

export function drawPart(parent, p, model) {
  const g = S('g', { class: 'part k-' + (PART_KIND[p.ref] || 'x'), 'data-part': p.ref }, parent);
  const fn = ART[PART_KIND[p.ref]] || ART.box; fn(g, p, model);
  return g;
}
const pads = (p) => p.pads;
const R = (g, x0, y0, x1, y1, a = {}) => S('rect', { x: Math.min(x0, x1), y: Math.min(y0, y1), width: Math.abs(x1 - x0), height: Math.abs(y1 - y0), ...a }, g);
const T = (g, x, y, txt, size, a = {}) => S('text', { x, y, 'font-size': size, 'text-anchor': 'middle', ...a }, g, txt);
const headerPins = (g, p) => { for (const d of pads(p)) { S('rect', { x: d.x - 0.5, y: d.y - 0.5, width: 1, height: 1, rx: 0.15, class: 'hdr-pin' }, g); } };

const ART = {
  box(g, p) { const b = p.bbox; R(g, b[0], b[1], b[2], b[3], { class: 'body-dark', rx: 0.6 }); },
  jst(g, p) {
    R(g, 9.04, 1.89, 15.16, 6.61, { rx: 0.35, class: 'jst-body' });
    R(g, 9.6, 2.45, 14.6, 5.4, { rx: 0.2, class: 'jst-cavity' });
    // the key: two slots in the wall facing the board edge side (y≈6.6) — the plug enters one way only
    R(g, 10.0, 5.9, 10.8, 6.61, { class: 'jst-key' }); R(g, 13.4, 5.9, 14.2, 6.61, { class: 'jst-key' });
    for (const d of pads(p)) R(g, d.x - 0.3, d.y - 0.3, d.x + 0.3, d.y + 0.3, { class: 'jst-pin' });
    T(g, 11.1, 2.25, '+', 0.9, { class: 'jst-mark' });
  },
  switch(g, p) {
    R(g, 20.14, 2.05, 28.94, 5.95, { rx: 0.3, class: 'sw-shell' });
    R(g, 21.0, 3.2, 28.1, 4.8, { rx: 0.4, class: 'sw-slot' });
    const lev = S('g', { class: 'sw-lever' }, g);
    R(lev, 23.0, 2.9, 26.1, 5.1, { rx: 0.35, class: 'sw-knob' });
    for (let i = 0; i < 4; i++) S('line', { x1: 23.6 + i * 0.6, y1: 3.2, x2: 23.6 + i * 0.6, y2: 4.8, class: 'sw-grip' }, lev);
    T(g, 21.0, 6.9, 'ON', 0.8, { class: 'sw-lbl on-lbl' }); T(g, 28.1, 6.9, 'OFF', 0.8, { class: 'sw-lbl off-lbl' });
  },
  esp32(g, p) {
    const F = U1_FEATURES;
    R(g, 5.48, 10.47, 23.48, 32.97, { rx: 0.9, class: 'esp-pcb' });
    // castellated / through-hole pin rings
    for (const d of pads(p)) S('circle', { cx: d.x, cy: d.y, r: 0.78, class: 'esp-ring' }, g);
    // USB-C
    R(g, F.usb[0], F.usb[1], F.usb[2], F.usb[3], { rx: 1.4, class: 'usb-shell' });
    R(g, F.usb[0] + 1.4, F.usb[1] + 0.4, F.usb[2] - 1.4, F.usb[1] + 2.4, { rx: 0.9, class: 'usb-mouth' });
    T(g, (F.usb[0] + F.usb[2]) / 2, F.usb[3] - 1.4, 'USB-C', 1.05, { class: 'chip-lbl' });
    // buttons
    for (const [k, lbl] of [['boot', 'BOOT'], ['rst', 'RST']]) {
      const b = F[k]; R(g, b[0], b[1], b[2], b[3], { rx: 0.3, class: 'btn-base' });
      S('circle', { cx: (b[0] + b[2]) / 2, cy: (b[1] + b[3]) / 2, r: 0.75, class: 'btn-cap' }, g);
      T(g, (b[0] + b[2]) / 2, b[3] + 0.9, lbl, 0.7, { class: 'esp-silk' });
    }
    // LDO (SOT-23-5)
    R(g, F.ldo[0], F.ldo[1], F.ldo[2], F.ldo[3], { rx: 0.15, class: 'ic-body' });
    for (let i = 0; i < 3; i++) R(g, F.ldo[0] + 0.35 + i * 0.85, F.ldo[3], F.ldo[0] + 0.75 + i * 0.85, F.ldo[3] + 0.35, { class: 'ic-leg' });
    T(g, (F.ldo[0] + F.ldo[2]) / 2, F.ldo[1] - 0.3, 'LDO', 0.7, { class: 'esp-silk' });
    // LED (GPIO8, blue)
    R(g, F.led[0], F.led[1], F.led[2], F.led[3], { rx: 0.2, class: 'led-body' });
    S('circle', { cx: (F.led[0] + F.led[2]) / 2, cy: (F.led[1] + F.led[3]) / 2, r: 1.9, class: 'led-glow' }, g);
    // the ESP32-C3 chip (QFN)
    R(g, F.chip[0], F.chip[1], F.chip[2], F.chip[3], { rx: 0.25, class: 'ic-body' });
    for (let i = 0; i < 8; i++) {
      const o = F.chip[0] + 0.45 + i * 0.58;
      R(g, o, F.chip[1] - 0.18, o + 0.25, F.chip[1], { class: 'ic-leg' }); R(g, o, F.chip[3], o + 0.25, F.chip[3] + 0.18, { class: 'ic-leg' });
    }
    S('circle', { cx: F.chip[0] + 0.6, cy: F.chip[1] + 0.6, r: 0.22, class: 'ic-dot' }, g);
    T(g, 14.5, 23.8, 'ESP32', 0.95, { class: 'chip-lbl' }); T(g, 14.5, 25.1, '-C3', 0.95, { class: 'chip-lbl' });
    // crystal 40 MHz
    R(g, F.xtal[0], F.xtal[1], F.xtal[2], F.xtal[3], { rx: 0.25, class: 'xtal' });
    T(g, (F.xtal[0] + F.xtal[2]) / 2, F.xtal[3] + 0.85, '40M', 0.65, { class: 'esp-silk' });
    // ceramic chip antenna + keep-out
    R(g, F.ant[0], F.ant[1], F.ant[2], F.ant[3], { rx: 0.3, class: 'ant-keep' });
    R(g, 11.6, 29.6, 17.4, 31.4, { rx: 0.25, class: 'ant-chip' });
    T(g, 14.5, 32.3, 'ANT', 0.7, { class: 'esp-silk' });
  },
  elec(g, p) {
    const a = pads(p)[0], b = pads(p)[1]; const cx = (a.x + b.x) / 2, cy = a.y; const r = 3.15;
    S('circle', { cx, cy, r, class: 'elec-can' }, g);
    // minus stripe on the side of pad 2
    const clipId = 'cl' + p.ref + Math.random().toString(36).slice(2, 6);
    const cp = S('clipPath', { id: clipId }, g); S('circle', { cx, cy, r }, cp);
    R(g, cx + 1.4, cy - r, cx + r, cy + r, { class: 'elec-stripe', 'clip-path': `url(#${clipId})` });
    T(g, cx + 2.25, cy - 0.9, '−', 1.3, { class: 'elec-minus' }); T(g, cx + 2.25, cy + 1.6, '−', 1.3, { class: 'elec-minus' });
    S('circle', { cx, cy, r: 2.2, class: 'elec-top' }, g);
    S('path', { d: `M${cx - 1.2} ${cy}h2.4M${cx} ${cy - 1.2}v2.4`, class: 'elec-vent' }, g);
    T(g, cx - 0.5, cy + 2.7, '220µ', 0.7, { class: 'elec-txt' });
  },
  cer(g, p) {
    const a = pads(p)[0], b = pads(p)[1]; const cx = (a.x + b.x) / 2, cy = a.y;
    R(g, cx - 1.9, cy - 1.3, cx + 1.9, cy + 1.3, { rx: 1.2, class: 'cer-body' });
    T(g, cx, cy + 0.38, '104', 1.0, { class: 'cer-txt' });
  },
  bmp280(g, p) {
    const b = p.bbox; R(g, b[0], b[1], b[2], b[3], { rx: 0.7, class: 'mod-purple' });
    headerPins(g, p);
    S('circle', { cx: b[2] - 2.1, cy: (b[1] + b[3]) / 2 + 4.3, r: 1.3, class: 'mod-hole' }, g);
    R(g, 28.6, 74.8, 31.0, 77.3, { rx: 0.2, class: 'metal' }); S('circle', { cx: 29.2, cy: 75.4, r: 0.18, class: 'ic-dot' }, g);
    T(g, 29.8, 79.2, 'BMP280', 0.85, { class: 'mod-silk' });
    R(g, 26.2, 70.6, 27.4, 71.3, { class: 'smd-r' }); R(g, 26.2, 72.2, 27.4, 72.9, { class: 'smd-r' });
    for (const d of pads(p)) T(g, d.x + 1.35, d.y + 0.3, d.label, 0.75, { class: 'mod-silk', 'text-anchor': 'start' });
  },
  sensor(g, p, model) {
    const b = p.bbox; R(g, b[0], b[1], b[2], b[3], { rx: 0.7, class: 'mod-blue' });
    headerPins(g, p);
    if (model.id === 'bh1750') {
      S('circle', { cx: 7.4, cy: 70.5, r: 1.3, class: 'mod-hole' }, g); S('circle', { cx: 16.8, cy: 70.5, r: 1.3, class: 'mod-hole' }, g);
      R(g, 10.6, 73.2, 13.8, 75.0, { rx: 0.2, class: 'ic-body' }); R(g, 11.6, 73.5, 12.8, 74.7, { rx: 0.15, class: 'light-window' });
      T(g, 12.2, 77.2, 'BH1750', 0.9, { class: 'mod-silk' }); T(g, 12.2, 82.4, 'GY-302', 0.8, { class: 'mod-silk' });
      R(g, 7.0, 78.2, 8.6, 79.0, { class: 'smd-r' }); R(g, 15.8, 78.2, 17.4, 79.0, { class: 'smd-r' });
      for (const d of pads(p)) T(g, d.x, d.y - 1.4, d.label, 0.7, { class: 'mod-silk' });
    } else {
      S('circle', { cx: 3.4, cy: 81.6, r: 1.3, class: 'mod-hole' }, g); S('circle', { cx: 19.0, cy: 81.6, r: 1.3, class: 'mod-hole' }, g);
      R(g, 9.2, 75.2, 13.2, 79.2, { rx: 0.2, class: 'ic-body' }); S('circle', { cx: 9.7, cy: 75.7, r: 0.2, class: 'ic-dot' }, g);
      T(g, 11.2, 80.6, 'MPU-6050', 0.85, { class: 'mod-silk' }); T(g, 11.2, 82.6, 'GY-521', 0.8, { class: 'mod-silk' });
      R(g, 15.2, 74.6, 17.4, 76.2, { class: 'ic-body' }); R(g, 5.0, 74.8, 6.0, 75.6, { class: 'led-red' });
      S('path', { d: 'M16.2 79.6v-2.4M15.4 78.1l0.8-0.9 0.8 0.9M16.2 79.6h2.4M17.6 78.8l0.9 0.8-0.9 0.8', class: 'axis' }, g);
      T(g, 16.0, 76.9, 'Y', 0.7, { class: 'mod-silk' }); T(g, 19.3, 79.9, 'X', 0.7, { class: 'mod-silk' });
      for (const d of pads(p)) T(g, d.x, d.y + 2.0, d.label, 0.62, { class: 'mod-silk' });
    }
  },
  sd(g, p) {
    // outline from the KiCad footprint: module 14.69–32.47, socket and card stick out to the left, below the logo
    R(g, 14.69, 47.9, 32.47, 65.68, { rx: 0.4, class: 'mod-blue' });
    headerPins(g, p);
    R(g, 12.15, 50.44, 22.31, 63.14, { rx: 0.3, class: 'sd-socket' });
    for (let i = 0; i < 3; i++) S('line', { x1: 15.5 + i * 2.4, y1: 50.7, x2: 15.5 + i * 2.4, y2: 62.9, class: 'sd-rib' }, g);
    R(g, 4.53, 51.08, 13.4, 62.5, { rx: 0.5, class: 'sd-card' });
    T(g, 9.0, 57.1, 'microSD', 1.0, { class: 'sd-txt', transform: 'rotate(-90 9.0 56.8)' });
    R(g, 24.0, 55.2, 26.4, 58.4, { rx: 0.15, class: 'smd-r' });
    for (const d of pads(p)) T(g, d.x - 1.3, d.y + 0.3, d.label, 0.72, { class: 'mod-silk', 'text-anchor': 'end' });
  },
};

// a standalone SVG thumbnail of one part (for the assembly tray); rot 0/180
export function partThumb(model, ref, rot = 0) {
  const p = model.part(ref); const b = p.bbox; const pad = 0.8;
  const w = b[2] - b[0] + 2 * pad, h = b[3] - b[1] + 2 * pad;
  const svg = S('svg', { viewBox: `${b[0] - pad} ${b[1] - pad} ${w} ${h}`, class: 'thumb board-art' });
  const g = S('g', { transform: rot ? `rotate(${rot} ${(b[0] + b[2]) / 2} ${(b[1] + b[3]) / 2})` : '' }, svg);
  for (const d of p.pads) S('circle', { cx: d.x, cy: d.y, r: 0.5, class: 'thumb-pin' }, g);
  drawPart(g, p, model);
  return svg;
}
