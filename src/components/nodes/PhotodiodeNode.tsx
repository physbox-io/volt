import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import type { PhotodiodeNodeData } from '../../types/nodes';
import { LeadHandles, RotatedSymbol, SchematicLabel } from './schematic';
import { leadBoxStyle, resolveOrientation } from './orientation';
import { useDesignator } from './designatorContext';
import { SliderNumberInput } from '../ui/SliderNumberInput';
import { PHOTODIODE_DEFAULTS } from '../../utils/netlist/parts/photodiode';

export function PhotodiodeProperties({ node, updateData }: NodePropertiesProps) {
  const lightLevel = Number.isFinite(node.data.lightLevel as number)
    ? (node.data.lightLevel as number)
    : PHOTODIODE_DEFAULTS.lightLevel;
  const sensitivityUa = Number.isFinite(node.data.lightSensitivity as number)
    ? (node.data.lightSensitivity as number)
    : PHOTODIODE_DEFAULTS.lightSensitivity;
  const darkCurrentNa = Number.isFinite(node.data.darkCurrentNa as number)
    ? (node.data.darkCurrentNa as number)
    : PHOTODIODE_DEFAULTS.darkCurrentNa;

  const photoUa = lightLevel * sensitivityUa + darkCurrentNa * 1e-3;

  return (
    <>
      <div className="mb-3">
        <SliderNumberInput
          label="Light Exposure"
          labelClassName="text-xs font-medium text-gray-700 dark:text-slate-300"
          value={Math.round(lightLevel * 100)}
          min={0}
          max={100}
          step={1}
          integer
          unit="%"
          onChange={v => updateData('lightLevel', v / 100)}
        />
        <div className="text-[10px] text-gray-500 dark:text-gray-400 font-mono mt-1 flex justify-between">
          <span>Photocurrent</span>
          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
            {photoUa.toFixed(2)} μA
          </span>
        </div>
      </div>

      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-400 mb-1">
          Sensitivity at 100% Light (μA)
        </label>
        <NumberInput
          min={0}
          step={10}
          value={sensitivityUa}
          onChange={v => updateData('lightSensitivity', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
        />
      </div>

      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-400 mb-1">
          Dark Current (nA)
        </label>
        <NumberInput
          min={0}
          step={1}
          value={darkCurrentNa}
          onChange={v => updateData('darkCurrentNa', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
        />
      </div>
    </>
  );
}

export function PhotodiodeNode({ id, data, selected }: NodeProps<Node<PhotodiodeNodeData>>) {
  const designator = useDesignator(id, 'photodiode', data?.name);
  const orientation = resolveOrientation(data.orientation);
  const lightLevel = Number.isFinite(data.lightLevel as number)
    ? (data.lightLevel as number)
    : PHOTODIODE_DEFAULTS.lightLevel;

  return (
    <div
      className="schematic-node flex items-center justify-center relative select-none"
      style={leadBoxStyle(orientation, 44, 44)}
    >
      <LeadHandles first="anode" second="cathode" orientation={orientation} />

      <RotatedSymbol orientation={orientation} width={44} height={44}>
        <svg
          width="44"
          height="44"
          viewBox="0 0 44 44"
          fill="none"
          stroke={selected ? '#3b82f6' : 'currentColor'}
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ overflow: 'visible' }}
          className={`text-slate-700 dark:text-slate-200 transition-colors ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
        >
          {/* Enclosing circle */}
          <circle cx="22" cy="24" r="12" strokeWidth="1.1" />

          {/* Anode & Cathode leads */}
          <path d="M 0 24 H 15" />
          <path d="M 29 24 H 44" />

          {/* Diode triangle pointing right (anode -> cathode) */}
          <path d="M 15 17 V 31 L 27 24 Z" fill="currentColor" />

          {/* Cathode bar */}
          <path d="M 27 17 V 31" strokeWidth="2.4" />

          {/* Inward-pointing light arrows */}
          <path d="M 11 6 L 17 12" strokeWidth="1" />
          <path d="M 14 12 H 17 V 9" strokeWidth="1" />

          <path d="M 17 3 L 23 9" strokeWidth="1" />
          <path d="M 20 9 H 23 V 6" strokeWidth="1" />
        </svg>
      </RotatedSymbol>

      <SchematicLabel
        placement={orientation.labelPlacement}
        name={designator}
        value={`${Math.round(lightLevel * 100)}%`}
      />
    </div>
  );
}
