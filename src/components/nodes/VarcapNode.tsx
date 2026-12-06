import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import type { NodePropertiesProps } from './registry';
import { SchematicLabel } from './schematic';
import { useDesignator } from './designatorContext';
import { resolveVarcapFarads } from '../../utils/netlist/parts/varcap';

type VarcapData = Record<string, unknown>;

function fmtCap(c: number): string {
  if (c >= 1e-6) return `${(c * 1e6).toPrecision(3)}µF`;
  if (c >= 1e-9) return `${(c * 1e9).toPrecision(3)}nF`;
  return `${(c * 1e12).toPrecision(3)}pF`;
}

export function VarcapProperties({ node, updateData }: NodePropertiesProps) {
  const d = (node.data ?? {}) as VarcapData;
  const rawPos = Number(d.position ?? 0.5);
  const posPct = rawPos > 1 ? Math.round(rawPos) : Math.round(rawPos * 100);
  const currentC = resolveVarcapFarads(d);

  return (
    <div className="space-y-2.5 text-xs">
      <div>
        <div className="flex justify-between mb-0.5">
          <label className="font-medium text-gray-700">Tuning Position</label>
          <span className="font-mono text-gray-600">{posPct}% ({fmtCap(currentC)})</span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={posPct}
          onChange={e => updateData('position', Number(e.target.value) / 100)}
          className="w-full accent-blue-600"
        />
      </div>
      <div>
        <label className="block font-medium text-gray-700 mb-1">Min Capacitance</label>
        <input
          type="text"
          value={String(d.minCapacitance ?? '10p')}
          onChange={e => updateData('minCapacitance', e.target.value)}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        />
      </div>
      <div>
        <label className="block font-medium text-gray-700 mb-1">Max Capacitance</label>
        <input
          type="text"
          value={String(d.maxCapacitance ?? '365p')}
          onChange={e => updateData('maxCapacitance', e.target.value)}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        />
      </div>
    </div>
  );
}

export function VarcapNode({ id, data, selected }: NodeProps<Node<VarcapData>>) {
  const designator = useDesignator(id, 'varcap', typeof data.name === 'string' ? data.name : undefined);
  const currentC = resolveVarcapFarads(data);

  return (
    <div className="schematic-node flex items-center justify-center relative select-none w-[36px] h-[32px]">
      <Handle type="target" position={Position.Left} id="in" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />
      <Handle type="source" position={Position.Left} id="in" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />

      <svg
        width={36}
        height={32}
        viewBox="0 0 36 32"
        fill="none"
        stroke={selected ? '#3b82f6' : 'currentColor'}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`text-slate-700 dark:text-slate-200 ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        <path d="M 0 16 H 14" />
        <path d="M 14 6 V 26" strokeWidth="2" />
        <path d="M 22 6 V 26" strokeWidth="2" />
        <path d="M 22 16 H 36" />
        {/* Diagonal tuning arrow */}
        <path d="M 8 26 L 28 6" strokeWidth="1.2" />
        <path d="M 23 6 H 28 V 11" strokeWidth="1.2" />
      </svg>

      <SchematicLabel placement="below" name={designator} value={fmtCap(currentC)} />

      <Handle type="source" position={Position.Right} id="out" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />
      <Handle type="target" position={Position.Right} id="out" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />
    </div>
  );
}
