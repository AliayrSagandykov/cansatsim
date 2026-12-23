// Task types of the Mission. A task gets a context c (engine, board model/view, spec) and returns a handle:
//   { start(), tap(x,y), down/move/up(), update(dt), complete(), destroy(), hintKey(), focus() }
// It calls c.done() when its goal is reached. complete() finishes it as a correct learner would (tests).
import { CONFIG } from './config.js';
import { t, has, num } from './i18n.js';
import { U1_FEATURES } from './partsart.js';
import { shuffle } from './quiz.js';
import { FAULTS, BAD_JOINTS } from './content/mission.js';

// 'REF.LABEL' → pad key ('U1.GPIO4' → 'U1:4')
export function resolvePad(model, s) {
  if (!s) return null; if (s.includes(':')) return model.pad(s) ? s : null;
  const [ref, label] = s.split('.'); const p = model.part(ref); if (!p) return null;
  const pad = p.pads.find((d) => d.label === label || d.fn === label); return pad ? pad.key : null;
}
const netName = (net) => (has('net.' + net) ? t('net.' + net) : String(net).startsWith('NC') ? t('net.NC') : net);
const padName = (model, key) => { const p = model.pad(key); return p ? `${p.ref} · ${p.label}` : key; };
export { netName, padName };

const bboxHit = (b, x, y, m = 0.6) => b && x >= b[0] - m && x <= b[2] + m && y >= b[1] - m && y <= b[3] + m;

