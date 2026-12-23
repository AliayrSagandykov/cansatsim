// Top-view illustration of a catalog module, generated from its catalog entry (look + pins).
// Units: millimetres (1 user unit = 1 mm), origin at the module's top-left corner. Shared by the Builder bench
// and the encyclopedia cards. Pins sit on the declared side in physical order at the module's pitch.
const NS = 'http://www.w3.org/2000/svg';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const INSET = 1.35;

export function pinPos(m, p) {
  const { w, h } = m.look; const pitch = m.pitch || 2.54;
  const same = m.pins.filter((q) => q.side === p.side); const n = same.length;
  const along = (len) => len / 2 + (p.idx - (n - 1) / 2) * pitch;
  switch (p.side) {
    case 'top': return { x: along(w), y: INSET, nx: 0, ny: -1 };
    case 'left': return { x: INSET, y: along(h), nx: -1, ny: 0 };
    case 'right': return { x: w - INSET, y: along(h), nx: 1, ny: 0 };
    default: return { x: along(w), y: h - INSET, nx: 0, ny: 1 };
  }
}
// rotate a local point around the module centre (rot in degrees, multiples of 90)
export function rotPt(m, x, y, rot) {
  const cx = m.look.w / 2, cy = m.look.h / 2; const a = (rot * Math.PI) / 180; const c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a));
  const dx = x - cx, dy = y - cy; return { x: cx + dx * c - dy * s, y: cy + dx * s + dy * c };
}
export function rotN(nx, ny, rot) { const a = (rot * Math.PI) / 180; const c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a)); return { nx: nx * c - ny * s, ny: nx * s + ny * c }; }

function chipSvg(c) {
  const x = c.x - c.w / 2, y = c.y - c.h / 2; const lab = c.label ? `<text class="ma-chiplbl" x="${c.x}" y="${c.y + Math.min(c.h, c.w) * 0.12}" font-size="${Math.max(0.7, Math.min(1.6, c.w / Math.max(4, c.label.length) * 1.5, c.h * 0.45))}">${esc(c.label)}</text>` : '';
  switch (c.kind) {
    case 'metal': case 'shield': return `<rect class="ma-metal" x="${x}" y="${y}" width="${c.w}" height="${c.h}" rx="0.4"/>${lab}`;
    case 'can': return `<circle class="ma-can" cx="${c.x}" cy="${c.y}" r="${Math.min(c.w, c.h) / 2}"/>`;
    case 'crystal': return `<rect class="ma-metal" x="${x}" y="${y}" width="${c.w}" height="${c.h}" rx="${c.h / 2}"/>`;
    case 'led': return `<rect class="ma-led" x="${x}" y="${y}" width="${c.w}" height="${c.h}" rx="0.2"/>`;
    case 'button': return `<rect class="ma-btnbase" x="${x}" y="${y}" width="${c.w}" height="${c.h}" rx="0.3"/><circle class="ma-btncap" cx="${c.x}" cy="${c.y}" r="${Math.min(c.w, c.h) * 0.32}"/>`;
    case 'usb': return `<rect class="ma-metal" x="${x}" y="${y}" width="${c.w}" height="${c.h}" rx="0.8"/><rect class="ma-usbhole" x="${x + c.w * 0.18}" y="${y + c.h * 0.3}" width="${c.w * 0.64}" height="${c.h * 0.4}" rx="0.6"/>`;
    case 'coil': return `<rect class="ma-coil" x="${x}" y="${y}" width="${c.w}" height="${c.h}" rx="0.6"/>`;
    case 'pot': return `<rect class="ma-pot" x="${x}" y="${y}" width="${c.w}" height="${c.h}" rx="0.4"/><circle class="ma-btncap" cx="${c.x}" cy="${c.y}" r="${Math.min(c.w, c.h) * 0.3}"/>`;
    case 'antenna_chip': return `<rect class="ma-antchip" x="${x}" y="${y}" width="${c.w}" height="${c.h}" rx="0.2"/>`;
    case 'antenna_trace': return `<path class="ma-anttrace" d="M${x} ${y + c.h} v${-c.h} h${c.w / 4} v${c.h} h${c.w / 4} v${-c.h} h${c.w / 4} v${c.h} h${c.w / 4} v${-c.h}"/>`;
    case 'patch': return `<rect class="ma-patch" x="${x}" y="${y}" width="${c.w}" height="${c.h}" rx="0.6"/><circle class="ma-metal" cx="${c.x + c.w * 0.15}" cy="${c.y}" r="${Math.min(c.w, c.h) * 0.08}"/>`;
    case 'holder': return `<rect class="ma-holder" x="${x}" y="${y}" width="${c.w}" height="${c.h}" rx="1"/>`;
    case 'slot': return `<rect class="ma-metal" x="${x}" y="${y}" width="${c.w}" height="${c.h}" rx="0.6"/><rect class="ma-slot" x="${x + 1}" y="${y + c.h * 0.55}" width="${c.w - 2}" height="${c.h * 0.4}" rx="0.4"/>${lab}`;
    case 'lens': return `<circle class="ma-lens" cx="${c.x}" cy="${c.y}" r="${Math.min(c.w, c.h) / 2}"/>`;
    default: return `<rect class="ma-ic" x="${x}" y="${y}" width="${c.w}" height="${c.h}" rx="0.3"/>${lab}`;
  }
}
function extraSvg(m) {
  const { w, h } = m.look;
  switch (m.look.extra) {
    case 'spring_antenna': return `<path class="ma-spring" d="M${w - 0.5} ${h * 0.12} ${Array.from({ length: 7 }, (_, i) => `l${i % 2 ? -1.2 : 1.2} ${-1.2}`).join(' ')}"/>`;
    case 'ufl': return `<circle class="ma-metal" cx="${w - 2.2}" cy="2.2" r="1.1"/><circle class="ma-ufl" cx="${w - 2.2}" cy="2.2" r="0.45"/>`;
    case 'sma': return `<rect class="ma-metal" x="${w / 2 - 2}" y="-5" width="4" height="5.5" rx="0.6"/><path class="ma-smaring" d="M${w / 2 - 2} -3 h4 M${w / 2 - 2} -1.6 h4"/>`;
    case 'patch_antenna_coax': return '';
    case 'cell_18650': return `<rect class="ma-cell" x="1.2" y="5" width="${w - 2.4}" height="${h - 10}" rx="2.6"/><rect class="ma-cellwrap" x="1.2" y="${h * 0.28}" width="${w - 2.4}" height="${h * 0.44}"/><text class="ma-celltxt" x="${w / 2}" y="${h / 2 + 1}" font-size="3">18650</text><text class="ma-celltxt" x="${w / 2}" y="9" font-size="3.2">+</text>`;
    case 'servo': return `<rect class="ma-servo" x="1" y="1" width="${w - 2}" height="${h - 5}" rx="1"/><circle class="ma-metal" cx="${w * 0.3}" cy="${h * 0.4}" r="${w * 0.14}"/>`;
    case 'buzzer': return `<circle class="ma-buzz" cx="${w / 2}" cy="${h * 0.42}" r="${Math.min(w, h) * 0.36}"/><circle class="ma-ufl" cx="${w / 2}" cy="${h * 0.42}" r="0.6"/>`;
    case 'led_5mm': return `<circle class="ma-led5" cx="${w / 2}" cy="${h * 0.38}" r="${Math.min(w, h) * 0.32}"/>`;
    case 'jst': return `<rect class="ma-jst" x="${w / 2 - 3}" y="${h - 5}" width="6" height="4" rx="0.4"/>`;
    default: return '';
  }
}

