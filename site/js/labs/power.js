// Power labs: water-pipe analogy, SPDT slide switch cross-section, LDO regulator, multimeter, pre-power checklist.
import { CONFIG } from '../config.js';
import { t, esc, h, sv, frame, reach, btn, fmtV, num, clamp } from './util.js';
import { netName } from '../tasks.js';
import { U1_FEATURES } from '../partsart.js';

// voltage = pressure, current = flow, GND = the common return; the loop must be closed
export function water(c) {
  const b = frame(c, 'lab.water'); let closed = !!c.params.closed; let ang = 0;
  b.innerHTML = `<svg class="ill water" viewBox="0 0 420 220">
    <path class="pipe" d="M70 60 H350 V170 H70 Z" fill="none" stroke="#2e4fa8" stroke-width="18" stroke-linejoin="round"/>
    <path class="water-flow" d="M70 60 H350 V170 H70 Z" fill="none" stroke="#5BCBFF" stroke-width="8" stroke-dasharray="10 12" stroke-linejoin="round"/>
    <g transform="translate(70 115)"><rect x="-44" y="-46" width="88" height="92" rx="10" fill="#16307a" stroke="#fff" stroke-width="2"/><text y="-12" text-anchor="middle" class="ill-w">${esc(t('lab.water.pump'))}</text><text y="10" text-anchor="middle" class="ill-a">${esc(t('lab.water.volt'))}</text><text y="30" text-anchor="middle" class="ill-s">${esc(t('lab.water.battery'))}</text></g>
    <g class="wheel" transform="translate(350 115)"><circle r="34" fill="#16307a" stroke="#fff" stroke-width="2"/><g class="spokes"><path d="M-26 0 H26 M0 -26 V26 M-18 -18 L18 18 M-18 18 L18 -18" stroke="#FFD21A" stroke-width="4"/></g><circle r="7" fill="#FFD21A"/></g>
    <text x="350" y="166" text-anchor="middle" class="ill-s" dy="40">${esc(t('lab.water.load'))}</text>
    <g class="valve" transform="translate(210 60)" role="button"><circle r="36" fill="transparent" stroke="none"/><circle r="22" fill="#04225C" stroke="#FFD21A" stroke-width="3"/><rect class="vgate" x="-4" y="-18" width="8" height="36" rx="3" fill="#FFD21A"/></g>
    <text x="210" y="28" text-anchor="middle" class="ill-w vlabel"></text>
    <text x="210" y="200" text-anchor="middle" class="ill-s">${esc(t('lab.water.return'))}</text>
    <text x="210" y="102" text-anchor="middle" class="ill-a">${esc(t('lab.water.flow'))}</text>
  </svg>`;
  const svg = b.querySelector('svg'); const valve = svg.querySelector('.valve');
  const render = () => { svg.classList.toggle('closed', closed); svg.querySelector('.vgate').setAttribute('transform', closed ? 'rotate(90)' : ''); svg.querySelector('.vlabel').textContent = t(closed ? 'lab.water.closed' : 'lab.water.open'); };
  const toggle = () => { closed = !closed; c.e.audio.switchClick(); render(); if (closed) { c.say('lab.water.flows', 'happy'); reach(c, 'closed'); } else c.say('lab.water.stops', 'thinking'); };
  valve.addEventListener('click', toggle); b.appendChild(btn(t('lab.water.btn'), 'btn small wide', toggle));
  render();
  return { full: true, update(dt) { if (closed) { ang = (ang + dt * 220) % 360; svg.querySelector('.spokes').setAttribute('transform', `rotate(${ang})`); } }, complete() { if (!closed) { closed = true; render(); } } };
}