export const TASKS = {
  listen: () => ({}),

  // tap each zone of the board (systems tour)
  tapZones(c) {
    const { e, view, model, spec } = c; const got = new Set(); const marks = {};
    const draw = () => { view.clearMarks(); for (const z of spec.zones) { const b = model.bboxOfParts(z.parts, 0.8); marks[z.id] = view.markRect(b, got.has(z.id) ? 'done' : 'target'); } };
    draw();
    return {
      tap(x, y) {
        const z = spec.zones.find((zz) => bboxHit(model.bboxOfParts(zz.parts, 0.8), x, y)); if (!z) return;
        if (got.has(z.id)) return; got.add(z.id); e.audio.good(); draw();
        for (const ref of z.parts) view.partEl(ref)?.classList.add('flash');
        c.say(`m.${c.beat.id}.${z.id}`, got.size === spec.zones.length ? 'happy' : 'neutral');
        if (got.size === spec.zones.length) c.done();
      },
      left: () => spec.zones.filter((z) => !got.has(z.id)),
      complete() { spec.zones.forEach((z) => got.add(z.id)); draw(); },
      hintKey: () => 'hint.tapZones',
    };
  },

  pickBoard(c) { return { complete() { c.e.lab?.pick?.(c.e.boardId); }, hintKey: () => 'hint.pickBoard' }; },

  // goal is reached inside the lab (labs/*.js call c.done())
  lab(c) { return { tap: (x, y, ev) => c.e.lab?.tap?.(x, y, ev), complete() { c.e.lab?.complete?.(); }, hintKey: () => (has('hint.lab.' + c.spec.goal) ? 'hint.lab.' + c.spec.goal : 'hint.lab') }; },

  // tap the listed pads (any order)
  tapPads(c) {
    const { e, view, model, spec, level } = c; const keys = spec.pads.map((s) => c.resolvePad(s)).filter(Boolean); const got = new Set();
    const draw = () => {
      view.clearMarks();
      for (const k of keys) {
        if (got.has(k)) { view.markPad(k, { cls: 'done' }); continue; }
        if (level === 'easy') view.markPad(k, { cls: 'target' }); else view.markRect(model.bboxOfParts([model.pad(k).ref], 0.6), 'target soft');
      }
    };
    draw();
    return {
      tap(x, y) {
        if (e.blocked) return; const p = view.pickPad(x, y); if (!p) return;
        if (spec.trace) e.lab?.trace?.(p.net, p.key);
        if (keys.includes(p.key) && !got.has(p.key)) {
          got.add(p.key); draw(); e.audio.good();
          const k = `m.${c.beat.id}.ok`; if (got.size === keys.length) { if (has(k)) c.say(k, 'happy'); c.done(); }
          else c.say('tap.okMore', 'happy', { pad: padName(model, p.key) });
        } else if (!got.has(p.key)) { if (!e.wrongTap()) c.say('tap.wrongPad', 'thinking', { pad: padName(model, p.key), net: netName(p.net) }); }
      },
      left: () => keys.filter((k) => !got.has(k)),
      complete() { keys.forEach((k) => got.add(k)); draw(); },
      hintKey: () => `hint.${c.beat.id}`,
    };
  },

  // ESP32 module tour: tap each feature
  tapFeatures(c) {
    const { e, view, spec, level } = c; const list = level === 'easy' && spec.easy ? spec.easy : spec.features; const got = new Set();
    const draw = () => { view.clearMarks(); for (const f of list) view.markRect(U1_FEATURES[f], got.has(f) ? 'done' : 'target'); };
    draw();
    return {
      tap(x, y) {
        const f = list.find((ff) => bboxHit(U1_FEATURES[ff], x, y, 0.4)); if (!f || got.has(f)) return;
        got.add(f); draw(); e.audio.good(); c.say('m.c_feat.' + f, got.size === list.length ? 'happy' : 'pointing');
        if (got.size === list.length) c.done();
      },
      left: () => list.filter((f) => !got.has(f)),
      complete() { list.forEach((f) => got.add(f)); draw(); },
      hintKey: () => 'hint.tapFeatures',
    };
  },

  tapParts(c) {
    const { e, view, model, spec } = c; const got = new Set();
    const draw = () => { view.clearMarks(); for (const r of spec.parts) view.markRect(model.bboxOfParts([r], 0.5), got.has(r) ? 'done' : 'target'); };
    draw();
    return {
      tap(x, y) {
        const r = spec.parts.find((rr) => bboxHit(model.part(rr).bbox, x, y, 0.5)); if (!r || got.has(r)) return;
        got.add(r); draw(); e.audio.good(); c.say(`m.${c.beat.id}.${r}`, 'pointing');
        if (got.size === spec.parts.length) c.done();
      },
      left: () => spec.parts.filter((r) => !got.has(r)),
      complete() { spec.parts.forEach((r) => got.add(r)); draw(); },
      hintKey: () => 'hint.tapParts',
    };
  },

  // flip the slide switch ON → power flows, LED lights
  switch(c) {
    const { e, view, model } = c; let on = false;
    const sw = model.part('SW1').bbox; view.markRect(sw, 'target');
    const turnOn = () => {
      on = true; view.setSwitch(true); view.setPower(true); e.audio.switchClick(); e.audio.powerOn(); view.clearMarks();
      view.clearHL(); ['BAT+', '5V_PIN', '3V3'].forEach((n) => view.highlightNet(n, { flow: true }));
      setTimeout(() => view.setLed(true), 500);
      c.say('m.j_on.ok', 'happy'); c.done();
    };
    return {
      tap(x, y) { if (!on && bboxHit(sw, x, y, 1.2)) turnOn(); },
      complete() { if (!on) turnOn(); },
      hintKey: () => 'hint.switch',
    };
  },

  // multimeter: black probe sits on GND, learner taps pads with the red probe
  probe(c) {
    const { e, view, model, spec } = c; const mm = e.lab; let step = 0; const mode = spec.mode || 'v';
    const gndKey = 'J1:2'; view.setProbe('black', gndKey);
    mm?.setMode?.(mode); mm?.setSwitchHandler?.((on) => { view.setSwitch(on); view.setPower(on); e.audio.switchClick(); mm.setSwitch(on); });
    mm?.setSwitch?.(view.sw);
    const target = () => spec.steps[step];
    const markTargets = () => {
      view.clearMarks(); if (step >= spec.steps.length) return; const s = target();
      const pads = model.padsOf(s.red).filter((p) => !p.ref.startsWith('C') || s.red === 'GND');
      if (c.level === 'easy') pads.slice(0, 3).forEach((p) => view.markPad(p.key, { cls: 'target' }));
      if (spec.switchOn && !view.sw) view.markRect(model.part('SW1').bbox, 'target');
    };
    markTargets();
    const measure = (p) => {
      view.setProbe('red', p.key); e.audio.tick();
      if (mode === 'cont') {
        const beep = p.net === 'GND'; mm?.show(beep ? 'beep' : 'OL', p);
        if (beep) { e.audio.contBeep(true); setTimeout(() => e.audio.contBeep(false), 450); }
        return beep;
      }
      const v = model.voltage(p.net, { sw: view.sw }); mm?.show(v, p); return v;
    };
    return {
      tap(x, y) {
        if (e.blocked || step >= spec.steps.length) return;
        // tapping the switch body (not a pad) toggles it
        const sw = model.part('SW1').bbox; const p = view.pickPad(x, y, null, 1.3);
        // while the switch still has to be turned on, a tap anywhere on its body turns it (its middle pad is under it)
        if (bboxHit(sw, x, y, 0.6) && (!p || (spec.switchOn && !view.sw))) { const on = !view.sw; view.setSwitch(on); view.setPower(on); mm?.setSwitch?.(on); e.audio.switchClick(); markTargets(); return; }
        if (!p) return;
        const r = measure(p); const s = target();
        if (p.net === s.red) {
          if (spec.switchOn && !view.sw && s.red !== 'BAT+') { c.say('mm.swfirst', 'pointing'); markTargets(); return; }
          const k = `m.${c.beat.id}.s${step}`; step++;
          const vtxt = mode === 'cont' ? (r ? t('mm.beep') : 'OL') : num(r, 2) + ' ' + t('u.V');
          c.say(has(k) ? k : 'mm.got', step >= spec.steps.length ? 'happy' : 'neutral', { v: vtxt, net: netName(p.net) });
          markTargets(); if (step >= spec.steps.length) c.done();
        } else {
          const vtxt = mode === 'cont' ? (r ? t('mm.beep') : 'OL') : r == null ? t('mm.float') : num(r, 2) + ' ' + t('u.V');
          c.say('mm.notThis', 'thinking', { v: vtxt, net: netName(p.net), want: netName(s.red) });
        }
      },
      complete() {
        if (spec.switchOn) { view.setSwitch(true); view.setPower(true); mm?.setSwitch?.(true); }
        while (step < spec.steps.length) { const p = model.padsOf(target().red)[0]; measure(p); step++; }
        markTargets();
      },
      destroy() { e.audio.contBeep(false); },
      left: () => spec.steps.slice(step).map((s) => s.red),
      hintKey: () => (spec.switchOn && !view.sw ? 'mm.swfirst' : 'hint.probe'),
    };
  },

  // "find the pin": the mentor names a function, the learner taps the pad of the ESP32
  findPin(c) {
    const { e, view, model } = c; const POOL = [['SDA', 'U1.GPIO4'], ['SCL', 'U1.GPIO5'], ['CS', 'U1.GPIO7'], ['SCK', 'U1.GPIO10'], ['MOSI', 'U1.GPIO6'], ['MISO', 'U1.GPIO20'], ['3V3', 'U1.3V3'], ['GND', 'U1.GND'], ['5V', 'U1.5V']];
    const n = e.lvl.findRounds; const rounds = (c.level === 'easy' ? shuffle(POOL.filter((x) => ['3V3', 'GND', '5V', 'SDA'].includes(x[0]))) : shuffle(POOL)).slice(0, n);
    let i = 0;
    const ask = () => { view.clearMarks(); view.markRect(model.part('U1').bbox, 'target soft'); if (i < rounds.length) c.say('find.ask', 'pointing', { fn: rounds[i][0], i: i + 1, n: rounds.length }); };
    return {
      start() { ask(); },
      tap(x, y) {
        if (i >= rounds.length || e.blocked) return; const p = view.pickPad(x, y, (d) => d.ref === 'U1'); if (!p) return;
        const want = c.resolvePad(rounds[i][1]);
        if (p.key === want) { view.markPad(p.key, { cls: 'done', label: rounds[i][0] }); e.audio.good(); i++; if (i >= rounds.length) { c.say('find.done', 'happy'); c.done(); } else setTimeout(ask, 500); }
        else if (!e.wrongTap()) c.say('find.wrong', 'thinking', { pad: p.label, fn: rounds[i][0] });
      },
      left: () => rounds.slice(i).map((r) => c.resolvePad(r[1])),
      complete() { i = rounds.length; },
      hintKey: () => 'hint.findPin',
    };
  },

  // tap all pads of a net (trace game)
  traceAll(c) {
    const { e, view, model, spec } = c; const all = model.padsOf(spec.net).map((p) => p.key); const got = new Set();
    e.lab?.setGoal?.(spec.net, all.length);
    return {
      tap(x, y) {
        const p = view.pickPad(x, y); if (!p) return; e.lab?.trace?.(p.net, p.key);
        if (p.net === spec.net && !got.has(p.key)) { got.add(p.key); view.markPad(p.key, { cls: 'done' }); e.audio.good(); e.lab?.setFound?.(got.size); if (got.size === all.length) { c.say('trace.allFound', 'happy', { n: all.length }); c.done(); } }
      },
      complete() { all.forEach((k) => { got.add(k); view.markPad(k, { cls: 'done' }); }); e.lab?.setFound?.(got.size); },
      left: () => all.filter((k) => !got.has(k)),
      hintKey: () => 'hint.traceAll',
    };
  },
  traceQuest(c) {
    const { e, view, spec } = c; let ok = false;
    return {
      tap(x, y) {
        const p = view.pickPad(x, y); if (!p) return; e.lab?.trace?.(p.net, p.key);
        if (p.net === spec.net && !ok) { ok = true; e.audio.good(); c.say('trace.sdaLit', 'pointing'); c.done(); }
      },
      complete() { ok = true; e.lab?.trace?.(spec.net, c.resolvePad('U1.GPIO4')); },
      hintKey: () => 'hint.traceQuest',
    };
  },

  // ---- assembly (chapter I) — UI in labs/assembly.js
  place(c) { const lab = c.e.mountLab('tray', { parts: c.spec.parts }); return { tap: (x, y) => lab.tapBoard(x, y), complete() { lab.placeAll(); }, left: () => lab.left(), hintKey: () => 'hint.place', focus: () => ({ parts: c.spec.parts }) }; },
  solder(c) { const lab = c.e.mountLab('solder', { parts: c.spec.parts }); return { start() { lab.start(); }, down: (x, y, ev) => lab.down(x, y, ev), up: (ev) => lab.up(ev), complete() { lab.finishAll(); }, left: () => lab.left(), update: (dt) => lab.tick(dt), hintKey: () => 'hint.solder', focus: () => ({ parts: c.spec.parts }) }; },
  inspect(c) {
    const { e, view, model } = c; const bad = BAD_JOINTS.map((b) => ({ ...b, keys: b.pads.map((s) => c.resolvePad(s)) })); const found = new Set();
    const all = ['U1', 'SW1', 'J1', 'C1', 'C2', 'C3', 'C4', 'U2', 'U3', 'U4'];
    const draw = () => {
      e.drawBack(new Set(all), new Set(all), new Set(bad.filter((b, i) => !found.has(i)).flatMap((b) => b.keys)));
      bad.forEach((b, i) => { if (found.has(i)) b.keys.forEach((k) => view.setJoint(k, 'good')); else if (b.kind === 'cold') b.keys.forEach((k) => view.setJoint(k, 'cold')); else { b.keys.forEach((k) => view.setJoint(k, 'good')); view.setBridge(b.keys[0], b.keys[1]); } });
    };
    draw();
    return {
      tap(x, y) {
        const p = view.pickPad(x, y); if (!p || e.blocked) return;
        const i = bad.findIndex((b) => b.keys.includes(p.key));
        if (i >= 0 && !found.has(i)) { found.add(i); e.audio.good(); c.say('insp.' + bad[i].kind, 'pointing'); draw(); if (found.size === bad.length) setTimeout(() => { c.say('insp.done', 'happy'); c.done(); }, 50); }
        else if (i < 0 && !e.wrongTap()) c.say('insp.fine', 'thinking', { pad: padName(model, p.key) });
      },
      complete() { bad.forEach((b, i) => found.add(i)); draw(); },
      left: () => bad.filter((b, i) => !found.has(i)),
      hintKey: () => 'hint.inspect',
      focus: () => ({ parts: ['U1'] }),
    };
  },

  // end-of-chapter check: 1/2/3 questions by difficulty
  check(c) {
    const { e, spec } = c; const n = e.lvl.checkQs;
    const pool = spec.pool.map((q) => (typeof q === 'object' ? q[c.board] : q)).filter((q) => q && has('q.' + q));
    const picks = shuffle(pool).slice(0, n); let i = 0; let stopped = false;
    const run = () => { if (stopped) return; if (i >= picks.length) { c.done(); return; } e.quiz.ask(picks[i], { check: true }).then(() => { i++; setTimeout(run, 400); }); };
    return { start() { run(); }, complete() { stopped = true; i = picks.length; }, destroy() { stopped = true; }, hintKey: () => null };
  },

  // fault-finding round(s) (chapter J): the lab shows the symptom (serial monitor), the learner may probe with the
  // multimeter, then presses «Знаю причину» and answers which fault it is
  fault(c) {
    const { e } = c; const n = e.lvl.faultRounds; const list = shuffle(FAULTS).slice(0, Math.max(1, n)); let i = 0; let stopped = false; let busy = false;
    const answer = () => { if (stopped || e.quiz.open || i >= list.length || busy) return; busy = true; e.quiz.ask('fault_' + list[i], { fault: true }).then(() => { i++; setTimeout(run, 500); }); };
    const run = () => {
      busy = false; if (stopped) return; if (i >= list.length) { e.lab?.setFault?.(null); c.say('fault.done', 'happy'); c.done(); return; }
      e.lab?.setFault?.(list[i], answer); c.say('fault.intro', 'thinking', { i: i + 1, n: list.length });
    };
    return { start() { run(); }, tap(x, y) { e.lab?.probeTap?.(x, y); }, complete() { stopped = true; i = list.length; e.lab?.setFault?.(null); }, destroy() { stopped = true; }, hintKey: () => 'hint.fault' };
  },
};
