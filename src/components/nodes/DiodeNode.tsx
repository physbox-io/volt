import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import type { NodePropertiesProps } from './registry';
import { SchematicLabel } from './schematic';
import { NumberInput } from '@physbox-io/ui';
import type { DiodeNodeData } from '../../types/nodes';
import { useDesignator } from './designatorContext';
import { DIODE_MODELS } from '../../utils/deviceModels';

export function DiodeProperties({ node, updateData }: NodePropertiesProps) {
  const model = String(node.data.model ?? 'generic');
  return (
    <div className="space-y-2.5 mb-3">
      <div>
        <label className="block text-xs font-medium text-gray-700 mb-1">Diode Model</label>
        <select
          value={model}
          onChange={e => {
            const m = DIODE_MODELS.find(x => x.id === e.target.value);
            updateData('model', e.target.value);
            if (m) {
              updateData('v_drop', m.vDrop);
              updateData('label', m.id === 'generic' ? '1N4148' : m.name.split(' ')[0]);
            }
          }}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        >
          {DIODE_MODELS.map(m => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-700 mb-1">Forward Voltage Drop (V)</label>
        <NumberInput step={0.1}
          value={Number.isFinite(node.data.v_drop as number) ? (node.data.v_drop as number) : 0.7}
          onChange={v => updateData('v_drop', v)}
          className="w-full text-sm border border-gray-300 rounded px-2 py-1"
        />
        <div className="text-[10px] text-gray-400 mt-1">Silicon: 0.7V, Schottky: 0.35V, Germanium (1N34A): 0.25V</div>
      </div>
    </div>
  );
}

export function DiodeNode({ id, data, selected }: NodeProps<Node<DiodeNodeData>>) {
  const designator = useDesignator(id, 'diode', data.name);
  const orientation = data.orientation || 'horizontal';
  const isVertical = orientation === 'vertical' || orientation === 'up';
  const isLeft = orientation === 'left';
  const isUp = orientation === 'up';

  return (
    <div className={`schematic-node flex items-center justify-center relative select-none ${isVertical ? 'w-[24px] h-[40px]' : 'w-[40px] h-[24px]'}`}>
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
            {/* Top lead */}
            <path d="M 12 0 V 14" />
            {/* Triangle (Anode) */}
            <path d="M 6 14 H 18 L 12 22 Z" fill="currentColor" />
            {/* Cathode bar */}
            <path d="M 6 22 H 18" strokeWidth="2.4" />
            {/* Bottom lead */}
            <path d="M 12 22 V 40" />
          </>
        ) : (
          <>
            {/* Left lead */}
            <path d="M 0 12 H 14" />
            {/* Triangle (Anode) */}
            <path d="M 14 6 L 22 12 L 14 18 Z" fill="currentColor" />
            {/* Cathode bar */}
            <path d="M 22 6 V 18" strokeWidth="2.4" />
            {/* Right lead */}
            <path d="M 22 12 H 40" />
          </>
        )}
      </svg>

      <SchematicLabel
        placement={isVertical ? 'right' : 'below'}
        name={designator}
        value={data.label || '1N4148'}
      />
      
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


