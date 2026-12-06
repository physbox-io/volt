import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import type { NodePropertiesProps } from './registry';
import { SchematicLabel } from './schematic';
import { NumberInput } from '@physbox-io/ui';
import { useDesignator } from './designatorContext';

type RfMixerData = Record<string, unknown>;

export function RfMixerProperties({ node, updateData }: NodePropertiesProps) {
  const d = (node.data ?? {}) as RfMixerData;
  return (
    <div className="space-y-2.5 text-xs">
      <div>
        <label className="block font-medium text-gray-700 mb-1">Conversion Loss (dB)</label>
        <NumberInput
          step={1}
          value={Number(d.conversionLossDb ?? 6)}
          onChange={v => updateData('conversionLossDb', v)}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        />
      </div>
      <div>
        <label className="block font-medium text-gray-700 mb-1">Port Impedance (Ω)</label>
        <NumberInput
          step={5}
          value={Number(d.portImpedanceOhm ?? 50)}
          onChange={v => updateData('portImpedanceOhm', v)}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        />
      </div>
    </div>
  );
}

export function RfMixerNode({ id, data, selected }: NodeProps<Node<RfMixerData>>) {
  const designator = useDesignator(id, 'rf_mixer', typeof data.name === 'string' ? data.name : undefined);

  return (
    <div className="schematic-node flex items-center justify-center relative select-none w-[48px] h-[48px]">
      <Handle type="target" position={Position.Left} id="rf_in" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />
      <Handle type="source" position={Position.Left} id="rf_in" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />

      <Handle type="target" position={Position.Top} id="lo_in" className="w-2 h-2 bg-amber-500 !border-0" style={{ left: '50%' }} />
      <Handle type="source" position={Position.Top} id="lo_in" className="w-2 h-2 bg-amber-500 !border-0" style={{ left: '50%' }} />

      <Handle type="source" position={Position.Right} id="if_out" className="w-2 h-2 bg-blue-500 !border-0" style={{ top: '50%' }} />
      <Handle type="target" position={Position.Right} id="if_out" className="w-2 h-2 bg-blue-500 !border-0" style={{ top: '50%' }} />

      <Handle type="target" position={Position.Bottom} id="gnd" className="w-2 h-2 bg-slate-500 !border-0" style={{ left: '50%' }} />
      <Handle type="source" position={Position.Bottom} id="gnd" className="w-2 h-2 bg-slate-500 !border-0" style={{ left: '50%' }} />

      <svg
        width={48}
        height={48}
        viewBox="0 0 48 48"
        fill="none"
        stroke={selected ? '#3b82f6' : 'currentColor'}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`text-slate-700 dark:text-slate-200 ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        <circle cx="24" cy="24" r="14" />
        {/* Standard RF mixer X inside circle */}
        <path d="M 14 14 L 34 34 M 34 14 L 14 34" />
        {/* Leads */}
        <path d="M 0 24 H 10 M 38 24 H 48 M 24 0 V 10 M 24 38 V 48" />
      </svg>

      <SchematicLabel placement="belowRight" name={designator} value="MIXER" />
    </div>
  );
}
