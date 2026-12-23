// Chapter J: serial monitor after power-on, the fault-finding round (symptoms + multimeter) and the flight
// simulation (rocket → ejection → parachute) with live charts from the same sensor models and CSV rows on the card.
import { CONFIG } from '../config.js';
import { t, esc, h, sv, frame, reach, btn, num, hex, PHYS } from './util.js';
import { netName } from '../tasks.js';
import { usbGate } from './power.js';

const sensorName = (board) => (board === 'bh1750' ? 'BH1750' : 'MPU-6050');
export function bootLines(board, fault = null) {
  const sA = hex(CONFIG.boards[board].addr), bA = hex(CONFIG.bmp280.addr); const L = [];
  L.push('ESP-ROM:esp32c3-api1-20210207', 'CanSat WSO · boot', 'I2C scan (SDA=GPIO4, SCL=GPIO5)...');
  const found = [];
  if (fault === 'sda_cold') { /* nothing answers */ }
  else {
    const dev = [[CONFIG.boards[board].addr, sensorName(board)], [CONFIG.bmp280.addr, 'BMP280']].sort((a, b) => a[0] - b[0]);
    for (const [a, n] of dev) {
      if (fault === 'sensor_rev' && n === 'BMP280') continue;
      if (fault === 'sdo_open' && n === 'BMP280') { found.push(`  ${t('mon.found')} 0x77 (BMP280?)`); continue; }
      found.push(`  ${t('mon.found')} ${hex(a)} (${n})`);
    }
  }
  L.push(...(found.length ? found : [`  ${t('mon.none')}`]));
  L.push(fault === 'cs_bridge' ? 'SD: card init FAILED' : 'SD: card OK, FAT32', fault === 'cs_bridge' ? 'log.csv: -' : 'log.csv opened');
  const p = PHYS.pressure(0).toFixed(2);
  const noBaro = ['sensor_rev', 'sda_cold', 'sdo_open'].includes(fault);
  if (!noBaro) L.push(board === 'bh1750' ? `t=0.0 p=${p} T=21.4 lux=312` : `t=0.0 p=${p} T=21.4 ax=0.01 ay=-0.02 az=1.00`);
  else L.push(`BMP280 (0x76): ${t('mon.notfound')}`);
  if (!noBaro) L.push(board === 'bh1750' ? `t=1.0 p=${p} T=21.4 lux=315` : `t=1.0 p=${p} T=21.4 ax=0.02 ay=-0.01 az=1.00`);
  return { lines: L, bA, sA };
}

// The serial monitor runs over USB, so the learner has to apply the USB rule first: SW1 OFF, then plug in.
export function monitor(c) {
  const b = frame(c, 'lab.monitor'); const { lines } = bootLines(c.board); let i = 0, tm = 0, live = false;
  b.innerHTML = `<pre class="mon"></pre><p class="lab-note">${esc(t('lab.monitor.note'))}</p>`; const pre = b.querySelector('pre');
  pre.textContent = t('lab.monitor.wait');
  pre.style.minHeight = Math.min(220, lines.length * 18.2 + 20) + 'px'; // reserve room so the panel does not clip as lines arrive
  const fl = (nets) => { c.view.clearHL(); nets.forEach((n) => c.view.highlightNet(n, { flow: true, speed: 2 })); };
  const gate = usbGate(c, b, {
    onPlug() { if (!live) { live = true; pre.textContent = ''; c.say('lab.monitor.plugged', 'happy'); } c.view.setLed(true); },
    onUnplug() { c.view.setLed(false); },
  });
  return {
    gate, tap: gate.tap,
    update(dt) {
      if (!live || !gate.st.usb || i >= lines.length) return; tm += dt; if (tm < (c.e.fastText ? 0 : 0.45)) return; tm = 0;
      const ln = lines[i++]; pre.textContent += (pre.textContent ? '\n' : '') + ln; pre.scrollTop = pre.scrollHeight; c.e.audio.tick(0.5);
      if (/I2C|found/.test(ln)) fl(['SDA', 'SCL']); else if (/SD|log/.test(ln)) fl(['SCK', 'MOSI', 'MISO', 'CS']);
      if (i >= lines.length) { c.view.clearHL(); c.say('lab.monitor.done', 'happy'); reach(c, 'boot'); }
    },
    complete() { if (!gate.st.usb) gate.force(); while (i < lines.length) pre.textContent += (pre.textContent ? '\n' : '') + lines[i++]; },
    destroy() { c.view.clearHL(); },
  };
}

