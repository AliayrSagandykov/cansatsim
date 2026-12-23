// Picture labs: what a CanSat is, the flight profile, board choice, the MCU loop, the pin map, code, I2C bus,
// the water-tower analogy for capacitors, the sensor teaser and the end summary.
import { CONFIG, netColor } from '../config.js';
import { L, has } from '../i18n.js';
import { t, esc, h, sv, frame, reach, btn } from './util.js';
import { wsoIn, wsoLogo } from '../logo.js';
import { partThumb } from '../partsart.js';
import { BoardView } from '../board.js';
import { CHAPTERS } from '../content/mission.js';

export function cansat(c) {
  const b = frame(c, 'lab.cansat'); const C = CONFIG.cansat;
  b.innerHTML = `<svg class="ill" viewBox="0 0 360 246">
    <defs><linearGradient id="cang" x1="0" x2="1"><stop offset="0" stop-color="#8ea2d8"/><stop offset=".45" stop-color="#e8eeff"/><stop offset="1" stop-color="#7f93c9"/></linearGradient></defs>
    <g transform="translate(40 18)">
      <path d="M0 22 v150 a50 14 0 0 0 100 0 v-150" fill="url(#cang)" stroke="#fff" stroke-width="2"/>
      <ellipse cx="50" cy="22" rx="50" ry="14" fill="#c9d4f5" stroke="#fff" stroke-width="2"/>
      <rect x="22" y="48" width="56" height="88" rx="4" fill="${CONFIG.pcbBy[c.board].copper}" stroke="#fff" stroke-width="1.5" opacity=".95"/>
      <rect x="34" y="58" width="32" height="22" rx="2" fill="#16181f"/><rect x="30" y="96" width="40" height="22" rx="2" fill="#1f47a8" stroke="#9fc0ff"/>
      <rect x="28" y="140" width="44" height="24" rx="10" fill="#2a2f3c" stroke="#FF4B4B" stroke-width="1.5"/>${wsoIn(50, 23, 34, '#0067DD')}
      <path d="M-14 22 v150 M-20 22 h12 M-20 172 h12" stroke="#FFD21A" stroke-width="2"/>
      <path d="M0 200 h100 M0 194 v12 M100 194 v12" stroke="#FFD21A" stroke-width="2"/>
    </g>
    <text x="10" y="112" class="ill-y" transform="rotate(-90 14 112)">${C.height} ${esc(t('u.mm'))}</text>
    <text x="90" y="236" class="ill-y" text-anchor="middle">Ø${C.diameter} ${esc(t('u.mm'))}</text>
    <g transform="translate(190 34)" class="ill-list">
      <text y="0" class="ill-h">${esc(t('lab.cansat.what'))}</text>
      <text y="30">${esc(t('lab.cansat.l1'))}</text><text y="56">${esc(t('lab.cansat.l2'))}</text><text y="82">${esc(t('lab.cansat.l3'))}</text>
      <text y="120" class="ill-big">≤ ${C.massMax} ${esc(t('u.g'))}</text>
    </g></svg>`;
  return { full: true };
}

export function profile(c) {
  const b = frame(c, 'lab.profile'); const F = CONFIG.flight;
  b.innerHTML = `<svg class="ill" viewBox="0 0 420 230">
    <path d="M0 200 H420" stroke="#9FB0D8" stroke-width="2"/>
    <path id="trj" d="M40 200 C60 120 90 40 150 30 C210 34 240 70 270 120 C300 165 330 190 380 200" fill="none" stroke="#FFD21A" stroke-width="2.5" stroke-dasharray="6 6"/>
    <g class="ill-list">
      <text x="40" y="222" text-anchor="middle">${esc(t('lab.profile.launch'))}</text>
      <text x="150" y="18" text-anchor="middle">${esc(t('lab.profile.apogee', { h: F.apogee }))}</text>
      <text x="300" y="104">${esc(t('lab.profile.chute'))}</text>
      <text x="380" y="222" text-anchor="middle">${esc(t('lab.profile.land'))}</text>
    </g>
    <path d="M150 30 l-6 -6 m6 6 l6 -6 m-6 6 v-9" stroke="#FF9A2E" stroke-width="2"/>
    <g class="ill-can"><path d="M-12 -10 Q0 -26 12 -10" fill="#FF4B4B" stroke="#fff"/><path d="M-12 -10 L-3 4 M12 -10 L3 4" stroke="#fff"/><rect x="-4" y="3" width="8" height="10" rx="2" fill="#e8eeff"/>
      <animateMotion dur="6s" repeatCount="indefinite"><mpath href="#trj"/></animateMotion></g>
    <g transform="translate(16 40)" class="ill-tags"><rect width="116" height="26" rx="13"/><text x="58" y="17" text-anchor="middle">${esc(t('lab.profile.measure'))}</text></g>
    <g transform="translate(16 74)" class="ill-tags"><rect width="116" height="26" rx="13"/><text x="58" y="17" text-anchor="middle">${esc(t('lab.profile.record'))}</text></g>
    <g transform="translate(290 40)" class="ill-tags dim"><rect width="120" height="26" rx="13"/><text x="60" y="17" text-anchor="middle">${esc(t('lab.profile.radio'))}</text></g>
  </svg>`;
  return { full: true };
}