// SS-12D00: three pins, the slider carries a contact bridge that joins the middle (common) pin to one side
export function switchLab(c) {
  const b = frame(c, 'lab.switch'); let pos = 'off'; const seen = new Set();
  b.innerHTML = `<svg class="ill" viewBox="0 0 360 190">
    <rect x="40" y="30" width="280" height="80" rx="10" fill="#c9cfdb" stroke="#fff" stroke-width="2"/>
    <rect x="60" y="48" width="240" height="44" rx="6" fill="#2a2f3c"/>
    <g class="slider"><rect x="-38" y="-30" width="76" height="22" rx="5" fill="#111" stroke="#fff"/><rect x="-46" y="0" width="92" height="12" rx="4" fill="#e7c25a"/></g>
    ${[0, 1, 2].map((i) => `<g transform="translate(${100 + i * 80} 0)"><rect x="-6" y="92" width="12" height="60" fill="#d8dde6"/><circle cy="166" r="12" class="swpin" data-i="${i}"/><text y="186" text-anchor="middle" class="ill-s">${['1 · A', '2 · B', '3 · C'][i]}</text></g>`).join('')}
    <text x="100" y="20" text-anchor="middle" class="ill-a">→ 5V</text><text x="180" y="20" text-anchor="middle" class="ill-a">BAT+</text><text x="260" y="20" text-anchor="middle" class="ill-s">${esc(t('lab.switch.nc'))}</text>
  </svg><div class="btnrow center"></div><p class="lab-note"></p>`;
  const svg = b.querySelector('svg'); const note = b.querySelector('.lab-note');
  const render = () => {
    svg.querySelector('.slider').setAttribute('transform', `translate(${pos === 'on' ? 140 : 220} 70)`);
    svg.querySelectorAll('.swpin').forEach((p) => p.classList.toggle('live', pos === 'on' ? p.dataset.i !== '2' : p.dataset.i === '1' || p.dataset.i === '2'));
    note.textContent = t(pos === 'on' ? 'lab.switch.onNote' : 'lab.switch.offNote');
    c.view.setSwitch(pos === 'on'); c.view.clearHL(); if (pos === 'on') { c.view.highlightNet('BAT+', { flow: true }); c.view.highlightNet('5V_PIN', { flow: true }); } else c.view.highlightNet('BAT+', { flow: false });
  };
  const set = (p) => { pos = p; seen.add(p); c.e.audio.switchClick(); render(); if (seen.size >= 2) reach(c, 'both'); };
  const row = b.querySelector('.btnrow'); row.appendChild(btn(t('lab.switch.on'), 'btn small', () => set('on'))); row.appendChild(btn(t('lab.switch.off'), 'btn small', () => set('off')));
  render();
  return { seen: () => seen, complete() { seen.add('on'); seen.add('off'); } };
}

// LDO regulator: the input changes, the output stays 3.3 V until the dropout
export function ldo(c) {
  const b = frame(c, 'lab.ldo'); const D = CONFIG.ldo.dropoutAt100mA; let vin = 3.9; let hi = false, lo = false;
  b.innerHTML = `<div class="ldo"><div class="ldo-bars"><div class="bar"><i class="vin"></i><b class="vin-t"></b><span>${esc(t('lab.ldo.in'))}</span></div>
    <div class="ldo-box">LDO<br><small>ME6211</small></div><div class="bar"><i class="vout"></i><b class="vout-t"></b><span>${esc(t('lab.ldo.out'))}</span></div></div>
    <label class="slider-row"><span>${esc(t('lab.ldo.slider'))}</span><input type="range" min="2.8" max="5" step="0.05" value="3.9"></label><p class="lab-note"></p></div>`;
  const inp = b.querySelector('input'); const note = b.querySelector('.lab-note');
  const render = () => {
    const vout = Math.max(0, Math.min(CONFIG.ldo.vout, vin - D));
    b.querySelector('.vin').style.height = (vin / 5 * 100) + '%'; b.querySelector('.vout').style.height = (vout / 5 * 100) + '%';
    b.querySelector('.vin-t').textContent = fmtV(vin); b.querySelector('.vout-t').textContent = fmtV(vout);
    b.querySelector('.vout').classList.toggle('low', vout < CONFIG.ldo.vout - 0.01);
    note.textContent = vin > 4.25 ? t('lab.ldo.usb') : vout < CONFIG.ldo.vout - 0.01 ? t('lab.ldo.drop') : t('lab.ldo.ok');
  };
  inp.addEventListener('input', () => {
    vin = +inp.value; if (vin >= 4.0) hi = true; if (vin <= 3.35) lo = true; render(); c.e.touch();
    if ((c.level === 'easy' ? hi || lo : hi && lo)) reach(c, 'range');
  });
  render();
  return { complete() { hi = lo = true; }, input: inp, setVin(v) { inp.value = v; inp.dispatchEvent(new Event('input')); } };
}

