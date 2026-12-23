// CanSat Lab — single configuration object.
// Every value marked ASSUMPTION is not confirmed by the owner and is listed in NOTES.md.
// Change it here; nothing else needs to change.

export const CONFIG = {
  storageKey: 'wso-cansat-lab-v1',
  defaultLang: 'ru',
  langs: ['ru', 'kk', 'en'],
  levels: ['easy', 'medium', 'hard'],

  // ---- the two real boards (assets/boards.json). Colours follow the owner's photos of the manufactured boards
  // (22 Dec 2026): the BH1750 board is BLACK, the MPU-6050 board is RED. `copper` = solder mask over copper,
  // `gap` = solder mask over bare laminate (the darker/lighter channels around the traces).
  pcb: { silk: '#FFFFFF', pad: '#DFBD60', padHole: '#0A1245' },
  pcbBy: {
    bh1750: { copper: '#0E0F14', gap: '#2B2E38', edge: '#3A3D48', trkF: '#343844', trkB: '#2A2D37' },
    mpu6050: { copper: '#CF2D20', gap: '#8E1C11', edge: '#6E140C', trkF: '#E04A3C', trkB: '#B8281C' },
  },
  boards: {
    bh1750: { id: 'bh1750', sensorRef: 'U2', sensorId: 'bh1750', addr: 0x23, addrAlt: 0x5C, addrPin: 'ADDR' },
    mpu6050: { id: 'mpu6050', sensorRef: 'U2', sensorId: 'mpu6050', addr: 0x68, addrAlt: 0x69, addrPin: 'AD0' },
  },
  bmp280: { addr: 0x76, addrAlt: 0x77, chipIdReg: 0xD0, chipId: 0x58 },
  mpu: { whoAmIReg: 0x75, whoAmI: 0x68, lsbPerG: 16384 },
  bh: { opHres: 0x10, div: 1.2, rawMax: 65535 },

  // ---- KiCad net name → friendly id (SPEC §3). Unlisted "unconnected-…" nets become NC.
  netMap: {
    'Net-(J1-Pin_1)': 'BAT+', '+5V': '5V_PIN', '+3.3V': '3V3', 'GND': 'GND',
    'Net-(U1-GPIO4)': 'SDA', 'Net-(U1-GPIO5)': 'SCL', 'Net-(U1-GPIO6)': 'MOSI',
    'Net-(U1-GPIO7)': 'CS', 'Net-(U1-GPIO10)': 'SCK', 'Net-(U1-GPIO20)': 'MISO',
  },
  // net colour code used everywhere (board, wires, diagrams, builder) — SPEC §2
  netColors: {
    'BAT+': '#FF4B4B', '5V_PIN': '#FF4B4B', '5V': '#FF6B8A', '3V3': '#FF9A2E', 'GND': '#9FB0D8',
    SDA: '#5BCBFF', SCL: '#8FA8FF', SCK: '#3EDC81', MOSI: '#7BE7A9', MISO: '#B6F26B', CS: '#FFD21A',
    UART: '#C58BFF', OTHER: '#FFFFFF', NC: '#6C7AA8',
  },
  // which pad of a net is the "source" for flow animations
  netSource: { 'BAT+': 'J1:1', '5V_PIN': 'SW1:1', '3V3': 'U1:3.3', GND: 'J1:2', SDA: 'U1:4', SCL: 'U1:5', MOSI: 'U1:6', MISO: 'U4:5', SCK: 'U1:10', CS: 'U1:7' },

  // ---- electrical model for the multimeter lab
  cell: { v: 3.9, min: 3.0, max: 4.2, nom: 3.7, capacity: 2600, mass: 46 },
  // ASSUMPTION: the SuperMini carries an ME6211-class LDO (some clones use other LDOs)
  ldo: { part: 'ME6211', vout: 3.3, dropoutAt100mA: 0.1, imax: 500, vinMax: 6.0 },
  // ASSUMPTION (owner to confirm): on the SuperMini the 5V pin is tied to USB VBUS, so USB + switch ON
  // pushes 5 V into the Li-ion cell. The rule text lives in i18n key rule.usb.
  usbRule: { key: 'rule.usb', vbusTiedTo5V: true },
  mcuMinV: 3.0,          // ESP32-C3 recommended supply 3.0–3.6 V (datasheet)

  // ---- CanSat mission. ASSUMPTION: launched by a rocket (owner to confirm)
  cansat: { diameter: 66, height: 115, massMax: 350 },
  flight: {
    vehicle: { ru: 'ракета', kk: 'зымыран', en: 'rocket' },
    apogee: 300, boostSec: 1.6, ascentSec: 7, freeFallSec: 1.2, descentRate: 8,
    groundPressure: 1013.25, groundTemp: 20, lapse: 0.0065, launchG: 6, chuteShockG: 3.5,
    sampleHz: 2,
  },

  // ---- soldering (SPEC §2 rule 6): ≈2 s per joint by hand
  solder: { heat: 1.0, good: 1.7, total: 2.0, over: 3.6, realSecPerJoint: 2, skipStep: 0.16 },

  // ---- difficulty
  level: {
    easy: { opts: 2, checkQs: 1, findRounds: 3, faultRounds: 0, handJoints: 3, predict: false, hintFree: true },
    medium: { opts: 3, checkQs: 2, findRounds: 4, faultRounds: 1, handJoints: 3, predict: false, hintFree: false },
    hard: { opts: 4, checkQs: 3, findRounds: 6, faultRounds: 3, handJoints: 3, predict: true, hintFree: false },
  },
  antiSpam: { clicks: 3, windowSec: 10, pauseSec: 4 },
  idleSec: 6,
  text: { cps: 60, minHold: 0.5 },

  // the mentor is the same character as in the CubeSat simulator (same name)
  coach: { name: { kk: 'Ұстаз', ru: 'Наставник', en: 'Coach' } },

  builder: { slots: 6, massMax: 350, runtimeH: 2, gridMm: 2.54, mcuDutyPeak: 0.15 },
};

export const NET_ORDER = ['BAT+', '5V_PIN', '3V3', 'GND', 'SDA', 'SCL', 'SCK', 'MOSI', 'MISO', 'CS'];
export const netColor = (id) => CONFIG.netColors[id] || (String(id).startsWith('NC') ? CONFIG.netColors.NC : CONFIG.netColors.OTHER);
