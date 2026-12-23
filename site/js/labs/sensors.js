// Sensor-physics labs: barometer membrane ↔ altitude, BH1750 light scenes, MPU-6050 tilt/shake/free-fall,
// capacitor polarity (what a reversed electrolytic does), and the oscilloscope on the 3.3 V rail.
import { CONFIG } from '../config.js';
import { t, esc, h, sv, frame, reach, btn, num, clamp, PHYS } from './util.js';

export function baro(c) {
  const b = frame(c, 'lab.baro', true); const p0 = CONFIG.flight.groundPressure; let alt = c.params.alt ?? 0;
  const hard = c.level === 'hard';
  b.innerHTML = `<div class="baro"><svg class="ill" viewBox="0 0 200 150">
      <rect x="20" y="70" width="160" height="60" rx="6" fill="#3b2a5e" stroke="#fff"/><text x="100" y="118" text-anchor="middle" class="ill-s">${esc(t('lab.baro.cavity'))}</text>
      <path class="memb" fill="none" stroke="#e7c25a" stroke-width="6"/>
      <g class="pr">${[40, 70, 100, 130, 160].map((x) => `<path d="M${x} 14 v18 m-5 -6 l5 6 l5 -6" stroke="#5BCBFF" stroke-width="2.5" fill="none"/>`).join('')}</g>
      <path class="rz rz1" d="M46 66 l4 -4 l4 4 l4 -4 l4 4" fill="none" stroke-width="2.5"/><path class="rz rz2" d="M138 66 l4 -4 l4 4 l4 -4 l4 4" fill="none" stroke-width="2.5"/>
      <text x="100" y="10" text-anchor="middle" class="ill-s">${esc(t('lab.baro.air'))}</text></svg>
    <div class="readouts"><div><span>${esc(t('lab.baro.alt'))}</span><b class="r-alt"></b></div><div><span>${esc(t('lab.baro.p'))}</span><b class="r-p"></b></div><div><span>Δp</span><b class="r-dp"></b></div></div></div>
    <label class="slider-row"><span>${esc(t('lab.baro.slider'))}</span><input type="range" min="0" max="1000" step="10" value="${alt}"></label>
    ${hard ? `<p class="formula">h = 44330 · (1 − (p / p₀)<sup>0.1903</sup>)</p>` : ''}<p class="lab-note"></p>`;
  const inp = b.querySelector('input');
  const render = () => {
    const p = PHYS.pressure(alt, p0); const k = p / p0; // membrane bend ∝ absolute pressure (vacuum reference)
    b.querySelector('.memb').setAttribute('d', `M20 70 Q100 ${70 + 34 * k} 180 70`);
    b.querySelectorAll('.pr path').forEach((x) => x.setAttribute('stroke-width', (1 + 2.5 * k).toFixed(2)));
    b.querySelectorAll('.rz').forEach((x) => x.setAttribute('stroke', `hsl(${200 - 160 * k},90%,60%)`));
    b.querySelector('.r-alt').textContent = alt + ' ' + t('u.m'); b.querySelector('.r-p').textContent = num(p, 1) + ' ' + t('u.hPa');
    b.querySelector('.r-dp').textContent = '−' + num(p0 - p, 1) + ' ' + t('u.hPa');
    b.querySelector('.lab-note').textContent = t('lab.baro.note', { pa: num((PHYS.pressure(alt, p0) - PHYS.pressure(alt + 1, p0)) * 100, 1) });
  };
  inp.addEventListener('input', () => { alt = +inp.value; render(); c.e.touch(); if (alt >= 300) reach(c, 'climb'); });
  render();
  return { complete() { alt = Math.max(alt, 300); inp.value = alt; render(); }, input: inp };
}

