import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import type { AnalogSwitchNodeData } from '../../types/nodes';
import { SchematicLabel } from './schematic';
import { useDesignator } from './designatorContext';

export function AnalogSwitchProperties({ node, updateData }: NodePropertiesProps) {
  const d = (node.data ?? {}) as AnalogSwitchNodeData;

  return (
    <div className="space-y-2.5 text-xs">
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">On Resistance Ron (Ω)</label>
        <NumberInput
          step={5}
          value={Number(d.rOn ?? 50)}
          onChange={v => updateData('rOn', Math.max(0.01, v))}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">Off Resistance Roff (Ω)</label>
        <NumberInput
          step={1e8}
          value={Number(d.rOff ?? 1e9)}
          onChange={v => updateData('rOff', Math.max(1e3, v))}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">Control Threshold (V)</label>
        <NumberInput
          step={0.1}
          value={Number(d.vThreshold ?? 2.5)}
          onChange={v => updateData('vThreshold', v)}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
    </div>
  );
}

export function AnalogSwitchNode({ id, data, selected }: NodeProps<Node<AnalogSwitchNodeData>>) {
  const designator = useDesignator(id, 'analog_switch', data?.name);
  const rOn = Number(data?.rOn ?? 50);

  return (
    <div className="schematic-node flex items-center justify-center relative select-none w-[64px] h-[56px]">
      {/* Left: in */}
      <Handle type="target" position={Position.Left} id="in" className="w-2.5 h-2.5 bg-emerald-500 !border-0" style={{ top: '42%' }} />
      <Handle type="source" position={Position.Left} id="in" className="w-2.5 h-2.5 bg-emerald-500 !border-0" style={{ top: '42%' }} />

      {/* Right: out */}
      <Handle type="source" position={Position.Right} id="out" className="w-2.5 h-2.5 bg-blue-500 !border-0" style={{ top: '42%' }} />
      <Handle type="target" position={Position.Right} id="out" className="w-2.5 h-2.5 bg-blue-500 !border-0" style={{ top: '42%' }} />

      {/* Bottom left: ctrl */}
      <Handle type="target" position={Position.Bottom} id="ctrl" className="w-2.5 h-2.5 bg-amber-500 !border-0" style={{ left: '34%' }} />
      <Handle type="source" position={Position.Bottom} id="ctrl" className="w-2.5 h-2.5 bg-amber-500 !border-0" style={{ left: '34%' }} />

      {/* Bottom right: gnd */}
      <Handle type="target" position={Position.Bottom} id="gnd" className="w-2.5 h-2.5 bg-slate-500 !border-0" style={{ left: '66%' }} />
      <Handle type="source" position={Position.Bottom} id="gnd" className="w-2.5 h-2.5 bg-slate-500 !border-0" style={{ left: '66%' }} />

      <svg
        width={64}
        height={52}
        viewBox="0 0 64 52"
        fill="none"
        stroke={selected ? '#3b82f6' : 'currentColor'}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`text-slate-700 dark:text-slate-200 ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        {/* Leads */}
        <path d="M 0 22 H 12 M 52 22 H 64 M 22 38 V 52 M 42 38 V 52" />
        {/* Body */}
        <rect x="12" y="8" width="40" height="30" rx="3" className="fill-white dark:fill-slate-900" />
        {/* Bilateral switch blade */}
        <circle cx="20" cy="22" r="2" className="fill-current" />
        <circle cx="44" cy="22" r="2" className="fill-current" />
        <path d="M 22 21 L 42 15" strokeWidth="1.6" />
        {/* Control dashed line */}
        <path d="M 32 38 V 21" strokeDasharray="2 2" strokeWidth="1.1" />
        <text x="22" y="35" textAnchor="middle" fontSize="6" stroke="none" className="fill-slate-500 dark:fill-slate-400 font-mono">EN</text>
        <text x="42" y="35" textAnchor="middle" fontSize="6" stroke="none" className="fill-slate-500 dark:fill-slate-400 font-mono">GND</text>
      </svg>

      <SchematicLabel placement="belowRight" name={designator} value={`${rOn}Ω`} />
    </div>
  );
}
