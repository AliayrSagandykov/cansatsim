// Mission engine: runs beats (talk → task → question → «Далее»), lays out the screen so the camera target always
// sits in the free area, owns the board view, the labs and the tasks. Modes: menu | mission | inspect | builder | ency.
import { CONFIG } from './config.js';
import { t, has, setLang, getLang, setLevel } from './i18n.js';
import { BoardModel, BoardView, S } from './board.js';
import { Camera, freeRect, rectOf, inter } from './camera.js';
import { Mentor } from './mentor.js';
import { Quiz } from './quiz.js';
import { Audio } from './audio.js';
import { CHAPTERS, beatsFor } from './content/mission.js';
import { TASKS, resolvePad } from './tasks.js';
import { LABS } from './labs/index.js';
import { U1_FEATURES } from './partsart.js';
import { Hints } from './hints.js';

const $ = (s) => document.querySelector(s);

export class Engine {
  constructor(boardsRaw, catalog) {
    this.boardsRaw = boardsRaw; this.catalog = catalog;
    this.models = {}; for (const b of boardsRaw) this.models[b.name] = new BoardModel(b);
    this.audio = new Audio(); this.mode = 'menu'; this.paused = false; this.reduced = false; this.fastText = false;
    this.world = $('#world'); this.camG = $('#cam'); this.cam = new Camera(this.world, this.camG);
    this.mentor = new Mentor(this); this.quiz = new Quiz(this); this.hints = new Hints(this);
    this.beats = []; this.idx = 0; this.beat = null; this.task = null; this.lab = null; this.cond = {};
    this.wrongTaps = []; this.lastAct = performance.now(); this.hintGiven = false;
    this.state = null; this.view = null; this.boardId = null;
    this.ui = null; // set by main
  }
  // ---------------------------------------------------------------- state
  init(saved, params) {
    const def = { lang: CONFIG.defaultLang, level: 'medium', levelChosen: false, board: 'bh1750',
      settings: { sound: true, volume: 0.7, music: true, musicVolume: 0.35, reduced: false, allOpen: false, theme: 'light' },
      mission: { beat: null, maxCh: 0, done: {}, recheck: [], started: false, faults: {} }, builder: { slot: 0, slots: Array(CONFIG.builder.slots).fill(null), intro: false }, heard: {} };
    const s = Object.assign({}, def, saved || {});
    s.settings = Object.assign({}, def.settings, s.settings || {}); s.mission = Object.assign({}, def.mission, s.mission || {}); s.builder = Object.assign({}, def.builder, s.builder || {});
    // saves written before 23 Dec 2026 have no slot number: the project was lost on reload
    if (!Number.isInteger(s.builder.slot) || s.builder.slot < 0) s.builder.slot = 0;
    s.builder.slots = Array.from({ length: CONFIG.builder.slots }, (_, i) => s.builder.slots?.[i] || null);
    if (params.get('lang')) s.lang = params.get('lang');
    if (['easy', 'medium', 'hard'].includes(params.get('level'))) { s.level = params.get('level'); s.levelChosen = true; }
    if (['bh1750', 'mpu6050'].includes(params.get('board'))) s.board = params.get('board');
    this.state = s;
    setLang(s.lang); setLevel(s.level); this.level = s.level;
    this.reduced = !!s.settings.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches; document.body.classList.toggle('reduced', this.reduced);
    this.applyTheme();
    this.audio.setEnabled(s.settings.sound); this.audio.setVolume(s.settings.volume); this.audio.setMusic(s.settings.music); this.audio.setMusicVolume(s.settings.musicVolume);
    this.setBoard(s.board, true);
    this.rebuildBeats();
    addEventListener('resize', () => this.onResize());
    this.bindWorld();
  }
  save() { try { localStorage.setItem(CONFIG.storageKey, JSON.stringify(this.state)); } catch (e) { /* no storage */ } }
  applyTheme() {
    const d = this.state.settings.theme === 'dark'; document.body.dataset.theme = d ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', d ? '#0B1220' : '#0067DD');
  }
  setSetting(k, v) {
    this.state.settings[k] = v; const A = this.audio;
    if (k === 'sound') A.setEnabled(v); if (k === 'volume') A.setVolume(v); if (k === 'music') A.setMusic(v); if (k === 'musicVolume') A.setMusicVolume(v);
    if (k === 'theme') this.applyTheme();
    if (k === 'reduced') { this.reduced = v || matchMedia('(prefers-reduced-motion: reduce)').matches; document.body.classList.toggle('reduced', this.reduced); }
    this.save(); this.ui?.applyLang();
  }
  setLang(l) {
    setLang(l); this.state.lang = getLang(); this.save(); this.ui?.applyLang();
    if (this.mode === 'mission' && this.beat) this.goto(this.idx, { keepCam: true });
    else this.ui?.refreshMode();
  }
  setDifficulty(lv) {
    if (!CONFIG.level[lv]) return; this.state.level = lv; this.state.levelChosen = true; this.level = lv; setLevel(lv); this.save();
    const id = this.beat?.id; this.rebuildBeats();
    if (this.mode === 'mission') { let i = this.beats.findIndex((b) => b.id === id); if (i < 0) i = this.nearestIdx(id); this.goto(i); } else this.ui?.refreshMode();
  }
  get lvl() { return CONFIG.level[this.level]; }
  rebuildBeats() { this.beats = beatsFor(this.level, this.boardId); }
  nearestIdx(id) { // a beat that does not exist at this level/board: go to the first beat of its chapter
    const ch = CHAPTERS.find((c) => c.beats.some((b) => b.id === id))?.id; const i = this.beats.findIndex((b) => b.ch === ch); return Math.max(0, i);
  }
  setBoard(id, silent = false) {
    if (!this.models[id]) return; const prevBeat = this.beat?.id;
    this.boardId = id; this.state.board = id; this.model = this.models[id];
    const host = $('#boardHost'); host.innerHTML = ''; this.view = new BoardView(host, this.model);
    if (!silent) { this.save(); this.rebuildBeats(); if (this.mode === 'mission') { let i = this.beats.findIndex((b) => b.id === prevBeat); if (i < 0) i = this.nearestIdx(prevBeat); this.goto(i, { keepCam: true }); } }
    this.ui?.refreshMode?.();
  }
  // ---------------------------------------------------------------- world input
  bindWorld() {
    const w = this.world; let down = null;
    const mt = () => (this.mode === 'mission' && !this.paused && !this.quiz.open ? this.task : null);
    w.addEventListener('pointerdown', (ev) => { this.audio.unlock(); this.touch(); down = { x: ev.clientX, y: ev.clientY, t: performance.now(), id: ev.pointerId }; this.modeInput?.down?.(ev); const tk = mt(); if (tk?.down) { const [x, y] = this.boardPoint(ev); tk.down(x, y, ev); } });
    w.addEventListener('pointermove', (ev) => { this.modeInput?.move?.(ev, down); mt()?.move?.(ev); });
    w.addEventListener('pointercancel', (ev) => { mt()?.up?.(ev); down = null; });
    w.addEventListener('pointerup', (ev) => {
      this.modeInput?.up?.(ev, down); mt()?.up?.(ev);
      if (down && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) < 12) this.worldTap(ev);
      down = null;
    });
    w.addEventListener('wheel', (ev) => { if (this.modeInput?.wheel) { ev.preventDefault(); this.modeInput.wheel(ev); } }, { passive: false });
  }
  boardPoint(ev) { const [wx, wy] = this.cam.toWorld(ev.clientX, ev.clientY); return this.view.view === 'back' ? [this.model.w - wx, wy] : [wx, wy]; }
  worldTap(ev) {
    if (this.paused || this.quiz.open) return;
    const [x, y] = this.boardPoint(ev);
    if (this.mode === 'inspect') { this.modeInput?.tap?.(x, y, ev); return; }
    if (this.mode !== 'mission' || !this.task) return;
    this.task.tap?.(x, y, ev);
  }
  touch() { this.lastAct = performance.now(); }
  // wrong board taps: three within 10 s → "not at random" pause
  wrongTap() {
    this.audio.bad(); const now = performance.now() / 1000;
    this.wrongTaps = this.wrongTaps.filter((x) => now - x < CONFIG.antiSpam.windowSec); this.wrongTaps.push(now);
    if (this.wrongTaps.length >= CONFIG.antiSpam.clicks) { this.wrongTaps = []; this.mentor.say('quiz.slow', { mood: 'warning' }); this.blockUntil = now + CONFIG.antiSpam.pauseSec; this.showTargets(true); return true; }
    return false;
  }
  get blocked() { return (this.blockUntil || 0) > performance.now() / 1000; }

  // ---------------------------------------------------------------- modes
  enterMode(m) {
    // an overlay or panel that belongs to the previous mode must not survive the switch
    if (m !== 'ency' && this.ency && !this.ency.el.classList.contains('hidden')) this.ency.close();
    if (m !== 'builder' && this.mode === 'builder') this.builder?.close?.();
    if (m !== 'inspect' && this.mode === 'inspect') this.inspector?.close?.();
    this.cleanupBeat(); this.modeInput = null; this.mode = m; this.view.clearHL(); this.view.clearMarks();
    document.body.dataset.mode = m; this.ui?.refreshMode();
    if (m !== 'mission') { this.view.setView('front'); this.view.showParts(null); this.view.clearJoints(); this.view.setSwitch(false); this.view.setPower(false); this.view.setLed(false); }
    this.layout();
  }
  startMission(fresh = false) {
    if (fresh) { this.state.mission = { beat: null, maxCh: this.state.mission.maxCh || 0, done: {}, recheck: [], started: true, faults: {} }; }
    this.state.mission.started = true;
    this.enterMode('mission');
    let i = this.beats.findIndex((b) => b.id === this.state.mission.beat); if (i < 0) i = this.state.mission.beat ? this.nearestIdx(this.state.mission.beat) : 0;
    this.goto(i, { instant: true });
  }
  chapterIdx(ch) { return CHAPTERS.findIndex((c) => c.id === ch); }
  canOpenChapter(ch) { return this.state.settings.allOpen || this.chapterIdx(ch) <= (this.state.mission.maxCh || 0); }

  // ---------------------------------------------------------------- beats
  cleanupBeat() {
    try { this.task?.destroy?.(); } catch (e) { console.error(e); }
    try { this.lab?.destroy?.(); } catch (e) { console.error(e); }
    this.task = null; this.lab = null; this.quiz.close?.(); const L = $('#lab'); L.innerHTML = ''; L.className = 'hidden';
    $('#ffwd').classList.add('hidden'); this.audio.stopAll();
  }
  goto(i, opts = {}) {
    if (typeof i === 'string') i = this.beats.findIndex((b) => b.id === i);
    i = Math.max(0, Math.min(this.beats.length - 1, i | 0));
    if (this.mode !== 'mission') { this.mode = 'mission'; document.body.dataset.mode = 'mission'; this.ui?.refreshMode(); }
    this.cleanupBeat();
    this.idx = i; const b = this.beat = this.beats[i];
    this.state.mission.beat = b.id; const ci = this.chapterIdx(b.ch); if (ci > (this.state.mission.maxCh || 0)) this.state.mission.maxCh = ci; this.save();
    this.cond = { talk: false, task: false, ask: false, predict: !(b.predict && this.lvl.predict) };
    this.hintGiven = false; this.touch(); this.blockUntil = 0; this._asking = false; this._predSaid = false; this.predicted = null;
    // board state for this beat
    this.applyBoardState(b);
    // highlight
    this.view.clearHL(); this.view.clearMarks();
    for (const h of b.hl || []) this.view.highlightNet(h.net, { flow: !!h.flow });
    // lab
    const show = typeof b.show === 'string' ? { lab: b.show } : b.show;
    if (show && LABS[show.lab]) this.mountLab(show.lab, show);
    // task
    const tk = b.task || { type: 'listen' };
    const T = TASKS[tk.type]; if (!T) console.error('unknown task ' + tk.type);
    this.task = T ? T(this.taskCtx(tk)) : null;
    if (!this.task || tk.type === 'listen') this.cond.task = true;
    // camera + layout
    this.ui?.updateTop(); this.ui?.updateNext(true);
    this.layout({ instant: opts.instant || opts.keepCam || this.reduced });
    if (this.chapterFirst(i) && !opts.keepCam) this.ui?.chapterBanner(b.ch);
    // mentor
    const say = b.say || ['m.' + b.id];
    this.mentor.say(say.map((k) => this.boardKey(k)), { mood: b.mood || 'neutral' }).then(() => { if (this.beat === b) { this.cond.talk = true; this.afterTalk(); } });
  }
  mountLab(name, params = {}) {
    try { this.lab?.destroy?.(); } catch (e) { console.error(e); }
    const el = $('#lab'); el.className = 'panel lab lab-' + name; el.innerHTML = ''; el.removeAttribute('style');
    this.lab = LABS[name](this.ctx(el, params)); if (this.lab.full) el.classList.add('full'); if (this.lab.wide) el.classList.add('wide');
    return this.lab;
  }
  chapterFirst(i) { return i === 0 || this.beats[i - 1].ch !== this.beats[i].ch; }
  boardKey(k) { return has(k + '.' + this.boardId) ? k + '.' + this.boardId : k; }
  afterTalk() {
    const b = this.beat;
    if (!this.cond.predict) { // hard: predict first
      this.quiz.ask(b.predict, { predict: true }).then((r) => { if (this.beat !== b) return; this.predicted = r; this.cond.predict = true; this.task?.start?.(); this.check(); });
      return;
    }
    this.task?.start?.(); this.check();
  }
  // called by tasks when their goal is reached
  taskDone() { if (this.cond.task) return; this.cond.task = true; this.view.clearMarks(); this.audio.good(); this.check(); }
  check() {
    const b = this.beat; if (!b) return;
    if (this.cond.task && this.cond.talk && this.cond.predict && !this.cond.ask) {
      if (b.predict && this.lvl.predict && this.predicted && !this._predSaid) { this._predSaid = true; this.mentor.say([t(this.predicted.ok ? 'quiz.predictRight' : 'quiz.predictWrong'), t(`q.${b.predict}.why`)].map((text) => ({ text })), { mood: this.predicted.ok ? 'happy' : 'thinking' }); }
      if (b.ask && !this._asking) {
        this._asking = true; const qid = typeof b.ask === 'object' ? b.ask[this.boardId] : b.ask;
        setTimeout(() => {
          if (this.beat !== b) return;
          this.quiz.ask(qid).then(() => { this._asking = false; if (this.beat !== b) return; this.cond.ask = true; this.unlock(); });
        }, this.mentor.done ? 250 : 900);
        return;
      }
      if (!b.ask) { this.cond.ask = true; this.unlock(); }
    }
  }
  unlock() { this.state.mission.done[this.beat.id] = 1; this.save(); this.ui?.nextUnlocked(); }
  get nextLocked() { return !(this.cond.talk && this.cond.task && this.cond.ask && this.cond.predict); }
  hint() { this.hints.press(); }
  next() {
    // «Далее» while the mentor is still talking skips to the end of his lines
    if (!this.cond.talk) { this.mentor.finish(); if (this.nextLocked) return false; }
    if (this.nextLocked) { this.mentor.say(this.task?.hintKey?.() || 'hint.locked', { mood: 'pointing' }); this.showTargets(true); return false; }
    if (this.idx >= this.beats.length - 1) { this.state.mission.finished = true; this.save(); this.ui?.openMenu(); return true; }
    this.goto(this.idx + 1); return true;
  }
  // test API: finish the current beat as a correct learner would
  completeBeat() {
    this.mentor.flush(); if (this.quiz.open) this.quiz.complete();
    this.cond.talk = true;
    if (!this.cond.predict) { this.cond.predict = true; this.task?.start?.(); }
    if (!this.cond.task) { this.task?.complete?.(); this.cond.task = true; }
    this.lab?.complete?.();
    this.cond.ask = true; this._asking = false; this.quiz.close?.({ ok: true });
    this.mentor.flush(); this.unlock(); this.ui?.updateNext(true);
    return !this.nextLocked;
  }
  showTargets(strong) { document.body.classList.toggle('idle-hint', !!strong); clearTimeout(this._ih); this._ih = setTimeout(() => document.body.classList.remove('idle-hint'), 3000); }
  recheck(key) { const r = this.state.mission.recheck; if (!r.includes(key)) { r.push(key); this.save(); } }

  // board appearance for a beat: assembly progress in chapter I, front/back view, switch
  applyBoardState(b) {
    const v = this.view; const iI = this.chapterIdx('I'), ci = this.chapterIdx(b.ch);
    v.clearJoints(); v.setView(b.view || 'front'); v.setSwitch(b.sw === 'on'); v.setPower(b.sw === 'on'); v.setLed(false); v.setProbe('red', null); v.setProbe('black', null);
    v.setLayer('parts', true); v.setLayer('silk', true); v.setLayer('labels', true); v.setLayer('copperF', true); v.setLayer('copperB', true);
    this.placed = null; this.soldered = null;
    if (ci === iI) {
      const placed = new Set(), soldered = new Set();
      for (let k = 0; k < this.idx; k++) { const bb = this.beats[k]; if (bb.ch !== 'I') continue; if (bb.task?.type === 'place') bb.task.parts.forEach((p) => placed.add(p)); if (bb.task?.type === 'solder') bb.task.parts.forEach((p) => soldered.add(p)); }
      this.placed = placed; this.soldered = soldered;
      v.showParts(placed);
      if (v.view === 'back') this.drawBack(placed, soldered);
    } else v.showParts(null);
  }
  drawBack(placed, soldered, skipKeys = new Set()) {
    const v = this.view; v.clearJoints();
    for (const ref of placed) { const p = this.model.part(ref); v.setPins(p.pads.map((d) => d.key)); if (soldered.has(ref)) for (const d of p.pads) if (!skipKeys.has(d.key)) v.setJoint(d.key, 'good'); }
  }

  // ---------------------------------------------------------------- contexts for labs and tasks
  ctx(el, params) {
    const e = this;
    return { e, el, params, model: e.model, view: e.view, board: e.boardId, level: e.level, audio: e.audio,
      say: (k, mood = 'neutral', vars) => e.mentor.say(k, { mood, vars }), done: () => e.taskDone(), layout: () => e.layout() };
  }
  taskCtx(spec) { const c = this.ctx($('#lab'), spec); c.spec = spec; c.beat = this.beat; c.resolvePad = (s) => resolvePad(this.model, s); return c; }

  // ---------------------------------------------------------------- layout: free area, lab dock, camera, spotlight
  obstacles() {
    const ids = ['#topbar', '#mentor', '#dialog', '#btnNext', '#btnHint'];
    return ids.map((s) => { const el = $(s); if (!el || el.classList.contains('hidden')) return null; const r = el.getBoundingClientRect(); return r.width > 2 ? { x: r.left, y: r.top, w: r.width, h: r.height, id: s } : null; }).filter(Boolean);
  }
  onResize() { this.ui?.layoutClass(); this.layout({ instant: true }); this.modeInput?.resize?.(); }
  focusBox() {
    const b = this.beat; if (!b) return null; const f = this.task?.focus?.() || b.focus; const m = this.model;
    if (!f || f === 'board') return [-1, -1, m.w + 1, m.h + 1];
    if (f.rect) return f.rect;
    if (f.parts) return m.bboxOfParts(f.parts, 1.0);
    if (f.pads) return m.bboxOfPads(f.pads.map((s) => resolvePad(m, s)).filter(Boolean), 2.4);
    if (f.net) return m.bboxOfNet(f.net);
    if (f.feature) { const z = U1_FEATURES[f.feature]; return [z[0] - 3, z[1] - 3, z[2] + 3, z[3] + 3]; }
    return [-1, -1, m.w + 1, m.h + 1];
  }
  layout(opts = {}) {
    const W = innerWidth, H = innerHeight; const q = $('#quiz'); const B = document.body; const L = $('#lab');
    // the question takes its own column on a wide screen and the lower part of a tall one, so the thing it asks about
    // (board, graph, lab) stays in view
    const asking = this.quiz.open; const wide = W > H; B.classList.toggle('quiz-side', asking && wide);
    const qW = Math.round(Math.max(330, Math.min(560, W * 0.4))); B.style.setProperty('--qW', qW + 'px');
    B.classList.remove('lab-tall');
    const place = () => {
      let obs = this.obstacles(); const top = obs.find((o) => o.id === '#topbar'); const y0 = (top ? top.y + top.h : 0) + 8;
      if (asking) {
        obs = obs.filter((o) => o.id !== '#btnNext' && o.id !== '#btnHint');
        if (wide) { Object.assign(q.style, { left: 'auto', right: '0px', width: qW + 24 + 'px', top: y0 + 'px', bottom: '8px' }); obs.push({ x: W - qW - 24, y: y0, w: qW + 24, h: H - y0, id: '#quiz' }); } else {
          const dl = obs.find((o) => o.id === '#dialog'); Object.assign(q.style, { left: '0px', right: '0px', width: 'auto', top: y0 + 'px', bottom: (dl ? H - dl.y + 8 : 8) + 'px' });
          const c = q.querySelector('.q-card'); if (c) { const r = c.getBoundingClientRect(); obs = obs.filter((o) => o.id !== '#mentor'); obs.push({ x: 0, y: r.top, w: W, h: H - r.top, id: '#quiz' }); }
        }
      }
      return obs;
    };
    let obs = place(); let labR = null; let fr = null;
    if (this.mode === 'mission' && this.lab && !L.classList.contains('hidden')) {
      const dock = () => {
        fr = freeRect(obs, W, H); L.style.left = '0px'; L.style.top = '0px'; let need;
        if (this.lab.full || !this.wantsBoard()) {
          const w = Math.min(fr.w, 980); L.style.width = w + 'px'; L.style.maxHeight = fr.h + 'px'; L.style.height = 'auto'; need = L.scrollHeight + 2;
          const h = Math.min(fr.h, need); labR = { x: fr.x + (fr.w - w) / 2, y: fr.y + Math.max(0, (fr.h - h) / 2), w, h };
        } else if (fr.w > fr.h * 1.25) {
          const w = Math.max(Math.min(280, fr.w * 0.6), Math.min(fr.w * (this.lab.wide ? 0.6 : 0.5), this.lab.wide ? 680 : 560));
          L.style.width = w + 'px'; L.style.height = 'auto'; L.style.maxHeight = fr.h + 'px'; need = L.scrollHeight + 2;
          const h = Math.min(fr.h, need); labR = { x: fr.x + fr.w - w, y: fr.y + Math.max(0, (fr.h - h) / 2), w, h };
        } else {
          // portrait: the lab takes the top of the free area; on phones the board can still sit beside the mentor
          const k = B.classList.contains('lay-phonep') ? (asking ? 1 : 0.8) : 0.62;
          L.style.width = fr.w + 'px'; L.style.height = 'auto'; L.style.maxHeight = Math.round(fr.h * k) + 'px'; need = L.scrollHeight + 2;
          const h = Math.min(fr.h * k, need); labR = { x: fr.x, y: fr.y, w: fr.w, h };
        }
        return need > labR.h + 3;
      };
      // on a phone a lab that does not fit gets the room of the mentor's portrait (he shrinks), instead of cut-off buttons
      const ills = [...L.querySelectorAll('.ill,.pick-board')].slice(0, L.querySelector('.pick-board') ? 2 : 1); ills.forEach((x) => { x.style.maxHeight = ''; });
      let over = dock();
      if (over && /lay-phone/.test(B.className) && !asking) { B.classList.add('lab-tall'); obs = place(); over = dock(); }
      // still too tall: the picture gives way, so buttons and notes stay inside the panel
      if (over && ills.length) { const cutBy = L.scrollHeight + 2 - labR.h; ills.map((x) => x.getBoundingClientRect().height).forEach((h, i) => { ills[i].style.maxHeight = Math.max(70, h - cutBy) + 'px'; }); dock(); }
      Object.assign(L.style, { left: labR.x + 'px', top: labR.y + 'px', width: labR.w + 'px', height: labR.h + 'px' });
      obs.push({ ...labR, id: '#lab' });
    }
    this.labRect = labR;
    if (this.mode === 'mission') this.focusCamera(obs, opts);
    else if (this.mode === 'menu') this.menuCamera(obs, opts);
  }
  wantsBoard() { return !this.lab?.full; }
  focusCamera(obs, opts = {}) {
    const W = innerWidth, H = innerHeight; const box = this.focusBox();
    if (!box || this.lab?.full) { this.world.classList.add('faded'); this.setSpot(null); this.freeR = null; return; }
    this.world.classList.remove('faded');
    const wb = this.view.bboxWorld(box); const aspect = (wb[2] - wb[0]) / (wb[3] - wb[1]);
    const r = freeRect(obs, W, H, aspect); this.freeR = r;
    const whole = !this.beat?.focus || this.beat.focus === 'board';
    this.cam.focus(wb, r, { instant: opts.instant, pad: whole ? 0.04 : 0.12, maxS: Math.min(W, H) / 9 });
    this.focusR = this.cam.screenRect(wb);
    this.spotB = whole && !this.task?.focus?.() ? null : wb; this.setSpot(this.spotB ? this.focusR : null);
  }
  menuCamera(obs, opts) {
    const W = innerWidth, H = innerHeight; const m = $('#menu .m-in'); const mr = m ? m.getBoundingClientRect() : null;
    const side = mr && W > H; const top = $('#topbar').offsetHeight;
    // the tilt in CSS makes the board wider and a little taller, so it gets less room than the flat one
    const r = side ? { x: mr.right + 20, y: top + (H < 520 ? 14 : 44), w: W - mr.right - 40, h: H - top - (H < 520 ? 28 : 88) } : { x: 20, y: top + 14, w: W - 40, h: Math.max(120, (mr ? mr.top : H * 0.5) - top - 26) };
    this.world.classList.remove('faded');
    this.cam.focus([0, 0, this.model.w, this.model.h], r, { instant: true, pad: 0.02 }); this.setSpot(null);
    this.world.style.transformOrigin = `${(r.x + r.w / 2).toFixed(0)}px ${(r.y + r.h / 2).toFixed(0)}px`;
    this.ui?.menuTags?.(r);
  }
  setSpot(r) {
    const p = $('#spot path'); if (!p) return;
    if (!r) { p.setAttribute('d', ''); $('#spot').classList.remove('on'); return; }
    const W = innerWidth, H = innerHeight, pad = 10, x = r.x - pad, y = r.y - pad, w = r.w + 2 * pad, h = r.h + 2 * pad, rr = 14;
    p.setAttribute('d', `M0 0H${W}V${H}H0Z M${x + rr} ${y}H${x + w - rr}Q${x + w} ${y} ${x + w} ${y + rr}V${y + h - rr}Q${x + w} ${y + h} ${x + w - rr} ${y + h}H${x + rr}Q${x} ${y + h} ${x} ${y + h - rr}V${y + rr}Q${x} ${y} ${x + rr} ${y}Z`);
    $('#spot').classList.add('on');
  }
  // automatic layout check used by the tests: nothing may overlap
  overlaps() {
    const els = { topbar: '#topbar', mentor: '#mentor', dialog: '#dialog', next: '#btnNext', hint: '#btnHint', lab: '#lab', quiz: '#quiz .q-card' };
    if (this.quiz.open) { delete els.next; delete els.hint; if (innerWidth <= innerHeight) delete els.mentor; }
    const R = {}; for (const k in els) { const el = $(els[k]); if (el && !el.classList.contains('hidden')) { const r = el.getBoundingClientRect(); if (r.width > 2 && r.height > 2) R[k] = { x: r.left, y: r.top, w: r.width, h: r.height }; } }
    if (this.mode === 'mission' && this.focusR && !this.lab?.full) R.focus = this.focusR;
    const out = []; const ks = Object.keys(R);
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) if (inter(R[ks[i]], R[ks[j]], -1)) out.push(ks[i] + '×' + ks[j]);
    const W = innerWidth, H = innerHeight;
    for (const k of ks) { const r = R[k]; if (k !== 'focus' && (r.x < -1 || r.y < -1 || r.x + r.w > W + 1 || r.y + r.h > H + 1)) out.push(k + ' off-screen'); }
    return out;
  }

  // ---------------------------------------------------------------- loop
  frame(now) {
    const dt = Math.min(0.1, (now - (this._last || now)) / 1000); this._last = now;
    // the bright window travels together with the camera
    if (this.cam.update(now) && this.spotB && this.mode === 'mission' && $('#spot').classList.contains('on')) { const b = this.spotB, c = this.cam; this.setSpot({ x: b[0] * c.s + c.tx, y: b[1] * c.s + c.ty, w: (b[2] - b[0]) * c.s, h: (b[3] - b[1]) * c.s }); }
    this.mentor.update(now); if (this.mode === 'mission' && !this.paused) this.hints.update(now);
    if (!this.paused) {
      try { this.lab?.update?.(dt, now); this.task?.update?.(dt, now); this.modeInput?.update?.(dt, now); } catch (e) { console.error(e); this._loopErr = (this._loopErr || 0) + 1; }
      // a note or a readout changed the height of the lab: fit it again
      if (this.lab && this.mode === 'mission' && now - (this._lt || 0) > 350) { this._lt = now; const L = $('#lab'); if (L.scrollHeight > L.clientHeight + 3 && L.scrollHeight !== this._lh) { this.layout(); this._lh = L.scrollHeight; } }
      // idle → the mentor points at the target (after 6 s, once per beat)
      if (this.mode === 'mission' && this.nextLocked && this.cond.talk && !this.quiz.open && !this.hintGiven && now - this.lastAct > CONFIG.idleSec * 1000 && this.task?.hintKey) {
        this.hintGiven = true; const k = this.task.hintKey(); if (k) { this.mentor.say(k, { mood: 'pointing' }); this.showTargets(true); }
      }
    }
  }
  pause() { if (this.paused || this.mode === 'menu') return; this.paused = true; this._pausedAt = performance.now(); this.audio.suspend(true); this.ui?.renderPause(true); }
  resume() {
    if (!this.paused) return; this.paused = false; const d = (performance.now() - (this._pausedAt || performance.now())) / 1000;
    this.mentor.shift(d); if (this.blockUntil) this.blockUntil += d; // the game clock stood still
    this.audio.suspend(false); this.ui?.renderPause(false); this.touch();
  }
}