export function pick(c) {
  const b = frame(c, 'lab.pick'); const e = c.e;
  const card = (id) => { const d = h('button', 'pickcard'); d.dataset.board = id; d.innerHTML = `<span class="pc-art"></span><b>${esc(t('board.' + id))}</b><span class="pc-sub">${esc(t('board.' + id + '.sub'))}</span>`; const m = e.models[id]; const svg = sv('svg', { viewBox: `-1 -1 ${m.w + 2} ${m.h + 2}`, class: 'board-art pick-board' }); new BoardView(svg, m); d.querySelector('.pc-art').appendChild(svg); return d; };
  const row = h('div', 'pickrow'); const cards = ['bh1750', 'mpu6050'].map(card); cards.forEach((d) => row.appendChild(d)); b.appendChild(row);
  const mark = () => cards.forEach((d) => d.setAttribute('aria-pressed', d.dataset.board === e.boardId && api.chosen ? 'true' : 'false'));
  const api = {
    chosen: false,
    pick(id) {
      api.chosen = true; e.audio.click();
      if (id !== e.boardId) { const beatId = e.beat.id; e.setBoard(id, true); e.rebuildBeats(); e.idx = e.beats.findIndex((x) => x.id === beatId); e.beat = e.beats[e.idx]; e.applyBoardState(e.beat); e.layout(); e.ui?.updateTop(); }
      mark(); c.say('m.a_picked.' + id, 'happy'); reach(c, undefined); if (e.beat?.task?.type === 'pickBoard') c.done();
    },
  };
  cards.forEach((d) => d.addEventListener('click', () => api.pick(d.dataset.board)));
  mark();
  return Object.assign(api, { complete() { if (!api.chosen) api.pick(e.boardId); } });
}

export function tease(c) {
  const b = frame(c, 'lab.tease'); const other = c.board === 'bh1750' ? 'mpu6050' : 'bh1750';
  const art = h('div', 'tease-art'); art.appendChild(partThumb(c.e.models[other], 'U2'));
  b.appendChild(art); b.appendChild(h('div', 'tease-cap', `<b>${esc(t('board.' + other))}</b> · ${esc(t('board.' + other + '.sub'))}`));
  return { full: true };
}

export function loop(c) {
  const b = frame(c, 'lab.loop');
  b.innerHTML = `<div class="loopwrap"><svg class="ill loopsvg" viewBox="0 0 220 200">
    <circle cx="110" cy="100" r="70" fill="none" stroke="rgba(185,198,255,.35)" stroke-width="10"/>
    <g class="ln"><circle cx="110" cy="30" r="30"/><text x="110" y="35" text-anchor="middle">${esc(t('lab.loop.read'))}</text></g>
    <g class="ln"><circle cx="171" cy="135" r="30"/><text x="171" y="140" text-anchor="middle">${esc(t('lab.loop.decide'))}</text></g>
    <g class="ln"><circle cx="49" cy="135" r="30"/><text x="49" y="140" text-anchor="middle">${esc(t('lab.loop.write'))}</text></g>
    <circle r="7" fill="#FFD21A"><animateMotion dur="3s" repeatCount="indefinite" path="M110 30 A70 70 0 1 1 109.9 30"/></circle>
  </svg><pre class="code">${esc(t('lab.loop.code'))}</pre></div>`;
  return { full: true };
}

export function code(c) {
  const b = frame(c, 'lab.code');
  b.innerHTML = `<pre class="code">${esc(t('lab.code.src'))}</pre>`;
  return {};
}

// the 16 pins of the SuperMini as on the module (USB-C up): what each does on THIS board
export function pinmap(c) {
  const b = frame(c, 'lab.pinmap'); const m = c.model;
  const pads = m.part('U1').pads; const left = pads.filter((p) => p.x < 14).sort((a, q) => a.y - q.y), right = pads.filter((p) => p.x > 14).sort((a, q) => a.y - q.y);
  const role = (p) => { if (m.isNC(p.net)) return has('pin.free.' + p.label) ? t('pin.free.' + p.label) : t('pin.free'); return t('net.' + p.net); };
  const cell = (p) => `<button class="pm" data-pad="${p.key}" style="--nc:${m.isNC(p.net) ? 'rgba(185,198,255,.35)' : netColor(p.net)}"><b>${esc(p.label)}</b><span>${esc(role(p))}</span></button>`;
  b.innerHTML = `<div class="pmgrid"><div class="pmcol">${left.map(cell).join('')}</div><div class="pmusb">USB-C</div><div class="pmcol">${right.map(cell).join('')}</div></div>`;
  b.querySelectorAll('.pm').forEach((x) => x.addEventListener('click', () => { c.view.clearMarks(); c.view.markPad(x.dataset.pad, { cls: 'target' }); c.e.audio.click(); }));
  return { wide: true };
}

