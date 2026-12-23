// Собирает site/ в один файл CanSat_Lab.html (шрифты, стили, данные внутри). Запуск: npm install && npm run build
import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, 'site');
const read = (f) => fs.readFileSync(path.join(SITE, f), 'utf8');
const esc = (s) => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');

const r = await build({ entryPoints: [path.join(SITE, 'js/main.js')], bundle: true, write: false, format: 'iife', minify: true, charset: 'utf8', legalComments: 'none', target: ['es2020', 'safari14.1', 'chrome90', 'firefox90'] });
const js = r.outputFiles[0].text;
const css = read('css/app.css').replace(/url\(\.\.\/fonts\/([^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(SITE, 'fonts', f)).toString('base64')})`);
const boards = JSON.stringify(JSON.parse(read('assets/boards.json')));
const LINK = '<link rel="stylesheet" href="./css/app.css">', MAIN = '<script type="module" src="./js/main.js"></script>';
let html = read('index.html');
if (!html.includes(LINK) || !html.includes(MAIN)) throw new Error('index.html: не найдены ссылки на app.css или main.js');
html = html.replace(LINK, () => `<style>\n${css}\n</style>`).replace(MAIN, () => `<script>window.__WSO_BOARDS__=${esc(boards)};window.__WSO_AUDIO_MANIFEST__=${esc(read('audio/manifest.json').trim())};</script>\n<script>\n${esc(js)}\n</script>`);
const out = path.join(ROOT, 'CanSat_Lab.html');
fs.writeFileSync(out, html);
console.log(out, (fs.statSync(out).size / 1048576).toFixed(2) + ' MB');
