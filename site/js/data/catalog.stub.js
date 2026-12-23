// Engine-side STUB of the catalog (same schema as CATALOG.md) — used only until the real catalog.js lands,
// and as a fallback if it fails to load. Ten modules + the two WSO presets + one challenge.
const T = (ru, kk, en) => ({ ru, kk, en });
const P = (id, side, idx, type, dir, extra = {}) => ({ id, label: extra.label || id, side, idx, type, dir, vmax: 3.6, need: 'optional', ...extra });
const G = (n, side, extra = {}) => P('GPIO' + n, side, extra.idx, 'gpio', 'io', { gpio: n, ...extra, caps: ['gpio', 'i2c_sda', 'i2c_scl', 'spi_sck', 'spi_mosi', 'spi_miso', 'spi_cs', 'uart_tx', 'uart_rx', 'pwm', ...(extra.caps || [])] });

export const CATALOG_VERSION = 1;
export const CATEGORIES = [
  { id: 'mcu', title: T('Контроллеры', 'Контроллерлер', 'Controllers') },
  { id: 'sensor', title: T('Датчики', 'Датчиктер', 'Sensors') },
  { id: 'gps', title: T('GPS', 'GPS', 'GPS') },
  { id: 'radio', title: T('Радио', 'Радио', 'Radio') },
  { id: 'storage', title: T('Память', 'Жад', 'Storage') },
  { id: 'power', title: T('Питание', 'Қуат', 'Power') },
  { id: 'aux', title: T('Вспомогательные', 'Көмекші', 'Helpers') },
  { id: 'actuator', title: T('Исполнительные', 'Атқарушы', 'Actuators') },
];

