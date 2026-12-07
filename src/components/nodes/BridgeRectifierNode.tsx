import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import { SchematicLabel } from './schematic';
import { STROKE } from './schematicStyle';
import type { BridgeRectifierNodeData } from '../../types/nodes';
import { useDesignator } from './designatorContext';

export function BridgeRectifierProperties({ node, updateData }: NodePropertiesProps) {
  return (
    <div className="mb-3">
      <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Per-Diode Forward Drop (V)</label>
      <NumberInput
        step={0.05}
        min={0.1}
        max={2.0}
        value={Number.isFinite(node.data.v_drop as number) ? (node.data.v_drop as number) : 0.7}
        onChange={v => updateData('v_drop', v)}
        className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
      />
    </div>
  );
}

export function BridgeRectifierNode({ id, data, selected }: NodeProps<Node<BridgeRectifierNodeData>>) {
  const designator = useDesignator(id, 'bridge_rect', data.name);

  return (
    <div className="schematic-node flex items-center justify-center relative select-none w-[64px] h-[48px]">
      {/* AC inputs (Left) — bidirectional target + source */}
      <Handle type="target" position={Position.Left} id="ac1" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '25%' }} />
      <Handle type="source" position={Position.Left} id="ac1" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '25%' }} />
      <Handle type="target" position={Position.Left} id="ac2" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '75%' }} />
      <Handle type="source" position={Position.Left} id="ac2" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '75%' }} />

      {/* DC outputs (Right) — bidirectional target + source */}
      <Handle type="target" position={Position.Right} id="pos" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '25%' }} />
      <Handle type="source" position={Position.Right} id="pos" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '25%' }} />
      <Handle type="target" position={Position.Right} id="neg" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '75%' }} />
      <Handle type="source" position={Position.Right} id="neg" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '75%' }} />

      <svg
        width={64}
        height={48}
        viewBox="0 0 64 48"
        fill="none"
        stroke={selected ? '#3b82f6' : 'currentColor'}
        strokeWidth={STROKE.line}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ overflow: 'visible' }}
        className={`text-slate-700 dark:text-slate-200 transition-colors ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        {/* Leads */}
        <path d="M 0 12 H 14" />
        <path d="M 0 36 H 14" />
        <path d="M 50 12 H 64" />
        <path d="M 50 36 H 64" />

        {/* Bridge package box + diamond */}
        <rect x="14" y="4" width="36" height="40" rx="3" strokeWidth={STROKE.line} />
        <path d="M 32 9 L 44 24 L 32 39 L 20 24 Z" strokeWidth={STROKE.hair} />

        {/* Center diode glyph inside diamond */}
        <path d="M 28 20 L 35 24 L 28 28 Z" fill="currentColor" stroke="none" />
        <path d="M 35 20 V 28" strokeWidth={STROKE.line} />

        {/* Terminal markings */}
        <text x="16" y="15" fontSize="7" fill="currentColor" stroke="none" fontFamily="monospace">~</text>
        <text x="16" y="39" fontSize="7" fill="currentColor" stroke="none" fontFamily="monospace">~</text>
        <text x="43" y="15" fontSize="7" fill="currentColor" stroke="none" fontFamily="monospace">+</text>
        <text x="44" y="39" fontSize="7" fill="currentColor" stroke="none" fontFamily="monospace">-</text>
      </svg>

      <SchematicLabel placement="below" name={designator} value={data.label || 'Bridge'} />
    </div>
  );
}
