import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import { SchematicLabel } from './schematic';
import { STROKE } from './schematicStyle';
import { resolveOrientation } from './orientation';
import type { ThyristorNodeData } from '../../types/nodes';
import { useDesignator } from './designatorContext';

export function ThyristorProperties({ node, updateData }: NodePropertiesProps) {
  return (
    <>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Gate Trigger Voltage (V)</label>
        <NumberInput
          step={0.1}
          min={0.5}
          value={Number.isFinite(node.data.vGateTrigger as number) ? (node.data.vGateTrigger as number) : 0.8}
          onChange={v => updateData('vGateTrigger', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Holding Current (mA)</label>
        <NumberInput
          step={1}
          min={0.5}
          value={Number.isFinite(node.data.iHoldMa as number) ? (node.data.iHoldMa as number) : 10}
          onChange={v => updateData('iHoldMa', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">On-State Resistance (Ω)</label>
        <NumberInput
          step={0.05}
          min={0.01}
          value={Number.isFinite(node.data.rOn as number) ? (node.data.rOn as number) : 0.2}
          onChange={v => updateData('rOn', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
    </>
  );
}

export function ScrNode({ id, data, selected }: NodeProps<Node<ThyristorNodeData>>) {
  const designator = useDesignator(id, 'scr', data.name);
  const { isVertical, isLeft, isUp } = resolveOrientation(data.orientation);

  const anodePos = isVertical ? (isUp ? Position.Bottom : Position.Top) : (isLeft ? Position.Right : Position.Left);
  const cathodePos = isVertical ? (isUp ? Position.Top : Position.Bottom) : (isLeft ? Position.Left : Position.Right);
  const gatePos = isVertical ? Position.Right : Position.Bottom;

  return (
    <div className={`schematic-node flex items-center justify-center relative select-none ${isVertical ? 'w-[40px] h-[48px]' : 'w-[48px] h-[40px]'}`}>
      {/* Anode — bidirectional */}
      <Handle type="target" position={anodePos} id="anode" className="w-2 h-2 bg-emerald-500 !border-0" style={isVertical ? { left: '50%' } : { top: '50%' }} />
      <Handle type="source" position={anodePos} id="anode" className="w-2 h-2 bg-emerald-500 !border-0" style={isVertical ? { left: '50%' } : { top: '50%' }} />

      {/* Cathode — bidirectional */}
      <Handle type="target" position={cathodePos} id="cathode" className="w-2 h-2 bg-emerald-500 !border-0" style={isVertical ? { left: '50%' } : { top: '50%' }} />
      <Handle type="source" position={cathodePos} id="cathode" className="w-2 h-2 bg-emerald-500 !border-0" style={isVertical ? { left: '50%' } : { top: '50%' }} />

      {/* Gate — bidirectional */}
      <Handle type="target" position={gatePos} id="gate" className="w-2 h-2 bg-emerald-500 !border-0" style={isVertical ? { top: '75%' } : { left: '75%' }} />
      <Handle type="source" position={gatePos} id="gate" className="w-2 h-2 bg-emerald-500 !border-0" style={isVertical ? { top: '75%' } : { left: '75%' }} />

      <svg
        width={isVertical ? 40 : 48}
        height={isVertical ? 48 : 40}
        viewBox={isVertical ? '0 0 40 48' : '0 0 48 40'}
        fill="none"
        stroke={selected ? '#3b82f6' : 'currentColor'}
        strokeWidth={STROKE.line}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ overflow: 'visible', transform: isLeft ? 'scaleX(-1)' : isUp ? 'scaleY(-1)' : undefined }}
        className={`text-slate-700 dark:text-slate-200 transition-colors ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        {isVertical ? (
          <>
            <path d="M 20 0 V 16" />
            <path d="M 12 16 H 28 L 20 28 Z" fill="currentColor" />
            <path d="M 12 28 H 28" strokeWidth={STROKE.bold} />
            <path d="M 20 28 V 48" />
            {/* Gate lead */}
            <path d="M 26 28 L 32 36 H 40" />
          </>
        ) : (
          <>
            <path d="M 0 20 H 16" />
            <path d="M 16 12 L 28 20 L 16 28 Z" fill="currentColor" />
            <path d="M 28 12 V 28" strokeWidth={STROKE.bold} />
            <path d="M 28 20 H 48" />
            {/* Gate lead */}
            <path d="M 28 26 L 36 32 V 40" />
          </>
        )}
      </svg>

      <SchematicLabel placement="above" name={designator} value={data.label || 'SCR'} />
    </div>
  );
}

export function TriacNode({ id, data, selected }: NodeProps<Node<ThyristorNodeData>>) {
  const designator = useDesignator(id, 'triac', data.name);
  const { isVertical, isLeft, isUp } = resolveOrientation(data.orientation);

  const mt1Pos = isVertical ? (isUp ? Position.Bottom : Position.Top) : (isLeft ? Position.Right : Position.Left);
  const mt2Pos = isVertical ? (isUp ? Position.Top : Position.Bottom) : (isLeft ? Position.Left : Position.Right);
  const gatePos = isVertical ? Position.Right : Position.Bottom;

  return (
    <div className={`schematic-node flex items-center justify-center relative select-none ${isVertical ? 'w-[40px] h-[48px]' : 'w-[48px] h-[40px]'}`}>
      {/* MT1 — bidirectional */}
      <Handle type="target" position={mt1Pos} id="mt1" className="w-2 h-2 bg-emerald-500 !border-0" style={isVertical ? { left: '50%' } : { top: '50%' }} />
      <Handle type="source" position={mt1Pos} id="mt1" className="w-2 h-2 bg-emerald-500 !border-0" style={isVertical ? { left: '50%' } : { top: '50%' }} />

      {/* MT2 — bidirectional */}
      <Handle type="target" position={mt2Pos} id="mt2" className="w-2 h-2 bg-emerald-500 !border-0" style={isVertical ? { left: '50%' } : { top: '50%' }} />
      <Handle type="source" position={mt2Pos} id="mt2" className="w-2 h-2 bg-emerald-500 !border-0" style={isVertical ? { left: '50%' } : { top: '50%' }} />

      {/* Gate — bidirectional */}
      <Handle type="target" position={gatePos} id="gate" className="w-2 h-2 bg-emerald-500 !border-0" style={isVertical ? { top: '75%' } : { left: '75%' }} />
      <Handle type="source" position={gatePos} id="gate" className="w-2 h-2 bg-emerald-500 !border-0" style={isVertical ? { top: '75%' } : { left: '75%' }} />

      <svg
        width={isVertical ? 40 : 48}
        height={isVertical ? 48 : 40}
        viewBox={isVertical ? '0 0 40 48' : '0 0 48 40'}
        fill="none"
        stroke={selected ? '#3b82f6' : 'currentColor'}
        strokeWidth={STROKE.line}
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ overflow: 'visible', transform: isLeft ? 'scaleX(-1)' : isUp ? 'scaleY(-1)' : undefined }}
        className={`text-slate-700 dark:text-slate-200 transition-colors ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        {isVertical ? (
          <>
            <path d="M 20 0 V 14" />
            <path d="M 10 14 H 30" strokeWidth={STROKE.bold} />
            {/* Anti-parallel triangles */}
            <path d="M 12 14 L 20 14 L 16 28 Z" fill="currentColor" />
            <path d="M 20 28 L 28 28 L 24 14 Z" fill="currentColor" />
            <path d="M 10 28 H 30" strokeWidth={STROKE.bold} />
            <path d="M 20 28 V 48" />
            {/* Gate lead */}
            <path d="M 28 28 L 33 36 H 40" />
          </>
        ) : (
          <>
            <path d="M 0 20 H 14" />
            <path d="M 14 10 V 30" strokeWidth={STROKE.bold} />
            {/* Anti-parallel triangles */}
            <path d="M 14 12 L 14 20 L 28 16 Z" fill="currentColor" />
            <path d="M 28 20 L 28 28 L 14 24 Z" fill="currentColor" />
            <path d="M 28 10 V 30" strokeWidth={STROKE.bold} />
            <path d="M 28 20 H 48" />
            {/* Gate lead */}
            <path d="M 28 28 L 36 33 V 40" />
          </>
        )}
      </svg>

      <SchematicLabel placement="above" name={designator} value={data.label || 'TRIAC'} />
    </div>
  );
}
