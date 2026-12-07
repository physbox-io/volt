import type { PartEmitter } from '../part';
import { numParam } from '../params';
import { pulseDelay } from '../values';

/**
 * Digital Clock / Manual Logic Toggle (`clock`).
 * Terminals:
 *   Right:  `out`
 *   Bottom: `gnd`
 */
export const clockSource: PartEmitter = {
  emit: (node, { net, acDrive, time }) => {
    const d = (node.data ?? {}) as Record<string, unknown>;
    const vHigh = numParam(d, 'vHigh', 5);
    const manualMode = Boolean(d.manualMode);
    const logicHigh = Boolean(d.logicHigh);
    const out = net('out');
    const gnd = net('gnd');

    if (manualMode) {
      return `V_${node.id} ${out} ${gnd} DC ${logicHigh ? vHigh : 0}${acDrive}\n`;
    }

    const rawFreq = numParam(d, 'frequency', 1000);
    const freq = rawFreq > 0 ? rawFreq : 0;
    const dutyPct = Math.max(0, Math.min(100, numParam(d, 'dutyCycle', 50)));

    if (freq <= 0 || dutyPct <= 0) {
      return `V_${node.id} ${out} ${gnd} DC 0${acDrive}\n`;
    }
    if (dutyPct >= 100) {
      return `V_${node.id} ${out} ${gnd} DC ${vHigh}${acDrive}\n`;
    }

    const period = 1 / freq;
    const trf = Math.min(10e-9, 0.01 * period);
    const pw = Math.max(0, Math.min((dutyPct / 100) * period, period - 2 * trf));
    const delay = pulseDelay(period, time);
    return `V_${node.id} ${out} ${gnd} PULSE(0 ${vHigh} ${delay} ${trf} ${trf} ${pw} ${period})${acDrive}\n`;
  },
  timeVarying: node => {
    const d = (node.data ?? {}) as Record<string, unknown>;
    return !d.manualMode && numParam(d, 'frequency', 1000) > 0;
  },
};
