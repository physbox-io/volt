import type { PartEmitter } from '../part';

export interface ServoPulseSample {
  /** Time in milliseconds. */
  t: number;
  /** PWM pin voltage in volts. */
  v: number;
}

/**
 * Decode standard RC servo PWM pulses (`t` in ms) into an angle in degrees
 * (`0` to `180`). Returns `null` if no valid pulse is detected.
 */
export function decodeServoAngle(
  pwmData: ServoPulseSample[],
  minPulseMs = 1.0,
  maxPulseMs = 2.0,
): number | null {
  if (!pwmData || pwmData.length < 3) return null;

  let vMin = Infinity;
  let vMax = -Infinity;
  for (let i = 0; i < pwmData.length; i++) {
    const v = pwmData[i].v;
    if (!Number.isFinite(v)) continue;
    if (v < vMin) vMin = v;
    if (v > vMax) vMax = v;
  }

  // Require at least 1V swing to count as a logic PWM signal.
  if (!Number.isFinite(vMin) || !Number.isFinite(vMax) || vMax - vMin < 1.0) {
    return null;
  }

  const thresh = (vMin + vMax) * 0.5;
  let riseTimeMs: number | null = null;
  let lastPulseWidthMs: number | null = null;

  for (let i = 1; i < pwmData.length; i++) {
    const p0 = pwmData[i - 1];
    const p1 = pwmData[i];
    if (p1.t <= p0.t) continue;

    // Rising edge
    if (p0.v < thresh && p1.v >= thresh) {
      const frac = (thresh - p0.v) / (p1.v - p0.v);
      riseTimeMs = p0.t + frac * (p1.t - p0.t);
    }
    // Falling edge
    else if (p0.v >= thresh && p1.v < thresh && riseTimeMs !== null) {
      const frac = (p0.v - thresh) / (p0.v - p1.v);
      const fallTimeMs = p0.t + frac * (p1.t - p0.t);
      const pw = fallTimeMs - riseTimeMs;
      if (pw >= 0.2 && pw <= 5.0) {
        lastPulseWidthMs = pw;
      }
      riseTimeMs = null;
    }
  }

  if (lastPulseWidthMs === null) return null;

  const span = Math.max(0.05, maxPulseMs - minPulseMs);
  const norm = Math.max(0, Math.min(1, (lastPulseWidthMs - minPulseMs) / span));
  return norm * 180;
}

const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_]/g, '_');

export const servo: PartEmitter = {
  emit: (node, { net }) => {
    const id = safeId(node.id);
    const vcc = net('vcc');
    const gnd = net('gnd');
    const pwm = net('pwm');

    // 100k input impedance on PWM pin to GND.
    let cards = `R_servo_pwm_${id} ${pwm} ${gnd} 100k\n`;
    // Realistic servo supply current: ~10 mA idle when powered, ~100 mA during active PWM pulse.
    cards += `B_servo_pwr_${id} ${vcc} ${gnd} I = 0.5 * (1 + tanh((V(${vcc}, ${gnd}) - 1.5) * 4)) * (0.010 + 0.090 * 0.5 * (1 + tanh((V(${pwm}, ${gnd}) - 1.5) * 8)))\n`;
    cards += `R_servo_shunt_${id} ${vcc} ${gnd} 100k\n`;
    return cards;
  },
};
