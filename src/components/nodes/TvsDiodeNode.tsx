import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import { EngField, SchematicLabel } from './schematic';
import { useRelabel } from './useRelabel';
import type { TvsDiodeNodeData } from '../../types/nodes';
import { useDesignator } from './designatorContext';

export function TvsDiodeProperties({ node, updateData }: NodePropertiesProps) {
  return (
    <>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Clamp Voltage (V)</label>
        <NumberInput
          step={0.1}
          min={1}
          value={Number.isFinite(node.data.vClamp as number) ? (node.data.vClamp as number) : 5.6}
          onChange={v => {
            updateData('vClamp', v);
            updateData('label', `${v}V`);
          }}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
        <div className="text-[10px] text-gray-400 mt-1">Common: 5.6V, 12V, 15V, 24V</div>
      </div>
      <div className="mb-3">
        <label className="flex items-center gap-2 text-xs font-medium text-gray-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(node.data.bidirectional)}
            onChange={e => updateData('bidirectional', e.target.checked)}
          />
          Bidirectional (±Vclamp)
        </label>
      </div>
    </>
  );
}

export function TvsDiodeNode({ id, data, selected }: NodeProps<Node<TvsDiodeNodeData>>) {
  const designator = useDesignator(id, 'tvs', data.name);
  const relabel = useRelabel(id);
  const orientation = data.orientation || 'horizontal';
  const isVertical = orientation === 'vertical' || orientation === 'up';
  const isLeft = orientation === 'left';
  const isUp = orientation === 'up';
  const bidirectional = Boolean(data.bidirectional);
  const label = data.label || `${Number.isFinite(data.vClamp) ? data.vClamp : 5.6}V`;

  return (
    <div className={`schematic-node flex items-center justify-center relative select-none ${isVertical ? 'w-[24px] h-[40px]' : 'w-[40px] h-[24px]'}`}>
      {/* Anode — bidirectional */}
      <Handle
        type="target"
        position={isVertical ? (isUp ? Position.Bottom : Position.Top) : (isLeft ? Position.Right : Position.Left)}
        id="anode"
        className="w-2 h-2 bg-emerald-500 !border-0"
        style={isVertical ? { left: '50%' } : { top: '50%' }}
      />
      <Handle
        type="source"
        position={isVertical ? (isUp ? Position.Bottom : Position.Top) : (isLeft ? Position.Right : Position.Left)}
        id="anode"
        className="w-2 h-2 bg-emerald-500 !border-0"
        style={isVertical ? { left: '50%' } : { top: '50%' }}
      />

      <svg
        width={isVertical ? 24 : 40}
        height={isVertical ? 40 : 24}
        viewBox={isVertical ? '0 0 24 40' : '0 0 40 24'}
        fill="none"
        stroke={selected ? '#3b82f6' : 'currentColor'}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ overflow: 'visible', transform: isLeft ? 'scaleX(-1)' : isUp ? 'scaleY(-1)' : undefined }}
        className={`text-slate-700 dark:text-slate-200 transition-colors ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        {isVertical ? (
          bidirectional ? (
            <>
              <path d="M 12 0 V 12" />
              <path d="M 6 12 H 18 L 12 20 Z" fill="currentColor" />
              <path d="M 6 20 H 18" strokeWidth="2.2" />
              <path d="M 6 20 V 16" strokeWidth="2.2" />
              <path d="M 18 20 V 24" strokeWidth="2.2" />
              <path d="M 6 28 H 18 L 12 20 Z" fill="currentColor" />
              <path d="M 12 28 V 40" />
            </>
          ) : (
            <>
              <path d="M 12 0 V 14" />
              <path d="M 6 14 H 18 L 12 22 Z" fill="currentColor" />
              <path d="M 6 22 H 18" strokeWidth="2.4" />
              <path d="M 6 22 L 4 18" strokeWidth="2.0" />
              <path d="M 18 22 L 20 26" strokeWidth="2.0" />
              <path d="M 12 22 V 40" />
            </>
          )
        ) : bidirectional ? (
          <>
            <path d="M 0 12 H 12" />
            <path d="M 12 6 L 20 12 L 12 18 Z" fill="currentColor" />
            <path d="M 20 6 V 18" strokeWidth="2.2" />
            <path d="M 20 6 H 24" strokeWidth="2.2" />
            <path d="M 16 18 H 20" strokeWidth="2.2" />
            <path d="M 28 6 L 20 12 L 28 18 Z" fill="currentColor" />
            <path d="M 28 12 H 40" />
          </>
        ) : (
          <>
            <path d="M 0 12 H 14" />
            <path d="M 14 6 L 22 12 L 14 18 Z" fill="currentColor" />
            <path d="M 22 6 V 18" strokeWidth="2.4" />
            <path d="M 22 6 L 26 4" strokeWidth="2.0" />
            <path d="M 22 18 L 18 20" strokeWidth="2.0" />
            <path d="M 22 12 H 40" />
          </>
        )}
      </svg>

      <SchematicLabel
        placement={isVertical ? 'right' : 'below'}
        name={designator}
        value={<EngField value={label} unit="V" onCommit={relabel} />}
      />

      {/* Cathode — bidirectional */}
      <Handle
        type="source"
        position={isVertical ? (isUp ? Position.Top : Position.Bottom) : (isLeft ? Position.Left : Position.Right)}
        id="cathode"
        className="w-2 h-2 bg-emerald-500 !border-0"
        style={isVertical ? { left: '50%' } : { top: '50%' }}
      />
      <Handle
        type="target"
        position={isVertical ? (isUp ? Position.Top : Position.Bottom) : (isLeft ? Position.Left : Position.Right)}
        id="cathode"
        className="w-2 h-2 bg-emerald-500 !border-0"
        style={isVertical ? { left: '50%' } : { top: '50%' }}
      />
    </div>
  );
}
