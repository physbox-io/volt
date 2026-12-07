import type { PartEmitter } from '../part';
import { numParam } from '../params';

export const THERMISTOR_DEFAULTS = {
  r25: 10000,
  beta: 3950,
  temperatureC: 25,
};

/**
 * Compute thermistor resistance via the Beta parameter equation:
 *   NTC: R(T) = r25 * exp(beta * (1/(T+273.15) - 1/298.15))
 *   PTC: R(T) = r25 * exp(-beta * (1/(T+273.15) - 1/298.15))
 */
export function computeThermistorResistance(
  r25: number,
  beta: number,
  temperatureC: number,
  type: 'ntc' | 'ptc' = 'ntc',
): number {
  const safeR25 = Math.max(0.1, Number.isFinite(r25) ? r25 : THERMISTOR_DEFAULTS.r25);
  const safeBeta = Math.max(100, Number.isFinite(beta) ? beta : THERMISTOR_DEFAULTS.beta);
  const safeTempC = Math.max(-200, Math.min(500, Number.isFinite(temperatureC) ? temperatureC : THERMISTOR_DEFAULTS.temperatureC));

  const tk = safeTempC + 273.15;
  const t0 = 298.15; // 25 °C in Kelvin
  const sign = type === 'ptc' ? -1 : 1;
  const exponent = Math.max(-25, Math.min(25, sign * safeBeta * (1 / tk - 1 / t0)));
  const r = safeR25 * Math.exp(exponent);
  return Math.max(0.1, Math.min(1e9, r));
}

export const thermistor: PartEmitter = {
  emit: (node, { net }) => {
    const n1 = net('in');
    const n2 = net('out');
    const data = node.data as Record<string, unknown>;
    const type: 'ntc' | 'ptc' = data.thermistorType === 'ptc' ? 'ptc' : 'ntc';
    const r25 = numParam(data, 'r25', THERMISTOR_DEFAULTS.r25);
    const beta = numParam(data, 'beta', THERMISTOR_DEFAULTS.beta);
    const tempC = numParam(data, 'temperatureC', THERMISTOR_DEFAULTS.temperatureC);

    const resistance = computeThermistorResistance(r25, beta, tempC, type);
    return `R_therm_${node.id} ${n1} ${n2} ${resistance.toPrecision(6)}\n`;
  },
};
