// Assembly (chapter I): the parts tray (drag or tap-tap a part onto its footprint, rotate where orientation
// matters, real consequences of a wrong orientation) and soldering from the back (press-and-hold ≈2 s per joint,
// first joints by hand, the rest under a clearly marked «ПЕРЕМОТКА ВРЕМЕНИ» with the real time skipped).
import { CONFIG } from '../config.js';
import { t, esc, h, frame, btn, num } from './util.js';
import { has } from '../i18n.js';
import { partThumb, PART_KIND } from '../partsart.js';
import { ORIENT } from '../content/mission.js';

const TRAP = { easy: [], medium: ['U1', 'C1'], hard: ['U1', 'C1', 'C4', 'J1', 'U3'] };

export function tray(c) {
  const e = c.e, m = c.model, v = c.view; const b = frame(c, 'lab.tray');
  if (!e.placed) e.placed = new Set();
  const items = c.params.parts.map((ref) => ({ ref, kind: PART_KIND[ref], rot: TRAP[c.level].includes(ref) ? 180 : 0, used: false }));
  let sel = null;
  const list = h('div', 'tray'); b.appendChild(list); const note = h('p', 'lab-note', esc(t('lab.tray.note'))); b.appendChild(note);
  const free = () => c.params.parts.filter((r) => !e.placed.has(r));
  const marks = () => { v.clearMarks(); for (const r of free()) v.markRect(m.part(r).bbox, 'target'); };
  const render = () => {
    list.innerHTML = '';
    for (const it of items) {
      const d = h('div', 'titem' + (it.used ? ' used' : '') + (sel === it ? ' sel' : '')); d.dataset.ref = it.ref;
      const art = h('div', 'tart'); art.appendChild(partThumb(m, it.ref, it.rot)); d.appendChild(art);
      d.appendChild(h('span', 'tname', esc(t('part.' + it.kind))));
      if (ORIENT[it.ref] && !it.used) { const r = btn(t('lab.tray.rotate'), 'btn small rot', () => { it.rot = it.rot ? 0 : 180; e.audio.click(); render(); }); d.appendChild(r); }
      if (!it.used) bindDrag(d, it);
      list.appendChild(d);
    }
    v.showParts(e.placed);
  };
  // drop at board point (x,y)
  const drop = (it, x, y) => {
    const F = free().find((r) => PART_KIND[r] === it.kind && inside(m.part(r).bbox, x, y, 3));
    if (!F) { if (!e.wrongTap()) c.say('asm.where', 'pointing', { part: t('part.' + it.kind) }); return false; }
    if (ORIENT[it.ref] && it.rot !== 0) {
      e.audio.warn(); e.recheck('rc.asm.' + it.kind); c.say('asm.wrong.' + it.kind, 'warning'); flashBad(F); return false;
    }
    it.used = true; sel = null; e.placed.add(F); e.audio.seated(); v.partEl(F)?.classList.add('flash');
    c.say(has('asm.ok.' + it.kind) ? 'asm.ok.' + it.kind : 'asm.ok', 'happy');
    render(); marks();
    if (!free().length) c.done();
    return true;
  };
  const flashBad = (ref) => { const g = v.partEl(ref); v.showParts(new Set([...e.placed, ref])); g?.classList.add('wrong'); setTimeout(() => { g?.classList.remove('wrong'); v.showParts(e.placed); }, 1400); };
  function bindDrag(d, it) {
    let ghost = null, start = null;
    d.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('.rot')) return; e.audio.unlock(); e.touch(); start = [ev.clientX, ev.clientY]; d.setPointerCapture?.(ev.pointerId);
    });
    d.addEventListener('pointermove', (ev) => {
      if (!start) return; if (!ghost && Math.hypot(ev.clientX - start[0], ev.clientY - start[1]) < 8) return;
      if (!ghost) { ghost = h('div', 'ghost-drag'); const bb = m.part(it.ref).bbox; const s = e.cam.s; ghost.style.width = (bb[2] - bb[0] + 1.6) * s + 'px'; ghost.style.height = (bb[3] - bb[1] + 1.6) * s + 'px'; ghost.appendChild(partThumb(m, it.ref, it.rot)); document.body.appendChild(ghost); }
      ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px';
    });
    const end = (ev) => {
      if (!start) return; const wasDrag = !!ghost; ghost?.remove(); ghost = null; start = null;
      if (wasDrag) { const el = document.elementFromPoint(ev.clientX, ev.clientY); if (el && el.closest('#world')) { const [x, y] = e.boardPoint(ev); drop(it, x, y); } }
      else { sel = sel === it ? null : it; e.audio.click(); render(); if (sel) c.say('asm.tapBoard', 'pointing', { part: t('part.' + it.kind) }); }
    };
    d.addEventListener('pointerup', end); d.addEventListener('pointercancel', () => { ghost?.remove(); ghost = null; start = null; });
  }
  render(); marks();
  return {
    tapBoard(x, y) { if (sel) drop(sel, x, y); },
    placeAll() { for (const it of items) { if (it.used) continue; it.rot = 0; const F = free().find((r) => PART_KIND[r] === it.kind); if (F) { it.used = true; e.placed.add(F); } } render(); v.clearMarks(); },
    items, drop,
    // for the hints: free places, each with an unused part of the right kind and its rotation
    left() { const pool = items.filter((i) => !i.used); return free().map((ref) => { const k = pool.findIndex((i) => i.kind === PART_KIND[ref]); const it = pool.splice(Math.max(0, k), 1)[0]; return { ref, src: it?.ref, kind: PART_KIND[ref], rot: it && ORIENT[it.ref] ? it.rot : 0 }; }); },
  };
}
const inside = (b, x, y, m) => x >= b[0] - m && x <= b[2] + m && y >= b[1] - m && y <= b[3] + m;

