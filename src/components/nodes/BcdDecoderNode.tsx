import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import type { BcdDecoderNodeData } from '../../types/nodes';
import { SchematicLabel } from './schematic';
import { useDesignator } from './designatorContext';

export function BcdDecoderProperties({ node, updateData }: NodePropertiesProps) {
  const vdd = Number.isFinite(node.data.vdd as number) ? (node.data.vdd as number) : 5;

  return (
    <>
      <div className="mb-3 p-2.5 bg-indigo-50 dark:bg-slate-800/40 border border-indigo-100 dark:border-slate-800 rounded-lg text-xs text-indigo-900 dark:text-indigo-200 shadow-sm leading-relaxed">
        <strong className="block mb-1 text-[11px] font-bold text-indigo-950 dark:text-indigo-150 uppercase tracking-wider">BCD to 7-Segment Decoder</strong>
        CD4511-style decoder. Converts 4-bit BCD (B0–B3) to active-high segment outputs (a–g); blanks values 10–15.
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
    </>
  );
}

const LEFT_PINS = [
  { id: 'b0', label: 'B0', y: 28 },
  { id: 'b1', label: 'B1', y: 52 },
  { id: 'b2', label: 'B2', y: 76 },
  { id: 'b3', label: 'B3', y: 100 },
] as const;

const RIGHT_PINS = [
  { id: 'a', label: 'a', y: 16 },
  { id: 'b', label: 'b', y: 32 },
  { id: 'c', label: 'c', y: 48 },
  { id: 'd', label: 'd', y: 64 },
  { id: 'e', label: 'e', y: 80 },
  { id: 'f', label: 'f', y: 96 },
  { id: 'g', label: 'g', y: 112 },
] as const;

export function BcdDecoderNode({ id, data, selected }: NodeProps<Node<BcdDecoderNodeData>>) {
  const designator = useDesignator(id, 'bcd_decoder', data?.name);

  return (
    <div className="schematic-node bg-transparent w-[96px] h-[128px] relative flex items-center justify-center select-none">
      <svg
        width="96"
        height="128"
        viewBox="0 0 96 128"
        style={{ overflow: 'visible' }}
        className={`absolute top-0 left-0 transition-all ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        {/* Leads */}
        <g
          className="stroke-slate-700 dark:stroke-slate-200 transition-colors"
          style={{ stroke: selected ? '#3b82f6' : undefined }}
          strokeWidth="1.4"
          strokeLinecap="round"
        >
          {LEFT_PINS.map(p => (
            <path key={p.id} d={`M -2 ${p.y} H 14`} />
          ))}
          {RIGHT_PINS.map(p => (
            <path key={p.id} d={`M 82 ${p.y} H 98`} />
          ))}
        </g>

        {/* IC Body */}
        <rect
          x="14"
          y="4"
          width="68"
          height="120"
          rx="4"
          className="fill-white dark:fill-slate-900 stroke-slate-700 dark:stroke-slate-200 transition-colors"
          style={{ stroke: selected ? '#3b82f6' : undefined }}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />

        {/* Left Pin Labels */}
        {LEFT_PINS.map(p => (
          <text
            key={p.id}
            x="19"
            y={p.y + 3}
            fontSize="7.5"
            fontWeight="bold"
            className="fill-slate-700 dark:fill-slate-300 font-mono"
          >
            {p.label}
          </text>
        ))}

        {/* Right Pin Labels */}
        {RIGHT_PINS.map(p => (
          <text
            key={p.id}
            x="77"
            y={p.y + 3}
            textAnchor="end"
            fontSize="7.5"
            fontWeight="bold"
            className="fill-slate-700 dark:fill-slate-300 font-mono"
          >
            {p.label}
          </text>
        ))}

        {/* Center Title */}
        <text x="48" y="61" textAnchor="middle" fontSize="8" fontWeight="bold" className="fill-slate-400 dark:fill-slate-500 font-sans uppercase tracking-wider">
          BCD
        </text>
        <text x="48" y="72" textAnchor="middle" fontSize="7" fontWeight="bold" className="fill-slate-400 dark:fill-slate-500 font-mono">
          7-SEG
        </text>
      </svg>

      {LEFT_PINS.map(p => (
        <span key={p.id}>
          <Handle type="target" position={Position.Left} id={p.id} className="w-2.5 h-2.5 bg-emerald-500 !border-0" style={{ top: `${p.y}px` }} />
          <Handle type="source" position={Position.Left} id={p.id} className="w-2.5 h-2.5 bg-emerald-500 !border-0" style={{ top: `${p.y}px` }} />
        </span>
      ))}

      {RIGHT_PINS.map(p => (
        <span key={p.id}>
          <Handle type="source" position={Position.Right} id={p.id} className="w-2.5 h-2.5 bg-emerald-500 !border-0" style={{ top: `${p.y}px` }} />
          <Handle type="target" position={Position.Right} id={p.id} className="w-2.5 h-2.5 bg-emerald-500 !border-0" style={{ top: `${p.y}px` }} />
        </span>
      ))}

      <SchematicLabel placement="above" name={designator} value="CD4511" />
    </div>
  );
}