// fault round: symptom on the monitor + a multimeter the learner can use on the board
const FAULTV = {
  sw_off: (net, base) => (net === 'BAT+' ? base : net === 'GND' ? 0 : 0),
  dead_cell: (net, base) => (net === 'BAT+' || net === '5V_PIN' ? 2.6 : net === '3V3' ? 2.5 : net === 'GND' ? 0 : base == null ? null : 2.5),
};
// two faults are found on battery power (no monitor: USB is unplugged); the others on USB power with SW1 OFF
const ON_BATTERY = new Set(['sw_off', 'dead_cell']);
export function fault(c) {
  const b = frame(c, 'lab.fault'); let f = null; let onAnswer = null;
  b.innerHTML = `<div class="supply"></div><pre class="mon small"></pre><div class="mm compact"><div class="lcd"><span class="mm-v">—</span></div><span class="mm-where"></span></div><div class="btnrow center"><button class="btn small primary ans">${esc(t('lab.fault.answer'))}</button></div>`;
  const pre = b.querySelector('pre'); c.view.setProbe('black', 'J1:2');
  b.querySelector('.ans').addEventListener('click', () => { c.e.audio.click(); onAnswer?.(); });
  const api = {
    setFault(id, cb) {
      f = id; onAnswer = cb; b.querySelector('.mm-v').textContent = '—';
      const usb = !!id && !ON_BATTERY.has(id); c.view.setSwitch(id === 'dead_cell'); c.view.setPower(usb); c.view.setLed(usb);
      b.querySelector('.supply').textContent = id ? t(usb ? 'lab.fault.usb' : 'lab.fault.batt') : '';
      if (!id) { pre.textContent = ''; return; }
      if (id === 'sw_off') pre.textContent = t('mon.silent');
      else if (id === 'dead_cell') pre.textContent = t('mon.blink');
      else pre.textContent = bootLines(c.board, id).lines.join('\n');
      c.layout();
    },
    probeTap(x, y) {
      const p = c.view.pickPad(x, y); if (!p) return; c.view.setProbe('red', p.key); c.e.audio.tick();
      const base = c.model.voltage(p.net, FAULTV[f] ? { sw: true } : { sw: false, usb: true }); const v = FAULTV[f] ? FAULTV[f](p.net, base) : base;
      b.querySelector('.mm-v').textContent = v == null ? '?.??' : num(v, 2) + ' ' + t('u.V');
      b.querySelector('.mm-where').textContent = `${p.ref} · ${p.label} — ${netName(p.net)}`;
    },
    complete() {},
  };
  return api;
}

