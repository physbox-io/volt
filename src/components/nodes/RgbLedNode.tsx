import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import type { NodePropertiesProps } from './registry';
import type { RgbLedNodeData } from '../../types/nodes';
import { DEVICE_CARD, pinRow } from './schematicStyle';
import { SchematicLabel } from './schematic';
import { useDesignator } from './designatorContext';

export function RgbLedProperties({ node, updateData }: NodePropertiesProps) {
  const common = node.data.common === 'anode' ? 'anode' : 'cathode';
  const rPct = Math.round(Math.max(0, Math.min(1, Number(node.data.rBrightness) || 0)) * 100);
  const gPct = Math.round(Math.max(0, Math.min(1, Number(node.data.gBrightness) || 0)) * 100);
  const bPct = Math.round(Math.max(0, Math.min(1, Number(node.data.bBrightness) || 0)) * 100);

  return (
    <>
      <div className="mb-3">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
          Common Pin Polarity
        </label>
        <select
          value={common}
          onChange={e => updateData('common', e.target.value)}
          className="w-full text-xs border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
        >
          <option value="cathode">Common Cathode (Common → GND)</option>
          <option value="anode">Common Anode (Common → VCC)</option>
        </select>
      </div>

      <div className="mb-2 text-[11px] font-mono space-y-1 bg-slate-100 dark:bg-slate-800/70 rounded p-2">
        <div className="flex justify-between text-red-600 dark:text-red-400">
          <span>Red (Vf ≈ 2.0V)</span>
          <span>{rPct}%</span>
        </div>
        <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
          <span>Green (Vf ≈ 3.0V)</span>
          <span>{gPct}%</span>
        </div>
        <div className="flex justify-between text-blue-600 dark:text-blue-400">
          <span>Blue (Vf ≈ 3.2V)</span>
          <span>{bPct}%</span>
        </div>
      </div>
    </>
  );
}

const RGB_PINS = [
  { id: 'r', label: 'R', color: 'bg-red-500', y: 16 },
  { id: 'g', label: 'G', color: 'bg-emerald-500', y: 36 },
  { id: 'b', label: 'B', color: 'bg-blue-500', y: 56 },
] as const;

export function RgbLedNode({ id, data, selected }: NodeProps<Node<RgbLedNodeData>>) {
  const designator = useDesignator(id, 'rgb_led', data?.name);
  const common = data.common === 'anode' ? 'anode' : 'cathode';

  const r = Math.max(0, Math.min(1, Number(data.rBrightness) || 0));
  const g = Math.max(0, Math.min(1, Number(data.gBrightness) || 0));
  const b = Math.max(0, Math.min(1, Number(data.bBrightness) || 0));
  const maxIntensity = Math.max(r, g, b);

  const mixedColor =
    maxIntensity > 0.02
      ? `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`
      : '#cbd5e1';

  const glowStyle =
    maxIntensity > 0.02
      ? {
          backgroundColor: mixedColor,
          boxShadow: `0 0 ${10 + maxIntensity * 22}px ${mixedColor}`,
          opacity: 0.35 + maxIntensity * 0.65,
        }
      : { opacity: 0 };

  return (
    <div
      className={`${DEVICE_CARD} relative flex items-center justify-center pl-4 pr-2 py-1 select-none w-[76px] h-[72px] ${
        selected ? '!border-blue-500 shadow-[0_0_6px_rgba(59,130,246,0.45)]' : ''
      }`}
    >
      {/* Left R, G, B handles (bidirectional) */}
      {RGB_PINS.map(pin => (
        <span key={pin.id}>
          <Handle
            type="target"
            position={Position.Left}
            id={pin.id}
            className={`w-2.5 h-2.5 ${pin.color} !border-0`}
            style={{ top: pinRow(pin.y) }}
          />
          <Handle
            type="source"
            position={Position.Left}
            id={pin.id}
            className={`w-2.5 h-2.5 ${pin.color} !border-0`}
            style={{ top: pinRow(pin.y) }}
          />
          <span
            className="absolute left-1.5 text-[7px] font-mono font-bold text-slate-500 dark:text-slate-400 leading-none pointer-events-none"
            style={{ top: `${pin.y - 5}px` }}
          >
            {pin.label}
          </span>
        </span>
      ))}

      {/* Bottom common handle (bidirectional) */}
      <Handle
        type="target"
        position={Position.Bottom}
        id="common"
        className="w-2.5 h-2.5 bg-slate-600 dark:bg-slate-400 !border-0"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="common"
        className="w-2.5 h-2.5 bg-slate-600 dark:bg-slate-400 !border-0"
      />

      {/* Mixed-color glow halo */}
      <div
        className="absolute w-9 h-9 rounded-full pointer-events-none transition-all duration-75"
        style={{
          ...glowStyle,
          filter: 'blur(5px)',
          left: '58%',
          top: '46%',
          transform: 'translate(-50%, -50%)',
          zIndex: 0,
        }}
      />

      {/* Domed RGB LED body */}
      <div className="relative z-10 flex flex-col items-center ml-2">
        <div
          className="w-8 h-8 rounded-full border-2 border-slate-500 dark:border-slate-400 transition-colors"
          style={{
            background:
              maxIntensity > 0.02
                ? `radial-gradient(circle at 35% 35%, #ffffffaa, ${mixedColor} 65%)`
                : 'radial-gradient(circle at 35% 35%, #f8fafc, #94a3b8)',
          }}
        />
        <span className="text-[7px] font-mono font-semibold text-slate-500 dark:text-slate-400 mt-0.5 leading-none">
          {common === 'anode' ? 'CA' : 'CC'}
        </span>
      </div>

      <SchematicLabel placement="above" name={designator} value="RGB" />
    </div>
  );
}
