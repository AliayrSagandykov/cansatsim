// Reading the PCB: layer views (front / back / X-ray, toggles) and the net tracer (tap a pad → its whole net).
import { netColor } from '../config.js';
import { t, esc, h, frame, reach, num } from './util.js';
import { netName, padName } from '../tasks.js';

export function layers(c) {
  const b = frame(c, 'lab.layers'); const v = c.view; const seen = new Set(['front']);
  b.innerHTML = `<div class="seg views"><button data-v="front">${esc(t('lab.layers.front'))}</button><button data-v="back">${esc(t('lab.layers.back'))}</button><button data-v="xray">${esc(t('lab.layers.xray'))}</button></div>
    <div class="toggles">${['parts', 'silk', 'copperF', 'copperB'].map((k) => `<label><input type="checkbox" data-l="${k}" checked><span>${esc(t('lab.layers.' + k))}</span></label>`).join('')}</div><p class="lab-note"></p>`;
  const render = () => {
    b.querySelectorAll('.views button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.v === v.view ? 'true' : 'false'));
    b.querySelector('.lab-note').textContent = t('lab.layers.n.' + v.view);
  };
  b.querySelectorAll('.views button').forEach((x) => x.addEventListener('click', () => { v.setView(x.dataset.v); seen.add(x.dataset.v); c.e.audio.click(); render(); c.layout(); if (seen.has('back') && seen.has('xray')) reach(c, 'views'); }));
  b.querySelectorAll('[data-l]').forEach((x) => x.addEventListener('change', () => { v.setLayer(x.dataset.l, x.checked); c.e.audio.click(); }));
  render();
  return { seen: () => seen, complete() { seen.add('back'); seen.add('xray'); }, destroy() { v.setView('front'); ['parts', 'silk', 'copperF', 'copperB'].forEach((k) => v.setLayer(k, true)); } };
}

// net tracer panel: shows the traced net, its colour, voltage (switch ON), from → to list and via count
export function trace(c) {
  const b = frame(c, 'lab.trace'); const m = c.model; let goal = null, found = 0;
  b.innerHTML = `<div class="tr-head"><i class="chip"></i><b class="tr-name">${esc(t('lab.trace.tap'))}</b></div><div class="tr-goal"></div><ul class="tr-list"></ul>`;
  const api = {
    trace(net, key) {
      c.view.clearHL(); c.view.highlightNet(net, { flow: !m.isNC(net) });
      const ends = m.endpoints(net); const vias = m.viasOf(net).length; const v = m.voltage(net, { sw: true });
      b.querySelector('.chip').style.background = m.isNC(net) ? 'transparent' : netColor(net);
      b.querySelector('.tr-name').textContent = netName(net) + (v != null ? ` · ${num(v, 2)} ${t('u.V')}` : '');
      b.querySelector('.tr-list').innerHTML = m.isNC(net) ? `<li>${esc(t('lab.trace.nc', { pad: padName(m, key) }))}</li>`
        : ends.map((p) => `<li class="${p.key === key ? 'cur' : ''}">${esc(p.ref)} · ${esc(p.label)}</li>`).join('') + `<li class="vias">${esc(t('lab.trace.vias', { n: vias }))}</li>`;
      c.e.audio.click();
    },
    setGoal(net, n) { goal = { net, n }; api.setFound(0); },
    setFound(n) { found = n; if (goal) b.querySelector('.tr-goal').textContent = t('lab.trace.found', { net: netName(goal.net), n: found, all: goal.n }); },
  };
  return api;
}
