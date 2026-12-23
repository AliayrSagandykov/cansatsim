// The Mission: chapters → beats. Data only — the engine (js/engine.js) runs it, tasks live in js/tasks.js,
// labs in js/labs/*.js, all text in js/i18n/<lang>.js.
//
// Beat fields:
//   id      unique; the mentor line key defaults to m.<id> (variants m.<id>@easy / m.<id>@hard); say: [keys] overrides
//   mood    neutral | happy | thinking | warning | pointing
//   focus   'board' | {parts:[refs]} | {pads:['REF.LABEL']} | {net} | {feature:'usb'} | {rect:[x0,y0,x1,y1]}
//   hl      nets to highlight: [{net, flow}]
//   show    lab id (js/labs) or {lab, ...params}
//   task    {type, ...} — see js/tasks.js (default: listen)
//   ask     question id (q.<id> in i18n) asked after the task; predict: question asked BEFORE the task (hard only)
//   when    {lv:[levels]} and/or {board:'bh1750'|'mpu6050'}
//   view    'front' | 'back'; sw: 'on' | 'off' (switch state at the start of the beat)
// Pads are written 'REF.LABEL' (label as printed: U1.GPIO4, U3.SDO, J1.+, C1.+, SW1.C) so both boards share them.

const MH = { lv: ['medium', 'hard'] };
const H = { lv: ['hard'] };
const BH = { board: 'bh1750' };
const MPU = { board: 'mpu6050' };

