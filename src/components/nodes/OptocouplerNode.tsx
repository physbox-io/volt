import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import { SchematicLabel } from './schematic';
import { STROKE } from './schematicStyle';
import type { OptocouplerNodeData } from '../../types/nodes';
import { useDesignator } from './designatorContext';

const OPTO_PRESETS: Record<string, { ctr: number; vLed: number }> = {
  PC817: { ctr: 100, vLed: 1.2 },
  '4N25': { ctr: 50, vLed: 1.3 },
  '4N35': { ctr: 100, vLed: 1.3 },
  TLP521: { ctr: 100, vLed: 1.15 },
};

export function OptocouplerProperties({ node, updateData }: NodePropertiesProps) {
  const model = (node.data.optoModel as string) || 'PC817';

  return (
    <>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Model</label>
        <select
          value={model}
          onChange={e => {
            const next = e.target.value;
            updateData('optoModel', next);
            const preset = OPTO_PRESETS[next];
            if (preset) {
              updateData('ctr', preset.ctr);
              updateData('vLed', preset.vLed);
              updateData('label', next);
            }
          }}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        >
          <option value="PC817">PC817 (CTR 100%)</option>
          <option value="4N25">4N25 (CTR 50%)</option>
          <option value="4N35">4N35 (CTR 100%)</option>
          <option value="TLP521">TLP521 (CTR 100%)</option>
          <option value="custom">Custom</option>
        </select>
      </div>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">CTR (%)</label>
        <NumberInput
          step={10}
          min={1}
          value={Number.isFinite(node.data.ctr as number) ? (node.data.ctr as number) : 100}
          onChange={v => updateData('ctr', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">LED Forward Drop (V)</label>
        <NumberInput
          step={0.05}
          min={0.5}
          value={Number.isFinite(node.data.vLed as number) ? (node.data.vLed as number) : 1.2}
          onChange={v => updateData('vLed', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
    </>
  );
}

export function OptocouplerNode({ id, data, selected }: NodeProps<Node<OptocouplerNodeData>>) {
  const designator = useDesignator(id, 'optocoupler', data.name);
  const label = data.label || data.optoModel || 'PC817';

  return (
    <div className="schematic-node flex items-center justify-center relative select-none w-[64px] h-[48px]">
      {/* Input LED terminals (Left) — bidirectional target + source */}
      <Handle type="target" position={Position.Left} id="anode" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '25%' }} />
      <Handle type="source" position={Position.Left} id="anode" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '25%' }} />
      <Handle type="target" position={Position.Left} id="cathode" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '75%' }} />
      <Handle type="source" position={Position.Left} id="cathode" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '75%' }} />

      {/* Output phototransistor terminals (Right) — bidirectional target + source */}
      <Handle type="target" position={Position.Right} id="collector" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '25%' }} />
      <Handle type="source" position={Position.Right} id="collector" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '25%' }} />
      <Handle type="target" position={Position.Right} id="emitter" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '75%' }} />
      <Handle type="source" position={Position.Right} id="emitter" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '75%' }} />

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
        {/* Package outline */}
        <rect x="8" y="3" width="48" height="42" rx="3" strokeWidth={STROKE.hair} />

        {/* Input LED (left) */}
        <path d="M 0 12 H 18 V 18" />
        <path d="M 13 18 H 23 L 18 28 Z" fill="currentColor" />
        <path d="M 13 28 H 23" strokeWidth={STROKE.bold * 0.8} />
        <path d="M 18 28 V 36 H 0" />

        {/* Optical coupling arrows */}
        <path d="M 27 19 L 35 19" strokeWidth={STROKE.hair} />
        <path d="M 33 17 L 36 19 L 33 21" strokeWidth={STROKE.hair} />
        <path d="M 27 27 L 35 27" strokeWidth={STROKE.hair} />
        <path d="M 33 25 L 36 27 L 33 29" strokeWidth={STROKE.hair} />

        {/* Output NPN phototransistor (right) */}
        <path d="M 42 16 V 32" strokeWidth={STROKE.bold} />
        <path d="M 42 20 L 50 12 H 64" />
        <path d="M 42 28 L 50 36 H 64" />
        {/* Emitter arrow */}
        <path d="M 46 35 L 50 36 L 49 32" strokeWidth={STROKE.hair} fill="currentColor" />
      </svg>

      <SchematicLabel placement="below" name={designator} value={label} />
    </div>
  );
}