// the multimeter: LCD readout, mode, switch control. The probe task (tasks.js) places the probes.
export function mm(c) {
  const b = frame(c, 'lab.mm'); let mode = c.params.mode || 'v'; let swHandler = null;
  b.innerHTML = `<div class="mm"><div class="mm-body"><div class="lcd"><span class="mm-v">—</span></div><div class="mm-where"></div>
    <div class="seg mm-mode"><button data-m="v">V⎓</button><button data-m="cont">${esc(t('lab.mm.cont'))}</button></div></div>
    <div class="mm-side"><div class="mm-probes"><span class="pr red"></span>${esc(t('lab.mm.red'))}<br><span class="pr black"></span>${esc(t('lab.mm.black'))}</div>
    <button class="btn small mm-sw"></button></div></div>`;
  const vEl = b.querySelector('.mm-v'), where = b.querySelector('.mm-where'), swb = b.querySelector('.mm-sw');
  const api = {
    setMode(m) { mode = m; b.querySelectorAll('.mm-mode button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.m === m ? 'true' : 'false')); vEl.textContent = '—'; },
    show(v, pad) {
      const lcd = b.querySelector('.lcd'); lcd.classList.remove('beep');
      if (v === 'beep') { vEl.textContent = '0.2 Ω'; lcd.classList.add('beep'); } else if (v === 'OL') vEl.textContent = 'OL';
      else if (v == null) vEl.textContent = '?.??'; else vEl.textContent = num(v, 2) + ' ' + t('u.V');
      where.textContent = pad ? `${pad.ref} · ${pad.label} — ${netName(pad.net)}` : '';
    },
    setSwitch(on) { swb.textContent = t('lab.mm.sw') + ': ' + t(on ? 'ui.on' : 'ui.off'); swb.classList.toggle('on', !!on); },
    setSwitchHandler(fn) { swHandler = fn; },
  };
  b.querySelectorAll('.mm-mode button').forEach((x) => x.addEventListener('click', () => { c.e.audio.click(); api.setMode(x.dataset.m); }));
  swb.addEventListener('click', () => { const on = !c.view.sw; if (swHandler) swHandler(on); else { c.view.setSwitch(on); c.view.setPower(on); api.setSwitch(on); } });
  api.setMode(mode); api.setSwitch(c.view.sw);
  return api;
}

// pre-power checklist as actions: USB unplugged, battery polarity at the JST, 3V3↔GND must not beep
export function precheck(c) {
  const b = frame(c, 'lab.precheck'); const done = { usb: false, pol: false, short: false }; let mode = 'v';
  c.view.setProbe('black', 'J1:2');
  b.innerHTML = `<ul class="pc-list">
    <li data-k="usb"><span class="box"></span><span>${esc(t('lab.pre.usb'))}</span><button class="btn small">${esc(t('lab.pre.unplug'))}</button></li>
    <li data-k="pol"><span class="box"></span><span>${esc(t('lab.pre.pol'))}</span></li>
    <li data-k="short"><span class="box"></span><span>${esc(t('lab.pre.short'))}</span></li></ul>
    <div class="mm compact"><div class="lcd"><span class="mm-v">—</span></div><div class="seg mm-mode"><button data-m="v">V⎓</button><button data-m="cont">${esc(t('lab.mm.cont'))}</button></div></div><div class="usbplug"><span class="cable"></span>USB-C</div>`;
  const vEl = b.querySelector('.mm-v');
  const render = () => {
    for (const k in done) b.querySelector(`li[data-k="${k}"]`).classList.toggle('done', done[k]);
    b.querySelector('.usbplug').classList.toggle('out', done.usb); b.querySelector('li[data-k="usb"] button').disabled = done.usb;
    b.querySelectorAll('.mm-mode button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.m === mode ? 'true' : 'false'));
    c.view.clearMarks();
    if (!done.pol && mode === 'v') c.view.markPad('J1:1', { cls: 'target' });
    if (done.pol && !done.short && mode === 'cont') c.view.markPad('U1:3.3', { cls: 'target' });
    if (Object.values(done).every(Boolean)) reach(c, 'precheck');
  };
  b.querySelector('li[data-k="usb"] button').addEventListener('click', () => { done.usb = true; c.e.audio.snap(); c.say('lab.pre.usbOk', 'happy'); render(); });
  b.querySelectorAll('.mm-mode button').forEach((x) => x.addEventListener('click', () => { mode = x.dataset.m; c.e.audio.click(); vEl.textContent = '—'; render(); }));
  render();
  return {
    tap(x, y) {
      const p = c.view.pickPad(x, y); if (!p) return; c.view.setProbe('red', p.key); c.e.audio.tick();
      if (mode === 'v') { const v = c.model.voltage(p.net, { sw: false }); vEl.textContent = v == null ? '?.??' : num(v, 2) + ' ' + t('u.V');
        if (p.key === 'J1:1') { done.pol = true; c.say('lab.pre.polOk', 'happy', { v: num(v, 2) }); } }
      else { const beep = p.net === 'GND'; vEl.textContent = beep ? '0.2 Ω' : 'OL'; if (beep) { c.e.audio.contBeep(true); setTimeout(() => c.e.audio.contBeep(false), 400); }
        if (p.net === '3V3') { done.short = true; c.say(c.level === 'hard' ? 'lab.pre.shortOkHard' : 'lab.pre.shortOk', 'happy'); } }
      render();
    },
    complete() { done.usb = done.pol = done.short = true; render(); },
    destroy() { c.e.audio.contBeep(false); },
  };
}

// The owner's mandatory safety rule: USB goes in ONLY with SW1 OFF (the SuperMini ties its 5V pin to USB VBUS, so
// USB + switch ON would push 5 V into the Li-ion cell). Shared by the rule lab (chapter B) and the serial monitor
// (chapter J): a wrong order is refused and explained, never silently accepted.
export function usbGate(c, el, { onPlug, onUnplug, onBlock } = {}) {
  const st = { sw: !!c.view.sw, usb: false };
  const row = h('div', 'usbgate'); const swb = h('button', 'btn small ug-sw'), ub = h('button', 'btn small ug-usb'); swb.type = ub.type = 'button';
  row.appendChild(swb); row.appendChild(ub); el.prepend(row);
  const render = () => {
    swb.textContent = t('lab.mm.sw') + ': ' + t(st.sw ? 'ui.on' : 'ui.off'); swb.classList.toggle('on', st.sw);
    ub.textContent = t(st.usb ? 'lab.usb.unplug' : 'lab.usb.plug'); ub.classList.toggle('on', st.usb);
    c.view.setSwitch(st.sw); c.view.setPower(st.sw || st.usb); c.view.clearMarks();
    if (!st.usb) { if (st.sw) c.view.markRect(c.model.part('SW1').bbox, 'target'); else c.view.markRect(U1_FEATURES.usb, 'target'); }
  };
  const block = (key) => { c.e.audio.bad?.(); c.e.recheck?.('rc.usb'); c.say(key, 'warning'); onBlock?.(st); };
  const toggleSw = () => {
    if (!st.sw && st.usb) return block('lab.usb.noSwitch'); // USB is in: the battery must stay disconnected
    st.sw = !st.sw; c.e.audio.switchClick(); render(); if (!st.sw && !st.usb) c.say('lab.usb.nowOff', 'pointing');
  };
  const toggleUsb = () => {
    if (!st.usb && st.sw) return block('lab.usb.blocked');
    st.usb = !st.usb; c.e.audio.snap(); render(); (st.usb ? onPlug : onUnplug)?.(st);
  };
  swb.addEventListener('click', toggleSw); ub.addEventListener('click', toggleUsb); render();
  const inR = (b, x, y, m = 0.6) => x >= b[0] - m && x <= b[2] + m && y >= b[1] - m && y <= b[3] + m;
  return {
    st, render, toggleSw, toggleUsb,
    tap(x, y) { if (inR(c.model.part('SW1').bbox, x, y)) toggleSw(); else if (inR(U1_FEATURES.usb, x, y)) toggleUsb(); },
    force() { st.sw = false; st.usb = true; render(); onPlug?.(st); },
  };
}

export function usb(c) {
  const b = frame(c, 'lab.usb');
  b.innerHTML = `<svg class="ill usbill" viewBox="0 0 420 150">
    <path class="u-a" d="M92 70 H168" /><path class="u-b" d="M232 70 H262" /><path class="u-c" d="M302 70 H330"/>
    <g transform="translate(52 70)"><rect x="-40" y="-26" width="80" height="52" rx="10" fill="#c5ccd8"/><text y="-2" text-anchor="middle" class="u-dark">USB</text><text y="16" text-anchor="middle" class="u-dark">5 ${esc(t('u.V'))}</text></g>
    <g transform="translate(200 70)"><rect x="-32" y="-30" width="64" height="60" rx="8" fill="#1a1d26" stroke="#fff" stroke-width="2"/><text y="-4" text-anchor="middle" class="ill-w">ESP32</text><text y="16" text-anchor="middle" class="ill-a">5V</text></g>
    <g class="u-sw"><circle cx="264" cy="70" r="5" fill="#FFD21A"/><circle cx="300" cy="70" r="5" fill="#FFD21A"/><path class="u-lever" d="M264 70 L300 70" stroke="#FFD21A" stroke-width="5" stroke-linecap="round"/><text x="282" y="104" text-anchor="middle" class="ill-w">SW1</text></g>
    <g class="u-cell" transform="translate(372 70)"><rect x="-40" y="-22" width="76" height="44" rx="8" fill="#16307a" stroke="#fff" stroke-width="2"/><text y="-2" text-anchor="middle" class="ill-w">18650</text><text y="15" text-anchor="middle" class="ill-a">3,7 ${esc(t('u.V'))}</text></g>
  </svg><p class="lab-note"></p>`;
  if (t('u.V') === 'V') b.querySelector('.u-cell .ill-a').textContent = '3.7 V';
  const svg = b.querySelector('svg'), note = b.querySelector('.lab-note'); let g = null;
  const paint = () => {
    const { sw, usb: on } = g.st; svg.querySelector('.u-lever').setAttribute('d', sw ? 'M264 70 L300 70' : 'M264 70 L292 44');
    svg.classList.toggle('plugged', on); svg.classList.toggle('batt', sw); svg.classList.remove('danger');
    note.textContent = t(on ? 'lab.usb.noteOk' : sw ? 'lab.usb.noteOn' : 'lab.usb.noteOff');
  };
  g = usbGate(c, b, {
    onPlug() { paint(); c.say('lab.usb.ok', 'happy'); reach(c, 'usbrule'); },
    onUnplug: () => paint(),
    onBlock(st) { if (!st.usb) { paint(); void svg.getBoundingClientRect(); svg.classList.add('danger'); note.textContent = t('lab.usb.noteDanger'); } },
  });
  const r0 = g.render; b.querySelector('.ug-sw').addEventListener('click', paint); paint();
  return { tap(x, y) { g.tap(x, y); if (!svg.classList.contains('danger')) paint(); }, complete() { if (!g.st.usb) g.force(); }, gate: g, render: r0 };
}