export const CHAPTERS = [
  { id: 'A', key: 'ch.A', beats: [
    { id: 'a_hello', show: 'cansat', mood: 'happy' },
    { id: 'a_flight', show: 'profile', ask: 'a_mission' },
    { id: 'a_zones', say: ['m.a_board', 'm.a_zones'], focus: 'board', task: { type: 'tapZones', zones: [
      { id: 'power', parts: ['J1', 'SW1'] }, { id: 'brain', parts: ['U1'] }, { id: 'senses', parts: ['U3', 'U2'] }, { id: 'memory', parts: ['U4'] }] } },
    { id: 'a_pick', show: 'pick', task: { type: 'pickBoard' }, mood: 'pointing' },
    { id: 'a_check', task: { type: 'check', pool: ['a_mission', 'a_zones', 'a_size', 'a_box'] } },
  ] },
  { id: 'B', key: 'ch.B', beats: [
    { id: 'b_water', show: 'water', task: { type: 'lab', goal: 'closed' } },
    { id: 'b_gnd', show: { lab: 'water', closed: true }, say: ['m.b_gnd', 'm.b_33'], ask: 'b_loop' },
    { id: 'b_jst', focus: { parts: ['J1'] }, say: ['m.b_cell', 'm.b_jst'], task: { type: 'tapPads', pads: ['J1.+'] }, mood: 'pointing' },
    { id: 'b_switch', show: 'switch', focus: { parts: ['SW1'] }, task: { type: 'lab', goal: 'both' }, ask: 'b_swnc' },
    { id: 'b_5vpin', say: ['m.b_5vpin', 'm.b_5vpin2'], focus: { rect: [7, 0.5, 31, 15] }, hl: [{ net: 'BAT+', flow: true }, { net: '5V_PIN', flow: true }], sw: 'on' },
    { id: 'b_ldo', show: 'ldo', focus: { feature: 'ldo' }, task: { type: 'lab', goal: 'range' }, sw: 'on', ask: 'b_why37' },
    { id: 'b_33net', focus: 'board', hl: [{ net: '3V3', flow: true }], sw: 'on', ask: 'b_33' },
    { id: 'b_mm', show: 'mm', focus: { rect: [6, 0.5, 32, 22] }, task: { type: 'probe', steps: [{ red: 'BAT+' }] } },
    { id: 'b_mm_off', when: MH, show: 'mm', focus: { rect: [6, 0.5, 32, 22] }, predict: 'b_pred', task: { type: 'probe', steps: [{ red: '5V_PIN' }] } },
    { id: 'b_mm_on', show: 'mm', focus: { rect: [6, 0.5, 32, 22] }, task: { type: 'probe', switchOn: true, steps: [{ red: '5V_PIN' }, { red: '3V3' }] }, ask: 'b_5v' },
    { id: 'b_mm_beep', when: MH, show: { lab: 'mm', mode: 'cont' }, focus: { rect: [6, 0.5, 32, 22] }, task: { type: 'probe', mode: 'cont', steps: [{ red: 'GND', beep: true }, { red: '3V3', beep: false }] } },
    { id: 'b_usb', show: 'usb', focus: { rect: [6, 0.5, 32, 19] }, sw: 'on', mood: 'warning', task: { type: 'lab', goal: 'usbrule' }, ask: 'b_usb' },
    { id: 'b_check', task: { type: 'check', pool: ['b_loop', 'b_5v', 'b_why37', 'b_33', 'b_swnc', 'b_ldo'] } },
  ] },
  { id: 'C', key: 'ch.C', beats: [
    { id: 'c_mcu', show: 'loop' },
    { id: 'c_tour', focus: { parts: ['U1'] }, task: { type: 'tapFeatures', features: ['usb', 'chip', 'ant', 'boot', 'led', 'ldo'], easy: ['usb', 'chip', 'ant'] } },
    { id: 'c_gpio', show: 'gpio', focus: { pads: ['U1.GPIO8'] }, task: { type: 'lab', goal: 'toggle' } },
    { id: 'c_used', show: 'pinmap', focus: { parts: ['U1'] } },
    { id: 'c_strap', when: MH, focus: { pads: ['U1.GPIO2', 'U1.GPIO8', 'U1.GPIO9'] }, ask: 'c_strap' },
    { id: 'c_matrix', when: MH, show: 'code', focus: { parts: ['U1'] }, ask: 'c_matrix' },
    { id: 'c_33', focus: { parts: ['U1'] }, mood: 'warning', ask: 'c_5v' },
    { id: 'c_uart', when: H, focus: { pads: ['U1.GPIO20', 'U1.GPIO21', 'U1.GPIO0', 'U1.GPIO4'] } },
    { id: 'c_find', focus: { parts: ['U1'] }, task: { type: 'findPin' } },
    { id: 'c_check', task: { type: 'check', pool: ['c_mcu', 'c_gpio', 'c_strap', 'c_5v', 'c_matrix', 'c_used'] } },
  ] },
  { id: 'D', key: 'ch.D', beats: [
    { id: 'd_bus', focus: 'board', hl: [{ net: 'SDA', flow: true }, { net: 'SCL', flow: true }], sw: 'on' },
    { id: 'd_addr', show: 'bus', ask: 'd_addr' },
    { id: 'd_follow', focus: { net: 'SDA' }, hl: [{ net: 'SDA', flow: true }], task: { type: 'tapPads', pads: ['U3.SDA', 'U2.SDA'] }, sw: 'on' },
    { id: 'd_sdo', focus: { pads: ['U3.CSB', 'U3.SDO', 'U3.VCC'] }, hl: [{ net: '3V3' }], say: ['m.d_csb', 'm.d_sdo'], ask: 'd_sdo' },
    { id: 'd_bhaddr', when: BH, focus: { pads: ['U2.ADDR', 'U2.GND'] }, ask: 'd_bh' },
    { id: 'd_mpuaddr', when: MPU, focus: { pads: ['U2.AD0', 'U2.GND'] }, ask: 'd_mpu' },
    { id: 'd_pullup', when: MH, show: 'pullup', task: { type: 'lab', goal: 'low' } },
    { id: 'd_lab', show: 'i2c', focus: 'board', task: { type: 'lab', goal: 'scan' }, sw: 'on' },
    { id: 'd_wave', when: H, show: { lab: 'i2c', mode: 'wave' }, focus: 'board', task: { type: 'lab', goal: 'wave' }, sw: 'on' },
    { id: 'd_reg', when: H, show: { lab: 'i2c', mode: 'reg' }, focus: 'board', task: { type: 'lab', goal: 'reg' }, sw: 'on' },
    { id: 'd_twins', show: 'bus', mood: 'thinking', ask: 'd_twins' },
    { id: 'd_check', task: { type: 'check', pool: ['d_addr', 'd_sdo', 'd_twins', { bh1750: 'd_bh', mpu6050: 'd_mpu' }, 'd_pull'] } },
  ] },
  { id: 'E', key: 'ch.E', beats: [
    { id: 'e_bmp', focus: { parts: ['U3'] }, say: ['m.e_intro', 'm.e_bmp'] },
    { id: 'e_baro', show: 'baro', focus: { parts: ['U3'] }, task: { type: 'lab', goal: 'climb' } },
    { id: 'e_alt', show: { lab: 'baro', alt: 300 }, focus: { parts: ['U3'] }, say: ['m.e_alt', 'm.e_temp'], ask: 'e_alt' },
    { id: 'e_bh', when: BH, focus: { parts: ['U2'] } },
    { id: 'e_light', when: BH, show: 'light', focus: { parts: ['U2'] }, task: { type: 'lab', goal: 'scenes' } },
    { id: 'e_flick', when: BH, show: 'light', focus: { parts: ['U2'] }, ask: 'e_flick' },
    { id: 'e_mpu', when: MPU, focus: { parts: ['U2'] } },
    { id: 'e_imu', when: MPU, show: 'imu', focus: { parts: ['U2'] }, task: { type: 'lab', goal: 'moves' } },
    { id: 'e_gyro', when: MPU, show: { lab: 'imu', gyro: true }, focus: { parts: ['U2'] }, ask: 'e_freefall' },
    { id: 'e_tease1', show: 'tease', mood: 'thinking' },
    { id: 'e_tease2', when: MH, show: 'tease' },
    { id: 'e_check', task: { type: 'check', pool: ['e_alt', 'e_temp', { bh1750: 'e_flick', mpu6050: 'e_freefall' }, { bh1750: 'e_lux', mpu6050: 'e_rest' }] } },
  ] },
  { id: 'F', key: 'ch.F', beats: [
    { id: 'f_box', focus: { parts: ['U4'] } },
    { id: 'f_spi', focus: { rect: [4, 10, 34, 66] }, hl: [{ net: 'SCK', flow: true }, { net: 'MOSI', flow: true }, { net: 'MISO', flow: true }, { net: 'CS', flow: true }], sw: 'on' },
    { id: 'f_lab', show: 'spi', focus: { parts: ['U4', 'U1'] }, task: { type: 'lab', goal: 'byte' }, sw: 'on' },
    { id: 'f_fast', show: { lab: 'spi', mode: 'file' }, focus: { parts: ['U4'] }, task: { type: 'lab', goal: 'file' }, sw: 'on' },
    { id: 'f_cs', focus: { pads: ['U1.GPIO7', 'U4.CS'] }, hl: [{ net: 'CS' }], ask: 'f_cs' },
    { id: 'f_hard', when: H, focus: { parts: ['U4'] } },
    { id: 'f_check', task: { type: 'check', pool: ['f_cs', 'f_box', 'f_miso', 'f_speed'] } },
  ] },
  { id: 'G', key: 'ch.G', beats: [
    { id: 'g_why', show: 'tank', focus: { parts: ['C1', 'C2', 'C3', 'C4'] } },
    { id: 'g_where', focus: 'board', task: { type: 'tapParts', parts: ['C1', 'C2', 'C3', 'C4'] } },
    { id: 'g_pol', focus: { parts: ['C1'] }, task: { type: 'tapPads', pads: ['C1.+'] }, mood: 'pointing' },
    { id: 'g_pop', show: 'cap', focus: { parts: ['C1'] }, task: { type: 'lab', goal: 'pop' }, ask: 'g_pol' },
    { id: 'g_scope', show: 'scope', focus: { parts: ['C1', 'C2', 'C3', 'C4', 'U1', 'U4'] }, task: { type: 'lab', goal: 'scope' }, sw: 'on', predict: 'g_pred' },
    { id: 'g_check', task: { type: 'check', pool: ['g_pol', 'g_near', 'g_bulk', 'g_cer'] } },
  ] },
  { id: 'H', key: 'ch.H', beats: [
    { id: 'h_layers', show: 'layers', focus: 'board', task: { type: 'lab', goal: 'views' } },
    { id: 'h_traces', focus: { rect: [9, 0.5, 30, 16] }, hl: [{ net: 'BAT+' }, { net: '5V_PIN' }], say: ['m.h_width', 'm.h_via'], ask: 'h_width' },
    { id: 'h_pour', when: MH, focus: 'board' },
    { id: 'h_sda', show: 'trace', focus: 'board', task: { type: 'traceQuest', net: 'SDA' }, ask: 'h_vias' },
    { id: 'h_33', show: 'trace', focus: 'board', task: { type: 'traceAll', net: '3V3' } },
    { id: 'h_nc', show: 'trace', focus: { parts: ['SW1', 'J1'] }, task: { type: 'tapPads', pads: ['SW1.C'], trace: true }, ask: 'h_nc' },
    { id: 'h_check', task: { type: 'check', pool: ['h_width', 'h_vias', 'h_nc', 'h_pour', 'h_pad1'] } },
  ] },
  { id: 'I', key: 'ch.I', beats: [
    { id: 'i_cer', say: ['m.i_rule', 'm.i_cer'], task: { type: 'place', parts: ['C2', 'C3'] } },
    { id: 'i_solder1', view: 'back', task: { type: 'solder', parts: ['C2', 'C3'] } },
    { id: 'i_power', task: { type: 'place', parts: ['SW1', 'J1', 'U1'] } },
    { id: 'i_solder2', view: 'back', task: { type: 'solder', parts: ['SW1', 'J1', 'U1'] } },
    { id: 'i_mods', task: { type: 'place', parts: ['U3', 'U2', 'U4', 'C1', 'C4'] } },
    { id: 'i_solder3', view: 'back', task: { type: 'solder', parts: ['U3', 'U2', 'U4', 'C1', 'C4'] } },
    { id: 'i_inspect', view: 'back', task: { type: 'inspect' } },
    { id: 'i_check', task: { type: 'check', pool: ['i_order', 'i_joint', 'i_esp', 'i_gndpad'] } },
  ] },
  { id: 'J', key: 'ch.J', beats: [
    { id: 'j_pre', show: 'precheck', focus: { rect: [6, 0.5, 32, 22] }, task: { type: 'lab', goal: 'precheck' } },
    { id: 'j_on', focus: { rect: [4, 0.5, 34, 36] }, task: { type: 'switch' }, mood: 'pointing' },
    { id: 'j_monitor', show: 'monitor', focus: 'board', task: { type: 'lab', goal: 'boot' }, sw: 'on' },
    { id: 'j_fault', when: MH, show: 'fault', focus: 'board', task: { type: 'fault' }, sw: 'on' },
    { id: 'j_launch', show: 'flight', task: { type: 'lab', goal: 'landed' }, sw: 'on' },
    { id: 'j_data', show: { lab: 'flight', replay: true }, ask: 'j_data', sw: 'on' },
    { id: 'j_end', show: 'summary', mood: 'happy', sw: 'on' },
  ] },
];

// flatten for a given level and board
export function beatsFor(level, board) {
  const out = [];
  for (const ch of CHAPTERS) for (const b of ch.beats) {
    const w = b.when || {};
    if (w.lv && !w.lv.includes(level)) continue;
    if (w.board && w.board !== board) continue;
    out.push({ ...b, ch: ch.id });
  }
  return out;
}
export const ALL_BEATS = CHAPTERS.flatMap((c) => c.beats.map((b) => ({ ...b, ch: c.id })));

// fault-finding round (chapter J): symptom → cause. Each id has q.fault_<id> strings.
export const FAULTS = ['sda_cold', 'sensor_rev', 'sdo_open', 'cs_bridge', 'sw_off', 'dead_cell'];
// bad joints planted for the inspection in chapter I
export const BAD_JOINTS = [{ kind: 'bridge', pads: ['U1.GPIO6', 'U1.GPIO7'] }, { kind: 'cold', pads: ['U1.GND'] }];
// assembly order hint and which parts need an orientation choice
export const ORIENT = { U1: true, J1: true, C1: true, C4: true, U3: true, U2: true, U4: true };
