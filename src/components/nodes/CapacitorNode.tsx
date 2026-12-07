import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { useDesignator } from './designatorContext';
import type { NodePropertiesProps } from './registry';
import { SchematicLabel, EngField } from './schematic';
import { useRelabel } from './useRelabel';
import type { CapacitorNodeData } from '../../types/nodes';

export function CapacitorProperties({ node, updateData }: NodePropertiesProps) {
  return (
    <>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Capacitance</label>
        <input type="text" value={(node.data.label as string) || '10u'} onChange={e => updateData('label', e.target.value)} className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1" />
      </div>
      <div className="mb-3">
        <label className="flex items-center gap-2 text-xs font-medium text-gray-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(node.data.polarized)}
            onChange={e => updateData('polarized', e.target.checked)}
          />
          Polarized (Electrolytic)
        </label>
      </div>
    </>
  );
}

export function CapacitorNode({ id, data, selected }: NodeProps<Node<CapacitorNodeData>>) {
  const orientation = data.orientation || 'horizontal';
  const isVertical = orientation === 'vertical' || orientation === 'up';
  const isLeft = orientation === 'left';
  const isUp = orientation === 'up';
  const polarized = Boolean(data.polarized);

  const name = useDesignator(id, 'capacitor', data.name);
  const relabel = useRelabel(id);

  return (
    <div className={`schematic-node flex items-center justify-center relative select-none ${isVertical ? 'w-[24px] h-[40px]' : 'w-[40px] h-[24px]'}`}>
      <Handle 
        type="target" 
        position={isVertical ? (isUp ? Position.Bottom : Position.Top) : (isLeft ? Position.Right : Position.Left)} 
        id="in" 
        className="w-2 h-2 bg-emerald-500 !border-0" 
        style={isVertical ? { left: '50%' } : { top: '50%' }}
      />
      <Handle 
        type="source" 
        position={isVertical ? (isUp ? Position.Bottom : Position.Top) : (isLeft ? Position.Right : Position.Left)} 
        id="in" 
        className="w-2 h-2 bg-emerald-500 !border-0" 
        style={isVertical ? { left: '50%' } : { top: '50%' }}
      />
      
      <svg 
        width={isVertical ? 24 : 40} 
        height={isVertical ? 40 : 24} 
        viewBox={isVertical ? "0 0 24 40" : "0 0 40 24"} 
        fill="none" 
        stroke={selected ? '#3b82f6' : 'currentColor'} 
        strokeWidth="1.4" 
        strokeLinecap="round" 
        strokeLinejoin="round"
        style={{ overflow: 'visible', transform: isLeft ? 'scaleX(-1)' : isUp ? 'scaleY(-1)' : undefined }}
        className={`text-slate-700 dark:text-slate-200 transition-colors ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        {isVertical ? (
          <>
            {/* Top lead and positive plate */}
            <path d="M 12 0 V 18" />
            <path d="M 4 18 H 20" strokeWidth="2.4" />
            {polarized && (
              <>
                <path d="M 16 11 H 20 M 18 9 V 13" strokeWidth="1.1" />
                <path d="M 4 24 Q 12 19 20 24" strokeWidth="2.4" />
              </>
            )}
            {!polarized && <path d="M 4 22 H 20" strokeWidth="2.4" />}
            {/* Bottom lead */}
            <path d="M 12 22 V 40" />
          </>
        ) : (
          <>
            {/* Left lead and positive plate */}
            <path d="M 0 12 H 18" />
            <path d="M 18 4 V 20" strokeWidth="2.4" />
            {polarized && (
              <>
                <path d="M 10 5 H 14 M 12 3 V 7" strokeWidth="1.1" />
                <path d="M 24 4 Q 19 12 24 20" strokeWidth="2.4" />
              </>
            )}
            {!polarized && <path d="M 22 4 V 20" strokeWidth="2.4" />}
            {/* Right lead */}
            <path d="M 22 12 H 40" />
          </>
        )}
      </svg>

      <SchematicLabel
        placement={isVertical ? 'right' : 'below'}
        name={name}
        value={<EngField value={data.label || '10u'} onCommit={relabel} />}
      />
      
      <Handle 
        type="source" 
        position={isVertical ? (isUp ? Position.Top : Position.Bottom) : (isLeft ? Position.Left : Position.Right)} 
        id="out" 
        className="w-2 h-2 bg-emerald-500 !border-0" 
        style={isVertical ? { left: '50%' } : { top: '50%' }}
      />
      <Handle 
        type="target" 
        position={isVertical ? (isUp ? Position.Top : Position.Bottom) : (isLeft ? Position.Left : Position.Right)} 
        id="out" 
        className="w-2 h-2 bg-emerald-500 !border-0" 
        style={isVertical ? { left: '50%' } : { top: '50%' }}
      />
    </div>
  );
}
