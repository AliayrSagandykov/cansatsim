// Loads the module catalog (site/js/data/catalog.js, written by the Catalog agent; falls back to the engine's
// stub) and normalises it with a thin layer so the engine never crashes on a missing optional field.
const TRI = (v, d = '') => (v && typeof v === 'object' && !Array.isArray(v) ? v : { ru: v ?? d, kk: v ?? d, en: v ?? d });
const ARR3 = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? { ru: v.ru || [], kk: v.kk || v.ru || [], en: v.en || v.ru || [] } : { ru: v || [], kk: v || [], en: v || [] });
const SIDES = ['top', 'right', 'bottom', 'left'];

export function normaliseModule(m) {
  if (!m || !m.id) return null;
  const pins = (m.pins || []).map((p, i) => ({
    ...p, id: String(p.id ?? p.label ?? 'P' + i), label: String(p.label ?? p.id ?? 'P' + i),
    side: SIDES.includes(p.side) ? p.side : 'bottom', idx: Number.isFinite(p.idx) ? p.idx : i,
    type: p.type || (m.cat === 'mcu' ? 'gpio' : 'nc'), dir: p.dir || 'io', caps: Array.isArray(p.caps) ? p.caps : [], def: Array.isArray(p.def) ? p.def : [],
    vmax: Number.isFinite(p.vmax) ? p.vmax : null, need: p.need || 'optional', note: p.note ? TRI(p.note) : null, warn: p.warn ? TRI(p.warn) : null,
  }));
  // contiguous idx per side (physical order kept)
  for (const s of SIDES) pins.filter((p) => p.side === s).sort((a, b) => a.idx - b.idx).forEach((p, i) => { p.idx = i; });
  const pitch = m.pitch || 2.54; const look = { color: '#1f47a8', chips: [], extra: null, ...(m.look || {}) };
  const n = (s) => pins.filter((p) => p.side === s).length;
  look.w = Math.max(look.w || 0, Math.max(n('top'), n('bottom')) * pitch + pitch * 0.8, 8);
  look.h = Math.max(look.h || 0, Math.max(n('left'), n('right')) * pitch + pitch * 0.8, 8);
  return {
    ...m, pins, pitch, look, title: TRI(m.title, m.name), name: m.name || m.id, variant: m.variant || '',
    vcc: m.vcc || null, logic: m.logic ?? null, tolerant5v: !!m.tolerant5v, current: { idle: 0, peak: 0, ...(m.current || {}) }, mass: Number(m.mass) || 0,
    iface: Array.isArray(m.iface) ? m.iface : [], options: Array.isArray(m.options) ? m.options : [],
    measures: TRI(m.measures), why: TRI(m.why), simple: TRI(m.simple), how: ARR3(m.how), deep: ARR3(m.deep), gotchas: ARR3(m.gotchas),
    specs: Array.isArray(m.specs) ? m.specs : [], quiz: Array.isArray(m.quiz) ? m.quiz : [], sim: m.sim || { kind: null }, code: m.code || null,
  };
}

export function normalise(mod, source) {
  const MODULES = (mod.MODULES || []).map(normaliseModule).filter(Boolean);
  const cats = (mod.CATEGORIES || []).map((c) => (typeof c === 'string' ? { id: c, title: TRI(c) } : { ...c, title: TRI(c.title, c.id) }));
  const byId = new Map(MODULES.map((m) => [m.id, m]));
  return { source, version: mod.CATALOG_VERSION ?? 0, CATEGORIES: cats, MODULES, byId, PRESETS: mod.PRESETS || [], CHALLENGES: mod.CHALLENGES || [] };
}

export async function loadCatalog() {
  if (window.__WSO_CATALOG__) return normalise(window.__WSO_CATALOG__, window.__WSO_CATALOG_SRC__ || 'inline');
  try { const m = await import('./catalog.js'); return normalise(m, 'catalog.js'); }
  catch (e) { console.warn('catalog.js not available, using the stub', e?.message); const m = await import('./catalog.stub.js'); return normalise(m, 'stub'); }
}