export function bus(c) {
  const b = frame(c, 'lab.bus'); const twins = c.e.beat?.id === 'd_twins'; const s = CONFIG.boards[c.board];
  const dev = twins ? [['BMP280', '0x76'], ['BMP280', '0x76']] : [['BMP280', '0x76'], [c.board === 'bh1750' ? 'BH1750' : 'MPU-6050', '0x' + s.addr.toString(16).toUpperCase()]];
  b.innerHTML = `<svg class="ill" viewBox="0 0 420 200">
    <rect x="14" y="60" width="90" height="80" rx="8" fill="#16181f" stroke="#fff"/><text x="59" y="96" text-anchor="middle" class="ill-w">ESP32-C3</text><text x="59" y="116" text-anchor="middle" class="ill-s">master</text>
    <path d="M104 80 H400" stroke="${netColor('SDA')}" stroke-width="4"/><path d="M104 118 H400" stroke="${netColor('SCL')}" stroke-width="4"/>
    <text x="392" y="74" text-anchor="end" class="ill-s">SDA</text><text x="392" y="112" text-anchor="end" class="ill-s">SCL</text>
    ${dev.map((d, i) => { const x = 170 + i * 120; return `<g class="busdev${twins ? ' clash' : ''}" style="animation-delay:${i * 1.2}s"><path d="M${x + 20} 80 V150 M${x + 40} 118 V150" stroke="#9FB0D8" stroke-width="2"/>
      <rect x="${x}" y="150" width="70" height="42" rx="6" fill="${i === 0 || twins ? '#5b2a86' : '#1f47a8'}" stroke="#fff"/><text x="${x + 35}" y="168" text-anchor="middle" class="ill-w">${d[0]}</text><text x="${x + 35}" y="185" text-anchor="middle" class="ill-a">${d[1]}</text></g>`; }).join('')}
    ${twins ? '<text x="290" y="40" text-anchor="middle" class="ill-bad">0x76 = 0x76 ?</text>' : `<g class="callmsg"><rect x="130" y="20" width="150" height="28" rx="14"/><text x="205" y="39" text-anchor="middle">${esc(t('lab.bus.call'))}</text></g>`}
  </svg>`;
  return { full: true };
}

export function tank(c) {
  const b = frame(c, 'lab.tank');
  b.innerHTML = `<svg class="ill" viewBox="0 0 420 210">
    <rect x="10" y="40" width="60" height="120" rx="6" fill="#16307a" stroke="#fff"/><text x="40" y="180" text-anchor="middle" class="ill-s">${esc(t('lab.tank.source'))}</text>
    <path d="M70 140 H360" stroke="#FF9A2E" stroke-width="8"/><path d="M70 140 H360" stroke="#fff" stroke-width="2" stroke-dasharray="4 10" class="flowanim"/>
    <rect x="220" y="40" width="54" height="70" rx="6" fill="rgba(91,203,255,.25)" stroke="#5BCBFF" stroke-width="2"/><rect x="222" y="62" width="50" height="46" fill="#5BCBFF" opacity=".7" class="tankw"/>
    <path d="M247 110 V140" stroke="#5BCBFF" stroke-width="5"/><text x="247" y="30" text-anchor="middle" class="ill-w">220 µF</text>
    <rect x="300" y="94" width="26" height="26" rx="4" fill="rgba(255,210,26,.3)" stroke="#FFD21A" stroke-width="2"/><path d="M313 120 V140" stroke="#FFD21A" stroke-width="4"/><text x="313" y="86" text-anchor="middle" class="ill-w">100 nF</text>
    <rect x="350" y="120" width="56" height="52" rx="8" fill="#1f47a8" stroke="#fff"/><text x="378" y="150" text-anchor="middle" class="ill-w">SD</text>
    <text x="378" y="194" text-anchor="middle" class="ill-s">${esc(t('lab.tank.load'))}</text>
  </svg>`;
  return { full: true };
}

export function summary(c) {
  const b = frame(c, 'lab.summary'); const e = c.e; const r = e.state.mission.recheck;
  const items = r.map((k) => `<li>${esc(t(k))}</li>`).join('');
  b.innerHTML = wsoLogo() + (r.length ? `<h3 class="sum-h re">${esc(t('sum.recheck', { n: r.length }))}</h3><ul class="sum-l">${items}</ul>` : `<h3 class="sum-h ok">${esc(t('sum.clean'))}</h3><p class="sum-p">${esc(t('sum.cleanP'))}</p>`);
  const row = h('div', 'btnrow'); row.appendChild(btn(t('menu.builder'), 'btn primary', () => e.ui?.openBuilder())); b.appendChild(row);
  b.appendChild(h('p', 'sum-p', esc(t('sum.chapters', { n: CHAPTERS.length }))));
  return { full: true };
}

export { L };
