import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import type { NodePropertiesProps } from './registry';
import { SchematicLabel } from './schematic';
import { NumberInput } from '@physbox-io/ui';
import { useDesignator } from './designatorContext';

type TlineData = Record<string, unknown>;

export function TlineProperties({ node, updateData }: NodePropertiesProps) {
  const d = (node.data ?? {}) as TlineData;
  return (
    <div className="space-y-2.5 text-xs">
      <div>
        <label className="block font-medium text-gray-700 mb-1">Characteristic Impedance Z0 (Ω)</label>
        <NumberInput
          step={5}
          value={Number(d.z0 ?? 50)}
          onChange={v => updateData('z0', v)}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        />
      </div>
      <div>
        <label className="block font-medium text-gray-700 mb-1">Electrical Length (°)</label>
        <NumberInput
          step={15}
          value={Number(d.electricalLengthDeg ?? 90)}
          onChange={v => updateData('electricalLengthDeg', v)}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        />
      </div>
      <div>
        <label className="block font-medium text-gray-700 mb-1">Reference Frequency (Hz)</label>
        <NumberInput
          step={1e6}
          value={Number(d.refFreqHz ?? 100e6)}
          onChange={v => updateData('refFreqHz', v)}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        />
      </div>
    </div>
  );
}

export function TlineNode({ id, data, selected }: NodeProps<Node<TlineData>>) {
  const designator = useDesignator(id, 'tline', typeof data.name === 'string' ? data.name : undefined);
  const z0 = Number(data.z0 ?? 50);
  const deg = Number(data.electricalLengthDeg ?? 90);

  return (
    <div className="schematic-node flex items-center justify-center relative select-none w-[48px] h-[48px]">
      <Handle type="target" position={Position.Left} id="in" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '28%' }} />
      <Handle type="source" position={Position.Left} id="in" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '28%' }} />

      <Handle type="target" position={Position.Left} id="gnd_in" className="w-2 h-2 bg-slate-500 !border-0" style={{ top: '72%' }} />
      <Handle type="source" position={Position.Left} id="gnd_in" className="w-2 h-2 bg-slate-500 !border-0" style={{ top: '72%' }} />

      <Handle type="source" position={Position.Right} id="out" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '28%' }} />
      <Handle type="target" position={Position.Right} id="out" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '28%' }} />

      <Handle type="source" position={Position.Right} id="gnd_out" className="w-2 h-2 bg-slate-500 !border-0" style={{ top: '72%' }} />
      <Handle type="target" position={Position.Right} id="gnd_out" className="w-2 h-2 bg-slate-500 !border-0" style={{ top: '72%' }} />

      <svg
        width={48}
        height={48}
        viewBox="0 0 48 48"
        fill="none"
        stroke={selected ? '#3b82f6' : 'currentColor'}
        strokeWidth="1.5"
        className={`text-slate-700 dark:text-slate-200 ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        {/* Coax cylinder symbol */}
        <path d="M 0 14 H 10 M 38 14 H 48" />
        <path d="M 0 34 H 10 M 38 34 H 48" />
        <rect x="10" y="10" width="28" height="28" rx="4" />
        <path d="M 10 24 H 38" strokeDasharray="3 2" opacity="0.6" />
      </svg>

      <SchematicLabel placement="below" name={designator} value={`${z0}Ω ${deg}°`} />
    </div>
  );
}
