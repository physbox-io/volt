import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import type { NodePropertiesProps } from './registry';
import { SchematicLabel } from './schematic';
import { NumberInput } from '@physbox-io/ui';
import { useDesignator } from './designatorContext';
import { CRYSTAL_PRESETS, resolveCrystalBvd } from '../../utils/netlist/parts/crystal';
import { formatHz } from '../../utils/analysisResults';

type CrystalData = Record<string, unknown>;

export function CrystalProperties({ node, updateData }: NodePropertiesProps) {
  const d = (node.data ?? {}) as CrystalData;
  const bvd = resolveCrystalBvd(d);

  return (
    <div className="space-y-2.5 text-xs">
      <div>
        <label className="block font-medium text-gray-700 mb-1">Frequency Preset</label>
        <select
          value={String(d.preset ?? '')}
          onChange={e => {
            const p = CRYSTAL_PRESETS.find(x => x.id === e.target.value);
            if (p) {
              updateData('preset', p.id);
              updateData('frequency', p.freqHz);
              updateData('q', p.q);
              updateData('rm', p.rm);
            }
          }}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        >
          <option value="">Custom</option>
          {CRYSTAL_PRESETS.map(p => (
            <option key={p.id} value={p.id}>{p.label} (Q={p.q})</option>
          ))}
        </select>
      </div>
      <div>
        <label className="block font-medium text-gray-700 mb-1">Resonant Frequency (Hz)</label>
        <NumberInput
          step={1000}
          value={bvd.freqHz}
          onChange={v => updateData('frequency', v)}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        />
      </div>
      <div>
        <label className="block font-medium text-gray-700 mb-1">Quality Factor (Q)</label>
        <NumberInput
          step={1000}
          value={bvd.q}
          onChange={v => updateData('q', v)}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        />
      </div>
    </div>
  );
}

export function CrystalNode({ id, data, selected }: NodeProps<Node<CrystalData>>) {
  const designator = useDesignator(id, 'crystal', typeof data.name === 'string' ? data.name : undefined);
  const bvd = resolveCrystalBvd(data);

  return (
    <div className="schematic-node flex items-center justify-center relative select-none w-[36px] h-[32px]">
      <Handle type="target" position={Position.Left} id="in" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />
      <Handle type="source" position={Position.Left} id="in" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />

      <svg
        width={36}
        height={32}
        viewBox="0 0 36 32"
        fill="none"
        stroke={selected ? '#3b82f6' : 'currentColor'}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`text-slate-700 dark:text-slate-200 ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        <path d="M 0 16 H 10" />
        <path d="M 10 8 V 24" strokeWidth="1.8" />
        <rect x="14" y="6" width="8" height="20" rx="1" />
        <path d="M 26 8 V 24" strokeWidth="1.8" />
        <path d="M 26 16 H 36" />
      </svg>

      <SchematicLabel placement="below" name={designator} value={formatHz(bvd.freqHz)} />

      <Handle type="source" position={Position.Right} id="out" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />
      <Handle type="target" position={Position.Right} id="out" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />
    </div>
  );
}