// BH1750: photodiode → current ∝ light → amplifier → 16-bit ADC → lux (raw / 1.2). Saturates at raw 65535.
export function light(c) {
  const b = frame(c, 'lab.light', true); const hard = c.level === 'hard';
  const SC = [['night', 0.5], ['room', 300], ['shade', 10000], ['sun', 100000]]; const seen = new Set(); let cur = 'room';
  b.innerHTML = `<svg class="ill" viewBox="0 0 360 120">
      <g class="src"><circle cx="40" cy="40" r="22" class="sun"/></g><g class="rays"></g>
      <rect x="120" y="66" width="46" height="30" rx="4" fill="#111" stroke="#fff"/><rect x="132" y="70" width="22" height="10" rx="2" class="pdiode"/><text x="143" y="112" text-anchor="middle" class="ill-s">${esc(t('lab.light.pd'))}</text>
      <path d="M166 81 H196" stroke="#FFD21A" stroke-width="3" class="cur"/><polygon points="196,66 226,81 196,96" fill="#2450E8" stroke="#fff"/><text x="211" y="58" text-anchor="middle" class="ill-s">${esc(t('lab.light.amp'))}</text>
      <path d="M226 81 H250" stroke="#FFD21A" stroke-width="3"/><rect x="250" y="64" width="44" height="34" rx="4" fill="#16307a" stroke="#fff"/><text x="272" y="85" text-anchor="middle" class="ill-w">ADC</text><text x="272" y="112" text-anchor="middle" class="ill-s">16 bit</text>
      <path d="M294 81 H316" stroke="#5BCBFF" stroke-width="3"/><text x="320" y="86" class="ill-a">I2C</text></svg>
    <div class="btnrow center scenes"></div>
    <div class="readouts"><div><span>${esc(t('lab.light.real'))}</span><b class="r-real"></b></div><div><span>${esc(t('lab.light.shows'))}</span><b class="r-lux"></b></div>${hard ? '<div><span>raw</span><b class="r-raw"></b></div>' : ''}</div><p class="lab-note"></p>`;
  const row = b.querySelector('.scenes');
  const render = () => {
    const real = SC.find((s) => s[0] === cur)[1]; const raw = PHYS.bhRaw(real); const shown = PHYS.bhLux(raw); const sat = raw >= 65535;
    b.querySelector('.r-real').textContent = '≈ ' + num(real, real < 10 ? 1 : 0) + ' ' + t('u.lx');
    b.querySelector('.r-lux').textContent = num(shown, shown < 10 ? 1 : 0) + ' ' + t('u.lx'); if (hard) b.querySelector('.r-raw').textContent = raw;
    b.querySelector('.r-lux').classList.toggle('sat', sat);
    const k = Math.min(1, Math.log10(real + 1) / 5);
    b.querySelector('.sun').setAttribute('fill', `hsl(48,100%,${15 + 55 * k}%)`); b.querySelector('.pdiode').setAttribute('fill', `hsl(48,100%,${10 + 60 * k}%)`);
    b.querySelector('.cur').setAttribute('stroke-width', (1 + 5 * k).toFixed(1));
    const rays = b.querySelector('.rays'); rays.innerHTML = ''; const n = Math.round(1 + 7 * k); for (let i = 0; i < n; i++) sv('path', { d: `M${58 + i * 3} ${50 + i * 2} L${128 + i * 3} ${70}`, stroke: '#FFD21A', 'stroke-width': 1.5, opacity: 0.8 }, rays);
    b.querySelector('.lab-note').textContent = sat ? t(hard ? 'lab.light.satHard' : 'lab.light.sat') : t('lab.light.s.' + cur);
    row.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.s === cur ? 'true' : 'false'));
  };
  for (const [id] of SC) { const x = btn(t('lab.light.' + id), 'btn small'); x.dataset.s = id; x.addEventListener('click', () => { cur = id; seen.add(id); c.e.audio.click(); render(); if (seen.size >= 3 && seen.has('sun')) reach(c, 'scenes'); }); row.appendChild(x); }
  render();
  return { seen: () => seen, complete() { ['night', 'room', 'sun'].forEach((s) => seen.add(s)); } };
}

