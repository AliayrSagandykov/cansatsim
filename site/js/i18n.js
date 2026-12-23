// Strings: one dictionary per language in js/i18n/<lang>.js. Variants key@easy / key@hard fall back to key.
// Technical tokens (VCC, GND, SDA, I2C, GPIO4, 0x76 …) are never translated.
import RU from './i18n/ru.js';
import KK from './i18n/kk.js';
import EN from './i18n/en.js';
import { shell } from './i18n/shell.js';

export const STR = { ru: { ...RU, ...shell(0) }, kk: { ...KK, ...shell(1) }, en: { ...EN, ...shell(2) } };
let LANG = 'ru';
let LEVEL = 'medium';
const missing = new Set();

export function setLang(l) { if (STR[l]) LANG = l; document.documentElement.lang = LANG; return LANG; }
export function getLang() { return LANG; }
export function setLevel(lv) { LEVEL = lv; }
export function getLevel() { return LEVEL; }

function raw(key, lang = LANG) {
  const d = STR[lang];
  if (LEVEL !== 'medium') { const v = d[key + '@' + LEVEL]; if (v != null) return v; }
  return d[key];
}
export function has(key) { return raw(key) != null; }
export function t(key, vars) {
  let s = raw(key);
  if (s == null) {
    missing.add(LANG + ':' + key);
    s = raw(key, 'ru'); if (s == null) s = key;
  }
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
  return s;
}
// pick a field {ru,kk,en} (catalog data) or an array per language
export function L(obj) {
  if (obj == null) return '';
  if (typeof obj === 'string') return obj;
  return obj[LANG] ?? obj.ru ?? obj.en ?? '';
}
// number formatting: decimal comma in ru/kk, dot in en
export function num(v, digits = 2) {
  const s = Number(v).toFixed(digits);
  return LANG === 'en' ? s : s.replace('.', ',');
}
export function unit(u) { return t('u.' + u); }
export function missingKeys() { return [...missing]; }
export function clearMissing() { missing.clear(); }
export function keysOf(lang) { return Object.keys(STR[lang]); }
