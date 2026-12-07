import { Handle, Position, useReactFlow } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { useCallback } from 'react';
import type { NodePropertiesProps } from './registry';
import { SchematicLabel } from './schematic';
import type { SwitchNodeData } from '../../types/nodes';
import { useDesignator } from './designatorContext';

export function SwitchProperties({ node, updateData }: NodePropertiesProps) {
  const switchType = (node.data.switchType as string) || 'spst';
  const isOpen = node.data.isOpen !== false;
  return (
    <>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Switch Type</label>
        <select
          value={switchType}
          onChange={e => updateData('switchType', e.target.value)}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        >
          <option value="spst">SPST Toggle</option>
          <option value="spdt">SPDT Changeover</option>
          <option value="momentary">Momentary Pushbutton</option>
        </select>
      </div>
      <div className="mb-3">
        <div className="flex items-center justify-between mb-2">
          <label className="block text-xs font-medium text-gray-700 dark:text-slate-300">State</label>
          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${isOpen ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300' : 'bg-green-100 text-green-700 dark:bg-green-950/60 dark:text-green-300'}`}>
            {switchType === 'spdt' ? (isOpen ? 'NC' : 'NO') : (isOpen ? 'OPEN' : 'CLOSED')}
          </span>
        </div>
        <button
          onClick={() => updateData('isOpen', !isOpen)}
          className={`w-full py-2 rounded font-bold text-sm shadow-sm transition-all ${
            isOpen
              ? 'bg-green-500 hover:bg-green-600 text-white'
              : 'bg-red-500 hover:bg-red-600 text-white'
          }`}
        >
          {switchType === 'spdt'
            ? (isOpen ? 'Switch to NO' : 'Switch to NC')
            : (isOpen ? 'Close Switch' : 'Open Switch')}
        </button>
      </div>
    </>
  );
}

export function SwitchNode({ id, data, selected }: NodeProps<Node<SwitchNodeData>>) {
  const designator = useDesignator(id, 'switch', data.name);
  const { setNodes } = useReactFlow();
  const isOpen = data.isOpen !== false; // Default to open
  const switchType = data.switchType || 'spst';
  const isSpdt = switchType === 'spdt';
  const isMomentary = switchType === 'momentary';
  const orientation = data.orientation || 'horizontal';
  const isVertical = orientation === 'vertical' || orientation === 'up';
  const isLeft = orientation === 'left';
  const isUp = orientation === 'up';

  const setOpenState = useCallback((nextOpen: boolean) => {
    setNodes(nds => nds.map(n => n.id === id ? { ...n, data: { ...n.data, isOpen: nextOpen } } : n));
  }, [id, setNodes]);

  const inPos = isVertical ? (isUp ? Position.Bottom : Position.Top) : (isLeft ? Position.Right : Position.Left);
  const outPos = isVertical ? (isUp ? Position.Top : Position.Bottom) : (isLeft ? Position.Left : Position.Right);

  return (
    <div
      className={`schematic-node flex items-center justify-center relative select-none ${
        isSpdt ? 'w-[48px] h-[48px]' : isVertical ? 'w-[40px] h-[48px]' : 'w-[48px] h-[40px]'
      }`}
      onPointerDown={isMomentary ? () => setOpenState(false) : undefined}
      onPointerUp={isMomentary ? () => setOpenState(true) : undefined}
      onPointerLeave={isMomentary && !isOpen ? () => setOpenState(true) : undefined}
    >
      {/* Common / Input terminal (`in`) — bidirectional */}
      <Handle
        type="target"
        position={inPos}
        id="in"
        className="w-2 h-2 bg-emerald-500 !border-0"
        style={isVertical ? { left: '50%' } : { top: '50%' }}
      />
      <Handle
        type="source"
        position={inPos}
        id="in"
        className="w-2 h-2 bg-emerald-500 !border-0"
        style={isVertical ? { left: '50%' } : { top: '50%' }}
      />

      <svg
        width={isSpdt ? 48 : isVertical ? 36 : 48}
        height={isSpdt ? 48 : isVertical ? 48 : 36}
        viewBox={isSpdt ? (isVertical ? '0 0 64 64' : '0 0 64 64') : (isVertical ? '0 0 48 64' : '0 0 64 48')}
        fill="none"
        stroke={selected ? '#3b82f6' : 'currentColor'}
        strokeWidth="1.87"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ overflow: 'visible', transform: isLeft ? 'scaleX(-1)' : isUp ? 'scaleY(-1)' : undefined }}
        className={`text-slate-700 dark:text-slate-200 transition-colors ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        {isSpdt ? (
          isVertical ? (
            <>
              {/* COM top lead */}
              <path d="M 32 -2 V 20" />
              <circle cx="32" cy="20" r="2.5" fill="currentColor" stroke="none" />
              {/* NO bottom-left lead (25%) */}
              <path d="M 16 44 V 66" />
              <circle cx="16" cy="44" r="2.5" fill="currentColor" stroke="none" />
              {/* NC bottom-right lead (75%) */}
              <path d="M 48 44 V 66" />
              <circle cx="48" cy="44" r="2.5" fill="currentColor" stroke="none" />
              {/* Changeover lever */}
              <line
                x1="32"
                y1="20"
                x2={isOpen ? 48 : 16}
                y2="44"
                strokeWidth="1.87"
                style={{ transition: 'all 0.1s ease-in-out' }}
              />
            </>
          ) : (
            <>
              {/* COM left lead */}
              <path d="M -2 32 H 20" />
              <circle cx="20" cy="32" r="2.5" fill="currentColor" stroke="none" />
              {/* NO top-right lead (25%) */}
              <path d="M 44 16 H 66" />
              <circle cx="44" cy="16" r="2.5" fill="currentColor" stroke="none" />
              {/* NC bottom-right lead (75%) */}
              <path d="M 44 48 H 66" />
              <circle cx="44" cy="48" r="2.5" fill="currentColor" stroke="none" />
              {/* Changeover lever */}
              <line
                x1="20"
                y1="32"
                x2="44"
                y2={isOpen ? 48 : 16}
                strokeWidth="1.87"
                style={{ transition: 'all 0.1s ease-in-out' }}
              />
            </>
          )
        ) : isMomentary ? (
          isVertical ? (
            <>
              <path d="M 24 -2 V 20" />
              <path d="M 24 44 V 66" />
              <circle cx="24" cy="20" r="2.5" fill="currentColor" stroke="none" />
              <circle cx="24" cy="44" r="2.5" fill="currentColor" stroke="none" />
              {/* Pushbutton bar + plunger */}
              <line x1={isOpen ? 16 : 22} y1="18" x2={isOpen ? 16 : 22} y2="46" strokeWidth="2.2" />
              <line x1={isOpen ? 16 : 22} y1="32" x2={isOpen ? 8 : 14} y2="32" strokeWidth="1.87" />
              <line x1={isOpen ? 8 : 14} y1="26" x2={isOpen ? 8 : 14} y2="38" strokeWidth="2.2" />
            </>
          ) : (
            <>
              <path d="M -2 24 H 20" />
              <path d="M 44 24 H 66" />
              <circle cx="20" cy="24" r="2.5" fill="currentColor" stroke="none" />
              <circle cx="44" cy="24" r="2.5" fill="currentColor" stroke="none" />
              {/* Pushbutton bar + plunger */}
              <line x1="18" y1={isOpen ? 16 : 22} x2="46" y2={isOpen ? 16 : 22} strokeWidth="2.2" />
              <line x1="32" y1={isOpen ? 16 : 22} x2="32" y2={isOpen ? 8 : 14} strokeWidth="1.87" />
              <line x1="26" y1={isOpen ? 8 : 14} x2="38" y2={isOpen ? 8 : 14} strokeWidth="2.2" />
            </>
          )
        ) : isVertical ? (
          <>
            {/* Top & Bottom Leads */}
            <path d="M 24 -2 V 20" />
            <path d="M 24 44 V 66" />
            {/* Contacts */}
            <circle cx="24" cy="20" r="2.5" fill="currentColor" stroke="none" />
            <circle cx="24" cy="44" r="2.5" fill="currentColor" stroke="none" />
            {/* Switch Lever */}
            <line
              x1="24"
              y1="20"
              x2={isOpen ? 12 : 24}
              y2={isOpen ? 40 : 44}
              strokeWidth="1.87"
              style={{ transition: 'all 0.1s ease-in-out' }}
            />
          </>
        ) : (
          <>
            {/* Left and Right Leads */}
            <path d="M -2 24 H 20" />
            <path d="M 44 24 H 66" />
            {/* Contacts */}
            <circle cx="20" cy="24" r="2.5" fill="currentColor" stroke="none" />
            <circle cx="44" cy="24" r="2.5" fill="currentColor" stroke="none" />
            {/* Switch Lever */}
            <line
              x1="20"
              y1="24"
              x2={isOpen ? 40 : 44}
              y2={isOpen ? 12 : 24}
              strokeWidth="1.87"
              style={{ transition: 'all 0.1s ease-in-out' }}
            />
          </>
        )}
      </svg>

      <SchematicLabel placement="above" name={designator} value={data.label || (isSpdt ? 'SPDT' : isMomentary ? 'PB' : 'Switch')} />

      <div className={`absolute -bottom-4 text-[8px] font-extrabold tracking-wider ${isOpen ? 'text-rose-500' : 'text-emerald-500'} pointer-events-none`}>
        {isSpdt ? (isOpen ? 'NC' : 'NO') : (isOpen ? 'OPEN' : 'CLOSED')}
      </div>

      {/* Output / NO terminal (`out`) — bidirectional */}
      <Handle
        type="source"
        position={outPos}
        id="out"
        className="w-2 h-2 bg-emerald-500 !border-0"
        style={isSpdt ? (isVertical ? { left: '25%' } : { top: '25%' }) : (isVertical ? { left: '50%' } : { top: '50%' })}
      />
      <Handle
        type="target"
        position={outPos}
        id="out"
        className="w-2 h-2 bg-emerald-500 !border-0"
        style={isSpdt ? (isVertical ? { left: '25%' } : { top: '25%' }) : (isVertical ? { left: '50%' } : { top: '50%' })}
      />

      {/* Normally-Closed terminal (`nc`) for SPDT — bidirectional */}
      {isSpdt && (
        <>
          <Handle
            type="source"
            position={outPos}
            id="nc"
            className="w-2 h-2 bg-emerald-500 !border-0"
            style={isVertical ? { left: '75%' } : { top: '75%' }}
          />
          <Handle
            type="target"
            position={outPos}
            id="nc"
            className="w-2 h-2 bg-emerald-500 !border-0"
            style={isVertical ? { left: '75%' } : { top: '75%' }}
          />
        </>
      )}
    </div>
  );
}