// MPU-6050: drag to tilt; shake; free fall (0 g!); launch (several g). Accel = gravity + motion in sensor axes.
export function imu(c) {
  const b = frame(c, 'lab.imu', true); const hard = c.level === 'hard';
  let pitch = 0, roll = 0, mode = 'rest', mt = 0; let tilted = false, fell = false; let g = [0, 0, 0]; let last = [0, 0];
  b.innerHTML = `<div class="imu"><svg class="ill imu-board" viewBox="-70 -70 140 140" style="touch-action:none">
      <g class="tilt"><rect x="-44" y="-34" width="88" height="68" rx="6" fill="#1f47a8" stroke="#fff" stroke-width="1.5"/><rect x="-12" y="-12" width="24" height="24" rx="2" fill="#111"/>
      <path d="M0 0 V-26 M-4 -21 L0 -27 L4 -21" stroke="#5BCBFF" stroke-width="2.5" fill="none"/><path d="M0 0 H26 M21 -4 L27 0 L21 4" stroke="#FF6B8A" stroke-width="2.5" fill="none"/><text x="30" y="4" class="ill-s">X</text><text x="-4" y="-30" class="ill-s">Y</text></g>
      <g class="mass" transform="translate(0 50)"><rect x="-30" y="-10" width="60" height="20" rx="3" fill="none" stroke="#9FB0D8"/><rect class="pm" x="-8" y="-7" width="16" height="14" rx="2" fill="#FFD21A"/>
      <path d="M-30 0 h6 l3 -4 l3 8 l3 -8 l3 4" stroke="#9FB0D8" fill="none"/></g></svg>
    <div class="readouts imu-r">${['ax', 'ay', 'az'].map((k) => `<div><span>${k}</span><b class="r-${k}"></b><i class="gb"><em></em></i></div>`).join('')}${['gx', 'gy', 'gz'].map((k) => `<div><span>${k}</span><b class="r-${k}"></b></div>`).join('')}</div></div>
    <div class="btnrow center"><button class="btn small" data-m="shake">${esc(t('lab.imu.shake'))}</button><button class="btn small" data-m="fall">${esc(t('lab.imu.fall'))}</button><button class="btn small" data-m="launch">${esc(t('lab.imu.launch'))}</button><button class="btn small ghost" data-m="rest">${esc(t('lab.imu.rest'))}</button></div><p class="lab-note"></p>`;
  const svg = b.querySelector('.imu-board'); const note = b.querySelector('.lab-note'); let drag = null; let gyro = [0, 0, 0];
  svg.addEventListener('pointerdown', (ev) => { drag = [ev.clientX, ev.clientY, pitch, roll]; svg.setPointerCapture?.(ev.pointerId); mode = 'rest'; });
  svg.addEventListener('pointermove', (ev) => { if (!drag) return; const r = svg.getBoundingClientRect(); roll = clamp(drag[3] + (ev.clientX - drag[0]) / r.width * 180, -90, 90); pitch = clamp(drag[2] - (ev.clientY - drag[1]) / r.height * 180, -90, 90); c.e.touch(); });
  svg.addEventListener('pointerup', () => { drag = null; });
  b.querySelectorAll('[data-m]').forEach((x) => x.addEventListener('click', () => { mode = x.dataset.m; mt = 0; c.e.audio.click(); if (mode === 'rest') { pitch = roll = 0; } }));
  const rad = Math.PI / 180;
  return {
    update(dt) {
      mt += dt; const pr = [pitch, roll];
      gyro = [(pr[0] - last[0]) / Math.max(dt, 1e-3), (pr[1] - last[1]) / Math.max(dt, 1e-3), 0]; last = pr;
      // gravity seen by the sensor (it measures the push of the board, not gravity itself)
      g = [Math.sin(roll * rad) * Math.cos(pitch * rad), Math.sin(pitch * rad), Math.cos(roll * rad) * Math.cos(pitch * rad)];
      if (mode === 'shake') { g = g.map((v, i) => v + Math.sin(mt * 40 + i) * (i === 0 ? 1.6 : 0.5)); gyro = gyro.map((v, i) => v + Math.sin(mt * 37 + i) * 180); if (mt > 1.5) mode = 'rest'; }
      if (mode === 'fall') { g = [0.01, -0.01, 0.0]; fell = true; if (mt > 1.6) mode = 'rest'; }
      if (mode === 'launch') { g = [g[0] * 0.3, g[1] * 0.3, CONFIG.flight.launchG]; if (mt > 1.6) mode = 'rest'; }
      if (Math.abs(pitch) > 30 || Math.abs(roll) > 30) tilted = true;
      svg.querySelector('.tilt').setAttribute('transform', `scale(${Math.cos(roll * rad).toFixed(3)} ${Math.cos(pitch * rad).toFixed(3)})`);
      svg.querySelector('.pm').setAttribute('x', (-8 + clamp(g[0], -2, 2) * 9 - (mode === 'fall' ? 0 : 0)).toFixed(1));
      ['ax', 'ay', 'az'].forEach((k, i) => { b.querySelector('.r-' + k).textContent = hard ? `${num(g[i], 2)} g · ${Math.round(g[i] * CONFIG.mpu.lsbPerG)}` : `${num(g[i], 2)} g`; b.querySelector(`.r-${k}`).parentNode.querySelector('em').style.width = clamp(Math.abs(g[i]) / 2 * 100, 0, 100) + '%'; });
      ['gx', 'gy', 'gz'].forEach((k, i) => { b.querySelector('.r-' + k).textContent = `${Math.round(clamp(gyro[i], -2000, 2000))} °/s`; });
      note.textContent = t(mode === 'fall' ? 'lab.imu.n.fall' : mode === 'launch' ? 'lab.imu.n.launch' : mode === 'shake' ? 'lab.imu.n.shake' : tilted ? 'lab.imu.n.tilt' : 'lab.imu.n.rest');
      if (tilted && fell) reach(c, 'moves');
    },
    did: () => ({ tilted, fell }),
    complete() { tilted = fell = true; },
    tilt(p, r) { pitch = p; roll = r; },
  };
}

