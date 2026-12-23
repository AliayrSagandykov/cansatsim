// Small helpers shared by the labs.
import { t, num } from '../i18n.js';
export { t, num };
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function h(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
export const NS = 'http://www.w3.org/2000/svg';
export function sv(tag, attrs = {}, parent = null, text = null) {
  const e = document.createElementNS(NS, tag); for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e;
}
// lab frame: eyebrow title + body
export function frame(c, key, sim = false) {
  c.el.innerHTML = `<div class="lab-h"><span class="eyebrow">${esc(t(key))}</span>${sim ? `<span class="simtag">${esc(t('ui.sim'))}</span>` : ''}</div><div class="lab-b"></div>`;
  return c.el.querySelector('.lab-b');
}
// the goal of the current beat if this lab drives it
export const goal = (c) => (c.e.beat?.task?.type === 'lab' ? c.e.beat.task.goal : null);
export function reach(c, g) { if (goal(c) === g) c.done(); }
export function btn(label, cls = 'btn small', onClick = null) { const b = h('button', cls); b.type = 'button'; b.textContent = label; if (onClick) b.addEventListener('click', (ev) => { ev.stopPropagation(); onClick(ev); }); return b; }
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const fmtV = (v) => (v == null ? '—' : num(v, 2) + ' ' + t('u.V'));
export const hex = (n) => '0x' + n.toString(16).toUpperCase().padStart(2, '0');
export const bin = (n, b = 8) => n.toString(2).padStart(b, '0');
// sensor physics shared by labs, flight and builder
export const PHYS = {
  pressure(alt, p0 = 1013.25) { return p0 * Math.pow(1 - alt / 44330, 5.255); },
  altitude(p, p0 = 1013.25) { return 44330 * (1 - Math.pow(p / p0, 0.1903)); },
  bhRaw(lux) { return Math.min(65535, Math.round(lux * 1.2)); },
  bhLux(raw) { return raw / 1.2; },
};
