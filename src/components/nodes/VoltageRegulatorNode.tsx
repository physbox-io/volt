import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import type { VoltageRegulatorNodeData } from '../../types/nodes';
import { VREG_PRESETS } from '../../utils/netlist/parts/vreg';
import { SchematicLabel } from './schematic';
import { useDesignator } from './designatorContext';

export function VoltageRegulatorProperties({ node, updateData }: NodePropertiesProps) {
  const d = (node.data ?? {}) as VoltageRegulatorNodeData;
  const regModel = d.regModel || '7805';
  const preset = VREG_PRESETS[regModel] ?? VREG_PRESETS['7805'];

  const handleModelChange = (nextModel: string) => {
    updateData('regModel', nextModel);
    const p = VREG_PRESETS[nextModel];
    if (p) {
      updateData('vOut', p.vOut);
      updateData('vDropout', p.vDropout);
      updateData('iLimit', p.iLimit);
      updateData('label', p.label);
    }
  };

  return (
    <div className="space-y-2.5 text-xs">
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">Regulator Model</label>
        <select
          value={regModel}
          onChange={e => handleModelChange(e.target.value)}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
        >
          <option value="7805">7805 (+5.0V, 2.0V dropout)</option>
          <option value="7812">7812 (+12.0V, 2.0V dropout)</option>
          <option value="ams1117_3v3">AMS1117-3.3 (+3.3V LDO, 1.1V dropout)</option>
          <option value="lm317">LM317 (Adjustable, 1.25V ref)</option>
          <option value="custom">Custom</option>
        </select>
      </div>
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">
          {regModel === 'lm317' ? 'Reference Voltage (V)' : 'Output Voltage (V)'}
        </label>
        <NumberInput
          step={0.1}
          value={Number(d.vOut ?? preset.vOut)}
          onChange={v => {
            updateData('vOut', Math.max(0.1, v));
            updateData('regModel', 'custom');
          }}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">Dropout Voltage (V)</label>
        <NumberInput
          step={0.1}
          value={Number(d.vDropout ?? preset.vDropout)}
          onChange={v => {
            updateData('vDropout', Math.max(0, v));
            updateData('regModel', 'custom');
          }}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div>
        <label className="block font-medium text-gray-700 dark:text-slate-300 mb-1">Current Limit (A)</label>
        <NumberInput
          step={0.1}
          value={Number(d.iLimit ?? preset.iLimit)}
          onChange={v => {
            updateData('iLimit', Math.max(0.01, v));
            updateData('regModel', 'custom');
          }}
          className="w-full text-xs border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
    </div>
  );
}

export function VoltageRegulatorNode({ id, data, selected }: NodeProps<Node<VoltageRegulatorNodeData>>) {
  const designator = useDesignator(id, 'vreg', data?.name);
  const regModel = data?.regModel || '7805';
  const preset = VREG_PRESETS[regModel];
  const displayLabel = data?.label || preset?.label || `${Number(data?.vOut ?? 5).toFixed(1)}V`;
  const bottomPinLabel = regModel === 'lm317' ? 'ADJ' : 'GND';

  return (
    <div className="schematic-node flex items-center justify-center relative select-none w-[72px] h-[56px]">
      {/* Left: in */}
      <Handle type="target" position={Position.Left} id="in" className="w-2.5 h-2.5 bg-rose-500 !border-0" style={{ top: '42%' }} />
      <Handle type="source" position={Position.Left} id="in" className="w-2.5 h-2.5 bg-rose-500 !border-0" style={{ top: '42%' }} />

      {/* Right: out */}
      <Handle type="source" position={Position.Right} id="out" className="w-2.5 h-2.5 bg-emerald-500 !border-0" style={{ top: '42%' }} />
      <Handle type="target" position={Position.Right} id="out" className="w-2.5 h-2.5 bg-emerald-500 !border-0" style={{ top: '42%' }} />

      {/* Bottom: gnd (or ADJ visually for LM317) */}
      <Handle type="target" position={Position.Bottom} id="gnd" className="w-2.5 h-2.5 bg-slate-500 !border-0" style={{ left: '50%' }} />
      <Handle type="source" position={Position.Bottom} id="gnd" className="w-2.5 h-2.5 bg-slate-500 !border-0" style={{ left: '50%' }} />

      <svg
        width={72}
        height={52}
        viewBox="0 0 72 52"
        fill="none"
        stroke={selected ? '#3b82f6' : 'currentColor'}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`text-slate-700 dark:text-slate-200 ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        {/* Leads */}
        <path d="M 0 22 H 10 M 62 22 H 72 M 36 40 V 52" />
        {/* Regulator package body */}
        <rect x="10" y="6" width="52" height="34" rx="3" className="fill-white dark:fill-slate-900" />
        <text x="15" y="24" fontSize="7" stroke="none" className="fill-slate-500 dark:fill-slate-400 font-mono">IN</text>
        <text x="57" y="24" textAnchor="end" fontSize="7" stroke="none" className="fill-slate-500 dark:fill-slate-400 font-mono">OUT</text>
        <text x="36" y="36" textAnchor="middle" fontSize="7" stroke="none" className="fill-slate-500 dark:fill-slate-400 font-mono">{bottomPinLabel}</text>
        <text x="36" y="17" textAnchor="middle" fontSize="7.5" fontWeight="bold" stroke="none" className="fill-slate-700 dark:fill-slate-200 font-mono">
          VREG
        </text>
      </svg>

      <SchematicLabel placement="belowRight" name={designator} value={displayLabel} />
    </div>
  );
}
