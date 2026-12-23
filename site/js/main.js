// Boot: loading screen, boards.json, catalog, engine, UI, modes, persistence (localStorage + claude.hot),
// render loop, and the debug/test API window.__sim.
import { CONFIG } from './config.js';
import { t, setLang, missingKeys, clearMissing, STR, keysOf } from './i18n.js';
import { Engine } from './engine.js';
import { UI } from './ui.js';
import { loadCatalog } from './data/catalog-load.js';
import { Inspector } from './inspector.js';
import { Builder } from './builder/builder.js';
import { Ency } from './encyclopedia.js';
import { ALL_BEATS, CHAPTERS } from './content/mission.js';
import { steps } from './hints.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const fill = (p) => { const f = $('#ldFill'); if (f) f.style.width = Math.round(p * 100) + '%'; };
function readSaved() { try { return JSON.parse(localStorage.getItem(CONFIG.storageKey) || 'null') || {}; } catch (e) { return {}; } }

async function loadBoards() {
  if (window.__WSO_BOARDS__) return window.__WSO_BOARDS__;
  const r = await fetch('./assets/boards.json'); if (!r.ok) throw new Error('boards ' + r.status); return r.json();
}

async function start(hot = {}) {
  fill(0.1);
  const saved = Object.assign(readSaved(), hot && typeof hot === 'object' ? hot : {});
  setLang(params.get('lang') || saved.lang || CONFIG.defaultLang);
  const [boards, catalog] = await Promise.all([loadBoards(), loadCatalog()]); fill(0.6);
  if (document.fonts?.ready) { try { await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]); } catch (e) { /* */ } }
  const eng = new Engine(boards, catalog);
  const ui = new UI(eng);
  eng.init(saved, params);
  (window.__WSO_AUDIO_MANIFEST__ ? Promise.resolve(window.__WSO_AUDIO_MANIFEST__) : fetch('./audio/manifest.json').then((r) => r.json())).then((mf) => eng.audio.setManifest(mf)).catch(() => {});
  if (params.has('test')) eng.fastText = true;
  ui.build();
  eng.inspector = new Inspector(eng); eng.builder = new Builder(eng); eng.ency = new Ency(eng);
  const loop = (now) => { eng.frame(now); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  document.body.classList.remove('booting'); fill(1);
  setTimeout(() => $('#loading')?.classList.add('gone'), 100); setTimeout(() => $('#loading')?.remove(), 600);
  window.claude?.hot?.snapshot?.(() => eng.state);
  // entry mode
  const mode = params.get('mode'); const beat = params.get('beat');
  if (beat) { eng.state.levelChosen = true; eng.enterMode('mission'); eng.goto(beat, { instant: true }); }
  else if (mode === 'builder') ui.openBuilder(); else if (mode === 'ency') ui.openEncyclopedia(); else if (mode === 'inspect') ui.openInspector();
  else if (mode === 'mission') ui.startMission(false); else ui.openMenu();
  addEventListener('visibilitychange', () => { if (document.hidden && eng.mode === 'mission') eng.pause(); });

  // ---- debug / test API
  const sim = window.__sim = {
    get state() { return { ...eng.state, mode: eng.mode, idx: eng.idx, beat: eng.beat?.id, ch: eng.beat?.ch, nextLocked: eng.nextLocked, cond: { ...eng.cond }, board: eng.boardId, level: eng.level, quizOpen: eng.quiz.open, catalog: catalog.source }; },
    get beats() { return eng.beats.map((b) => ({ id: b.id, ch: b.ch, task: b.task?.type || 'listen', ask: b.ask || null, show: typeof b.show === 'string' ? b.show : b.show?.lab || null })); },
    allBeats: ALL_BEATS.map((b) => b.id), chapters: CHAPTERS.map((c) => c.id),
    goto(id) { eng.state.levelChosen = true; if (eng.mode !== 'mission') eng.enterMode('mission'); eng.goto(id, { instant: true }); eng.cam.finish(); return eng.beat?.id; },
    completeBeat() { const ok = eng.completeBeat(); eng.cam.finish(); return ok; },
    next() { const r = eng.next(); eng.cam.finish(); return r; },
    setLang: (l) => eng.setLang(l), setDifficulty: (lv) => eng.setDifficulty(lv), setBoard: (b) => eng.setBoard(b),
    openMode(name) { ({ menu: () => ui.openMenu(), mission: () => ui.startMission(false), builder: () => ui.openBuilder(), ency: () => ui.openEncyclopedia(), inspect: () => ui.openInspector() })[name]?.(); return eng.mode; },
    get builder() { return eng.builder.api; },
    overlaps: () => eng.overlaps(),
    layout: () => { eng.layout({ instant: true }); eng.cam.finish(); },
    focusRect: () => eng.focusR, freeRect: () => eng.freeR, labRect: () => eng.labRect,
    mentor: () => ({ text: eng.mentor.text, mood: eng.mentor.mood, log: eng.mentor.log.slice(-6) }),
    steps, missingKeys, clearMissing, keyCounts: () => Object.fromEntries(Object.keys(STR).map((l) => [l, keysOf(l).length])),
    lab: () => eng.lab, task: () => eng.task, eng, ui, catalog, config: CONFIG,
    // method-name collision check: no own key of the API may shadow another
    methods: () => Object.keys(sim),
  };
  if (params.has('debug')) console.info('CanSat Lab', eng.beats.length, 'beats', catalog.source);
}

const fail = (e) => { console.error(e); const m = $('#ldMsg'); if (m) m.textContent = 'Error · Қате · Ошибка: ' + (e?.message || e); };
const go = (data) => start(data ?? {}).catch(fail);
window.claude?.hot?.ready ? window.claude.hot.ready(go) : go(window.claude?.hot?.data ?? {});
