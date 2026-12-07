import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import type { ThermistorNodeData } from '../../types/nodes';
import { LeadHandles, RotatedSymbol, SchematicLabel } from './schematic';
import { leadBoxStyle, resolveOrientation } from './orientation';
import { useDesignator } from './designatorContext';
import { SliderNumberInput } from '../ui/SliderNumberInput';
import { formatEngValue } from '../../utils/engValue';
import {
  computeThermistorResistance,
  THERMISTOR_DEFAULTS,
} from '../../utils/netlist/parts/thermistor';

export function ThermistorProperties({ node, updateData }: NodePropertiesProps) {
  const type: 'ntc' | 'ptc' = node.data.thermistorType === 'ptc' ? 'ptc' : 'ntc';
  const r25 = Number.isFinite(node.data.r25 as number) ? (node.data.r25 as number) : THERMISTOR_DEFAULTS.r25;
  const beta = Number.isFinite(node.data.beta as number) ? (node.data.beta as number) : THERMISTOR_DEFAULTS.beta;
  const temperatureC = Number.isFinite(node.data.temperatureC as number)
    ? (node.data.temperatureC as number)
    : THERMISTOR_DEFAULTS.temperatureC;

  const liveR = computeThermistorResistance(r25, beta, temperatureC, type);

  return (
    <>
      <div className="mb-3">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
          Thermistor Type
        </label>
        <select
          value={type}
          onChange={e => updateData('thermistorType', e.target.value)}
          className="w-full text-xs border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
        >
          <option value="ntc">NTC (Negative Temp. Coeff.)</option>
          <option value="ptc">PTC (Positive Temp. Coeff.)</option>
        </select>
      </div>

      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-400 mb-1">
          Nominal Resistance at 25°C (Ω)
        </label>
        <NumberInput
          min={1}
          step={100}
          value={r25}
          onChange={v => updateData('r25', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
        />
      </div>

      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-400 mb-1">
          Beta Parameter β (K)
        </label>
        <NumberInput
          min={500}
          max={10000}
          step={50}
          value={beta}
          onChange={v => updateData('beta', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
        />
      </div>

      <div className="mb-3">
        <SliderNumberInput
          label="Temperature"
          labelClassName="text-xs font-medium text-gray-700 dark:text-slate-300"
          value={temperatureC}
          min={-40}
          max={150}
          step={1}
          unit="°C"
          onChange={v => updateData('temperatureC', v)}
        />
        <div className="text-[10px] text-gray-500 dark:text-gray-400 font-mono mt-1 flex justify-between">
          <span>{type.toUpperCase()} @ {temperatureC}°C</span>
          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
            R = {formatEngValue(liveR)}Ω
          </span>
        </div>
      </div>
    </>
  );
}

export function ThermistorNode({ id, data, selected }: NodeProps<Node<ThermistorNodeData>>) {
  const designator = useDesignator(id, 'thermistor', data?.name);
  const orientation = resolveOrientation(data.orientation);
  const type = data.thermistorType === 'ptc' ? 'ptc' : 'ntc';
  const tempC = Number.isFinite(data.temperatureC as number)
    ? (data.temperatureC as number)
    : THERMISTOR_DEFAULTS.temperatureC;

  return (
    <div
      className="schematic-node flex items-center justify-center relative select-none"
      style={leadBoxStyle(orientation, 48, 36)}
    >
      <LeadHandles first="in" second="out" orientation={orientation} />

      <RotatedSymbol orientation={orientation} width={48} height={36}>
        <svg
          width="48"
          height="36"
          viewBox="0 0 48 36"
          fill="none"
          stroke={selected ? '#3b82f6' : 'currentColor'}
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ overflow: 'visible' }}
          className={`text-slate-700 dark:text-slate-200 transition-colors ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
        >
          {/* Leads */}
          <path d="M 0 18 H 11" />
          <path d="M 37 18 H 48" />

          {/* Resistor zig-zag */}
          <path d="M 11 18 L 13.5 12 L 18 24 L 22.5 12 L 27 24 L 31.5 12 L 34.5 24 L 37 18" />

          {/* Standard IEC/IEEE thermistor hockey-stick diagonal bar */}
          <path d="M 12 28 H 17 L 35 8" strokeWidth="1.2" />

          {/* -t° / +t° indicator */}
          <text
            x="33"
            y="14"
            fontSize="6"
            fontFamily="monospace"
            stroke="none"
            fill="currentColor"
          >
            {type === 'ptc' ? '+t°' : '-t°'}
          </text>
        </svg>
      </RotatedSymbol>

      <SchematicLabel
        placement={orientation.labelPlacement}
        name={designator}
        value={`${type.toUpperCase()} ${tempC}°C`}
      />
    </div>
  );
}