// ------------------------------------------------------------------------------------------------ flight
export function flightModel() {
  const F = CONFIG.flight, g = 9.81; const aBoost = (F.launchG - 1) * g; const vb = aBoost * F.boostSec; const hb = 0.5 * aBoost * F.boostSec ** 2;
  const dec = vb * vb / (2 * Math.max(1, F.apogee - hb)); const tA = F.boostSec + vb / dec; const tC = tA + F.freeFallSec;
  const vff = g * F.freeFallSec, hC = F.apogee - 0.5 * g * F.freeFallSec ** 2; const dR = F.descentRate;
  // after ejection the canopy slows the fall from vff to the steady descent rate within 0.6 s
  const drop = (s) => (s < 0.6 ? vff * s + (dR - vff) * s * s / 1.2 : vff * 0.6 + (dR - vff) * 0.3 + dR * (s - 0.6));
  const tLand = tC + 0.6 + (hC - (vff * 0.6 + (dR - vff) * 0.3)) / dR;
  const at = (time) => {
    let alt, acc, phase;
    if (time < 0) { alt = 0; acc = 1; phase = 'pad'; }
    else if (time < F.boostSec) { alt = 0.5 * aBoost * time * time; acc = F.launchG; phase = 'boost'; }
    else if (time < tA) { const s = time - F.boostSec; alt = hb + vb * s - 0.5 * dec * s * s; acc = 0.25; phase = 'coast'; }
    else if (time < tC) { const s = time - tA; alt = F.apogee - 0.5 * g * s * s; acc = 0.02; phase = 'eject'; }
    else if (time < tC + 1.2) { alt = hC - drop(time - tC); acc = time - tC < 0.35 ? F.chuteShockG : 1.1; phase = 'chute'; }
    else { alt = Math.max(0, hC - drop(time - tC)); acc = 1 + 0.12 * Math.sin(time * 2.1); phase = alt <= 0 ? 'landed' : 'descent'; }
    alt = Math.max(0, alt); const p = PHYS.pressure(alt, F.groundPressure); const T = F.groundTemp - F.lapse * alt;
    const lux = phase === 'pad' || phase === 'boost' || phase === 'coast' ? 3 : Math.min(54612, 26000 + 24000 * Math.sin(time * 4.8) * Math.sin(time * 1.3));
    return { t: time, alt, p, T, acc: phase === 'landed' ? 1 : acc, lux: Math.max(0, lux), phase };
  };
  return { at, tA, tC, tLand, apogee: F.apogee };
}

