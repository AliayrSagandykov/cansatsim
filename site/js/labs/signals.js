// Signal labs: a GPIO pin toggling LEDs, I2C pull-ups (open drain), the I2C bus (scan / logic analyser / register
// read) running along the real traces, and SPI as two shift registers + the CSV file on the card.
import { CONFIG, netColor } from '../config.js';
import { t, esc, h, sv, frame, reach, btn, hex, bin, num, PHYS } from './util.js';

export function gpio(c) {
  const b = frame(c, 'lab.gpio'); let high = true; const seen = new Set();
  const active = c.level !== 'easy';
  b.innerHTML = `<svg class="ill" viewBox="0 0 360 170">
    <rect x="10" y="40" width="96" height="90" rx="8" fill="#16181f" stroke="#fff"/><text x="58" y="66" text-anchor="middle" class="ill-w">ESP32-C3</text><text x="58" y="112" text-anchor="middle" class="ill-a gpv"></text>
    <circle cx="106" cy="86" r="6" fill="#e7c25a"/><text x="113" y="104" class="ill-s">GPIO8</text>
    <path d="M112 86 H170" class="gw" stroke-width="4"/><rect x="170" y="78" width="40" height="16" rx="3" fill="#c9a06a"/><text x="190" y="72" text-anchor="middle" class="ill-s">220 Ω</text>
    <path d="M210 86 H240" class="gw" stroke-width="4"/><g class="ledA"><circle cx="256" cy="86" r="14" class="ledbulb"/></g><path d="M270 86 H300 V140" stroke="#9FB0D8" stroke-width="4"/><text x="300" y="158" text-anchor="middle" class="ill-s">GND</text>
    ${active ? `<g class="ledB"><circle cx="300" cy="34" r="10" class="ledbulb blue"/></g><text x="300" y="16" text-anchor="middle" class="ill-s">${esc(t('lab.gpio.onboard'))}</text><path d="M290 34 H140 V86" fill="none" stroke="#FF9A2E" stroke-width="2" stroke-dasharray="4 4"/><text x="150" y="54" class="ill-s">3V3 → LED → GPIO8</text>` : ''}
  </svg><div class="btnrow center"></div><p class="lab-note"></p>`;
  const svg = b.querySelector('svg'); const note = b.querySelector('.lab-note');
  const render = () => {
    svg.querySelector('.gpv').textContent = high ? 'HIGH · 3,3 В'.replace('3,3 В', num(3.3, 1) + ' ' + t('u.V')) : 'LOW · 0 ' + t('u.V');
    svg.querySelectorAll('.gw').forEach((w) => w.setAttribute('stroke', high ? netColor('3V3') : '#9FB0D8'));
    svg.querySelector('.ledA').classList.toggle('on', high); svg.querySelector('.ledB')?.classList.toggle('on', !high);
    c.view.setLed(!high);
    note.textContent = t(high ? 'lab.gpio.high' : active ? 'lab.gpio.lowActive' : 'lab.gpio.low');
  };
  const set = (v) => { high = v; seen.add(v); c.e.audio.switchClick(); render(); if (seen.size >= 2) reach(c, 'toggle'); };
  const row = b.querySelector('.btnrow'); row.appendChild(btn('HIGH · 1', 'btn small', () => set(true))); row.appendChild(btn('LOW · 0', 'btn small', () => set(false)));
  render();
  return { seen: () => seen, complete() { seen.add(true); seen.add(false); } };
}

// open drain: the line idles high through the pull-up; any chip can only pull it low
export function pullup(c) {
  const b = frame(c, 'lab.pullup'); const pulls = { a: false, b: false };
  b.innerHTML = `<svg class="ill" viewBox="0 0 380 205">
    <text x="30" y="24" class="ill-a">3V3</text><path d="M44 30 V50" stroke="${netColor('3V3')}" stroke-width="3"/><rect x="36" y="50" width="16" height="36" rx="3" fill="#c9a06a"/><text x="60" y="72" class="ill-s">${esc(t('lab.pullup.r'))}</text>
    <path class="line" d="M44 86 V100 H360" stroke-width="5"/><text x="350" y="92" text-anchor="end" class="ill-w">SDA</text>
    ${['a', 'b'].map((k, i) => `<g class="pd pd-${k}" transform="translate(${150 + i * 130} 100)"><path d="M0 0 V30" stroke="#9FB0D8" stroke-width="3"/><g class="swx"><path d="M0 30 L18 46" stroke="#fff" stroke-width="3"/></g><path d="M0 56 V70 M-12 70 H12 M-7 75 H7" stroke="#9FB0D8" stroke-width="3"/><text x="0" y="-12" text-anchor="middle" class="ill-s">${i ? 'BMP280' : 'ESP32-C3'}</text></g>`).join('')}
    <text x="190" y="200" text-anchor="middle" class="ill-big lvl"></text></svg><div class="btnrow center"></div>`;
  const svg = b.querySelector('svg');
  const render = () => {
    const low = pulls.a || pulls.b; svg.querySelector('.line').setAttribute('stroke', low ? '#9FB0D8' : netColor('SDA'));
    svg.querySelector('.lvl').textContent = low ? `0 ${t('u.V')} · LOW` : `${num(3.3, 1)} ${t('u.V')} · HIGH`;
    for (const k of ['a', 'b']) svg.querySelector(`.pd-${k} .swx`).setAttribute('transform', pulls[k] ? 'rotate(-38 0 30)' : '');
  };
  const row = b.querySelector('.btnrow');
  for (const [k, lbl] of [['a', 'lab.pullup.esp'], ['b', 'lab.pullup.bmp']]) row.appendChild(btn(t(lbl), 'btn small', () => { pulls[k] = !pulls[k]; c.e.audio.switchClick(); render(); if (pulls.a || pulls.b) reach(c, 'low'); }));
  render();
  return { complete() {} };
}

