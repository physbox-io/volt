import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import type { PllNodeData } from '../../types/nodes';
import { DEVICE_CARD_DARK } from './schematicStyle';
import { useDesignator } from './designatorContext';

export function PllProperties({ node, updateData }: NodePropertiesProps) {
  const d = (node.data ?? {}) as PllNodeData;
  const pdMode = d.pdMode === 'pfd' ? 'pfd' : 'xor';

  return (
    <div className="space-y-2.5 text-xs">
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">Phase Detector Mode</label>
        <select
          value={pdMode}
          onChange={e => updateData('pdMode', e.target.value)}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
        >
          <option value="xor">XOR (Type I, CD4046 PC1)</option>
          <option value="pfd">PFD (Type II, Phase-Frequency)</option>
        </select>
      </div>
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">VCO Min Frequency (Hz)</label>
        <NumberInput
          step={100}
          value={Number(d.fMin ?? 500)}
          onChange={v => updateData('fMin', Math.max(1, v))}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">VCO Max Frequency (Hz)</label>
        <NumberInput
          step={500}
          value={Number(d.fMax ?? 5000)}
          onChange={v => updateData('fMax', Math.max(2, v))}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">Divider Ratio (N)</label>
        <NumberInput
          step={1}
          value={Number(d.divideN ?? 1)}
          onChange={v => updateData('divideN', Math.max(1, Math.round(v)))}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">Supply / Logic High (V)</label>
        <NumberInput
          step={0.5}
          value={Number(d.vdd ?? 5)}
          onChange={v => updateData('vdd', Math.max(0.5, v))}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
    </div>
  );
}

export function PllNode({ id, data, selected }: NodeProps<Node<PllNodeData>>) {
  const designator = useDesignator(id, 'pll', data?.name);
  const modeTag = data?.pdMode === 'pfd' ? 'PFD' : 'XOR';

  return (
    <div
      className={`${DEVICE_CARD_DARK} px-2 pt-1 pb-2.5 w-[112px] flex flex-col relative select-none ${
        selected ? 'ring-2 ring-blue-500' : ''
      }`}
    >
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3 h-1.5 bg-slate-900 rounded-b-full" />

      <div className="h-5 flex items-end justify-center gap-1 font-mono text-[9px] tracking-wide leading-none pb-1">
        <span className="text-slate-400 font-medium">{designator}</span>
        <span className="text-slate-100 font-semibold">CD4046</span>
      </div>
      <div className="text-center font-mono text-[7.5px] text-emerald-400/90 leading-none mb-1">
        PLL · {modeTag}
      </div>

      <div className="flex justify-between w-full">
        {/* Left pins: ref, sig_in, vco_in */}
        <div className="flex flex-col">
          <div className="flex items-center h-4 relative">
            <Handle type="target" position={Position.Left} id="ref" className="w-2.5 h-2.5 bg-emerald-500 !border-0 !-left-2" />
            <Handle type="source" position={Position.Left} id="ref" className="w-2.5 h-2.5 bg-emerald-500 !border-0 !-left-2" />
            <span className="text-slate-300 font-mono text-[7.5px] ml-1">REF</span>
          </div>
          <div className="flex items-center h-4 relative">
            <Handle type="target" position={Position.Left} id="sig_in" className="w-2.5 h-2.5 bg-amber-500 !border-0 !-left-2" />
            <Handle type="source" position={Position.Left} id="sig_in" className="w-2.5 h-2.5 bg-amber-500 !border-0 !-left-2" />
            <span className="text-slate-300 font-mono text-[7.5px] ml-1">SIG</span>
          </div>
          <div className="flex items-center h-4 relative">
            <Handle type="target" position={Position.Left} id="vco_in" className="w-2.5 h-2.5 bg-sky-400 !border-0 !-left-2" />
            <Handle type="source" position={Position.Left} id="vco_in" className="w-2.5 h-2.5 bg-sky-400 !border-0 !-left-2" />
            <span className="text-slate-300 font-mono text-[7.5px] ml-1">VCO_IN</span>
          </div>
        </div>

        {/* Right pins: pc_out, vco_out */}
        <div className="flex flex-col items-end justify-around">
          <div className="flex items-center justify-end h-4 relative">
            <span className="text-slate-300 font-mono text-[7.5px] mr-1">PC</span>
            <Handle type="source" position={Position.Right} id="pc_out" className="w-2.5 h-2.5 bg-purple-400 !border-0 !-right-2" />
            <Handle type="target" position={Position.Right} id="pc_out" className="w-2.5 h-2.5 bg-purple-400 !border-0 !-right-2" />
          </div>
          <div className="flex items-center justify-end h-4 relative">
            <span className="text-slate-300 font-mono text-[7.5px] mr-1">VCO</span>
            <Handle type="source" position={Position.Right} id="vco_out" className="w-2.5 h-2.5 bg-blue-500 !border-0 !-right-2" />
            <Handle type="target" position={Position.Right} id="vco_out" className="w-2.5 h-2.5 bg-blue-500 !border-0 !-right-2" />
          </div>
        </div>
      </div>

      {/* Bottom pin: gnd */}
      <div className="text-center font-mono text-[7px] text-slate-400 leading-none mt-1">GND</div>
      <Handle type="target" position={Position.Bottom} id="gnd" className="w-2.5 h-2.5 bg-slate-400 !border-0" style={{ left: '50%' }} />
      <Handle type="source" position={Position.Bottom} id="gnd" className="w-2.5 h-2.5 bg-slate-400 !border-0" style={{ left: '50%' }} />
    </div>
  );
}
