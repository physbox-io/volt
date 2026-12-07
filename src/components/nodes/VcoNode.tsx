import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import type { VcoNodeData } from '../../types/nodes';
import { SchematicLabel } from './schematic';
import { useDesignator } from './designatorContext';

export function VcoProperties({ node, updateData }: NodePropertiesProps) {
  const d = (node.data ?? {}) as VcoNodeData;
  const waveform = d.vcoWaveform === 'square' ? 'square' : 'sine';

  return (
    <div className="space-y-2.5 text-xs">
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">Center Frequency (Hz)</label>
        <NumberInput
          step={100}
          value={Number(d.fCenter ?? 1000)}
          onChange={v => updateData('fCenter', Math.max(0.1, v))}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">Sensitivity Kvco (Hz/V)</label>
        <NumberInput
          step={50}
          value={Number(d.kvco ?? 500)}
          onChange={v => updateData('kvco', v)}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">Min Freq (Hz)</label>
          <NumberInput
            step={10}
            value={Number(d.fMin ?? 10)}
            onChange={v => updateData('fMin', Math.max(0.1, v))}
            className="w-full text-xs border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
          />
        </div>
        <div>
          <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">Max Freq (Hz)</label>
          <NumberInput
            step={1000}
            value={Number(d.fMax ?? 100000)}
            onChange={v => updateData('fMax', Math.max(1, v))}
            className="w-full text-xs border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
          />
        </div>
      </div>
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">Output Waveform</label>
        <select
          value={waveform}
          onChange={e => updateData('vcoWaveform', e.target.value)}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
        >
          <option value="sine">Sine</option>
          <option value="square">Square</option>
        </select>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">Amplitude (V)</label>
          <NumberInput
            step={0.5}
            value={Number(d.amplitude ?? 2.5)}
            onChange={v => updateData('amplitude', v)}
            className="w-full text-xs border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
          />
        </div>
        <div>
          <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">DC Offset (V)</label>
          <NumberInput
            step={0.5}
            value={Number(d.dcOffset ?? 2.5)}
            onChange={v => updateData('dcOffset', v)}
            className="w-full text-xs border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
          />
        </div>
      </div>
    </div>
  );
}

export function VcoNode({ id, data, selected }: NodeProps<Node<VcoNodeData>>) {
  const designator = useDesignator(id, 'vco', data?.name);
  const fCenter = Number(data?.fCenter ?? 1000);
  const freqLabel = fCenter >= 1000 ? `${(fCenter / 1000).toFixed(fCenter % 1000 === 0 ? 0 : 1)}kHz` : `${fCenter}Hz`;

  return (
    <div className="schematic-node flex items-center justify-center relative select-none w-[64px] h-[56px]">
      {/* Left: vctrl */}
      <Handle type="target" position={Position.Left} id="vctrl" className="w-2.5 h-2.5 bg-amber-500 !border-0" style={{ top: '50%' }} />
      <Handle type="source" position={Position.Left} id="vctrl" className="w-2.5 h-2.5 bg-amber-500 !border-0" style={{ top: '50%' }} />

      {/* Right: out */}
      <Handle type="source" position={Position.Right} id="out" className="w-2.5 h-2.5 bg-blue-500 !border-0" style={{ top: '50%' }} />
      <Handle type="target" position={Position.Right} id="out" className="w-2.5 h-2.5 bg-blue-500 !border-0" style={{ top: '50%' }} />

      {/* Bottom: gnd */}
      <Handle type="target" position={Position.Bottom} id="gnd" className="w-2.5 h-2.5 bg-slate-500 !border-0" style={{ left: '50%' }} />
      <Handle type="source" position={Position.Bottom} id="gnd" className="w-2.5 h-2.5 bg-slate-500 !border-0" style={{ left: '50%' }} />

      <svg
        width={64}
        height={56}
        viewBox="0 0 64 56"
        fill="none"
        stroke={selected ? '#3b82f6' : 'currentColor'}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`text-slate-700 dark:text-slate-200 ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        {/* Leads */}
        <path d="M 0 28 H 10 M 54 28 H 64 M 32 46 V 56" />
        {/* Box body */}
        <rect x="10" y="8" width="44" height="38" rx="4" className="fill-white dark:fill-slate-900" />
        {/* Sine/VCO wave glyph */}
        <path d="M 19 29 Q 23 21 27 29 T 35 29 T 43 29" strokeWidth="1.4" />
        <text
          x="32"
          y="18"
          textAnchor="middle"
          fontSize="8"
          fontWeight="bold"
          stroke="none"
          className="fill-slate-700 dark:fill-slate-200 font-mono"
        >
          VCO
        </text>
      </svg>

      <SchematicLabel placement="belowRight" name={designator} value={freqLabel} />
    </div>
  );
}
