import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import type { ShiftRegisterNodeData } from '../../types/nodes';
import { SchematicLabel } from './schematic';
import { useDesignator } from './designatorContext';

export function ShiftRegisterProperties({ node, updateData }: NodePropertiesProps) {
  const vdd = Number.isFinite(node.data.vdd as number) ? (node.data.vdd as number) : 5;

  return (
    <>
      <div className="mb-3 p-2.5 bg-indigo-50 dark:bg-slate-800/40 border border-indigo-100 dark:border-slate-800 rounded-lg text-xs text-indigo-900 dark:text-indigo-200 shadow-sm leading-relaxed">
        <strong className="block mb-1 text-[11px] font-bold text-indigo-950 dark:text-indigo-150 uppercase tracking-wider">8-Bit Shift Register</strong>
        74HC595-style SIPO shift register. Shifts SER on rising SRCLK, latches Q0–Q7 on rising RCLK, clears on high RST.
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
  { id: 'ser', label: 'SER', y: 24, clock: false },
  { id: 'srclk', label: 'SRCLK', y: 56, clock: true },
  { id: 'rclk', label: 'RCLK', y: 88, clock: true },
  { id: 'rst', label: 'RST', y: 120, clock: false },
] as const;

const RIGHT_PINS = [
  { id: 'q0', label: 'Q0', y: 16 },
  { id: 'q1', label: 'Q1', y: 32 },
  { id: 'q2', label: 'Q2', y: 48 },
  { id: 'q3', label: 'Q3', y: 64 },
  { id: 'q4', label: 'Q4', y: 80 },
  { id: 'q5', label: 'Q5', y: 96 },
  { id: 'q6', label: 'Q6', y: 112 },
  { id: 'q7', label: 'Q7', y: 128 },
] as const;

export function ShiftRegisterNode({ id, data, selected }: NodeProps<Node<ShiftRegisterNodeData>>) {
  const designator = useDesignator(id, 'shift_reg', data?.name);

  return (
    <div className="schematic-node bg-transparent w-[104px] h-[144px] relative flex items-center justify-center select-none">
      <svg
        width="104"
        height="144"
        viewBox="0 0 104 144"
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
            <path key={p.id} d={`M 90 ${p.y} H 106`} />
          ))}
        </g>

        {/* IC Body */}
        <rect
          x="14"
          y="4"
          width="76"
          height="136"
          rx="4"
          className="fill-white dark:fill-slate-900 stroke-slate-700 dark:stroke-slate-200 transition-colors"
          style={{ stroke: selected ? '#3b82f6' : undefined }}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />

        {/* Clock triangles & Left Pin Labels */}
        {LEFT_PINS.map(p => (
          <g key={p.id}>
            {p.clock && (
              <path
                d={`M 14 ${p.y - 4} L 20 ${p.y} L 14 ${p.y + 4}`}
                className="stroke-slate-700 dark:stroke-slate-200 fill-none transition-colors"
                style={{ stroke: selected ? '#3b82f6' : undefined }}
                strokeWidth="1.2"
              />
            )}
            <text
              x={p.clock ? 22 : 18}
              y={p.y + 3}
              fontSize="7"
              fontWeight="bold"
              className="fill-slate-700 dark:fill-slate-300 font-mono"
            >
              {p.label}
            </text>
          </g>
        ))}

        {/* Right Pin Labels */}
        {RIGHT_PINS.map(p => (
          <text
            key={p.id}
            x="86"
            y={p.y + 3}
            textAnchor="end"
            fontSize="7"
            fontWeight="bold"
            className="fill-slate-700 dark:fill-slate-300 font-mono"
          >
            {p.label}
          </text>
        ))}

        {/* Center Title */}
        <text x="52" y="68" textAnchor="middle" fontSize="7.5" fontWeight="bold" className="fill-slate-400 dark:fill-slate-500 font-sans uppercase tracking-wider">
          SHIFT
        </text>
        <text x="52" y="79" textAnchor="middle" fontSize="7" fontWeight="bold" className="fill-slate-400 dark:fill-slate-500 font-mono">
          595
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

      <SchematicLabel placement="above" name={designator} value="74HC595" />
    </div>
  );
}