// returns an SVG fragment string for a module drawn at the origin; pin circles carry data-pin
export function moduleSvg(m, { labels = true, name = true, cls = '' } = {}) {
  const { w, h, color } = m.look; const chips = (m.look.chips || []).map(chipSvg).join('');
  let pins = '', lbl = '';
  for (const p of m.pins) {
    const q = pinPos(m, p); const t = p.type;
    const k = t === 'gnd' ? 'gnd' : t === 'pwr_in' || t === 'pwr_out' ? 'pwr' : /^i2c/.test(t) ? 'i2c' : /^spi/.test(t) ? 'spi' : /^uart/.test(t) ? 'uart' : t === 'nc' ? 'nc' : t === 'ant' ? 'ant' : 'sig';
    pins += `<g class="ma-pin pk-${k}" data-pin="${esc(p.id)}"><circle class="ma-pad" cx="${q.x}" cy="${q.y}" r="0.78"/><circle class="ma-hole" cx="${q.x}" cy="${q.y}" r="0.42"/></g>`;
    if (labels) {
      const fs = Math.min(1.05, (m.pitch || 2.54) * 0.42);
      const L = esc(p.label);
      if (p.side === 'top' || p.side === 'bottom') {
        const y = p.side === 'top' ? q.y + 1.2 : q.y - 1.2; const anchor = 'end';
        lbl += `<text class="ma-pinlbl" font-size="${fs}" transform="translate(${q.x + fs * 0.35} ${y}) rotate(${p.side === 'top' ? -90 : 90})" text-anchor="${anchor}">${L}</text>`;
      } else {
        const x = p.side === 'left' ? q.x + 1.15 : q.x - 1.15;
        lbl += `<text class="ma-pinlbl" font-size="${fs}" x="${x}" y="${q.y + fs * 0.35}" text-anchor="${p.side === 'left' ? 'start' : 'end'}">${L}</text>`;
      }
    }
  }
  const head = name ? `<text class="ma-name" x="${w / 2}" y="${-1.4 - (m.look.extra === 'sma' ? 5 : 0) - (labels && m.pins.some((p) => p.side === 'top') ? 3.2 : 0)}" font-size="${Math.max(1.8, Math.min(3, w / 6))}">${esc(m.name)}</text>` : '';
  return `<g class="ma ${cls}${labels && m.pins.length > 4 ? ' ma-wl' : ''}"><rect class="ma-shadow" x="0.5" y="0.7" width="${w}" height="${h}" rx="1"/>
    <rect class="ma-board" x="0" y="0" width="${w}" height="${h}" rx="1" fill="${esc(color || '#1f47a8')}"/>
    ${extraSvg(m)}${chips}${pins}<g class="ma-lbls">${lbl}</g>${head}</g>`;
}

// standalone SVG (encyclopedia cards, drawer thumbs)
export function moduleThumb(m, { labels = true, pad = 3 } = {}) {
  const { w, h } = m.look; const top = m.look.extra === 'sma' ? 10 : 5;
  const vb = `${-pad} ${-top} ${w + pad * 2} ${h + top + pad}`;
  return `<svg class="ma-svg" viewBox="${vb}" role="img" aria-label="${esc(m.name)}">${moduleSvg(m, { labels, name: false })}</svg>`;
}
export { NS };
