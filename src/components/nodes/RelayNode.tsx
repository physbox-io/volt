import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import { SchematicLabel } from './schematic';
import { STROKE } from './schematicStyle';
import type { RelayNodeData } from '../../types/nodes';
import { useDesignator } from './designatorContext';

export function RelayProperties({ node, updateData }: NodePropertiesProps) {
  return (
    <>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Coil Resistance (Ω)</label>
        <NumberInput
          step="any"
          min={1}
          value={Number.isFinite(node.data.coilR as number) ? (node.data.coilR as number) : 100}
          onChange={v => updateData('coilR', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Pull-In Voltage (V)</label>
        <NumberInput
          step={0.1}
          min={0.1}
          value={Number.isFinite(node.data.vPullIn as number) ? (node.data.vPullIn as number) : 3.5}
          onChange={v => updateData('vPullIn', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Drop-Out Voltage (V)</label>
        <NumberInput
          step={0.1}
          min={0}
          value={Number.isFinite(node.data.vDropOut as number) ? (node.data.vDropOut as number) : 1.5}
          onChange={v => updateData('vDropOut', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Contact Resistance (Ω)</label>
        <NumberInput
          step={0.01}
          min={0.001}
          value={Number.isFinite(node.data.contactR as number) ? (node.data.contactR as number) : 0.05}
          onChange={v => updateData('contactR', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
    </>
  );
}

export function RelayNode({ id, data, selected }: NodeProps<Node<RelayNodeData>>) {
  const designator = useDesignator(id, 'relay', data.name);
  const vPullIn = Number.isFinite(data.vPullIn) ? data.vPullIn : 3.5;

  return (
    <div className="schematic-node flex items-center justify-center relative select-none w-[72px] h-[64px]">
      {/* Coil terminals (Left) — bidirectional target + source */}
      <Handle type="target" position={Position.Left} id="coil_pos" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '25%' }} />
      <Handle type="source" position={Position.Left} id="coil_pos" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '25%' }} />
      <Handle type="target" position={Position.Left} id="coil_neg" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '75%' }} />
      <Handle type="source" position={Position.Left} id="coil_neg" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '75%' }} />

      {/* Contact terminals (Right): NC, COM, NO — bidirectional target + source */}
      <Handle type="target" position={Position.Right} id="nc" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '25%' }} />
      <Handle type="source" position={Position.Right} id="nc" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '25%' }} />
      <Handle type="target" position={Position.Right} id="com" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />
      <Handle type="source" position={Position.Right} id="com" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />
      <Handle type="target" position={Position.Right} id="no" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '75%' }} />
      <Handle type="source" position={Position.Right} id="no" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '75%' }} />

      <svg
        width={72}
        height={64}
        viewBox="0 0 72 64"
        fill="none"
        stroke={selected ? '#3b82f6' : 'currentColor'}
        strokeWidth={STROKE.line}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ overflow: 'visible' }}
        className={`text-slate-700 dark:text-slate-200 transition-colors ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        {/* Relay enclosure */}
        <rect x="8" y="4" width="56" height="56" rx="4" strokeDasharray="3 2" strokeWidth={STROKE.hair} />

        {/* Coil leads & winding loops (left side) */}
        <path d="M 0 16 H 18 V 20" />
        <path d="M 18 20 C 25 20, 25 26, 18 26 C 25 26, 25 32, 18 32 C 25 32, 25 38, 18 38 C 25 38, 25 44, 18 44" />
        <path d="M 18 44 V 48 H 0" />

        {/* Magnetic coupling dashed link */}
        <line x1="28" y1="22" x2="28" y2="42" strokeDasharray="2 2" strokeWidth={STROKE.hair} />
        <line x1="32" y1="22" x2="32" y2="42" strokeDasharray="2 2" strokeWidth={STROKE.hair} />

        {/* SPDT contacts (right side) */}
        {/* NC contact (top right, y=16) */}
        <path d="M 52 16 H 72" />
        <circle cx="52" cy="16" r="2" fill="currentColor" stroke="none" />
        {/* COM contact (middle right, y=32) */}
        <path d="M 40 32 H 72" />
        <circle cx="40" cy="32" r="2" fill="currentColor" stroke="none" />
        {/* NO contact (bottom right, y=48) */}
        <path d="M 52 48 H 72" />
        <circle cx="52" cy="48" r="2" fill="currentColor" stroke="none" />
        {/* Armature resting on NC */}
        <line x1="40" y1="32" x2="51" y2="18" strokeWidth={STROKE.bold * 0.75} />

        {/* Pin labels */}
        <text x="11" y="13" fontSize="6" fill="currentColor" stroke="none" fontFamily="monospace">+</text>
        <text x="11" y="55" fontSize="6" fill="currentColor" stroke="none" fontFamily="monospace">-</text>
        <text x="54" y="13" fontSize="5.5" fill="currentColor" stroke="none" fontFamily="monospace">NC</text>
        <text x="50" y="30" fontSize="5.5" fill="currentColor" stroke="none" fontFamily="monospace">COM</text>
        <text x="54" y="56" fontSize="5.5" fill="currentColor" stroke="none" fontFamily="monospace">NO</text>
      </svg>

      <SchematicLabel placement="below" name={designator} value={data.label || `${vPullIn}V`} />
    </div>
  );
}
