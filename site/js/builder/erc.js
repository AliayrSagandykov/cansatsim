// Builder rule engine (ERC). Pure functions: analyse(design, catalog) → nets, voltages, findings, budgets.
// Data-driven from catalog pin types/caps; every finding: {id, sev:'error'|'warn'|'tip', pins:[uid.pin], mods:[uid], vars}.
// Texts: erc.<id>.t (title) and erc.<id>.x (mentor explanation) in js/i18n/<lang>.js.

const isMcu = (m) => m.cat === 'mcu' || !!m.mcu;
const isBattery = (m) => !!m.battery || (m.cat === 'power' && !m.pins.some((p) => p.type === 'pwr_in') && m.pins.some((p) => p.type === 'pwr_out'));
const isSwitch = (m) => !!m.switch || /ss12d00|switch/.test(m.id) || (m.pins.length === 3 && m.pins.every((p) => p.type === 'passive' || p.type === 'switch'));
const isShifter = (m) => !!m.shift || /level_shift/.test(m.id) || m.pins.some((p) => p.type === 'shift');
const isDivider = (m) => !!m.divider || /divider/.test(m.id);
const isRes = (m) => !!m.resistor || /resistor/.test(m.id);
const isRadio = (m) => m.cat === 'radio';
const hexs = (n) => '0x' + Number(n).toString(16).toUpperCase().padStart(2, '0');
// switch: catalog form {switch:{common,option,on,off}} (option value 'on'/'off'), stub form options.state
function switchInfo(m) {
  const s = m.switch; if (s) return { com: s.common, on: s.on, off: s.off, opt: s.option || 'pos' };
  return { com: m.pins[1]?.id, on: m.pins[0]?.id, off: m.pins[2]?.id, opt: 'state' };
}
const switchOff = (m, opts) => { const i = switchInfo(m); return (opts || {})[i.opt] === 'off'; };
const switchToggle = (m, opts) => { const i = switchInfo(m); return { ...(opts || {}), [i.opt]: switchOff(m, opts) ? 'on' : 'off' }; };
export const HELPERS = { isMcu, isBattery, isSwitch, isShifter, isDivider, isRes, isRadio, hexs, switchInfo, switchOff, switchToggle };

export function pinRef(s) { const i = s.indexOf('.'); return [s.slice(0, i), s.slice(i + 1)]; }

