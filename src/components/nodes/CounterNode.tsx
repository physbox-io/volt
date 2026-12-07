import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import type { CounterNodeData } from '../../types/nodes';
import { SchematicLabel } from './schematic';
import { useDesignator } from './designatorContext';

export function CounterProperties({ node, updateData }: NodePropertiesProps) {
  const modulus = Number.isFinite(node.data.modulus as number) ? (node.data.modulus as number) : 16;
  const vdd = Number.isFinite(node.data.vdd as number) ? (node.data.vdd as number) : 5;

  return (
    <>
      <div className="mb-3 p-2.5 bg-indigo-50 dark:bg-slate-800/40 border border-indigo-100 dark:border-slate-800 rounded-lg text-xs text-indigo-900 dark:text-indigo-200 shadow-sm leading-relaxed">
        <strong className="block mb-1 text-[11px] font-bold text-indigo-950 dark:text-indigo-150 uppercase tracking-wider">4-Bit Counter</strong>
        Synchronous rising-edge counter with active-high async reset (RST) and terminal count carry (RCO).
      </div>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Modulus (2–16)</label>
        <div className="flex gap-1.5 mb-1.5">
          <button
            type="button"
            onClick={() => updateData('modulus', 16)}
            className={`flex-1 text-xs py-1 rounded border ${modulus === 16 ? 'bg-indigo-600 text-white border-indigo-600' : 'border-gray-300 dark:border-slate-700 dark:bg-slate-900 text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800'}`}
          >
            Binary (16)
          </button>
          <button
            type="button"
            onClick={() => updateData('modulus', 10)}
            className={`flex-1 text-xs py-1 rounded border ${modulus === 10 ? 'bg-indigo-600 text-white border-indigo-600' : 'border-gray-300 dark:border-slate-700 dark:bg-slate-900 text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800'}`}
          >
            Decade (10)
          </button>
        </div>
        <NumberInput
          min={2}
          max={16}
          step={1}
          value={modulus}
          onChange={v => updateData('modulus', Math.max(2, Math.min(16, Math.round(v))))}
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
    </>
  );
}

const RIGHT_PINS = [
  { id: 'q0', label: 'Q0', y: 16 },
  { id: 'q1', label: 'Q1', y: 36 },
  { id: 'q2', label: 'Q2', y: 56 },
  { id: 'q3', label: 'Q3', y: 76 },
  { id: 'rco', label: 'RCO', y: 96 },
] as const;

const LEFT_PINS = [
  { id: 'clk', label: 'CLK', y: 36 },
  { id: 'rst', label: 'RST', y: 76 },
] as const;

export function CounterNode({ id, data, selected }: NodeProps<Node<CounterNodeData>>) {
  const designator = useDesignator(id, 'counter', data?.name);
  const modulus = Number.isFinite(data?.modulus) ? Math.max(2, Math.min(16, Math.round(data.modulus as number))) : 16;

  return (
    <div className="schematic-node bg-transparent w-[96px] h-[112px] relative flex items-center justify-center select-none">
      <svg
        width="96"
        height="112"
        viewBox="0 0 96 112"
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
          height="104"
          rx="4"
          className="fill-white dark:fill-slate-900 stroke-slate-700 dark:stroke-slate-200 transition-colors"
          style={{ stroke: selected ? '#3b82f6' : undefined }}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />

        {/* CLK triangle */}
        <path
          d="M 14 31 L 21 36 L 14 41"
          className="stroke-slate-700 dark:stroke-slate-200 fill-none transition-colors"
          style={{ stroke: selected ? '#3b82f6' : undefined }}
          strokeWidth="1.4"
        />

        {/* Left Pin Labels */}
        <text x="23" y="39" fontSize="7.5" fontWeight="bold" className="fill-slate-700 dark:fill-slate-300 font-mono">CLK</text>
        <text x="19" y="79" fontSize="7.5" fontWeight="bold" className="fill-slate-700 dark:fill-slate-300 font-mono">RST</text>

        {/* Right Pin Labels */}
        {RIGHT_PINS.map(p => (
          <text
            key={p.id}
            x="78"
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
        <text x="48" y="53" textAnchor="middle" fontSize="8" fontWeight="bold" className="fill-slate-400 dark:fill-slate-500 font-sans uppercase tracking-wider">
          CNT
        </text>
        <text x="48" y="64" textAnchor="middle" fontSize="7" fontWeight="bold" className="fill-slate-400 dark:fill-slate-500 font-mono">
          MOD-{modulus}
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

      <SchematicLabel placement="above" name={designator} value={`MOD-${modulus}`} />
    </div>
  );
}
