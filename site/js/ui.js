// DOM UI: top bar, main menu, «Далее», pause, settings, difficulty picker, in-page confirm, toast, chapter drawer
// and banner, and switching between modes (menu / mission / inspect / builder / ency).
import { wsoLogo } from './logo.js';
import { t, getLang } from './i18n.js';
import { CONFIG } from './config.js';
import { CHAPTERS } from './content/mission.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LOCK = '<svg class="lk" viewBox="0 0 16 16"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>';
const ARROW = '<svg class="ar" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>';
export const ICONS = {
  mission: '<path d="M12 3c3 2 5 6 5 10l-2 4H9l-2-4c0-4 2-8 5-10z"/><circle cx="12" cy="10" r="2"/><path d="M9 17l-2 4M15 17l2 4"/>',
  builder: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/><path d="M11 7.5h4a2 2 0 0 1 2 2V13"/>',
  ency: '<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h10"/>',
  inspect: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  chapters: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  play: '<path d="M8 5l11 7-11 7z"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;

export class UI {
  constructor(eng) { this.e = eng; eng.ui = this; }
  build() {
    const e = this.e;
    $('#btnPause').addEventListener('click', () => { e.audio.click(); e.pause(); });
    $('#btnSound').addEventListener('click', () => { e.setSetting('sound', !e.state.settings.sound); e.audio.click(); });
    $('#brandLogo').outerHTML = wsoLogo();
    $('#btnHome').addEventListener('click', () => { if (e.mode === 'menu') return; e.audio.click(); this.openMenu(); });
    $('#progress').addEventListener('click', () => { e.audio.click(); this.drawer(); });
    $('#btnNext').addEventListener('click', () => { e.audio.unlock(); if (e.next()) e.audio.click(); });
    $('#btnHint').addEventListener('click', () => { e.audio.unlock(); e.audio.click(); e.hint(); });
    for (const ev of ['pointerdown', 'keydown', 'touchend']) document.addEventListener(ev, () => e.audio.unlock(), { capture: true });
    document.addEventListener('keydown', (ev) => this.key(ev));
    this.layoutClass(); this.applyLang();
  }
  // the whole keyboard map (shown in the pause menu): Escape closes the top-most thing, else pause; P pause;
  // Enter / Space / → finish the mentor's line, then go on; H hint; 1–4 answers
  key(ev) {
    const e = this.e; const k = ev.key.toLowerCase(); const el = ev.target; const typing = el.closest?.('input:not([type=checkbox]):not([type=range]),textarea,select');
    const modal = !$('#modal').classList.contains('hidden'); const ency = $('#ency').classList.contains('overlay') && !$('#ency').classList.contains('hidden');
    if (k === 'escape') {
      if (ev.repeat) return; ev.preventDefault();
      if (modal) this.closeModal(); else if (ency && !e.paused) e.ency.leave(); else if (e.paused) e.resume(); else e.pause();
      return;
    }
    if (typing || modal || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (k === 'p' || k === 'з') { if (!ev.repeat && !ency) { if (e.paused) e.resume(); else e.pause(); } return; }
    if (e.paused || e.mode !== 'mission') return;
    if (k === 'h' || k === 'р') { if (!ev.repeat) e.hint(); return; }
    if (e.quiz.open) { if (/^[1-4]$/.test(k)) { const b = document.querySelectorAll('#quiz .q-opt')[+k - 1]; if (b && !b.disabled) b.click(); } return; }
    if (k === 'enter' || k === ' ' || k === 'arrowright') {
      if (el.closest?.('input')) return;
      const own = el.closest?.('button'); if (own && k !== 'arrowright' && !['btnNext', 'btnHint'].includes(own.id) && !own.closest('#dialog')) return; // a focused lab button keeps its own Enter / Space
      if (own?.id === 'btnHint' && k !== 'arrowright') return;
      ev.preventDefault(); if (ev.repeat) return;
      if (!e.mentor.done) e.mentor.tap(); else if (!e.nextLocked) e.next(); else if (k === 'enter') e.next();
    }
  }
  layoutClass() {
    const W = innerWidth, H = innerHeight; const b = document.body;
    const cls = H < 520 && W > H ? 'lay-phonel' : W < 600 ? 'lay-phonep' : W < H ? 'lay-tabp' : 'lay-desk';
    b.classList.remove('lay-phonel', 'lay-phonep', 'lay-tabp', 'lay-desk'); b.classList.add(cls); this.lay = cls;
  }
  applyLang() {
    document.querySelectorAll('[data-ia]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.ia)); el.title = t(el.dataset.ia); });
    const snd = this.e.state.settings.sound; $('#btnSound').setAttribute('aria-pressed', snd ? 'true' : 'false'); $('#btnSound').setAttribute('aria-label', t(snd ? 'ui.soundOn' : 'ui.soundOff'));
    document.title = 'CanSat Lab — WSO';
    this.updateTop(); this.updateNext(true);
    const e = this.e; if (e.builder?.isOpen) e.builder.applyLang();
    if (e.ency && !$('#ency').classList.contains('hidden')) { if (e.ency.cur) e.ency.card(e.ency.cur); else e.ency.grid(); }
    if (e.mode === 'inspect') e.inspector?.render?.();
  }
  // ---------------------------------------------------------------- modes
  refreshMode() {
    const e = this.e; const m = e.mode; document.body.dataset.mode = m;
    const mis = m === 'mission';
    $('#menu').classList.toggle('hidden', m !== 'menu');
    e.mentor.show(mis);
    $('#progress').classList.toggle('hidden', !mis); $('#btnPause').classList.toggle('hidden', m === 'menu');
    $('#world').classList.toggle('hidden', m === 'builder' || m === 'ency');
    if (m === 'menu') this.renderMenu();
    this.updateTop(); this.updateNext(true);
  }
  openMenu() { const e = this.e; if (e.paused) e.resume(); e.builder?.close?.(); e.ency?.close?.(); e.inspector?.close?.(); e.enterMode('menu'); }
  openBuilder() { const e = this.e; e.enterMode('builder'); e.builder.open(); }
  openEncyclopedia(id) { const e = this.e; const back = e.mode; if (['builder', 'inspect', 'mission'].includes(back)) { e.ency.open(id, back); return; } e.enterMode('ency'); e.ency.open(id, 'menu'); }
  openInspector() { const e = this.e; e.enterMode('inspect'); e.inspector.open(); }
  startMission(fresh) {
    const e = this.e; const go = () => e.startMission(fresh);
    if (!e.state.levelChosen) this.levelPicker((lv) => { e.setDifficulty(lv); go(); }); else go();
  }
  renderMenu() {
    const e = this.e; const M = e.state.mission; const has = M.started && M.beat;
    const b = e.beats.find((x) => x.id === M.beat); const ci = b ? e.chapterIdx(b.ch) : 0;
    const pct = b ? Math.round(e.beats.indexOf(b) / (e.beats.length - 1) * 100) : 0;
    const tile = (id, ic, key, sub) => `<button class="m-btn" id="${id}">${icon(ic)}<span class="m-t">${esc(t(key))}<span class="m-sub">${esc(sub)}</span></span></button>`;
    $('#menu').innerHTML = `<div class="m-in"><h1>${esc(t('menu.title'))}</h1><p class="m-tag">${esc(t('menu.tag'))}</p>
      <div class="m-go">${has
    ? `<button class="m-btn primary" id="mCont">${icon('play')}<span class="m-t">${esc(t('menu.continue'))}<span class="m-sub">${esc(t('ch.' + (b?.ch || 'A')))}${pct ? ` · ${pct}%` : ''}</span></span></button><button class="m-btn" id="mMission">${icon('chapters')}<span class="m-t">${esc(t('ui.chapters'))}</span></button>`
    : `<button class="m-btn primary" id="mMission">${icon('play')}<span class="m-t">${esc(t('menu.start'))}<span class="m-sub">${esc(t('menu.mission.sub'))}</span></span></button>`}</div>
      <div class="m-tiles">${tile('mBuilder', 'builder', 'menu.builder', t('menu.s.builder'))}${tile('mInspect', 'inspect', 'menu.inspect', t('menu.s.inspect'))}${tile('mEncy', 'ency', 'menu.ency', t('menu.s.ency'))}${tile('mSettings', 'settings', 'menu.settings', t('menu.s.settings'))}</div>
      <div class="m-lang" role="group" aria-label="Тіл · Язык · Language">${[['kk', 'Қазақша'], ['ru', 'Русский'], ['en', 'English']].map(([l, n]) => `<button data-ml="${l}" lang="${l}" aria-pressed="${l === getLang()}">${n}</button>`).join('')}</div>
      </div><div class="m-stage" aria-hidden="true"></div>`;
    const c = (id, fn) => { const x = $(id); if (x) x.addEventListener('click', () => { e.audio.unlock(); e.audio.click(); fn(); }); };
    document.querySelectorAll('#menu [data-ml]').forEach((x) => x.addEventListener('click', () => { e.audio.unlock(); e.audio.click(); e.setLang(x.dataset.ml); }));
    c('#mCont', () => this.startMission(false));
    c('#mMission', () => (has ? this.chapterPicker() : this.startMission(true)));
    c('#mBuilder', () => this.openBuilder()); c('#mEncy', () => this.openEncyclopedia()); c('#mInspect', () => this.openInspector()); c('#mSettings', () => this.settings());
    requestAnimationFrame(() => e.layout({ instant: true }));
  }
  // labels around the tilted board: each one is tied to the real part by a line
  menuTags(r) {
    const st = $('#menu .m-stage'); if (!st) return; st.innerHTML = ''; const e = this.e;
    if (innerWidth <= innerHeight || r.w < 560 || r.h < 380) return;
    const mot = e.boardId === 'mpu6050';
    const L = [['J1', 'power', 'tag.power', -1], ['U1', 'brain', 'tag.brain', 1], ['U4', 'memory', 'tag.memory', -1], ['U3', 'senses', 'tag.baro', 1], ['U2', 'senses', mot ? 'tag.move' : 'tag.light', -1]];
    const W = $('#world'); const an = W.style.animation; W.style.animation = 'none'; // measure at rest, then let it float again
    const bb = e.view.flip.querySelector('.pcb').getBoundingClientRect(); let svg = '', html = '';
    L.forEach(([ref, z, key, side], i) => {
      const q = e.view.partEls.get(ref)?.getBoundingClientRect(); if (!q) return;
      const x = q.left + q.width * (side < 0 ? 0.3 : 0.7), y = q.top + q.height / 2;
      const ex = side < 0 ? Math.max(r.x + 176, bb.left - 34) : Math.min(r.x + r.w - 176, bb.right + 34); const ey = y - 14;
      svg += `<g style="--i:${i}"><path d="M${x.toFixed(0)} ${y.toFixed(0)}L${ex.toFixed(0)} ${ey.toFixed(0)}"/><circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="5"/></g>`;
      html += `<div class="m-chip${side < 0 ? ' l' : ''}" style="--i:${i};top:${ey.toFixed(0)}px;${side < 0 ? `right:${(innerWidth - ex).toFixed(0)}px` : `left:${ex.toFixed(0)}px`}"><b>${esc(t(key))}</b><small>${esc(t(key + '.s'))}</small></div>`;
    });
    W.style.animation = an; st.innerHTML = `<svg>${svg}</svg>${html}`;
  }
  chapterPicker() {
    const e = this.e;
    const rows = CHAPTERS.map((ch) => { const ok = e.canOpenChapter(ch.id); return `<button class="chrow${ok ? '' : ' locked'}" data-ch="${ch.id}" ${ok ? '' : 'disabled'}>${ok ? '' : LOCK}<b>${esc(t('ch.' + ch.id))}</b></button>`; }).join('');
    this.modal(`<h3>${esc(t('ui.chapters'))}</h3><div class="chlist">${rows}</div><div class="btnrow"><button class="btn ghost" id="mdNo">${esc(t('ui.cancel'))}</button><button class="btn" id="mdNew">${esc(t('menu.restart'))}</button></div>`, (m, close) => {
      m.querySelectorAll('.chrow:not([disabled])').forEach((b) => b.addEventListener('click', () => { close(); e.enterMode('mission'); e.goto(e.beats.findIndex((x) => x.ch === b.dataset.ch), { instant: true }); }));
      m.querySelector('#mdNo').addEventListener('click', close);
      m.querySelector('#mdNew').addEventListener('click', () => { close(); this.confirm(t('menu.restart'), t('menu.restartQ'), t('menu.restartYes'), () => this.startMission(true)); });
    });
  }
  // ---------------------------------------------------------------- top bar progress + drawer
  updateTop() {
    const e = this.e; const p = $('#progress'); if (!p || e.mode !== 'mission' || !e.beat) return;
    const ch = e.beat.ch; const list = e.beats.filter((b) => b.ch === ch); const k = list.indexOf(e.beat);
    p.innerHTML = `<span class="pg-ch"><small>${esc(t('ui.chapter'))}</small>${esc(t('ch.' + ch))}</span><span class="pg-bar">${list.map((b, i) => `<i class="${i < k || e.state.mission.done[b.id] ? 'done' : ''}${i === k ? ' cur' : ''}"></i>`).join('')}</span>`;
  }
  drawer() {
    const e = this.e;
    const rows = CHAPTERS.map((ch) => { const ok = e.canOpenChapter(ch.id); const cur = e.beat?.ch === ch.id; return `<button class="chrow${ok ? '' : ' locked'}${cur ? ' cur' : ''}" data-ch="${ch.id}" ${ok ? '' : 'disabled'}>${ok ? '' : LOCK}<b>${esc(t('ch.' + ch.id))}</b></button>`; }).join('');
    this.modal(`<h3>${esc(t('ui.chapters'))}</h3><div class="chlist">${rows}</div><div class="btnrow"><button class="btn ghost" id="mdNo">${esc(t('ui.close'))}</button></div>`, (m, close) => {
      m.querySelectorAll('.chrow:not([disabled])').forEach((b) => b.addEventListener('click', () => { close(); e.goto(e.beats.findIndex((x) => x.ch === b.dataset.ch)); }));
      m.querySelector('#mdNo').addEventListener('click', close);
    });
  }
  chapterBanner(ch) {
    const el = $('#banner'); el.innerHTML = `<span class="eyebrow">${esc(t('ui.chapter'))}</span><b>${esc(t('ch.' + ch))}</b>`;
    el.classList.remove('hidden', 'go'); void el.offsetWidth; el.classList.add('go'); clearTimeout(this._bt); this._bt = setTimeout(() => el.classList.add('hidden'), 2400);
  }
  // ---------------------------------------------------------------- «Далее»
  updateNext(force) {
    const e = this.e; const b = $('#btnNext'); if (!b) return;
    const show = e.mode === 'mission'; const locked = e.nextLocked; const last = e.idx >= e.beats.length - 1;
    const key = `${show}|${locked}|${last}|${getLang()}`; if (!force && key === this._nk) return; this._nk = key;
    b.classList.toggle('hidden', !show); $('#btnHint').classList.toggle('hidden', !show); if (!show) e.hints?.hide(); b.classList.toggle('locked', !!locked); if (locked) b.classList.remove('pulse');
    b.setAttribute('aria-disabled', locked ? 'true' : 'false');
    b.innerHTML = (locked ? LOCK : '') + `<span>${esc(last ? t('ui.finish') : t('ui.next'))}</span>` + (locked ? '' : ARROW);
    b.setAttribute('aria-label', (last ? t('ui.finish') : t('ui.next')) + (locked ? ' — ' + t('ui.locked') : ''));
    if (show && !locked && this._wantPulse) { this._wantPulse = false; b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse'); e.audio.unlockNext(); }
  }
  nextUnlocked() { this._wantPulse = true; this.updateNext(true); this.updateTop(); }
  // ---------------------------------------------------------------- pause / settings
  renderPause(on) {
    const p = $('#pauseOv'); p.classList.toggle('hidden', !on); document.body.classList.toggle('paused', on);
    this.shield(); if (!on) { p.innerHTML = ''; this._focus?.isConnected && this._focus.focus?.({ preventScroll: true }); this._focus = null; return; }
    this._focus = document.activeElement;
    const e = this.e;
    p.innerHTML = `<div class="panel">${wsoLogo()}<h3>${esc(t('ui.pause'))}</h3><p class="lvline">${esc(t('lvl.' + e.level))} · ${esc(t('lvl.' + e.level + '.g'))}</p>
      <button class="btn primary" id="pResume">${esc(t('ui.resume'))}</button>
      ${e.mode === 'mission' ? `<button class="btn" id="pChapters">${esc(t('ui.chapters'))}</button>` : ''}
      <button class="btn" id="pSettings">${esc(t('menu.settings'))}</button><button class="btn ghost" id="pMenu">${esc(t('ui.toMenu'))}</button><p class="keys">${esc(t('ui.keys'))}</p></div>`;
    setTimeout(() => p.querySelector('#pResume')?.focus({ preventScroll: true }), 30);
    const c = (id, fn) => { const x = p.querySelector(id); if (x) x.addEventListener('click', () => { e.audio.click(); fn(); }); };
    c('#pResume', () => e.resume()); c('#pChapters', () => { e.resume(); this.drawer(); }); c('#pSettings', () => this.settings()); c('#pMenu', () => { e.resume(); this.openMenu(); });
  }
  settings() {
    const e = this.e; const S = e.state.settings;
    const chk = (id, on, key) => `<label class="row"><span>${esc(t(key))}</span><input type="checkbox" id="${id}" ${on ? 'checked' : ''}></label>`;
    this.modal(`<h3>${esc(t('menu.settings'))}</h3>
      <div class="row"><span>${esc(t('ui.language'))}</span><div class="seg small">${CONFIG.langs.map((l) => `<button data-l="${l}" aria-pressed="${l === getLang()}">${{ kk: 'ҚАЗ', ru: 'РУС', en: 'ENG' }[l]}</button>`).join('')}</div></div>
      <div class="row"><span>${esc(t('ui.theme'))}</span><div class="seg small">${['light', 'dark'].map((k) => `<button data-th="${k}" aria-pressed="${k === (S.theme || 'light')}">${esc(t('theme.' + k))}</button>`).join('')}</div></div>
      <div class="row"><span>${esc(t('lvl.title'))}</span><button class="btn small" id="sLevel">${esc(t('lvl.' + e.level))}</button></div>
      <div class="row"><span>${esc(t('ui.board'))}</span><div class="seg small">${['bh1750', 'mpu6050'].map((b) => `<button data-b="${b}" aria-pressed="${b === e.boardId}">${esc(t('board.' + b))}</button>`).join('')}</div></div>
      ${chk('sSound', S.sound, 'ui.sound')}<label class="row"><span>${esc(t('ui.volume'))}</span><input type="range" id="sVol" min="0" max="100" value="${Math.round(S.volume * 100)}"></label>
      ${chk('sMusic', S.music, 'ui.music')}<label class="row"><span>${esc(t('ui.musicVolume'))}</span><input type="range" id="sMVol" min="0" max="100" value="${Math.round(S.musicVolume * 100)}"></label>
      ${chk('sReduced', S.reduced, 'ui.reduced')}${chk('sAll', S.allOpen, 'ui.allOpen')}
      <div class="btnrow"><button class="btn ghost" id="sReset">${esc(t('ui.reset'))}</button><button class="btn primary" id="sOk">${esc(t('ui.done'))}</button></div>`, (m, close) => {
      m.querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', () => { e.setLang(b.dataset.l); close(); this.settings(); }));
      m.querySelectorAll('[data-th]').forEach((b) => b.addEventListener('click', () => { e.audio.click(); e.setSetting('theme', b.dataset.th); m.querySelectorAll('[data-th]').forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false')); }));
      m.querySelectorAll('[data-b]').forEach((b) => b.addEventListener('click', () => { e.setBoard(b.dataset.b); close(); this.settings(); }));
      m.querySelector('#sLevel').addEventListener('click', () => { close(); this.levelPicker((lv) => { e.setDifficulty(lv); }); });
      const on = (id, k) => m.querySelector(id).addEventListener('change', (ev) => e.setSetting(k, ev.target.checked));
      on('#sSound', 'sound'); on('#sMusic', 'music'); on('#sReduced', 'reduced'); on('#sAll', 'allOpen');
      m.querySelector('#sVol').addEventListener('input', (ev) => e.setSetting('volume', ev.target.value / 100));
      m.querySelector('#sMVol').addEventListener('input', (ev) => e.setSetting('musicVolume', ev.target.value / 100));
      m.querySelector('#sOk').addEventListener('click', close);
      m.querySelector('#sReset').addEventListener('click', () => { close(); this.confirm(t('ui.reset'), t('ui.resetQ'), t('ui.resetYes'), () => { try { localStorage.removeItem(CONFIG.storageKey); } catch (er) { /* */ } e.state.mission = { beat: null, maxCh: 0, done: {}, recheck: [], started: false, faults: {} }; e.state.builder = { slot: 0, slots: Array(CONFIG.builder.slots).fill(null), intro: false }; e.state.levelChosen = false; e.save(); this.openMenu(); }); });
    });
  }
  levelPicker(onPick) {
    const e = this.e;
    const cards = ['easy', 'medium', 'hard'].map((lv) => `<button class="lvcard${lv === e.level && e.state.levelChosen ? ' cur' : ''}" data-lv="${lv}"><span class="lv-bars">${'<i></i>'.repeat({ easy: 1, medium: 2, hard: 3 }[lv])}</span><b>${esc(t('lvl.' + lv))}</b><span class="lv-g">${esc(t('lvl.' + lv + '.g'))}</span><span class="lv-d">${esc(t('lvl.' + lv + '.d'))}</span></button>`).join('');
    this.modal(`<h3>${esc(t('lvl.title'))}</h3><p>${esc(t('lvl.pick'))}</p><div class="lvcards">${cards}</div>`, (m, close) => {
      m.querySelector('.panel').classList.add('wide');
      m.querySelectorAll('.lvcard').forEach((b) => b.addEventListener('click', () => { e.audio.click(); close(); onPick(b.dataset.lv); }));
    });
  }
  confirm(title, text, yes, fn) {
    this.modal(`<h3>${esc(title)}</h3><p>${esc(text)}</p><div class="btnrow"><button class="btn ghost" id="cNo">${esc(t('ui.cancel'))}</button><button class="btn primary" id="cYes">${esc(yes)}</button></div>`, (m, close) => {
      m.querySelector('#cNo').addEventListener('click', close); m.querySelector('#cYes').addEventListener('click', () => { close(); fn(); });
    });
  }
  modal(html, bind) {
    const m = $('#modal'); m.innerHTML = `<div class="panel">${html}</div>`; m.classList.remove('hidden'); this.shield();
    const close = () => this.closeModal(); bind?.(m, close);
    setTimeout(() => m.querySelector('button')?.focus({ preventScroll: true }), 30);
  }
  closeModal() { const m = $('#modal'); m.classList.add('hidden'); m.innerHTML = ''; this.shield(); }
  // while a menu is open nothing under it reacts to pointer, Tab or keys
  shield() {
    const modal = !$('#modal').classList.contains('hidden'); const paused = !!this.e.paused;
    for (const el of $('#app').children) if (!['modal', 'pauseOv', 'loading', 'toast'].includes(el.id)) el.inert = modal || paused;
    $('#pauseOv').inert = modal;
  }
  toast(text, kind = '') { const el = $('#toast'); el.textContent = text; el.className = 'show ' + kind; clearTimeout(this._tt); this._tt = setTimeout(() => { el.className = ''; }, 2600); }
}