export function analyse(design, cat) {
  const F = []; const add = (id, sev, o = {}) => F.push({ id, sev, pins: o.pins || [], mods: o.mods || [], vars: o.vars || {} });
  const inst = new Map();
  for (const d of design.modules) { const m = cat.byId.get(d.id); if (m) inst.set(d.uid, { ...d, m, name: m.name, opts: { ...defaultsOf(m), ...(d.options || {}) } }); }
  const pinOf = (s) => { const [u, p] = pinRef(s); const I = inst.get(u); return I ? I.m.pins.find((q) => q.id === p) : null; };
  // ---- union-find over pins
  const parent = new Map(); const find = (a) => { while (parent.get(a) !== a) { parent.set(a, parent.get(parent.get(a))); a = parent.get(a); } return a; };
  const union = (a, b) => { a = find(a); b = find(b); if (a !== b) parent.set(a, b); };
  for (const [u, I] of inst) for (const p of I.m.pins) parent.set(u + '.' + p.id, u + '.' + p.id);
  const wires = (design.wires || []).filter(([a, b]) => parent.has(a) && parent.has(b) && a !== b);
  for (const [a, b] of wires) union(a, b);
  const has = (u, id) => parent.has(u + '.' + id);
  for (const [u, I] of inst) {
    const g = I.m.pins.filter((p) => p.type === 'gnd'); for (let i = 1; i < g.length; i++) union(u + '.' + g[0].id, u + '.' + g[i].id);
    if (isSwitch(I.m)) { const si = switchInfo(I.m); const to = switchOff(I.m, I.opts) ? si.off : si.on; if (has(u, si.com) && has(u, to)) union(u + '.' + si.com, u + '.' + to); }
    // internal low-resistance links on the module (charger B+→OUT+, boost VIN−→VOUT−, …)
    for (const k of I.m.links || []) if ((k.ohm ?? 0) < 1 && has(u, k.a) && has(u, k.b)) union(u + '.' + k.a, u + '.' + k.b);
  }
  // logical (signal) nets: like the electrical ones, plus level-shifter channel pairs (LVn ↔ HVn carry the same signal)
  const lpar = new Map(parent); const lfind = (a) => { while (lpar.get(a) !== a) a = lpar.get(a); return a; };
  for (const k of [...lpar.keys()]) lpar.set(k, find(k));
  const lunion = (a, b) => { a = lfind(a); b = lfind(b); if (a !== b) lpar.set(a, b); };
  for (const [u, I] of inst) if (isShifter(I.m)) {
    const pairs = I.m.shift?.pairs || I.m.pins.filter((p) => p.pair && p.role === 'lv').map((p) => [p.id, p.pair]);
    for (const [a, b] of pairs) if (has(u, a) && has(u, b)) lunion(u + '.' + a, u + '.' + b);
  }
  const wired = new Set(wires.flat());
  const nets = new Map(); for (const k of parent.keys()) { const r = find(k); if (!nets.has(r)) nets.set(r, []); nets.get(r).push(k); }
  const netOf = (s) => find(s);
  const pinsOn = (r) => (nets.get(r) || []).map((s) => { const [u, id] = pinRef(s); const I = inst.get(u); return { s, u, I, p: I.m.pins.find((q) => q.id === id) }; });
  // wired = a wire touches this pin's net (internal links such as a module's several GND pins do not count on their own)
  const isWired = (s) => wired.has(s) || (nets.get(find(s)) || []).some((x) => wired.has(x));
  const lnets = new Map(); for (const k of lpar.keys()) { const r = lfind(k); if (!lnets.has(r)) lnets.set(r, []); lnets.get(r).push(k); }
  const lnetOf = (s) => lfind(s);
  const lpinsOn = (r) => (lnets.get(r) || []).map((s) => { const [u, id] = pinRef(s); const I = inst.get(u); return { s, u, I, p: I.m.pins.find((q) => q.id === id) }; });

  // ---- power propagation
  // V: nominal volts per net; VX: highest volts the net can reach (a full cell is 4.2 V, not 3.7 V)
  const V = new Map(); const VX = new Map(); const srcOf = new Map(); const GND = new Set(); const conflicts = []; const status = new Map();
  for (const [u, I] of inst) if (isBattery(I.m)) for (const p of I.m.pins) {
    const b = I.m.battery || {};
    if (p.type === 'pwr_out') setV(netOf(u + '.' + p.id), p.vout ?? b.vnom ?? I.m.vcc?.typ ?? 3.7, u + '.' + p.id, p.voutRange?.[1] ?? b.vmax);
    if (p.type === 'gnd') GND.add(netOf(u + '.' + p.id));
  }
  function setV(r, v, s, vx) {
    if (!V.has(r)) { V.set(r, v); VX.set(r, Math.max(v, vx ?? v)); srcOf.set(r, s); return; }
    if (Math.abs(V.get(r) - v) > 0.25 && srcOf.get(r) !== s && !conflicts.some((c) => c[2] === r)) conflicts.push([srcOf.get(r), s, r]);
  }
  const grounded = (u) => inst.get(u).m.pins.some((p) => p.type === 'gnd' && GND.has(netOf(u + '.' + p.id)));
  for (let it = 0; it < 12; it++) {
    let changed = false;
    for (const [u, I] of inst) {
      if (isBattery(I.m) || isShifter(I.m) || isRes(I.m)) continue;
      const ins = I.m.pins.filter((p) => p.type === 'pwr_in'); if (!ins.length) continue;
      // ground propagates through modules that have a gnd pin wired to ground
      const gnds = I.m.pins.filter((p) => p.type === 'gnd'); if (gnds.some((p) => GND.has(netOf(u + '.' + p.id)))) for (const p of gnds) { const r = netOf(u + '.' + p.id); if (!GND.has(r)) { GND.add(r); changed = true; } }
      let vin = 0, via = null; for (const p of ins) { const r = netOf(u + '.' + p.id); if (V.has(r) && V.get(r) > vin) { vin = V.get(r); via = p; } }
      if (!via || !grounded(u)) continue;
      const vinX = VX.get(netOf(u + '.' + via.id)) ?? vin;
      const vc = I.m.vcc || {}; const amax = via.vmax || vc.max || 99, vmin = via.vmin ?? vc.min ?? 0;
      // operating maximum: the module's supply range when it is fed through its main supply pin, else the pin's own limit
      const omax = Math.min(amax, vc.max || amax);
      const st = { vin, vinX, via: via.id, burnt: vinX > amax + 0.05, over: vinX > omax + 0.05, under: vin < vmin - 0.05, amax, omax, vmin };
      const prev = status.get(u); if (!prev || prev.vin !== vin || prev.vinX !== vinX) { status.set(u, st); changed = true; }
      if (st.burnt) continue;
      for (const p of I.m.pins) if (p.type === 'pwr_out') {
        const r = netOf(u + '.' + p.id); if (srcOf.get(r) === u + '.' + p.id && V.has(r)) continue;
        if (p.src) continue; // pass-through output (charger OUT+ = B+): same net via links, nothing new to drive
        let vout = p.vout, voutX = p.vout;
        if (vout == null) { vout = vin; voutX = vinX; } else if (vout >= vin && !(p.role === '5v' && /boost|mt3608/.test(I.m.id + (I.m.variant || '')))) { vout = Math.max(0, vin - 0.1); voutX = Math.min(p.vout, vinX - 0.1); }
        if (isDivider(I.m)) { const k = I.m.divider?.ratio ?? 0.66; vout = vin * k; voutX = vinX * k; }
        if (vout > 0) { setV(r, Math.round(vout * 100) / 100, u + '.' + p.id, voutX); changed = true; }
      }
    }
    if (!changed) break;
  }
  const volt = (s) => V.get(netOf(s));
  const modules = [...inst.values()];
  const mcus = modules.filter((I) => isMcu(I.m));

  // ---- power findings
  if (modules.length && !modules.some((I) => isBattery(I.m))) add('no_source', 'error');
  if (modules.length && !mcus.length) add('no_mcu', 'error');
  for (const [a, b, r] of conflicts) add('two_sources', 'error', { pins: [a, b], vars: { a: label(a), b: label(b) } });
  for (const I of modules) {
    const u = I.uid, m = I.m; if (isBattery(m) || isSwitch(m) || isRes(m)) continue;
    const ins = m.pins.filter((p) => p.type === 'pwr_in'), gnds = m.pins.filter((p) => p.type === 'gnd');
    const outsW = m.pins.some((p) => p.type === 'pwr_out' && V.has(netOf(u + '.' + p.id)) && srcOf.get(netOf(u + '.' + p.id)) !== u + '.' + p.id);
    if (ins.length && !outsW && !ins.some((p) => isWired(u + '.' + p.id))) add('no_vcc', 'error', { mods: [u], pins: ins.map((p) => u + '.' + p.id), vars: { m: m.name } });
    if (gnds.length && !gnds.some((p) => GND.has(netOf(u + '.' + p.id)))) add('no_gnd', 'error', { mods: [u], pins: gnds.map((p) => u + '.' + p.id), vars: { m: m.name } });
    for (const p of ins) { const r = netOf(u + '.' + p.id); if (GND.has(r) && gnds.some((g) => V.get(netOf(u + '.' + g.id)) > 0)) add('reversed', 'error', { mods: [u], pins: [u + '.' + p.id], vars: { m: m.name } }); }
    const st = status.get(u); if (!st) continue;
    const pin = u + '.' + st.via; const src = srcOf.get(netOf(pin)); const fromBatt = src && isBattery(inst.get(pinRef(src)[0]).m);
    if (st.over && fromBatt && st.omax <= 3.7) add('raw_batt_33', 'error', { mods: [u], pins: [pin], vars: { m: m.name, v: fmt(st.vinX), max: fmt(st.omax), abs: fmt(st.amax) } });
    else if (st.burnt) add('over_v', 'error', { mods: [u], pins: [pin], vars: { m: m.name, v: fmt(st.vinX), max: fmt(st.amax) } });
    else if (st.over) add('over_range', 'error', { mods: [u], pins: [pin], vars: { m: m.name, v: fmt(st.vinX), max: fmt(st.omax) } });
    else if (st.under) add(/servo/.test(m.id) ? 'servo_33' : 'under_v', /servo/.test(m.id) || st.vmin - st.vin > 0.3 ? 'error' : 'warn', { mods: [u], pins: [pin], vars: { m: m.name, v: fmt(st.vin), min: fmt(st.vmin) } });
  }
  // separate grounds: two batteries whose minus nets never meet but whose modules share a signal
  const battG = modules.filter((I) => isBattery(I.m)).map((I) => netOf(I.uid + '.' + I.m.pins.find((p) => p.type === 'gnd')?.id));
  if (new Set(battG).size > 1) add('no_common_gnd', 'error', { mods: modules.filter((I) => isBattery(I.m)).map((I) => I.uid) });
  const liUnprot = modules.some((I) => (I.m.battery ? /li/i.test(I.m.battery.chem || '') && !I.m.battery.protected : /18650|lipo|liion|li_ion/.test(I.m.id)));
  // C3 SuperMini: the 5V pin is tied to USB VBUS → a battery on it needs a switch that is OFF while USB is in (owner's rule)
  for (const I of modules) {
    if (I.m.id !== 'esp32c3_supermini' || !modules.some((x) => isBattery(x.m))) continue;
    const s = I.uid + '.5V'; const src = srcOf.get(netOf(s)); if (!src || pinRef(src)[0] === I.uid) continue;
    add(modules.some((x) => isSwitch(x.m)) ? 'usb_batt' : 'usb_batt_nosw', modules.some((x) => isSwitch(x.m)) ? 'tip' : 'warn', { mods: [I.uid], pins: [s], vars: { m: I.m.name, pin: '5V' } });
  }
  if (liUnprot && !modules.some((I) => /tp4056|charger|bms/.test(I.m.id))) add('liion_noprot', 'tip');

  // ---- signal roles on each net
  const mcuPins = (r) => lpinsOn(r).filter((x) => isMcu(x.I.m) && x.p.type === 'gpio');
  const devPins = (r) => pinsOn(r).filter((x) => !isMcu(x.I.m));
  const logicOf = (I) => { const L = I.m.mcu?.logic ?? I.m.logic; if (L === 'vcc' || L == null) return status.get(I.uid)?.vin ?? (typeof L === 'number' ? L : null); return L; };
  const tolerant = (x) => x.I.m.tolerant5v || (x.p.vmax != null && x.p.vmax >= 5);
  // I2C
  const buses = new Map();
  for (const I of modules) for (const p of I.m.pins) {
    if (p.type !== 'i2c_sda' && p.type !== 'i2c_scl') continue; const s = I.uid + '.' + p.id; const r = lnetOf(s);
    if (!isWired(s)) { if (p.need !== 'optional') add('pin_required', 'error', { mods: [I.uid], pins: [s], vars: { m: I.name, pin: p.label } }); continue; }
    const other = p.type === 'i2c_sda' ? 'i2c_scl' : 'i2c_sda';
    const ps = lpinsOn(r); const clash = ps.find((x) => x.s !== s && !isMcu(x.I.m) && x.p.type === other);
    if (clash) { add('i2c_swap', 'error', { pins: [s, clash.s], mods: [I.uid, clash.u], vars: { a: label(s), b: label(clash.s) } }); continue; }
    const mp = mcuPins(r);
    if (!mp.length) { add('i2c_nomcu', 'error', { pins: [s], mods: [I.uid], vars: { m: I.name, pin: p.label } }); continue; }
    for (const x of mp) {
      const caps = x.p.caps || [];
      if (!caps.includes(p.type)) {
        if (caps.includes(other)) add('i2c_swap', 'error', { pins: [s, x.s], mods: [I.uid], vars: { a: label(s), b: label(x.s) } });
        else add('i2c_pins', 'error', { pins: [s, x.s], mods: [I.uid, x.u], vars: { m: I.name, pin: x.p.label, mcu: x.I.name } });
      }
    }
    if (p.type === 'i2c_sda') { const k = r; if (!buses.has(k)) buses.set(k, { sda: r, devs: [] }); buses.get(k).devs.push(I); }
  }
  const i2cDevs = [];
  for (const bus of buses.values()) {
    const seen = new Map();
    for (const I of bus.devs) {
      const a = i2cAddr(I); i2cDevs.push({ uid: I.uid, addr: a.addr, name: I.name, bus: bus.sda });
      if (a.float) add('addr_float', 'warn', { mods: [I.uid], pins: [I.uid + '.' + a.pin], vars: { m: I.name, pin: a.pin, addr: hexs(a.addr) } });
      if (seen.has(a.addr)) add('i2c_addr', 'error', { mods: [seen.get(a.addr).uid, I.uid], vars: { a: seen.get(a.addr).name, b: I.name, addr: hexs(a.addr), pin: a.pin || I.m.i2c?.selPin || '' } });
      else seen.set(a.addr, I);
    }
    if (!bus.devs.some((I) => I.m.i2c?.pullups)) add('i2c_pullups', 'warn', { mods: bus.devs.map((I) => I.uid) });
    // pull-ups to 5 V on a bus with a 3.3 V-only device
    const hiPull = bus.devs.find((I) => I.m.i2c?.pullups && (status.get(I.uid)?.vin ?? 0) >= 4.5 && !I.m.pins.some((p) => p.type === 'pwr_out'));
    const weak = bus.devs.find((I) => !I.m.tolerant5v && (I.m.vcc?.max ?? 9) <= 3.6);
    if (hiPull && weak) add('level_5v', 'error', { mods: [hiPull.uid, weak.uid], vars: { a: hiPull.name + ' (5 V)', b: weak.name } });
  }
  function i2cAddr(I) {
    const c = I.m.i2c || {}; const sel = c.selPin && I.m.pins.find((p) => p.id === c.selPin || p.label === c.selPin);
    if (sel) { const s = I.uid + '.' + sel.id; if (isWired(s)) { const r = netOf(s); if (GND.has(r)) return { addr: c.selLow ?? c.default }; if ((V.get(r) ?? 0) > 1) return { addr: c.selHigh ?? c.default }; } }
    const o = I.opts.addr; if (o) return { addr: parseInt(o, 16), float: !!sel && sel.need !== 'optional' && !isWired(I.uid + '.' + sel.id), pin: sel?.id };
    return { addr: c.default ?? (c.addrs || [0])[0], float: !!sel && sel.need !== 'optional' && !isWired(I.uid + '.' + sel.id), pin: sel?.id };
  }
  // SPI
  const spiDevs = [];
  const csNets = new Map();
  for (const I of modules) {
    if (isMcu(I.m)) continue; const sp = I.m.pins.filter((p) => /^spi_/.test(p.type)); if (!sp.length) continue;
    let ok = true;
    for (const p of sp) {
      const s = I.uid + '.' + p.id;
      if (!isWired(s)) { ok = false; add(p.type === 'spi_cs' ? 'spi_no_cs' : 'pin_required', 'error', { mods: [I.uid], pins: [s], vars: { m: I.name, pin: p.label } }); continue; }
      const r = lnetOf(s);
      if (p.type === 'spi_mosi' || p.type === 'spi_miso') {
        const other = p.type === 'spi_mosi' ? 'spi_miso' : 'spi_mosi';
        const clash = lpinsOn(r).find((x) => !isMcu(x.I.m) && x.p.type === other);
        if (clash && p.type === 'spi_mosi') { ok = false; add('spi_swap', 'error', { pins: [s, clash.s], mods: [I.uid, clash.u], vars: { a: label(s), b: label(clash.s) } }); }
      }
      const mp = mcuPins(r); if (!mp.length) { ok = false; add('spi_nomcu', 'error', { pins: [s], mods: [I.uid], vars: { m: I.name, pin: p.label } }); continue; }
      for (const x of mp) {
        const caps = x.p.caps || [];
        if (!caps.includes(p.type) && !(p.type === 'spi_cs' && caps.includes('gpio'))) {
          ok = false; const sw = (p.type === 'spi_mosi' && caps.includes('spi_miso')) || (p.type === 'spi_miso' && caps.includes('spi_mosi'));
          add(sw ? 'spi_swap' : 'spi_pins', 'error', { pins: [s, x.s], mods: [I.uid], vars: { a: label(s), b: label(x.s), m: I.name, pin: x.p.label, mcu: x.I.name } });
        }
      }
      if (p.type === 'spi_cs') { if (!csNets.has(r)) csNets.set(r, []); csNets.get(r).push(I); }
    }
    spiDevs.push({ uid: I.uid, name: I.name, ok, id: I.m.id });
  }
  for (const list of csNets.values()) if (list.length > 1) { add('spi_cs_shared', 'error', { mods: list.map((I) => I.uid), vars: { a: list[0].name, b: list[1].name } }); for (const I of list) { const d = spiDevs.find((x) => x.uid === I.uid); if (d) d.ok = false; } }
  // UART
  const uartDevs = [];
  for (const I of modules) {
    if (isMcu(I.m)) continue; const tx = I.m.pins.find((p) => p.type === 'uart_tx'), rx = I.m.pins.find((p) => p.type === 'uart_rx'); if (!tx && !rx) continue;
    let ok = true;
    if (tx) {
      const s = I.uid + '.' + tx.id;
      if (!isWired(s)) { if (tx.need !== 'optional') { ok = false; add('pin_required', 'error', { mods: [I.uid], pins: [s], vars: { m: I.name, pin: tx.label } }); } }
      else {
        const r = lnetOf(s); const ps = lpinsOn(r);
        const devTx = ps.find((x) => x.s !== s && !isMcu(x.I.m) && x.p.type === 'uart_tx'); if (devTx) { ok = false; add('uart_two', 'error', { pins: [s, devTx.s], mods: [I.uid, devTx.u], vars: { a: label(s), b: label(devTx.s) } }); }
        for (const x of mcuPins(r)) {
          const caps = x.p.caps || [];
          if (!caps.includes('uart_rx')) { ok = false; add(caps.includes('uart_tx') ? 'uart_txtx' : 'uart_pins', 'error', { pins: [s, x.s], mods: [I.uid], vars: { a: label(s), b: label(x.s), m: I.name, pin: x.p.label, mcu: x.I.name } }); }
          if (caps.includes('usb_serial')) add('uart_usb', 'warn', { pins: [s, x.s], mods: [I.uid], vars: { m: I.name, pin: x.p.label } });
        }
      }
    }
    if (rx && isWired(I.uid + '.' + rx.id)) for (const x of mcuPins(lnetOf(I.uid + '.' + rx.id))) { const caps = x.p.caps || []; if (!caps.includes('uart_tx') && caps.includes('uart_rx')) { ok = false; add('uart_rxrx', 'error', { pins: [I.uid + '.' + rx.id, x.s], mods: [I.uid], vars: { a: label(I.uid + '.' + rx.id), b: label(x.s) } }); } }
    uartDevs.push({ uid: I.uid, name: I.name, ok, id: I.m.id });
  }
  // pins: capability, strapping, required/recommended, logic levels, two outputs, 1-Wire pull-up
  for (const I of modules) {
    if (isMcu(I.m)) continue;
    for (const p of I.m.pins) {
      const s = I.uid + '.' + p.id; const w = isWired(s);
      if (!w) {
        if (['pwr_in', 'gnd', 'i2c_sda', 'i2c_scl', 'uart_tx'].includes(p.type) || /^spi_/.test(p.type)) continue;
        if (p.type === 'ant') continue;
        if (p.type === 'cfg' && p.role === 'addr_sel') continue; // handled as addr_float
        if (p.need === 'required') add('pin_required', 'error', { mods: [I.uid], pins: [s], vars: { m: I.name, pin: p.label } });
        else if (p.need === 'recommended') { const lid = isRadio(I.m) && /DIO0/i.test(p.label) ? 'lora_dio0' : isRadio(I.m) && /RST|RESET/i.test(p.label) ? 'lora_rst' : 'pin_recommended'; add(lid, 'warn', { mods: [I.uid], pins: [s], vars: { m: I.name, pin: p.label, note: noteOf(p) } }); }
        continue;
      }
      const r = netOf(s);
      for (const x of mcuPins(lnetOf(s))) {
        const caps = x.p.caps || [];
        if (caps.includes('flash')) add('pin_flash', 'error', { pins: [s, x.s], mods: [I.uid], vars: { pin: x.p.label, mcu: x.I.name } });
        if (caps.includes('in_only') && (p.dir === 'in' || p.type === 'spi_cs' || p.type === 'pwm_in' || p.type === 'digital_in')) add('pin_inonly', 'error', { pins: [s, x.s], mods: [I.uid], vars: { pin: x.p.label, mcu: x.I.name, m: I.name } });
        if (caps.includes('strap') || caps.includes('boot')) add('pin_strap', 'warn', { pins: [x.s], mods: [x.u], vars: { pin: x.p.label, mcu: x.I.name, note: noteOf(x.p, 'warn') } });
        if (p.type === 'analog_out' && !caps.includes('adc')) add('pin_adc', 'error', { pins: [s, x.s], mods: [I.uid], vars: { m: I.name, pin: x.p.label } });
        if (p.type === 'analog_out' && caps.includes('adc2') && x.I.m.mcu?.wifi) add('pin_adc2', 'tip', { pins: [x.s], vars: { pin: x.p.label } });
        if (p.type === 'pwm_in' && !caps.includes('pwm')) add('pin_pwm', 'error', { pins: [s, x.s], mods: [I.uid], vars: { m: I.name, pin: x.p.label } });
      }
      if (p.type === 'onewire') {
        const ps = pinsOn(r); const hasR = ps.some((x) => isRes(x.I.m)) || I.m.pullup || /module/.test(I.m.variant || '');
        if (!hasR) add('onewire_pullup', 'warn', { mods: [I.uid], pins: [s], vars: { m: I.name } });
      }
    }
  }
  // strapping warnings: one per MCU pin
  dedupe(F, 'pin_strap', (f) => f.pins[0]);
  // logic levels on push-pull nets
  for (const [r] of nets) {
    const ps = pinsOn(r); if (ps.length < 2 || V.has(r) || GND.has(r)) continue;
    if (ps.some((x) => x.p.type === 'i2c_sda' || x.p.type === 'i2c_scl')) continue;
    const devs = ps.filter((x) => !isMcu(x.I.m) && !isShifter(x.I.m) && !isRes(x.I.m)); const mp = ps.filter((x) => isMcu(x.I.m));
    const drivers = [], receivers = [];
    for (const x of devs) { if (isDivider(x.I.m)) { if (/OUT/i.test(x.p.id)) drivers.push({ x, L: 3.3 }); continue; } if (x.p.dir === 'out') drivers.push({ x, L: logicOf(x.I) }); if (x.p.dir === 'in' || x.p.dir === 'io') receivers.push(x); }
    if (devs.some((x) => x.p.dir === 'in' || x.p.dir === 'io')) for (const x of mp) drivers.push({ x, L: logicOf(x.I) });
    if (devs.some((x) => x.p.dir === 'out')) receivers.push(...mp);
    for (const d of drivers) for (const rc of receivers) {
      if (rc === d.x || d.L == null) continue; const rL = logicOf(rc.I); const lim = rc.p.vmax ?? (rc.I.m.tolerant5v ? 5.5 : (rL ?? 3.3) + 0.3);
      if (d.L > lim + 0.05 && !(isDivider(rc.I.m))) add('level_5v', 'error', { pins: [d.x.s, rc.s], mods: [d.x.u, rc.u], vars: { a: label(d.x.s) + ' (' + fmt(d.L) + ')', b: label(rc.s) } });
      else if (d.L <= 3.6 && rL >= 4.5 && isMcu(rc.I.m)) add('level_33_into_5', 'tip', { pins: [d.x.s, rc.s], vars: { a: label(d.x.s), b: label(rc.s) } });
    }
    const outs = devs.filter((x) => x.p.dir === 'out' && !/i2c|onewire|spi_miso/.test(x.p.type)); if (outs.length > 1) add('two_outputs', 'error', { pins: outs.map((x) => x.s), vars: { a: label(outs[0].s), b: label(outs[1].s) } });
  }
  dedupe(F, 'i2c_swap', (f) => [...f.mods].sort().join()); dedupe(F, 'level_5v', (f) => f.pins.join()); dedupe(F, 'level_33_into_5', (f) => f.pins.join());
  // MCU pins used for two different things is caught by nets; MCU pin with two devices' outputs → two_outputs above
  // ---- current budget per regulated rail and battery
  const rails = [];
  for (const I of modules) for (const p of I.m.pins) {
    if (p.type !== 'pwr_out' || !p.imax) continue; const r = netOf(I.uid + '.' + p.id); if (!V.has(r) || srcOf.get(r) !== I.uid + '.' + p.id) continue;
    const loads = modules.filter((J) => J.uid !== I.uid && J.m.pins.some((q) => q.type === 'pwr_in' && netOf(J.uid + '.' + q.id) === r && status.get(J.uid)?.via === q.id));
    const peak = loads.reduce((a, J) => a + (J.m.current?.peak || 0), 0), idle = loads.reduce((a, J) => a + (J.m.current?.idle || 0), 0);
    rails.push({ src: I.uid + '.' + p.id, name: I.name + ' ' + p.label, v: V.get(r), imax: p.imax, peak, idle, loads: loads.map((J) => J.uid), battery: isBattery(I.m) });
    if (!isBattery(I.m) && peak > p.imax) add('rail_over', 'error', { mods: [I.uid, ...loads.map((J) => J.uid)], pins: [I.uid + '.' + p.id], vars: { src: I.name + ' ' + p.label, sum: Math.round(peak), max: p.imax } });
  }
  // radios
  const radios = modules.filter((I) => isRadio(I.m));
  for (const I of radios) if (I.opts.antenna === 'none') add('rf_noant', 'error', { mods: [I.uid], vars: { m: I.name } });
  if (radios.length > 1) { const band = (I) => (/868|915|rfm95/.test(I.m.id + I.m.variant) ? 868 : /nrf24|2\.4/.test(I.m.id + I.m.variant) ? 2400 : 433); const b = radios.map(band); if (new Set(b).size < b.length) add('rf_two', 'tip', { mods: radios.map((I) => I.uid) }); }
  // budgets
  const powered = modules.filter((I) => status.get(I.uid) && !status.get(I.uid).burnt);
  const peak = powered.reduce((a, I) => a + (I.m.current?.peak || 0), 0), idle = powered.reduce((a, I) => a + (I.m.current?.idle || 0), 0);
  const avg = powered.reduce((a, I) => a + (I.m.current?.idle || 0) + 0.15 * ((I.m.current?.peak || 0) - (I.m.current?.idle || 0)), 0);
  const cap = modules.filter((I) => isBattery(I.m)).reduce((a, I) => a + (capFromOpts(I) || I.m.battery?.mAh || I.m.capacity || 0), 0);
  const runtime = avg > 0 && cap > 0 ? (cap * 0.85) / avg : null;
  const mass = modules.reduce((a, I) => a + (I.m.mass || 0), 0);
  const battPeak = modules.filter((I) => isBattery(I.m)).reduce((a, I) => a + (I.m.pins.find((p) => p.type === 'pwr_out')?.imax || 0), 0);
  if (battPeak && peak > battPeak) add('batt_over', 'warn', { vars: { sum: Math.round(peak), max: battPeak } });
  // challenge
  const ch = design.challenge && cat.CHALLENGES.find((c) => c.id === design.challenge);
  const chal = ch ? challengeCheck(ch, modules, { mass, runtime, add, cat }) : null;
  const order = { error: 0, warn: 1, tip: 2 };
  F.sort((a, b) => order[a.sev] - order[b.sev]);
  return { findings: F, nets, netOf, lnetOf, lpinsOn, V, VX, GND, srcOf, status, inst, i2cDevs, spiDevs, uartDevs, rails, budget: { peak, idle, avg, cap, runtime, mass, battPeak }, challenge: chal, pinsOn, isWired };

  function label(s) { const [u, id] = pinRef(s); const I = inst.get(u); const p = I?.m.pins.find((q) => q.id === id); return I ? `${I.name} ${p?.label ?? id}` : s; }
  function noteOf(p, k = 'note') { const n = p[k]; return n ? (n.__lang ? n : n) : null; }
}
function defaultsOf(m) { const o = {}; for (const op of m.options || []) o[op.id] = op.default; return o; }
function capFromOpts(I) { const c = I.opts.capacity; return c ? parseFloat(c) : 0; }
function fmt(v) { return v == null ? '?' : (Math.round(v * 10) / 10).toString(); }
function dedupe(F, id, key) { const seen = new Set(); for (let i = F.length - 1; i >= 0; i--) { if (F[i].id !== id) continue; const k = key(F[i]); if (seen.has(k)) F.splice(i, 1); else seen.add(k); } }
function challengeCheck(ch, modules, { mass, runtime, add, cat }) {
  const res = [];
  for (const n of ch.need || []) {
    let ok = false;
    if (n.any) ok = modules.some((I) => n.any.includes(I.m.id));
    else if (n.cat) ok = modules.some((I) => I.m.cat === n.cat);
    else if (n.id) ok = modules.some((I) => I.m.id === n.id);
    else if (n.power) ok = modules.some((I) => HELPERS.isBattery(I.m));
    else if (n.iface) ok = modules.some((I) => (I.m.iface || []).includes(n.iface));
    const what = n.any ? n.any.map((id) => cat.byId.get(id)?.name || id).join(' / ') : n.cat ? (cat.CATEGORIES.find((c) => c.id === n.cat)?.title || n.cat) : n.id ? (cat.byId.get(n.id)?.name || n.id) : n.power ? '@power' : n.iface ? n.iface.toUpperCase() : '?';
    res.push({ need: n, ok, what }); if (!ok) add('ch_need', 'warn', { vars: { what } });
  }
  if (ch.limits?.mass_g && mass > ch.limits.mass_g) { add('ch_mass', 'warn', { vars: { mass: Math.round(mass), max: ch.limits.mass_g } }); res.push({ mass: false }); }
  if (ch.limits?.runtime_h && (runtime == null || runtime < ch.limits.runtime_h)) { add('ch_runtime', 'warn', { vars: { h: runtime == null ? '0' : runtime.toFixed(1), max: ch.limits.runtime_h } }); res.push({ runtime: false }); }
  return { id: ch.id, items: res, ok: res.every((x) => x.ok !== false && x.mass !== false && x.runtime !== false) };
}

