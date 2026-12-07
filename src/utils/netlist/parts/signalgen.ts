import type { PartEmitter } from '../part';
import { numParam } from '../params';
import { pulseDelay, sinePhase } from '../values';

export const signalgen: PartEmitter = {
  emit: (node, { net, acDrive, time }) => {
    const rawFreq = numParam(node.data, 'frequency', 0);
    const freq = rawFreq > 0 ? rawFreq : 0;
    const amp = numParam(node.data, 'amplitude', 5);
    const offset = numParam(node.data, 'offset', 0);
    const dutyPct = Math.max(0, Math.min(100, numParam(node.data, 'dutyCycle', 50)));
    const duty = dutyPct / 100;
    /*
     * 0Hz is DC, and now behaves like it.
     *
     * The frequency used to be read as `frequency || 1`, so a generator set
     * to 0 was quietly run at 1Hz — the canvas said 0Hz and the trace showed
     * a 1Hz wave. Zero cannot go into PULSE or SINE (both divide by it), so
     * it becomes what it actually means: a DC source at the set amplitude.
     *
     * For square/pulse waves the pulse swings from offset to offset+amp with a
     * configurable duty cycle, and the rise and fall are kept small relative to
     * the period.
     */
    const rawTrf = numParam(node.data, 'riseTime', NaN);
    const trf = Number.isFinite(rawTrf) && rawTrf > 0
      ? rawTrf
      : (freq > 0 ? Math.min(1e-6, 0.01 / freq) : 1e-6);
    const period = freq > 0 ? 1 / freq : 0;
    const pw = freq > 0 ? Math.min(duty * period, Math.max(0, period - 2 * trf)) : 0;
    const waveform = (node.data.waveform as string) || 'sine';
    const isPulse = waveform === 'square' || waveform === 'pulse';
    const tinyPw = freq > 0 ? Math.min(1e-9, period * 1e-4) : 1e-9;

    let type: string;
    if (freq === 0) {
      type = `DC ${offset + amp}`;
    } else if (waveform === 'triangle') {
      const halfT = Math.max(1e-12, (period - tinyPw) / 2);
      type = `PULSE(${offset - amp} ${offset + amp} ${pulseDelay(period, time)} ${halfT} ${halfT} ${tinyPw} ${period})`;
    } else if (waveform === 'sawtooth') {
      const tr = Math.max(1e-12, 0.99 * period - tinyPw);
      const tf = Math.max(1e-12, 0.01 * period);
      type = `PULSE(${offset - amp} ${offset + amp} ${pulseDelay(period, time)} ${tr} ${tf} ${tinyPw} ${period})`;
    } else if (isPulse) {
      type = dutyPct <= 0
        ? `DC ${offset}`
        : dutyPct >= 100
          ? `DC ${offset + amp}`
          : `PULSE(${offset} ${offset + amp} ${pulseDelay(period, time)} ${trf} ${trf} ${pw} ${period})`;
    } else {
      type = `SINE(${offset} ${amp} ${freq}${sinePhase(freq, time)})`;
    }
    return `V_${node.id} ${net('out')} ${net('gnd')} ${type}${acDrive}\n`;
  },
  timeVarying: node => numParam(node.data, 'frequency', 0) > 0,
};