// a reversed electrolytic: heats, swells, vents
export function cap(c) {
  const b = frame(c, 'lab.cap'); let state = 'ok'; let tm = 0;
  b.innerHTML = `<svg class="ill" viewBox="-30 -8 380 208">
      <g class="capg"><rect x="110" y="30" width="80" height="110" rx="10" fill="#1b1f2e" stroke="#fff"/><rect x="164" y="30" width="20" height="110" fill="#9FB0D8"/><text x="174" y="70" text-anchor="middle" class="ill-w" fill="#1b1f2e">−</text><text x="174" y="110" text-anchor="middle" class="ill-w" fill="#1b1f2e">−</text>
      <path class="top" d="M114 32 Q150 32 186 32" stroke="#c9cfdb" stroke-width="6" fill="none"/></g>
      <path d="M130 140 V190" stroke="#d8dde6" stroke-width="5"/><path d="M170 140 V172" stroke="#d8dde6" stroke-width="5"/>
      <text x="118" y="186" text-anchor="end" class="ill-a">+ ${esc(t('lab.cap.long'))}</text><text x="182" y="170" class="ill-s">− ${esc(t('lab.cap.short'))}</text>
      <g class="smoke"><circle cx="150" cy="18" r="10"/><circle cx="138" cy="8" r="8"/><circle cx="164" cy="6" r="9"/></g></svg>
    <div class="btnrow center"><button class="btn small rev">${esc(t('lab.cap.reverse'))}</button><button class="btn small ghost fix">${esc(t('lab.cap.fix'))}</button></div><p class="lab-note">${esc(t('lab.cap.note'))}</p>`;
  const svg = b.querySelector('svg');
  b.querySelector('.rev').addEventListener('click', () => { if (state !== 'ok') return; state = 'heat'; tm = 0; c.e.audio.warn(); });
  b.querySelector('.fix').addEventListener('click', () => { state = 'ok'; svg.classList.remove('popped', 'hot'); svg.querySelector('.top').setAttribute('d', 'M114 32 Q150 32 186 32'); c.e.audio.click(); });
  return {
    update(dt) {
      if (state !== 'heat') return; tm += dt; const k = Math.min(1, tm / 1.6);
      svg.classList.add('hot'); svg.querySelector('.top').setAttribute('d', `M114 32 Q150 ${32 - 26 * k} 186 32`);
      if (k >= 1) { state = 'pop'; svg.classList.add('popped'); c.e.audio.zap(); c.say('lab.cap.popped', 'warning'); reach(c, 'pop'); }
    },
    complete() { state = 'pop'; svg.classList.add('popped'); },
  };
}