// legal partners for a selected pin (for «Подсказать пин» and the easy-mode glow)
export function compatible(a, b, A, B) {
  if (!a || !b || A === B) return false; const ta = a.type, tb = b.type;
  const mcuA = isMcu(A.m), mcuB = isMcu(B.m);
  const cap = (p, c) => (p.caps || []).includes(c);
  if (ta === 'gnd' || tb === 'gnd') return ta === 'gnd' && tb === 'gnd';
  if (ta === 'pwr_in' && tb === 'pwr_out') return (b.vout ?? 0) <= (a.vmax ?? A.m.vcc?.max ?? 99) && (b.vout ?? 99) >= (A.m.vcc?.min ?? 0);
  if (tb === 'pwr_in' && ta === 'pwr_out') return compatible(b, a, B, A);
  if (['passive', 'switch', 'sense'].includes(ta) || ['passive', 'switch', 'sense'].includes(tb)) return true;
  if (ta === 'shift' || tb === 'shift') return !/^pwr_|^ant$|^nc$/.test(ta === 'shift' ? tb : ta);
  if (mcuA && !mcuB) return compatible(b, a, B, A);
  if (!mcuA && mcuB && tb === 'gpio') {
    if (/^(i2c_|spi_)/.test(ta)) return cap(b, ta) || (ta === 'spi_cs' && cap(b, 'gpio'));
    if (ta === 'uart_tx') return cap(b, 'uart_rx'); if (ta === 'uart_rx') return cap(b, 'uart_tx');
    if (ta === 'analog_out') return cap(b, 'adc'); if (ta === 'pwm_in') return cap(b, 'pwm');
    if (['digital_out', 'digital_in', 'onewire', 'gpio'].includes(ta)) return cap(b, 'gpio') && !(ta !== 'digital_out' && cap(b, 'in_only'));
    if (ta === 'cfg') return false;
    return false;
  }
  if (ta === 'cfg') return tb === 'gnd' || tb === 'pwr_out';
  if (ta === tb && /^(i2c_|spi_sck|spi_mosi|spi_miso)/.test(ta)) return true;
  if (ta === 'uart_tx') return tb === 'uart_rx'; if (ta === 'uart_rx') return tb === 'uart_tx';
  return false;
}
