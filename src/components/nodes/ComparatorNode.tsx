import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import type { ComparatorNodeData } from '../../types/nodes';
import { useDesignator } from './designatorContext';

const COMPARATOR_MODELS: { id: string; label: string; outputStage: 'open-collector' | 'push-pull'; hysteresisMv: number }[] = [
  { id: 'lm393', label: 'LM393 (Open-Collector Dual)', outputStage: 'open-collector', hysteresisMv: 5 },
  { id: 'lm339', label: 'LM339 (Open-Collector Quad)', outputStage: 'open-collector', hysteresisMv: 5 },
  { id: 'tlv3501', label: 'TLV3501 (Fast Push-Pull)', outputStage: 'push-pull', hysteresisMv: 6 },
  { id: 'ideal', label: 'Ideal Comparator (Push-Pull)', outputStage: 'push-pull', hysteresisMv: 1 },
];

export function ComparatorProperties({ node, updateData }: NodePropertiesProps) {
  const d = (node.data ?? {}) as ComparatorNodeData;
  const model = d.model || 'lm393';
  const defaultStage = model === 'tlv3501' || model === 'ideal' ? 'push-pull' : 'open-collector';
  const outputStage = d.outputStage ?? defaultStage;

  const handleModelChange = (nextModel: string) => {
    updateData('model', nextModel);
    const preset = COMPARATOR_MODELS.find(m => m.id === nextModel);
    if (preset) {
      updateData('outputStage', preset.outputStage);
      updateData('hysteresisMv', preset.hysteresisMv);
      updateData('label', preset.id.toUpperCase());
    }
  };

  return (
    <div className="space-y-2.5 text-xs">
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">Comparator Model</label>
        <select
          value={model}
          onChange={e => handleModelChange(e.target.value)}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
        >
          {COMPARATOR_MODELS.map(m => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">Output Stage</label>
        <select
          value={outputStage}
          onChange={e => updateData('outputStage', e.target.value)}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
        >
          <option value="open-collector">Open-Collector (Needs Pull-Up)</option>
          <option value="push-pull">Push-Pull (Rail-to-Rail)</option>
        </select>
      </div>
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">Hysteresis (mV)</label>
        <NumberInput
          step={1}
          value={Number(d.hysteresisMv ?? 5)}
          onChange={v => updateData('hysteresisMv', Math.max(0, v))}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">Default High Voltage (V)</label>
        <NumberInput
          step={0.5}
          value={Number(d.vHigh ?? 5)}
          onChange={v => updateData('vHigh', Math.max(0.5, v))}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
    </div>
  );
}

export function ComparatorNode({ id, data, selected }: NodeProps<Node<ComparatorNodeData>>) {
  const designator = useDesignator(id, 'comparator', data?.name);
  const displayLabel = data?.label || (data?.model ? data.model.toUpperCase() : 'LM393');

  return (
    <div className="schematic-node bg-transparent w-[80px] h-[80px] relative flex items-center justify-center select-none">
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 100 100"
        style={{ overflow: 'visible' }}
        className={`absolute top-0 left-0 transition-all ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        {/* Leads */}
        <g
          className="stroke-slate-700 dark:stroke-slate-200 transition-colors"
          style={{ stroke: selected ? '#3b82f6' : undefined }}
          strokeWidth="1.75"
          strokeLinecap="round"
        >
          {/* Non-inverting input (+) */}
          <path d="M -4 30 H 10" />
          {/* Inverting input (-) */}
          <path d="M -4 70 H 10" />
          {/* Output */}
          <path d="M 90 50 H 104" />
          {/* VCC */}
          <path d="M 50 -4 V 30" />
          {/* VEE */}
          <path d="M 50 70 V 104" />
        </g>

        <polygon
          points="10,10 10,90 90,50"
          className="fill-white dark:fill-slate-900 stroke-slate-700 dark:stroke-slate-200 transition-colors"
          style={{ stroke: selected ? '#3b82f6' : undefined }}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />

        {/* Hysteresis glyph inside comparator triangle */}
        <path
          d="M 54 57 H 62 L 66 43 H 72 M 60 57 L 64 43"
          fill="none"
          strokeWidth="1.2"
          className="stroke-slate-500 dark:stroke-slate-400"
        />

        <text x="24" y="35" textAnchor="middle" fontSize="11" fontWeight="bold" className="fill-slate-700 dark:fill-slate-200 font-sans">+</text>
        <text x="24" y="75" textAnchor="middle" fontSize="11" fontWeight="bold" className="fill-slate-700 dark:fill-slate-200 font-sans">−</text>
        <text x="38" y="46" textAnchor="middle" fontSize="8.5" fontWeight="600" className="fill-slate-500 dark:fill-slate-400 font-mono">{designator}</text>
        <text x="38" y="58" textAnchor="middle" fontSize="8" fontWeight="bold" className="fill-slate-700 dark:fill-slate-200 font-sans">{displayLabel}</text>
      </svg>

      {/* Non-inverting input */}
      <Handle type="target" position={Position.Left} id="in_pos" className="w-2.5 h-2.5 bg-emerald-500 !border-0 !top-[30%]" />
      <Handle type="source" position={Position.Left} id="in_pos" className="w-2.5 h-2.5 bg-emerald-500 !border-0 !top-[30%]" />

      {/* Inverting input */}
      <Handle type="target" position={Position.Left} id="in_neg" className="w-2.5 h-2.5 bg-emerald-500 !border-0 !top-[70%]" />
      <Handle type="source" position={Position.Left} id="in_neg" className="w-2.5 h-2.5 bg-emerald-500 !border-0 !top-[70%]" />

      {/* Output */}
      <Handle type="source" position={Position.Right} id="out" className="w-2.5 h-2.5 bg-blue-500 !border-0 !top-[50%]" />
      <Handle type="target" position={Position.Right} id="out" className="w-2.5 h-2.5 bg-blue-500 !border-0 !top-[50%]" />

      {/* Power rails */}
      <Handle type="target" position={Position.Top} id="vcc" className="w-2.5 h-2.5 bg-rose-500 !border-0 !left-[50%]" />
      <Handle type="source" position={Position.Top} id="vcc" className="w-2.5 h-2.5 bg-rose-500 !border-0 !left-[50%]" />

      <Handle type="target" position={Position.Bottom} id="vee" className="w-2.5 h-2.5 bg-slate-500 !border-0 !left-[50%]" />
      <Handle type="source" position={Position.Bottom} id="vee" className="w-2.5 h-2.5 bg-slate-500 !border-0 !left-[50%]" />
    </div>
  );
}