export function solder(c) {
  const e = c.e, m = c.model, v = c.view; const b = frame(c, 'lab.solder'); const S = CONFIG.solder;
  const joints = c.params.parts.flatMap((r) => m.part(r).pads.map((p) => p.key)); const done = new Set(); const hand = e.lvl.handJoints;
  let hold = null, skipping = false, skipT = 0, skipped = 0, good = 0, warnedOver = false;
  const ring = document.getElementById('holdring'); const ff = document.getElementById('ffwd');
  b.innerHTML = `<div class="sol-row"><div class="sol-cnt"></div><div class="sol-leg"><span><i class="lg heat"></i>${esc(t('lab.solder.heat'))}</span><span><i class="lg feed"></i>${esc(t('lab.solder.feed'))}</span></div></div>
    <p class="lab-note">${esc(t('lab.solder.note'))}</p><button class="btn small ghost flux">${esc(t('lab.solder.flux'))}</button>`;
  b.querySelector('.flux').addEventListener('click', () => { e.audio.click(); c.say('lab.solder.fluxSay', 'neutral'); });
  const render = () => {
    b.querySelector('.sol-cnt').textContent = t('lab.solder.count', { n: done.size, all: joints.length });
    v.clearMarks(); if (!skipping) { const next = joints.find((k) => !done.has(k)); if (next) v.markPad(next, { cls: 'target' }); }
    const sold = new Set([...(e.soldered || [])]); e.drawBack(e.placed || new Set(), sold);
    for (const k of done) v.setJoint(k, 'good');
    for (const k of (b._cold || [])) if (!done.has(k)) v.setJoint(k, 'cold');
  };
  b._cold = new Set();
  const placeRing = (x, y) => { ring.style.left = x + 'px'; ring.style.top = y + 'px'; };
  const finish = () => {
    const k = hold.key, tt = hold.t; hold = null; ring.classList.add('hidden'); e.audio.sizzle(false);
    if (tt < S.good) { b._cold.add(k); e.audio.bad(); c.say('sol.cold', 'warning'); e.recheck('rc.sol.cold'); render(); return; }
    b._cold.delete(k); done.add(k); good++; e.audio.tss();
    if (tt > S.over) { c.say('sol.over', 'warning'); if (!warnedOver) { warnedOver = true; e.recheck('rc.sol.over'); } }
    else if (good === 1) c.say('sol.good', 'happy');
    render();
    if (good >= hand && done.size < joints.length) startSkip(); else if (done.size >= joints.length) end();
  };
  const startSkip = () => { skipping = true; skipT = 0; ff.classList.remove('hidden'); ff.querySelector('.ff-t').textContent = t('ui.timeskip'); e.audio.whirr(true); c.say('sol.skip', 'neutral'); render(); };
  const end = () => {
    skipping = false; ff.classList.add('hidden'); e.audio.whirr(false);
    c.say('sol.done', 'happy', { n: joints.length, s: Math.round(joints.length * S.realSecPerJoint) }); c.done();
  };
  render();
  return {
    start() {},
    down(x, y, ev) {
      if (skipping || hold) return; const p = v.pickPad(x, y, (d) => joints.includes(d.key) && !done.has(d.key), 1.6); if (!p) return;
      hold = { key: p.key, t: 0 }; ring.classList.remove('hidden', 'green', 'red'); placeRing(ev.clientX, ev.clientY); e.audio.sizzle(true);
    },
    up() { if (hold) finish(); },
    tick(dt) {
      if (hold) {
        hold.t += dt; const k1 = Math.min(1, hold.t / S.heat), k2 = Math.max(0, Math.min(1, (hold.t - S.heat) / (S.total - S.heat)));
        ring.querySelector('.ring-heat').style.strokeDasharray = `${(k1 * 100).toFixed(1)} 100`; ring.querySelector('.ring-solder').style.strokeDasharray = `${(k2 * 100).toFixed(1)} 100`;
        ring.querySelector('.ring-txt').textContent = num(hold.t, 1) + ' ' + t('u.s');
        ring.classList.toggle('green', hold.t >= S.good && hold.t <= S.over); ring.classList.toggle('red', hold.t > S.over);
        if (hold.t > S.over + 0.9) finish();
      }
      if (skipping) {
        skipT += dt; if (skipT >= S.skipStep) {
          skipT = 0; const k = joints.find((j) => !done.has(j));
          if (k) { done.add(k); skipped += S.realSecPerJoint; e.audio.tick(0.4); ff.querySelector('.ff-count').textContent = '+' + skipped + ' ' + t('u.s'); ff.querySelector('.ff-clock').textContent = t('ui.timeskip.sub', { n: done.size, all: joints.length }); render(); }
          if (done.size >= joints.length) end();
        }
      }
    },
    finishAll() { joints.forEach((k) => done.add(k)); hold = null; ring.classList.add('hidden'); skipping = false; ff.classList.add('hidden'); e.audio.whirr(false); e.audio.sizzle(false); render(); },
    destroy() { ring.classList.add('hidden'); ff.classList.add('hidden'); e.audio.whirr(false); e.audio.sizzle(false); },
    joints,
    left: () => { const keys = joints.filter((k) => !done.has(k)); return { keys: skipping ? [] : keys, n: skipping ? 0 : Math.min(keys.length, Math.max(0, hand - good)), length: keys.length }; },
  };
}
