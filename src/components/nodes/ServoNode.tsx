import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import type { ServoNodeData } from '../../types/nodes';
import { DEVICE_CARD, pinRow } from './schematicStyle';
import { SchematicLabel } from './schematic';
import { useDesignator } from './designatorContext';

export function ServoProperties({ node, updateData }: NodePropertiesProps) {
  const minPulseMs = Number.isFinite(node.data.minPulseMs as number) ? (node.data.minPulseMs as number) : 1.0;
  const maxPulseMs = Number.isFinite(node.data.maxPulseMs as number) ? (node.data.maxPulseMs as number) : 2.0;
  const angle = typeof node.data.servoAngleDeg === 'number' ? node.data.servoAngleDeg : null;

  return (
    <>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-400 mb-1">
          Min Pulse Width (0°, ms)
        </label>
        <NumberInput
          min={0.3}
          max={2.0}
          step={0.1}
          value={minPulseMs}
          onChange={v => updateData('minPulseMs', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
        />
      </div>

      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-400 mb-1">
          Max Pulse Width (180°, ms)
        </label>
        <NumberInput
          min={1.0}
          max={3.5}
          step={0.1}
          value={maxPulseMs}
          onChange={v => updateData('maxPulseMs', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
        />
      </div>

      <div className="mb-2 text-[11px] font-mono text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/70 rounded px-2 py-1.5 flex justify-between">
        <span>Decoded Angle</span>
        <span className="font-bold text-emerald-600 dark:text-emerald-400">
          {angle !== null ? `${angle.toFixed(1)}°` : '—'}
        </span>
      </div>
      <div className="text-[10px] text-gray-400">
        Connect 5V to VCC, GND to ground, and 50 Hz PWM (1–2 ms pulse) to PWM.
      </div>
    </>
  );
}

const SERVO_PINS = [
  { id: 'vcc', label: 'VCC', color: 'bg-red-500', y: 16 },
  { id: 'gnd', label: 'GND', color: 'bg-slate-800 dark:bg-slate-400', y: 36 },
  { id: 'pwm', label: 'PWM', color: 'bg-amber-500', y: 56 },
] as const;

export function ServoNode({ id, data, selected }: NodeProps<Node<ServoNodeData>>) {
  const designator = useDesignator(id, 'servo', data?.name);
  const angle = typeof data.servoAngleDeg === 'number' && Number.isFinite(data.servoAngleDeg)
    ? Math.max(0, Math.min(180, data.servoAngleDeg))
    : 90;

  // Map 0..180° so 90° points straight up, 0° points left, 180° points right.
  const hornRotationDeg = angle - 90;

  return (
    <div
      className={`${DEVICE_CARD} relative flex items-center pl-4 pr-2 py-1 select-none w-[104px] h-[72px] ${
        selected ? '!border-blue-500 shadow-[0_0_6px_rgba(59,130,246,0.45)]' : ''
      }`}
    >
      {SERVO_PINS.map(pin => (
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
            className="absolute left-1.5 text-[7px] font-mono font-semibold text-slate-500 dark:text-slate-400 leading-none pointer-events-none"
            style={{ top: `${pin.y - 5}px` }}
          >
            {pin.label}
          </span>
        </span>
      ))}

      {/* Rotating servo horn graphic */}
      <div className="ml-auto flex flex-col items-center justify-center">
        <svg width="46" height="46" viewBox="0 0 46 46" fill="none">
          {/* Housing arc scale (0° to 180°) */}
          <path
            d="M 8 25 A 15 15 0 0 1 38 25"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeDasharray="2 2"
            className="text-slate-300 dark:text-slate-600"
          />
          {/* Servo hub */}
          <circle
            cx="23"
            cy="25"
            r="9"
            stroke="currentColor"
            strokeWidth="1.4"
            className="fill-slate-100 dark:fill-slate-800 text-slate-600 dark:text-slate-300"
          />
          {/* Rotating horn */}
          <g transform={`rotate(${hornRotationDeg} 23 25)`}>
            <path
              d="M 20 25 L 21.5 7 A 1.5 1.5 0 0 1 24.5 7 L 26 25 Z"
              className="fill-emerald-500 stroke-emerald-700 dark:stroke-emerald-300"
              strokeWidth="1"
            />
            <circle cx="23" cy="11" r="1.1" className="fill-white" />
            <circle cx="23" cy="25" r="2.8" className="fill-slate-700 dark:fill-slate-200" />
          </g>
        </svg>
        <span className="text-[8px] font-mono font-bold text-slate-600 dark:text-slate-300 -mt-1.5">
          {Math.round(angle)}°
        </span>
      </div>

      <SchematicLabel placement="above" name={designator} value="SERVO" />
    </div>
  );
}