// ------------------------------------------------------------------------------------------------ I2C
export function i2c(c) {
  const mode = c.params.mode || 'scan';
  const b = frame(c, mode === 'wave' ? 'lab.i2c.wave' : mode === 'reg' ? 'lab.i2c.reg' : 'lab.i2c');
  const S2 = CONFIG.boards[c.board]; const sName = c.board === 'bh1750' ? 'BH1750' : 'MPU-6050';
  const chips = { [CONFIG.bmp280.addr]: { ref: 'U3', name: 'BMP280' }, [S2.addr]: { ref: 'U2', name: sName } };
  const acked = new Set(); let nacked = false; let anim = null;
  const view = c.view;
  const flash = (on) => { view.clearHL(); if (on) { view.highlightNet('SDA', { flow: true, speed: 2 }); view.highlightNet('SCL', { flow: true, speed: 2 }); } };

  if (mode === 'scan') {
    const addrs = [CONFIG.bmp280.addr, CONFIG.bmp280.addrAlt, S2.addr, S2.addrAlt, 0x3C];
    b.innerHTML = `<div class="i2c-addrs"></div><div class="frame-row"></div><p class="lab-note"></p>`;
    const row = b.querySelector('.i2c-addrs'), fr = b.querySelector('.frame-row'), note = b.querySelector('.lab-note');
    note.textContent = t('lab.i2c.pick');
    const call = (a) => {
      if (anim) return; c.e.audio.click(); const chip = chips[a];
      const bits = [{ k: 'S', c: 'st' }, ...bin(a, 7).split('').map((x) => ({ k: x, c: 'ad' })), { k: 'W', c: 'rw' }, { k: chip ? 'ACK' : 'NACK', c: chip ? 'ack' : 'nack' }, { k: 'P', c: 'st' }];
      fr.innerHTML = bits.map((x) => `<span class="fb ${x.c}">${x.k}</span>`).join(''); flash(true);
      let i = 0; anim = { t: 0, step: () => { const el = fr.children[i]; if (el) { el.classList.add('on'); c.e.audio.bit(el.textContent === '1'); } i++; return i > bits.length; } };
      anim.end = () => {
        flash(false); anim = null;
        if (chip) { acked.add(a); view.partEl(chip.ref)?.classList.remove('flash'); void view.partEl(chip.ref)?.getBBox?.(); view.partEl(chip.ref)?.classList.add('flash'); c.say('lab.i2c.ack', 'happy', { addr: hex(a), chip: chip.name }); }
        else { nacked = true; c.say('lab.i2c.nack', 'thinking', { addr: hex(a) }); }
        row.querySelector(`[data-a="${a}"]`)?.classList.add(chip ? 'ok' : 'bad');
        if (acked.size >= 2 && nacked) reach(c, 'scan');
      };
    };
    for (const a of addrs) { const x = btn(hex(a), 'btn small addr'); x.dataset.a = a; x.addEventListener('click', () => call(a)); row.appendChild(x); }
    return {
      update(dt) { if (!anim) return; anim.t += dt; if (anim.t > (c.e.fastText ? 0 : 0.12)) { anim.t = 0; if (anim.step()) anim.end(); } },
      complete() { acked.add(CONFIG.bmp280.addr); acked.add(S2.addr); nacked = true; if (anim) anim.end(); },
      destroy() { flash(false); },
    };
  }
  if (mode === 'wave') {
    // START, 7 address bits of 0x76, W, ACK, STOP — stepped one at a time on a logic-analyser view
    const a = CONFIG.bmp280.addr; const seq = [{ k: 'start' }, ...bin(a, 7).split('').map((v, i) => ({ k: 'bit', v: +v, i })), { k: 'rw', v: 0 }, { k: 'ack', v: 0 }, { k: 'stop' }];
    b.innerHTML = `<svg class="ill wave" viewBox="0 0 440 130"></svg><p class="lab-note wave-note"></p><div class="btnrow center"></div>`;
    const svg = b.querySelector('svg'); const note = b.querySelector('.wave-note'); let cur = -1;
    const draw = () => {
      svg.innerHTML = ''; const X0 = 50, dx = 32; let scl = 'M' + X0 + ' 30', sda = 'M' + X0 + ' 70'; let x = X0;
      sv('text', { x: 6, y: 34, class: 'ill-s' }, svg, 'SCL'); sv('text', { x: 6, y: 74, class: 'ill-s' }, svg, 'SDA');
      seq.forEach((s, i) => {
        const shown = i <= cur;
        if (s.k === 'start') { sda += ` H${x + 10} V100 H${x + dx}`; scl += ` H${x + 20} V60 H${x + dx}`; }
        else if (s.k === 'stop') { sda += ` V100 H${x + 14} V70 H${x + dx}`; scl += ` V30 H${x + dx}`; }
        else { const y = s.v ? 70 : 100; sda += ` V${y} H${x + dx}`; scl += ` H${x + 8} V30 H${x + 24} V60 H${x + dx}`; }
        const lbl = s.k === 'bit' ? String(s.v) : s.k === 'rw' ? 'W' : s.k === 'ack' ? 'A' : s.k === 'start' ? 'S' : 'P';
        sv('text', { x: x + dx / 2, y: 122, 'text-anchor': 'middle', class: 'wv-l' + (shown ? ' on' : '') + (i === cur ? ' cur' : '') }, svg, lbl);
        if (i === cur) sv('rect', { x, y: 18, width: dx, height: 92, class: 'wv-cur' }, svg);
        x += dx;
      });
      sv('path', { d: scl, class: 'wv scl' }, svg); sv('path', { d: sda, class: 'wv sda' }, svg);
      const s = seq[cur]; note.textContent = cur < 0 ? t('lab.wave.intro') : s.k === 'bit' ? t('lab.wave.bit', { n: s.i + 1, v: s.v, bin: bin(a, 7), hex: hex(a) }) : t('lab.wave.' + s.k);
    };
    const step = () => { if (cur >= seq.length - 1) return; cur++; c.e.audio.bit(seq[cur].v); draw(); flash(true); setTimeout(() => flash(false), 300); if (cur >= seq.length - 1) reach(c, 'wave'); };
    b.querySelector('.btnrow').appendChild(btn(t('lab.wave.step'), 'btn small primary', step));
    draw();
    return { complete() { cur = seq.length - 1; draw(); }, destroy() { flash(false); } };
  }
  // reg: write the register address, repeated START, read one byte
  const isB = true; const reg = CONFIG.bmp280.chipIdReg, val = CONFIG.bmp280.chipId;
  const mpu = c.board === 'mpu6050';
  b.innerHTML = `<div class="btnrow center"></div><pre class="mon small"></pre><p class="lab-note"></p>`;
  const mon = b.querySelector('pre'); let lines = []; let q = []; let tm = 0; let done = false;
  const read = (addr, r, v, name) => {
    if (q.length) return; c.e.audio.click(); flash(true);
    q = [`START → ${hex(addr)} + W → ACK`, `${t('lab.reg.send')} ${hex(r)} → ACK`, `RESTART → ${hex(addr)} + R → ACK`, `← ${hex(v)}  (${bin(v)})  NACK, STOP`, t('lab.reg.result', { name, reg: hex(r), v: hex(v) })];
  };
  const row = b.querySelector('.btnrow');
  row.appendChild(btn(t('lab.reg.bmp'), 'btn small', () => read(CONFIG.bmp280.addr, reg, val, 'BMP280')));
  if (mpu) row.appendChild(btn(t('lab.reg.mpu'), 'btn small', () => read(CONFIG.boards.mpu6050.addr, CONFIG.mpu.whoAmIReg, CONFIG.mpu.whoAmI, 'MPU-6050')));
  b.querySelector('.lab-note').textContent = t(mpu ? 'lab.reg.noteMpu' : 'lab.reg.note');
  return {
    update(dt) { if (!q.length) return; tm += dt; if (tm > (c.e.fastText ? 0 : 0.45)) { tm = 0; lines.push(q.shift()); mon.textContent = lines.slice(-8).join('\n'); c.e.audio.tick(); if (!q.length) { flash(false); if (!done) { done = true; reach(c, 'reg'); } } } },
    complete() { if (!done) { done = true; lines.push(t('lab.reg.result', { name: 'BMP280', reg: hex(reg), v: hex(val) })); mon.textContent = lines.join('\n'); } },
    destroy() { flash(false); },
  };
}