const txt = (ru) => T(ru, ru, ru);
const C3 = {
  id: 'esp32c3_supermini', cat: 'mcu', name: 'ESP32-C3 SuperMini', variant: 'ESP32-C3 SuperMini, 16 pin, USB-C',
  title: T('Микроконтроллер ESP32-C3', 'ESP32-C3 микроконтроллері', 'ESP32-C3 microcontroller'), verified: true,
  look: { w: 18, h: 22.5, color: '#16181f', chips: [{ x: 9, y: 4, w: 9, h: 7, label: 'USB-C', kind: 'usb' }, { x: 9, y: 12.5, w: 5, h: 5, label: 'C3', kind: 'ic' }, { x: 9, y: 20, w: 7, h: 2, label: '', kind: 'antenna_chip' }], extra: 'usb_c' },
  pitch: 2.54,
  pins: [
    G(5, 'left', { idx: 0, caps: ['adc'] }), G(6, 'left', { idx: 1 }), G(7, 'left', { idx: 2 }), G(8, 'left', { idx: 3, caps: ['strap', 'led'] }),
    G(9, 'left', { idx: 4, caps: ['strap', 'boot'] }), G(10, 'left', { idx: 5 }), G(20, 'left', { idx: 6, def: ['uart_rx'] }), G(21, 'left', { idx: 7, def: ['uart_tx'] }),
    P('5V', 'right', 0, 'pwr_in', 'pwr', { role: '5v', vmax: 6 }), P('GND', 'right', 1, 'gnd', 'pwr', { label: 'G' }),
    P('3V3', 'right', 2, 'pwr_out', 'pwr', { label: '3.3', vout: 3.3, imax: 400 }),
    G(4, 'right', { idx: 3, caps: ['adc'] }), G(3, 'right', { idx: 4, caps: ['adc'] }), G(2, 'right', { idx: 5, caps: ['adc', 'strap'] }),
    G(1, 'right', { idx: 6, caps: ['adc'] }), G(0, 'right', { idx: 7, caps: ['adc'] }),
  ],
  vcc: { min: 3.3, max: 6, typ: 5 }, logic: 3.3, tolerant5v: false, current: { idle: 25, peak: 350 }, mass: 2, iface: ['i2c', 'spi', 'uart'],
  mcu: { core: 'ESP32-C3 RISC-V', mhz: 160, logic: 3.3, wifi: true, ble: true, flash: '4 MB', adcBits: 12, usb: 'USB-C native CDC', pinMatrix: true, i2cDefault: { sda: 8, scl: 9 }, spiDefault: { sck: 4, miso: 5, mosi: 6, cs: 7 }, uart: [{ id: 'Serial0', tx: 21, rx: 20 }], arduinoBoard: 'ESP32C3 Dev Module' },
  measures: T('Мозг: читает датчики и пишет на карту', 'Ми: датчиктерді оқып, картаға жазады', 'The brain: reads sensors, writes the card'),
  why: T('Выполняет программу полёта.', 'Ұшу бағдарламасын орындайды.', 'Runs the flight program.'),
  how: { ru: ['32-битный RISC-V, 160 МГц, Wi-Fi и BLE.'], kk: ['32 биттік RISC-V, 160 МГц, Wi-Fi және BLE.'], en: ['32-bit RISC-V, 160 MHz, Wi-Fi and BLE.'] },
  simple: T('Маленький компьютер.', 'Кішкентай компьютер.', 'A tiny computer.'), deep: { ru: ['Матрица пинов.'], kk: ['Пин матрицасы.'], en: ['Pin matrix.'] },
  specs: [{ k: T('Логика', 'Логика', 'Logic'), v: T('3,3 В', '3,3 В', '3.3 V') }], gotchas: { ru: ['Пины не терпят 5 В.'], kk: ['Пиндер 5 В көтермейді.'], en: ['Pins are not 5 V tolerant.'] }, quiz: [],
  sim: { kind: null }, code: { includes: [], global: '', setup: '', loop: '', csv: [] },
};
const sensor = (o) => ({ cat: 'sensor', verified: true, pitch: 2.54, logic: 3.3, tolerant5v: false, mass: 1, quiz: [], deep: { ru: [''], kk: [''], en: [''] }, specs: [], gotchas: { ru: [], kk: [], en: [] }, simple: txt(''), ...o });
const BMP = sensor({
  id: 'bmp280', name: 'BMP280', variant: 'GY-BMP280-3.3, 6 pin', title: T('Датчик давления и температуры', 'Қысым және температура датчигі', 'Pressure and temperature sensor'),
  look: { w: 11.5, h: 15, color: '#5b2a86', chips: [{ x: 5.75, y: 8, w: 2.5, h: 2, label: 'BMP280', kind: 'metal' }], extra: null },
  pins: [P('VCC', 'bottom', 0, 'pwr_in', 'pwr', { role: 'vcc', need: 'required' }), P('GND', 'bottom', 1, 'gnd', 'pwr', { need: 'required' }), P('SCL', 'bottom', 2, 'i2c_scl', 'in', { need: 'required' }), P('SDA', 'bottom', 3, 'i2c_sda', 'io', { need: 'required' }), P('CSB', 'bottom', 4, 'cfg', 'in', { role: 'mode_sel', tie: 'VCC', need: 'recommended' }), P('SDO', 'bottom', 5, 'cfg', 'in', { role: 'addr_sel', tie: 'GND', need: 'recommended' })],
  vcc: { min: 1.71, max: 3.6, typ: 3.3 }, current: { idle: 0.003, peak: 1.1 }, iface: ['i2c'], i2c: { addrs: [0x76, 0x77], default: 0x76, selPin: 'SDO', selLow: 0x76, selHigh: 0x77, pullups: true },
  options: [{ id: 'addr', title: T('Адрес', 'Мекенжай', 'Address'), values: [{ id: '0x76', title: txt('0x76') }, { id: '0x77', title: txt('0x77') }], default: '0x76' }],
  measures: T('Давление и температура', 'Қысым мен температура', 'Pressure and temperature'), why: T('Давление → высота.', 'Қысым → биіктік.', 'Pressure → altitude.'), how: { ru: ['Мембрана над вакуумной полостью.'], kk: ['Вакуумды қуыс үстіндегі мембрана.'], en: ['A membrane over a sealed cavity.'] },
  sim: { kind: 'pressure', unit: 'hPa', fields: ['pressure_hPa', 'temp_C'] }, code: { includes: ['<Adafruit_BMP280.h>'], global: 'Adafruit_BMP280 bmp;', setup: 'bmp.begin(0x76);', loop: 'float p = bmp.readPressure() / 100.0;\n  float tC = bmp.readTemperature();', csv: ['p', 'tC'] },
});
const BH = sensor({
  id: 'bh1750', name: 'BH1750', variant: 'GY-302', title: T('Датчик освещённости', 'Жарық датчигі', 'Light sensor'),
  look: { w: 14, h: 18.5, color: '#1f47a8', chips: [{ x: 7, y: 7, w: 3, h: 1.6, label: 'BH1750', kind: 'ic' }], extra: null },
  pins: [P('VCC', 'bottom', 0, 'pwr_in', 'pwr', { role: 'vcc', vmax: 6, need: 'required' }), P('GND', 'bottom', 1, 'gnd', 'pwr', { need: 'required' }), P('SCL', 'bottom', 2, 'i2c_scl', 'in', { need: 'required' }), P('SDA', 'bottom', 3, 'i2c_sda', 'io', { need: 'required' }), P('ADDR', 'bottom', 4, 'cfg', 'in', { role: 'addr_sel', tie: 'GND', need: 'recommended' })],
  vcc: { min: 3.0, max: 5.0, typ: 3.3 }, current: { idle: 0.01, peak: 0.2 }, iface: ['i2c'], i2c: { addrs: [0x23, 0x5C], default: 0x23, selPin: 'ADDR', selLow: 0x23, selHigh: 0x5C, pullups: true },
  measures: T('Освещённость в люксах', 'Жарықтылық, люкс', 'Illuminance in lux'), why: T('Видно вращение и выброс.', 'Айналу көрінеді.', 'Shows tumbling and ejection.'), how: { ru: ['Фотодиод и АЦП.'], kk: ['Фотодиод пен АЦТ.'], en: ['Photodiode and ADC.'] },
  sim: { kind: 'light', unit: 'lx', fields: ['lux'] }, code: { includes: ['<BH1750.h>'], global: 'BH1750 light;', setup: 'light.begin();', loop: 'float lux = light.readLightLevel();', csv: ['lux'] },
});
const MPU = sensor({
  id: 'mpu6050', name: 'MPU-6050', variant: 'GY-521', title: T('Акселерометр и гироскоп', 'Акселерометр және гироскоп', 'Accelerometer and gyroscope'),
  look: { w: 21, h: 16, color: '#1f47a8', chips: [{ x: 10.5, y: 7, w: 4, h: 4, label: 'MPU-6050', kind: 'ic' }], extra: null },
  pins: ['VCC', 'GND', 'SCL', 'SDA', 'XDA', 'XCL', 'AD0', 'INT'].map((n, i) => P(n, 'top', i, { VCC: 'pwr_in', GND: 'gnd', SCL: 'i2c_scl', SDA: 'i2c_sda', XDA: 'nc', XCL: 'nc', AD0: 'cfg', INT: 'digital_out' }[n], { VCC: 'pwr', GND: 'pwr', SCL: 'in', SDA: 'io', XDA: 'passive', XCL: 'passive', AD0: 'in', INT: 'out' }[n], { role: n === 'VCC' ? 'vcc' : n === 'AD0' ? 'addr_sel' : undefined, vmax: n === 'VCC' ? 6 : 3.6, need: ['VCC', 'GND', 'SCL', 'SDA'].includes(n) ? 'required' : 'optional', tie: n === 'AD0' ? 'GND' : null })),
  vcc: { min: 3.0, max: 5.0, typ: 3.3 }, current: { idle: 3.9, peak: 4 }, iface: ['i2c'], i2c: { addrs: [0x68, 0x69], default: 0x68, selPin: 'AD0', selLow: 0x68, selHigh: 0x69, pullups: true },
  measures: T('Ускорение и вращение', 'Үдеу мен айналу', 'Acceleration and rotation'), why: T('Старт, выброс, парашют.', 'Старт, лақтыру, парашют.', 'Launch, ejection, chute.'), how: { ru: ['МЭМС-масса на пружинках.'], kk: ['Серіппедегі МЭМС-масса.'], en: ['A MEMS mass on springs.'] },
  sim: { kind: 'imu', unit: 'g', fields: ['ax', 'ay', 'az'] }, code: { includes: ['<Adafruit_MPU6050.h>'], global: 'Adafruit_MPU6050 mpu;', setup: 'mpu.begin(0x68);', loop: 'sensors_event_t a, g, t; mpu.getEvent(&a, &g, &t);', csv: ['a.acceleration.x', 'a.acceleration.y', 'a.acceleration.z'] },
});
const SD = {
  id: 'microsd_3v3', cat: 'storage', name: 'microSD 3.3V', variant: '6 pin, no level shifter', title: T('Модуль карты microSD', 'microSD картасының модулі', 'microSD card module'), verified: true,
  look: { w: 18, h: 28, color: '#1f47a8', chips: [{ x: 9, y: 11, w: 14, h: 15, label: 'microSD', kind: 'slot' }], extra: null }, pitch: 2.54,
  pins: ['3V3', 'CS', 'MOSI', 'CLK', 'MISO', 'GND'].map((n, i) => P(n, 'bottom', i, { '3V3': 'pwr_in', CS: 'spi_cs', MOSI: 'spi_mosi', CLK: 'spi_sck', MISO: 'spi_miso', GND: 'gnd' }[n], n === 'MISO' ? 'out' : n === '3V3' || n === 'GND' ? 'pwr' : 'in', { role: n === '3V3' ? '3v3' : undefined, need: 'required' })),
  vcc: { min: 2.7, max: 3.6, typ: 3.3 }, logic: 3.3, tolerant5v: false, current: { idle: 0.5, peak: 100 }, mass: 2, iface: ['spi'], spi: { mode: 0, maxMHz: 25 },
  measures: T('Записывает данные на карту', 'Деректерді картаға жазады', 'Logs data to the card'), why: T('Чёрный ящик.', 'Қара жәшік.', 'Black box.'), how: { ru: ['SPI.'], kk: ['SPI.'], en: ['SPI.'] }, simple: txt(''), deep: { ru: [''], kk: [''], en: [''] }, specs: [], gotchas: { ru: [], kk: [], en: [] }, quiz: [],
  sim: { kind: null }, code: { includes: ['<SD.h>', '<SPI.h>'], global: 'File logf;', setup: 'SD.begin({CS});', loop: 'logf = SD.open("/log.csv", FILE_APPEND); logf.println(line); logf.close();', csv: [] },
};
const CELL = {
  id: 'cell_18650', cat: 'power', name: '18650', variant: '1S Li-ion in a holder', title: T('Аккумулятор 18650', '18650 аккумуляторы', '18650 cell'), verified: true,
  look: { w: 21, h: 77, color: '#222', chips: [], extra: 'cell_18650' }, pitch: 2.54,
  pins: [P('+', 'top', 0, 'pwr_out', 'pwr', { label: '+', vout: 3.7, imax: 2000, role: 'bat', vmax: 4.2 }), P('-', 'top', 1, 'gnd', 'pwr', { label: '−' })],
  vcc: { min: 3.0, max: 4.2, typ: 3.7 }, logic: null, tolerant5v: false, current: { idle: 0, peak: 0 }, mass: 46, capacity: 2600, iface: ['power'],
  measures: T('Питание 3,0–4,2 В', '3,0–4,2 В қуат', 'Power 3.0–4.2 V'), why: T('Энергия на весь полёт.', 'Бүкіл ұшуға энергия.', 'Energy for the flight.'), how: { ru: ['Литий-ионная ячейка.'], kk: ['Литий-ионды ұяшық.'], en: ['A Li-ion cell.'] }, simple: txt(''), deep: { ru: [''], kk: [''], en: [''] }, specs: [], gotchas: { ru: [], kk: [], en: [] }, quiz: [], sim: { kind: null }, code: null,
};
const SW = {
  id: 'ss12d00', cat: 'power', name: 'SS-12D00', variant: 'SPDT slide switch, 3 pins', title: T('Выключатель', 'Ажыратқыш', 'Slide switch'), verified: true,
  look: { w: 8.6, h: 3.6, color: '#111', chips: [], extra: null }, pitch: 2.54,
  pins: [P('A', 'bottom', 0, 'passive', 'passive', { vmax: 50 }), P('COM', 'bottom', 1, 'passive', 'passive', { vmax: 50 }), P('B', 'bottom', 2, 'passive', 'passive', { vmax: 50 })],
  vcc: null, logic: null, current: { idle: 0, peak: 0 }, mass: 1, iface: ['power'],
  measures: T('Включает питание', 'Қуатты қосады', 'Switches power'), why: T('Выключить перед стартом.', '', ''), how: { ru: [''], kk: [''], en: [''] }, simple: txt(''), deep: { ru: [''], kk: [''], en: [''] }, specs: [], gotchas: { ru: [], kk: [], en: [] }, quiz: [], sim: { kind: null }, code: null,
};
const RA02 = {
  id: 'ra02', cat: 'radio', name: 'Ra-02', variant: 'Ai-Thinker Ra-02 (SX1278), IPEX', title: T('Радиомодуль LoRa 433 МГц', 'LoRa 433 МГц радиомодулі', 'LoRa 433 MHz radio'), verified: false,
  look: { w: 17, h: 16, color: '#bfc3c9', chips: [{ x: 8.5, y: 8, w: 13, h: 12, label: 'Ra-02', kind: 'shield' }], extra: 'ufl' }, pitch: 2.0,
  pins: [
    P('GND', 'left', 0, 'gnd', 'pwr'), P('3.3V', 'left', 1, 'pwr_in', 'pwr', { role: '3v3', need: 'required' }), P('RST', 'left', 2, 'digital_in', 'in', { need: 'recommended' }), P('DIO0', 'left', 3, 'digital_out', 'out', { need: 'recommended' }),
    P('DIO1', 'left', 4, 'digital_out', 'out'), P('DIO2', 'left', 5, 'digital_out', 'out'), P('DIO3', 'left', 6, 'digital_out', 'out'), P('GND2', 'left', 7, 'gnd', 'pwr', { label: 'GND' }),
    P('ANT', 'right', 0, 'ant', 'passive'), P('GND3', 'right', 1, 'gnd', 'pwr', { label: 'GND' }), P('DIO5', 'right', 2, 'digital_out', 'out'), P('DIO4', 'right', 3, 'digital_out', 'out'),
    P('NSS', 'right', 4, 'spi_cs', 'in', { need: 'required' }), P('MOSI', 'right', 5, 'spi_mosi', 'in', { need: 'required' }), P('MISO', 'right', 6, 'spi_miso', 'out', { need: 'required' }), P('SCK', 'right', 7, 'spi_sck', 'in', { need: 'required' }),
  ],
  vcc: { min: 1.8, max: 3.7, typ: 3.3 }, logic: 3.3, tolerant5v: false, current: { idle: 1.6, peak: 120 }, mass: 2, iface: ['spi'], spi: { mode: 0, maxMHz: 10 },
  options: [{ id: 'antenna', title: T('Антенна', 'Антенна', 'Antenna'), values: [{ id: 'attached', title: T('подключена', 'жалғанған', 'attached') }, { id: 'none', title: T('нет', 'жоқ', 'none') }], default: 'attached' }],
  measures: T('Радио на километры', 'Шақырымдарға радио', 'Radio over kilometres'), why: T('Телеметрия на землю.', 'Жерге телеметрия.', 'Telemetry to the ground.'), how: { ru: ['LoRa.'], kk: ['LoRa.'], en: ['LoRa.'] }, simple: txt(''), deep: { ru: [''], kk: [''], en: [''] }, specs: [], gotchas: { ru: [], kk: [], en: [] }, quiz: [],
  sim: { kind: null }, code: { includes: ['<LoRa.h>'], global: '', setup: 'LoRa.setPins({CS}, {PIN_RST}, {PIN_DIO0});\n  LoRa.begin(433E6);', loop: 'LoRa.beginPacket(); LoRa.print(line); LoRa.endPacket();', csv: [] },
};
const NEO = {
  id: 'neo6m', cat: 'gps', name: 'NEO-6M', variant: 'GY-NEO6MV2', title: T('GPS-приёмник', 'GPS қабылдағышы', 'GPS receiver'), verified: true,
  look: { w: 25, h: 35, color: '#17191e', chips: [{ x: 12.5, y: 14, w: 12, h: 12, label: 'NEO-6M', kind: 'shield' }], extra: 'patch_antenna_coax' }, pitch: 2.54,
  pins: [P('VCC', 'bottom', 0, 'pwr_in', 'pwr', { role: 'vcc', vmax: 5.5, need: 'required' }), P('RX', 'bottom', 1, 'uart_rx', 'in', { vmax: 3.6 }), P('TX', 'bottom', 2, 'uart_tx', 'out', { need: 'required' }), P('GND', 'bottom', 3, 'gnd', 'pwr', { need: 'required' })],
  vcc: { min: 3.3, max: 5.0, typ: 5 }, logic: 3.3, tolerant5v: false, current: { idle: 45, peak: 67 }, mass: 12, iface: ['uart'], uart: { baud: 9600 },
  measures: T('Координаты', 'Координаттар', 'Position'), why: T('Найти CanSat.', 'CanSat-ты табу.', 'Find the CanSat.'), how: { ru: ['Спутники GPS.'], kk: ['GPS серіктері.'], en: ['GPS satellites.'] }, simple: txt(''), deep: { ru: [''], kk: [''], en: [''] }, specs: [], gotchas: { ru: [], kk: [], en: [] }, quiz: [],
  sim: { kind: 'gps', unit: '', fields: ['lat', 'lon'] }, code: { includes: ['<TinyGPSPlus.h>'], global: 'TinyGPSPlus gps;', setup: 'Serial1.begin(9600, SERIAL_8N1, {RX}, {TX});', loop: 'while (Serial1.available()) gps.encode(Serial1.read());', csv: ['gps.location.lat()', 'gps.location.lng()'] },
};
const NANO = {
  id: 'arduino_nano', cat: 'mcu', name: 'Arduino Nano', variant: 'ATmega328P, mini-USB', title: T('Arduino Nano', 'Arduino Nano', 'Arduino Nano'), verified: true,
  look: { w: 18, h: 43, color: '#1b5fa8', chips: [{ x: 9, y: 22, w: 7, h: 7, label: 'ATmega328P', kind: 'ic' }], extra: 'usb_micro' }, pitch: 2.54,
  pins: [
    ...['D12', 'D11', 'D10', 'D9', 'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'GND', 'RST', 'RX0', 'TX1'].map((n, i) => ({ ...P(n, 'right', i, n === 'GND' ? 'gnd' : n === 'RST' ? 'digital_in' : 'gpio', 'io', { vmax: 5.5 }) })),
    ...['D13', '3V3', 'REF', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', '5V', 'RST2', 'GND2', 'VIN'].map((n, i) => ({ ...P(n, 'left', i, n === '3V3' ? 'pwr_out' : n === '5V' ? 'pwr_out' : n === 'VIN' ? 'pwr_in' : n.startsWith('GND') ? 'gnd' : n === 'REF' || n === 'RST2' ? 'nc' : 'gpio', 'io', { vmax: n === 'VIN' ? 12 : 5.5, label: n === 'RST2' ? 'RST' : n === 'GND2' ? 'GND' : n }) })),
  ].map((p) => {
    const caps = { D13: ['gpio', 'spi_sck'], D12: ['gpio', 'spi_miso'], D11: ['gpio', 'spi_mosi', 'pwm'], D10: ['gpio', 'spi_cs', 'pwm'], D9: ['gpio', 'pwm'], D6: ['gpio', 'pwm'], D5: ['gpio', 'pwm'], D3: ['gpio', 'pwm'], A4: ['gpio', 'adc', 'i2c_sda'], A5: ['gpio', 'adc', 'i2c_scl'], A6: ['adc', 'in_only'], A7: ['adc', 'in_only'], RX0: ['gpio', 'uart_rx', 'usb_serial'], TX1: ['gpio', 'uart_tx', 'usb_serial'] }[p.id] || (p.type === 'gpio' ? ['gpio', ...(p.id.startsWith('A') ? ['adc'] : [])] : undefined);
    const gp = { D13: 13, D12: 12, D11: 11, D10: 10, D9: 9, D8: 8, D7: 7, D6: 6, D5: 5, D4: 4, D3: 3, D2: 2, RX0: 0, TX1: 1, A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19, A6: 20, A7: 21 }[p.id];
    const ex = p.id === '3V3' ? { vout: 3.3, imax: 50 } : p.id === '5V' ? { vout: 5, imax: 500 } : {};
    return { ...p, caps, gpio: gp ?? null, ...ex };
  }),
  vcc: { min: 7, max: 12, typ: 9 }, logic: 5, tolerant5v: true, current: { idle: 19, peak: 40 }, mass: 7, iface: ['i2c', 'spi', 'uart'],
  mcu: { core: 'ATmega328P AVR', mhz: 16, logic: 5, wifi: false, ble: false, flash: '32 KB', adcBits: 10, usb: 'CH340 / FT232', pinMatrix: false, i2cDefault: { sda: 18, scl: 19 }, spiDefault: { sck: 13, miso: 12, mosi: 11, cs: 10 }, uart: [{ id: 'Serial', tx: 1, rx: 0 }], arduinoBoard: 'Arduino Nano' },
  measures: T('Классический 5-вольтовый контроллер', 'Классикалық 5 вольттық контроллер', 'Classic 5 V controller'), why: T('Простой и надёжный.', '', ''), how: { ru: ['AVR 16 МГц.'], kk: ['AVR 16 МГц.'], en: ['AVR 16 MHz.'] }, simple: txt(''), deep: { ru: [''], kk: [''], en: [''] }, specs: [], gotchas: { ru: [], kk: [], en: [] }, quiz: [], sim: { kind: null }, code: { includes: [], global: '', setup: '', loop: '', csv: [] },
};

export const MODULES = [C3, BMP, BH, MPU, SD, CELL, SW, RA02, NEO, NANO];

const realBoard = (id, sensor, sUid, addrPin) => ({
  id, title: id === 'wso_light' ? T('WSO CanSat · Свет', 'WSO CanSat · Жарық', 'WSO CanSat · Light') : T('WSO CanSat · Движение', 'WSO CanSat · Қозғалыс', 'WSO CanSat · Motion'),
  about: T('Точно как настоящая плата.', 'Нақты платадағыдай.', 'Exactly the real board.'),
  modules: [
    { uid: 'bat', id: 'cell_18650', x: -60, y: 0, rot: 0, options: {} }, { uid: 'sw', id: 'ss12d00', x: -30, y: -10, rot: 0, options: {} },
    { uid: 'mcu', id: 'esp32c3_supermini', x: 0, y: 0, rot: 0, options: {} }, { uid: 'baro', id: 'bmp280', x: 40, y: -20, rot: 0, options: {} },
    { uid: sUid, id: sensor, x: 40, y: 10, rot: 0, options: {} }, { uid: 'sd', id: 'microsd_3v3', x: 70, y: -10, rot: 0, options: {} },
  ],
  wires: [
    ['bat.+', 'sw.COM'], ['sw.A', 'mcu.5V'], ['bat.-', 'mcu.GND'],
    ['mcu.3V3', 'baro.VCC'], ['mcu.GND', 'baro.GND'], ['mcu.GPIO5', 'baro.SCL'], ['mcu.GPIO4', 'baro.SDA'], ['baro.CSB', 'mcu.3V3'], ['baro.SDO', 'mcu.GND'],
    [`mcu.3V3`, `${sUid}.VCC`], [`mcu.GND`, `${sUid}.GND`], ['mcu.GPIO5', `${sUid}.SCL`], ['mcu.GPIO4', `${sUid}.SDA`], [`${sUid}.${addrPin}`, 'mcu.GND'],
    ['mcu.3V3', 'sd.3V3'], ['mcu.GPIO7', 'sd.CS'], ['mcu.GPIO6', 'sd.MOSI'], ['mcu.GPIO10', 'sd.CLK'], ['mcu.GPIO20', 'sd.MISO'], ['mcu.GND', 'sd.GND'],
  ],
});
export const PRESETS = [realBoard('wso_light', 'bh1750', 'lux', 'ADDR'), realBoard('wso_motion', 'mpu6050', 'imu', 'AD0')];
export const CHALLENGES = [
  { id: 'primary_mission', title: T('Основная миссия CanSat', 'CanSat негізгі миссиясы', 'CanSat primary mission'), brief: T('Давление и температура раз в секунду на карту.', 'Қысым мен температураны секунд сайын картаға жаз.', 'Pressure and temperature every second to the card.'), need: [{ any: ['bmp280', 'bme280', 'ms5611'], why: T('Нужен барометр.', 'Барометр керек.', 'A barometer is needed.') }, { cat: 'storage' }, { cat: 'mcu' }, { power: true }], limits: null, hint: T('Начни с пресета.', 'Пресеттен баста.', 'Start from a preset.') },
];