// oscilloscope on the 3V3 rail while the SD card writes; remove/add capacitors and watch the dip
export function scope(c) {
  const b = frame(c, 'lab.scope', true); const caps = { C1: true, C2: true, C3: true, C4: true }; let tm = 0; let sawReset = false, allBack = false; const pts = []; let resetT = -9;
  b.innerHTML = `<svg class="ill scopesvg" viewBox="0 0 400 170"><rect x="0" y="0" width="400" height="170" rx="8" fill="#050a2a"/>
      <g class="grid">${Array.from({ length: 9 }, (_, i) => `<path d="M${i * 50} 0 V170" />`).join('')}${Array.from({ length: 5 }, (_, i) => `<path d="M0 ${i * 42.5} H400" />`).join('')}</g>
      <path class="lim" d="M0 0 H400"/><text class="limt" x="396" text-anchor="end"></text><text class="lvl33" x="6" y="0"></text>
      <path class="trace" fill="none"/><text class="rst" x="200" y="30" text-anchor="middle">${esc(t('lab.scope.reset'))}</text></svg>
    <div class="btnrow center caps">${Object.keys(caps).map((k) => `<button class="btn small cb" data-c="${k}" aria-pressed="true">${k} · ${k === 'C1' || k === 'C4' ? '220 µF' : '100 nF'}</button>`).join('')}</div><p class="lab-note"></p>`;
  const svg = b.querySelector('svg'); const Y = (v) => 170 - (v - 2.4) / (3.6 - 2.4) * 170;
  svg.querySelector('.lim').setAttribute('d', `M0 ${Y(CONFIG.mcuMinV)} H400`); svg.querySelector('.limt').setAttribute('y', Y(CONFIG.mcuMinV) - 4); svg.querySelector('.limt').textContent = num(CONFIG.mcuMinV, 1) + ' ' + t('u.V') + ' · ' + t('lab.scope.min');
  svg.querySelector('.lvl33').setAttribute('y', Y(3.3) - 4); svg.querySelector('.lvl33').textContent = num(3.3, 2) + ' ' + t('u.V');
  b.querySelectorAll('.cb').forEach((x) => x.addEventListener('click', () => {
    caps[x.dataset.c] = !caps[x.dataset.c]; x.setAttribute('aria-pressed', caps[x.dataset.c] ? 'true' : 'false'); c.e.audio.click();
    c.view.partEl(x.dataset.c)?.classList.toggle('ghost', !caps[x.dataset.c]);
    if (sawReset && Object.values(caps).every(Boolean)) { allBack = true; c.say('lab.scope.allBack', 'happy'); reach(c, 'scope'); }
  }));
  // simplified model (illustration): dip depth from the bulk caps, fast spikes from the missing ceramics
  const rail = (time) => {
    const bulk = (caps.C1 ? 1 : 0) + (caps.C4 ? 1 : 0), cer = (caps.C2 ? 1 : 0) + (caps.C3 ? 1 : 0);
    const ph = time % 1.0; let v = 3.3; const burst = ph > 0.5 && ph < 0.6;
    if (burst) { const depth = [0.52, 0.2, 0.09][bulk]; const k = Math.sin((ph - 0.5) / 0.1 * Math.PI); v -= depth * k; }
    if (cer < 2) v += (Math.random() - 0.5) * (cer === 0 ? 0.16 : 0.07) * (burst ? 2 : 0.6);
    return v;
  };
  return {
    update(dt) {
      tm += dt; for (let i = 0; i < 4; i++) { const v = rail(tm + i * dt / 4); pts.push(v); if (v < CONFIG.mcuMinV && tm - resetT > 1) { resetT = tm; if (!sawReset) { sawReset = true; c.say('lab.scope.sawReset', 'warning'); } c.e.audio.thud(); } }
      while (pts.length > 400) pts.shift();
      svg.querySelector('.trace').setAttribute('d', 'M' + pts.map((v, i) => `${i} ${Y(Math.max(2.4, Math.min(3.6, v))).toFixed(1)}`).join('L'));
      svg.classList.toggle('reset', tm - resetT < 0.6);
      const bulk = caps.C1 || caps.C4; b.querySelector('.lab-note').textContent = t(!bulk ? 'lab.scope.noBulk' : !(caps.C2 && caps.C3) ? 'lab.scope.noCer' : 'lab.scope.ok');
    },
    sawReset: () => sawReset,
    complete() { sawReset = allBack = true; },
    destroy() { for (const k in caps) c.view.partEl(k)?.classList.remove('ghost'); },
  };
}