export function flight(c) {
  const b = frame(c, 'lab.flight', true); const M = flightModel(); const light = c.board === 'bh1750'; const replay = !!c.params.replay;
  let time = -1, running = false, speed = 2, landed = false; const hist = []; const rows = [light ? 'time_s,pressure_hPa,temp_C,lux' : 'time_s,pressure_hPa,temp_C,a_g']; let nextRow = 0;
  b.innerHTML = `<div class="flt"><svg class="ill fscene" viewBox="0 0 160 240"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04265C"/><stop offset="1" stop-color="#2A8FE4"/></linearGradient></defs>
      <rect width="160" height="240" fill="url(#sky)"/><rect y="226" width="160" height="14" fill="#1d3a2a"/>
      ${[0, 100, 200, 300].map((a) => `<g><path d="M0 ${Y(a)} H8" stroke="#9FB0D8"/><text x="10" y="${Y(a) + 3}" class="ill-s">${a}</text></g>`).join('')}
      <g class="rocket"><path d="M-5 10 V-12 L0 -20 L5 -12 V10 Z" fill="#e8eeff"/><path d="M-5 10 L-9 16 V8 Z M5 10 L9 16 V8 Z" fill="#FF4B4B"/><path class="flame" d="M-3 11 L0 22 L3 11 Z" fill="#FFD21A"/></g>
      <g class="can"><path class="chute" d="M-14 -16 Q0 -34 14 -16 Z" fill="#FF4B4B" stroke="#fff"/><path class="lines" d="M-14 -16 L-3 -2 M14 -16 L3 -2" stroke="#fff"/><rect x="-4" y="-3" width="8" height="11" rx="2" fill="#c9d4f5"/></g></svg>
    <div class="charts">${['alt', 'p', 'T', light ? 'lux' : 'acc'].map((k) => `<div class="ch-box"><span>${esc(t('fl.' + k))}</span><b class="v-${k}"></b><svg viewBox="0 0 200 54" preserveAspectRatio="none"><path class="pl pl-${k}"/></svg></div>`).join('')}</div></div>
    <div class="fl-bottom"><div class="btnrow"><button class="btn small primary go">${esc(t('fl.start'))}</button><button class="btn small sp">×2</button></div><pre class="csv"></pre></div>`;
  function Y(a) { return 226 - a / 340 * 210; }
  const svg = b.querySelector('.fscene'); const go = b.querySelector('.go'), sp = b.querySelector('.sp'), csv = b.querySelector('.csv');
  const RANGE = { alt: [0, 340], p: [PHYS.pressure(340), PHYS.pressure(0)], T: [CONFIG.flight.groundTemp - 3, CONFIG.flight.groundTemp + 0.5], lux: [0, 60000], acc: [0, CONFIG.flight.launchG + 0.5] };
  const fmt = { alt: (v) => Math.round(v) + ' ' + t('u.m'), p: (v) => num(v, 1) + ' ' + t('u.hPa'), T: (v) => num(v, 1) + ' °C', lux: (v) => Math.round(v) + ' ' + t('u.lx'), acc: (v) => num(v, 1) + ' g' };
  const draw = (s) => {
    const rk = svg.querySelector('.rocket'), can = svg.querySelector('.can'); const sep = s.phase !== 'pad' && s.phase !== 'boost' && s.phase !== 'coast';
    rk.setAttribute('transform', `translate(80 ${sep ? Y(M.apogee) - 10 + (s.t - M.tA) * 30 : Y(s.alt) - 4})`); rk.style.opacity = sep ? Math.max(0, 1 - (s.t - M.tA) / 2) : 1;
    svg.querySelector('.flame').style.opacity = s.phase === 'boost' ? 1 : 0;
    can.style.opacity = sep ? 1 : 0; can.setAttribute('transform', `translate(${80 + (sep ? 18 : 0)} ${Y(s.alt)})`);
    svg.querySelector('.chute').style.opacity = s.phase === 'chute' || s.phase === 'descent' || s.phase === 'landed' ? 1 : 0; svg.querySelector('.lines').style.opacity = svg.querySelector('.chute').style.opacity;
    for (const k of ['alt', 'p', 'T', light ? 'lux' : 'acc']) {
      const key = k === 'alt' ? 'alt' : k; b.querySelector('.v-' + k).textContent = fmt[k](s[key === 'acc' ? 'acc' : key]);
      const [lo, hi] = RANGE[k]; const tmax = M.tLand + 1;
      b.querySelector('.pl-' + k).setAttribute('d', hist.length ? 'M' + hist.map((q) => `${(q.t / tmax * 200).toFixed(1)} ${(54 - (q[key] - lo) / (hi - lo) * 52).toFixed(1)}`).join('L') : '');
    }
  };
  const stepTo = (tt) => {
    while (time < tt) {
      time = Math.min(tt, time + 0.1); const s = M.at(time); hist.push(s);
      if (time >= nextRow) { nextRow += 1 / CONFIG.flight.sampleHz; rows.push(light ? `${s.t.toFixed(1)},${s.p.toFixed(2)},${s.T.toFixed(1)},${Math.round(s.lux)}` : `${s.t.toFixed(1)},${s.p.toFixed(2)},${s.T.toFixed(1)},${s.acc.toFixed(2)}`); }
      if (s.phase === 'landed' && !landed) { landed = true; running = false; go.disabled = true; c.say('fl.landed', 'happy', { n: rows.length - 1 }); reach(c, 'landed'); }
    }
    csv.textContent = rows.slice(-5).join('\n'); draw(M.at(time));
  };
  go.addEventListener('click', () => { if (landed) return; running = true; go.disabled = true; time = 0; c.e.audio.powerOn(); c.say('fl.go', 'pointing'); });
  sp.addEventListener('click', () => { speed = speed === 2 ? 8 : 2; sp.textContent = '×' + speed; c.e.audio.click(); });
  if (replay) { running = false; stepTo(M.tLand + 0.5); go.disabled = true; b.querySelector('.fl-bottom .btnrow').classList.add('hidden'); } else draw(M.at(0));
  let lastPhase = 'pad';
  return {
    full: true,
    update(dt) {
      if (!running) return; stepTo(time + dt * speed); const ph = M.at(time).phase;
      if (ph !== lastPhase) { lastPhase = ph; if (has('fl.ph.' + ph)) c.say('fl.ph.' + ph, 'pointing'); }
    },
    complete() { running = false; stepTo(M.tLand + 0.5); },
    model: M,
  };
  function has(ph) { return ['eject', 'chute'].includes(ph); }
}