// ------------------------------------------------------------------------------------------------ SPI
export function spi(c) {
  const mode = c.params.mode || 'byte'; const view = c.view;
  const b = frame(c, mode === 'file' ? 'lab.spi.file' : 'lab.spi', mode === 'file');
  const flash = (nets) => { view.clearHL(); for (const n of nets) view.highlightNet(n, { flow: true, speed: 2 }); };
  if (mode === 'byte') {
    const OUT = 0x43, IN = 0x53; // 'C' from the ESP32, 'S' from the card — just bytes to show the exchange
    let m = bin(OUT).split('').map(Number), s = bin(IN).split('').map(Number); let cs = 1, n = 0;
    b.innerHTML = `<div class="spi"><div class="sreg"><span class="sl">ESP32-C3</span><div class="bits m"></div></div>
      <div class="spi-mid"><span class="sp mosi">MOSI →</span><span class="sp miso">← MISO</span></div>
      <div class="sreg"><span class="sl">microSD</span><div class="bits s"></div></div></div>
      <div class="btnrow center"><button class="btn small cs"></button><button class="btn small primary clk">${esc(t('lab.spi.clk'))}</button></div><p class="lab-note"></p>`;
    const note = b.querySelector('.lab-note'); const csb = b.querySelector('.cs');
    const render = () => {
      b.querySelector('.bits.m').innerHTML = m.map((x, i) => `<i class="${i === 0 ? 'out' : ''}">${x}</i>`).join('');
      b.querySelector('.bits.s').innerHTML = s.map((x, i) => `<i class="${i === 0 ? 'out' : ''}">${x}</i>`).join('');
      csb.textContent = 'CS: ' + (cs ? 'HIGH' : 'LOW'); csb.classList.toggle('on', !cs);
      note.textContent = n >= 8 ? t('lab.spi.done', { m: hex(parseInt(m.join(''), 2)), s: hex(parseInt(s.join(''), 2)) }) : cs ? t('lab.spi.csHigh') : t('lab.spi.count', { n });
    };
    csb.addEventListener('click', () => { cs = cs ? 0 : 1; c.e.audio.switchClick(); flash(['CS']); render(); });
    b.querySelector('.clk').addEventListener('click', () => {
      if (n >= 8) return; if (cs) { c.say('lab.spi.csFirst', 'pointing'); c.e.audio.bad(); return; }
      const mo = m.shift(), mi = s.shift(); s.push(mo); m.push(mi); n++; c.e.audio.bit(mo); flash(['SCK', 'MOSI', 'MISO']);
      render(); if (n >= 8) { c.say('lab.spi.byteDone', 'happy'); reach(c, 'byte'); }
    });
    render();
    return { left: () => Math.max(0, 8 - n), complete() { while (n < 8) { const mo = m.shift(), mi = s.shift(); s.push(mo); m.push(mi); n++; } cs = 0; render(); }, destroy() { view.clearHL(); } };
  }
  // file: lines of CSV appearing on the card
  const light = c.board === 'bh1750'; const head = light ? 'time_s,pressure_hPa,temp_C,lux' : 'time_s,pressure_hPa,temp_C,ax_g,ay_g,az_g';
  b.innerHTML = `<div class="btnrow center"><button class="btn small primary wr">${esc(t('lab.spi.write'))}</button></div><pre class="csv big"></pre><p class="lab-note">${esc(t('lab.spi.fileNote'))}</p>`;
  const pre = b.querySelector('pre'); let rows = [head]; let on = false, tm = 0, k = 0;
  const row = () => { const p = PHYS.pressure(2 + k * 0.1).toFixed(2), T = (21.4 - k * 0.01).toFixed(1); k++; return light ? `${k - 1}.0,${p},${T},${Math.round(310 + 20 * Math.sin(k))}` : `${k - 1}.0,${p},${T},0.01,-0.02,1.00`; };
  pre.textContent = rows.join('\n');
  b.querySelector('.wr').addEventListener('click', () => { on = true; c.e.audio.click(); });
  return {
    update(dt) { if (!on) return; tm += dt; if (tm > 0.4) { tm = 0; rows.push(row()); pre.textContent = rows.slice(-9).join('\n'); flash(['SCK', 'MOSI', 'CS']); c.e.audio.tick(0.5); if (rows.length >= 7) { reach(c, 'file'); } } },
    complete() { on = true; while (rows.length < 7) rows.push(row()); pre.textContent = rows.join('\n'); },
    destroy() { view.clearHL(); },
  };
}
