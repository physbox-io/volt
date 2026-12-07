import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import type { JkFlipFlopNodeData } from '../../types/nodes';
import { SchematicLabel } from './schematic';
import { useDesignator } from './designatorContext';

export function JkFlipFlopProperties({ node, updateData }: NodePropertiesProps) {
  const vdd = Number.isFinite(node.data.vdd as number) ? (node.data.vdd as number) : 5;

  return (
    <>
      <div className="mb-3 p-2.5 bg-indigo-50 dark:bg-slate-800/40 border border-indigo-100 dark:border-slate-800 rounded-lg text-xs text-indigo-900 dark:text-indigo-200 shadow-sm leading-relaxed">
        <strong className="block mb-1 text-[11px] font-bold text-indigo-950 dark:text-indigo-150 uppercase tracking-wider">JK Flip-Flop</strong>
        Rising-edge triggered. J=0/K=0 Hold, J=1/K=0 Set, J=0/K=1 Reset, J=1/K=1 Toggle. Active-high async CLR.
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
  { id: 'j', label: 'J', y: 16, clock: false },
  { id: 'clk', label: 'CLK', y: 40, clock: true },
  { id: 'k', label: 'K', y: 64, clock: false },
  { id: 'clr', label: 'CLR', y: 88, clock: false },
] as const;

export function JkFlipFlopNode({ id, data, selected }: NodeProps<Node<JkFlipFlopNodeData>>) {
  const designator = useDesignator(id, 'jk_ff', data?.name);

  return (
    <div className="schematic-node bg-transparent w-[88px] h-[104px] relative flex items-center justify-center select-none">
      <svg
        width="88"
        height="104"
        viewBox="0 0 88 104"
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
          <path d="M 74 32 H 90" />
          <path d="M 74 72 H 90" />
        </g>

        {/* Main IC Body */}
        <rect
          x="14"
          y="4"
          width="60"
          height="96"
          rx="4"
          className="fill-white dark:fill-slate-900 stroke-slate-700 dark:stroke-slate-200 transition-colors"
          style={{ stroke: selected ? '#3b82f6' : undefined }}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />

        {/* CLK triangle */}
        <path
          d="M 14 35 L 21 40 L 14 45"
          className="stroke-slate-700 dark:stroke-slate-200 fill-none transition-colors"
          style={{ stroke: selected ? '#3b82f6' : undefined }}
          strokeWidth="1.4"
        />

        {/* Left Labels */}
        <text x="19" y="19" fontSize="8" fontWeight="bold" className="fill-slate-700 dark:fill-slate-200 font-sans">J</text>
        <text x="23" y="43" fontSize="7" fontWeight="bold" className="fill-slate-700 dark:fill-slate-400 font-mono">CLK</text>
        <text x="19" y="67" fontSize="8" fontWeight="bold" className="fill-slate-700 dark:fill-slate-200 font-sans">K</text>
        <text x="19" y="91" fontSize="7" fontWeight="bold" className="fill-slate-700 dark:fill-slate-400 font-mono">CLR</text>

        {/* Right Labels */}
        <text x="69" y="35" textAnchor="end" fontSize="8.5" fontWeight="bold" className="fill-slate-700 dark:fill-slate-200 font-sans">Q</text>
        <text x="69" y="75" textAnchor="end" fontSize="8.5" fontWeight="bold" className="fill-slate-700 dark:fill-slate-200 font-sans">Q</text>
        <line
          x1="62"
          y1="66"
          x2="69"
          y2="66"
          className="stroke-slate-700 dark:stroke-slate-200 transition-colors"
          style={{ stroke: selected ? '#3b82f6' : undefined }}
          strokeWidth="1.1"
        />

        {/* Subtitle */}
        <text x="45" y="55" textAnchor="middle" fontSize="7.5" fontWeight="bold" className="fill-slate-400 dark:fill-slate-500 uppercase tracking-widest font-sans">
          JKFF
        </text>
      </svg>

      {LEFT_PINS.map(p => (
        <span key={p.id}>
          <Handle type="target" position={Position.Left} id={p.id} className="w-2.5 h-2.5 bg-emerald-500 !border-0" style={{ top: `${p.y}px` }} />
          <Handle type="source" position={Position.Left} id={p.id} className="w-2.5 h-2.5 bg-emerald-500 !border-0" style={{ top: `${p.y}px` }} />
        </span>
      ))}

      {/* Q Output */}
      <Handle type="source" position={Position.Right} id="q" className="w-2.5 h-2.5 bg-emerald-500 !border-0" style={{ top: '32px' }} />
      <Handle type="target" position={Position.Right} id="q" className="w-2.5 h-2.5 bg-emerald-500 !border-0" style={{ top: '32px' }} />

      {/* Qbar Output */}
      <Handle type="source" position={Position.Right} id="qbar" className="w-2.5 h-2.5 bg-emerald-500 !border-0" style={{ top: '72px' }} />
      <Handle type="target" position={Position.Right} id="qbar" className="w-2.5 h-2.5 bg-emerald-500 !border-0" style={{ top: '72px' }} />

      <SchematicLabel placement="above" name={designator} />
    </div>
  );
}
