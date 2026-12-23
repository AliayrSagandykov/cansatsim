// Arduino sketch SKELETON generated from the wired design (pin #defines, bus begin() calls, library includes and
// the read → CSV → card / LoRa loop from the catalog `code` fragments). It is a starting point, not a tested program.
import { HELPERS, pinRef } from './erc.js';
const { isMcu } = HELPERS;

export function mcuPinOf(A, s) {
  // the MCU pin a module pin is wired to (first one found on its net)
  // logical net: a level shifter channel (LVn ↔ HVn) carries the same signal
  const x = (A.lpinsOn ? A.lpinsOn(A.lnetOf(s)) : A.pinsOn(A.netOf(s))).find((q) => isMcu(q.I.m) && q.p.type === 'gpio');
  return x ? { label: x.p.label, gpio: x.p.gpio, pin: x.p, uid: x.u } : null;
}

export function sketch(A, design, cat, comment) {
  const mods = [...A.inst.values()]; const mcu = mods.find((I) => isMcu(I.m));
  if (!mcu) return comment('code.nomcu');
  const esp = /esp32/i.test(mcu.m.id); const nano = /nano/i.test(mcu.m.id);
  const num = (p) => (p ? (nano && /^A\d/.test(p.label) ? p.label : p.gpio ?? p.label) : '-1');
  const L = []; const inc = new Set(); const defs = []; const glob = []; const setup = []; const loop = []; const csvHead = ['t_ms']; const csvVals = ['millis()'];
  let sda, scl, sck, miso, mosi, hasSD = false, hasLoRa = false;
  // shared buses
  for (const I of mods) for (const p of I.m.pins) {
    const s = I.uid + '.' + p.id; if (!A.isWired(s)) continue; const mp = mcuPinOf(A, s); if (!mp) continue;
    if (p.type === 'i2c_sda') sda = sda || mp.pin; if (p.type === 'i2c_scl') scl = scl || mp.pin;
    if (p.type === 'spi_sck') sck = sck || mp.pin; if (p.type === 'spi_miso') miso = miso || mp.pin; if (p.type === 'spi_mosi') mosi = mosi || mp.pin;
  }
  if (sda && scl) { inc.add('<Wire.h>'); defs.push(`#define PIN_SDA ${num(sda)}`, `#define PIN_SCL ${num(scl)}`); setup.push(esp ? 'Wire.begin(PIN_SDA, PIN_SCL);' : 'Wire.begin();   // ' + comment('code.fixedI2C')); }
  if (sck && miso && mosi) { inc.add('<SPI.h>'); defs.push(`#define PIN_SCK ${num(sck)}`, `#define PIN_MISO ${num(miso)}`, `#define PIN_MOSI ${num(mosi)}`); setup.push(esp ? 'SPI.begin(PIN_SCK, PIN_MISO, PIN_MOSI);' : 'SPI.begin();   // ' + comment('code.fixedSPI')); }
  let serialN = 1;
  for (const I of mods) {
    if (isMcu(I.m) || !I.m.code) continue; const c = I.m.code; const tag = I.uid.toUpperCase().replace(/[^A-Z0-9]/g, '_');
    const pins = {}; for (const p of I.m.pins) { const mp = mcuPinOf(A, I.uid + '.' + p.id); if (mp) pins[p.id] = mp.pin; }
    const ph = {}; const csP = I.m.pins.find((p) => p.type === 'spi_cs'); const rx = I.m.pins.find((p) => p.type === 'uart_tx'); const tx = I.m.pins.find((p) => p.type === 'uart_rx');
    if (csP && pins[csP.id]) { defs.push(`#define ${tag}_CS ${num(pins[csP.id])}`); ph.CS = `${tag}_CS`; }
    if (rx && pins[rx.id]) { defs.push(`#define ${tag}_RX ${num(pins[rx.id])}   // ${I.m.name} TX → MCU RX`); ph.RX = `${tag}_RX`; }
    if (tx && pins[tx.id]) { defs.push(`#define ${tag}_TX ${num(pins[tx.id])}   // MCU TX → ${I.m.name} RX`); ph.TX = `${tag}_TX`; }
    for (const p of I.m.pins) if (pins[p.id] && !/^(i2c|spi|uart)/.test(p.type) && p.type !== 'gpio') { defs.push(`#define ${tag}_${p.id.replace(/[^A-Za-z0-9]/g, '')} ${num(pins[p.id])}`); ph['PIN_' + p.id] = `${tag}_${p.id.replace(/[^A-Za-z0-9]/g, '')}`; }
    ph.SDA = 'PIN_SDA'; ph.SCL = 'PIN_SCL';
    const fill = (s) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => ph[k] ?? (k === 'RX' || k === 'TX' || k === 'CS' || k.startsWith('PIN_') ? '/* ' + k + ' ? */ -1' : m)).replace(/\bSerial1\b/g, esp ? 'Serial' + serialN : 'Serial1');
    for (const i of c.includes || []) inc.add(i);
    if (c.global) glob.push(`// ${I.m.name}\n` + fill(c.global));
    if (c.setup) setup.push(`// ${I.m.name}\n  ` + fill(c.setup));
    if (c.loop) loop.push(`// ${I.m.name}\n  ` + fill(c.loop));
    for (const v of c.csv || []) { csvHead.push(v.replace(/[^A-Za-z0-9_]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '')); csvVals.push(v); }
    if (/microsd|sd_/i.test(I.m.id) || I.m.cat === 'storage') hasSD = true; if (I.m.cat === 'radio') hasLoRa = true;
    if ((c.setup || '').includes('Serial1') && esp) serialN++;
  }
  L.push('// ' + comment('code.head1'), '// ' + comment('code.head2'), `// ${mcu.m.name}${mcu.m.mcu?.arduinoBoard ? ' · Arduino IDE: ' + mcu.m.mcu.arduinoBoard : ''}`, '');
  for (const i of [...inc]) L.push(`#include ${i}`);
  L.push('', ...defs, '', ...glob, '', 'String line;', '', 'void setup() {', '  Serial.begin(115200);', ...setup.map((s) => '  ' + s), '}', '', 'void loop() {', ...loop.map((s) => '  ' + s));
  L.push(`  line = String(${csvVals.join(') + "," + String(')});`.replace('String(millis())', 'String(millis())'));
  L.push('  Serial.println(line);   // CSV: ' + csvHead.join(','));
  if (!hasSD) L.push('  // ' + comment('code.nosd'));
  if (!hasLoRa) L.push('  // ' + comment('code.nolora'));
  L.push('  delay(1000);', '}');
  return L.join('\n').replace(/\n{3,}/g, '\n\n');
}
export { pinRef };
