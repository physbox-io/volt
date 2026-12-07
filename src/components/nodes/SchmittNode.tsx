import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import type { SchmittNodeData } from '../../types/nodes';
import { SchematicLabel } from './schematic';
import { useDesignator } from './designatorContext';
import { LogicGateProperties } from './LogicGateProperties';

export function SchmittProperties(props: NodePropertiesProps) {
  const { node, updateData } = props;
  const vThresholdHigh = Number.isFinite(node.data.vThresholdHigh as number) ? (node.data.vThresholdHigh as number) : 3.0;
  const vThresholdLow = Number.isFinite(node.data.vThresholdLow as number) ? (node.data.vThresholdLow as number) : 1.5;
  const vdd = Number.isFinite(node.data.vdd as number) ? (node.data.vdd as number) : 5;

  return (
    <>
      <div className="mb-3 p-2.5 bg-indigo-50 dark:bg-slate-800/40 border border-indigo-100 dark:border-slate-800 rounded-lg text-xs text-indigo-900 dark:text-indigo-200 shadow-sm leading-relaxed">
        <strong className="block mb-1 text-[11px] font-bold text-indigo-950 dark:text-indigo-150 uppercase tracking-wider">Schmitt Trigger Inverter</strong>
        74HC14-style inverting gate with hysteresis. Switches low above Vth+ and high below Vth-.
      </div>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Upper Threshold Vth+ (V)</label>
        <NumberInput
          step="any"
          value={vThresholdHigh}
          onChange={v => updateData('vThresholdHigh', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Lower Threshold Vth- (V)</label>
        <NumberInput
          step="any"
          value={vThresholdLow}
          onChange={v => updateData('vThresholdLow', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Logic High / VDD (V)</label>
        <NumberInput
          step="any"
          min={0.5}
          max={18}
          value={vdd}
          onChange={v => updateData('vdd', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <LogicGateProperties {...props} />
    </>
  );
}

export function SchmittNode({ id, data, selected }: NodeProps<Node<SchmittNodeData>>) {
  const designator = useDesignator(id, 'schmitt_inv', data?.name);

  return (
    <div className="schematic-node bg-transparent w-[80px] h-[80px] relative flex items-center justify-center select-none">
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 100 100"
        style={{ overflow: 'visible' }}
        className={`absolute top-0 left-0 transition-all ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        {/* Connection Leads */}
        <g
          className="stroke-slate-700 dark:stroke-slate-200 transition-colors"
          style={{ stroke: selected ? '#3b82f6' : undefined }}
          strokeWidth="1.75"
          strokeLinecap="round"
        >
          <path d="M -4 50 H 25" />
          <path d="M 80 50 H 104" />
        </g>

        {/* Inverter Triangle */}
        <polygon
          points="25,25 25,75 70,50"
          className="fill-white dark:fill-slate-900 stroke-slate-700 dark:stroke-slate-200 transition-colors"
          style={{ stroke: selected ? '#3b82f6' : undefined }}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />

        {/* Inversion Bubble */}
        <circle
          cx="75"
          cy="50"
          r="5"
          className="fill-white dark:fill-slate-900 stroke-slate-700 dark:stroke-slate-200 transition-colors"
          style={{ stroke: selected ? '#3b82f6' : undefined }}
          strokeWidth="1.75"
        />

        {/* IEEE Schmitt Hysteresis Glyph inside triangle */}
        <g
          className="stroke-slate-700 dark:stroke-slate-200 fill-none transition-colors"
          style={{ stroke: selected ? '#3b82f6' : undefined }}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M 31 58 H 42 L 46 42 H 51" />
          <path d="M 35 58 L 39 42 H 49" />
        </g>
      </svg>

      {/* Input */}
      <Handle type="target" position={Position.Left} id="in1" className="w-2.5 h-2.5 bg-emerald-500 !border-0 !top-[50%]" />
      <Handle type="source" position={Position.Left} id="in1" className="w-2.5 h-2.5 bg-emerald-500 !border-0 !top-[50%]" />

      {/* Output */}
      <Handle type="source" position={Position.Right} id="out" className="w-2.5 h-2.5 bg-emerald-500 !border-0 !top-[50%]" />
      <Handle type="target" position={Position.Right} id="out" className="w-2.5 h-2.5 bg-emerald-500 !border-0 !top-[50%]" />
      <SchematicLabel placement="above" name={designator} />
    </div>
  );
}
