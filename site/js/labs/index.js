// Registry of labs (interactive panels shown next to the board). Each is (ctx) => handle; see labs/util.js.
import * as intro from './intro.js';
import * as power from './power.js';
import * as signals from './signals.js';
import * as sensors from './sensors.js';
import * as pcb from './pcb.js';
import * as asm from './assembly.js';
import * as fl from './flight.js';

export const LABS = {
  cansat: intro.cansat, profile: intro.profile, pick: intro.pick, tease: intro.tease, loop: intro.loop, code: intro.code,
  pinmap: intro.pinmap, bus: intro.bus, tank: intro.tank, summary: intro.summary,
  water: power.water, switch: power.switchLab, ldo: power.ldo, mm: power.mm, precheck: power.precheck, usb: power.usb,
  gpio: signals.gpio, pullup: signals.pullup, i2c: signals.i2c, spi: signals.spi,
  baro: sensors.baro, light: sensors.light, imu: sensors.imu, cap: sensors.cap, scope: sensors.scope,
  layers: pcb.layers, trace: pcb.trace,
  tray: asm.tray, solder: asm.solder,
  monitor: fl.monitor, fault: fl.fault, flight: fl.flight,
};
