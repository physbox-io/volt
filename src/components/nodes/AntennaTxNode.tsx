import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import type { NodePropertiesProps } from './registry';
import { SchematicLabel } from './schematic';
import { NumberInput } from '@physbox-io/ui';
import { useDesignator } from './designatorContext';
import { ON_PCB_ANTENNA_SPECS, getOnPcbAntennaSpec } from '../../utils/netlist/parts/rfLoad';

type AntennaTxData = Record<string, unknown>;

export function AntennaTxProperties({ node, updateData }: NodePropertiesProps) {
  const d = (node.data ?? {}) as AntennaTxData;
  const r = Number(d.resistance ?? 50);
  const x = Number(d.reactance ?? 0);
  const antType = String(d.antennaType ?? 'coax_50');
  const spec = getOnPcbAntennaSpec(antType);

  return (
    <div className="space-y-2.5 text-xs">
      <div>
        <label className="block font-medium text-gray-700 mb-1">Antenna Type / PCB Footprint</label>
        <select
          value={antType}
          onChange={e => updateData('antennaType', e.target.value)}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        >
          {ON_PCB_ANTENNA_SPECS.map(s => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        {spec && <div className="text-[10px] text-gray-400 mt-1">{spec.description}</div>}
      </div>

      {antType.startsWith('pcb_') && (
        <div>
          <label className="block font-medium text-gray-700 mb-1">Antenna Frequency (Hz)</label>
          <NumberInput
            step={1e6}
            value={Number(d.antennaFreqHz ?? spec?.resonantFreqHz ?? 2.44e9)}
            onChange={v => updateData('antennaFreqHz', v)}
            className="w-full text-xs border border-gray-300 rounded px-2 py-1"
          />
          <div className="text-[10px] text-gray-400 mt-0.5">Synthesizes FR-4 copper trace dimensions & resonant impedance at any frequency</div>
        </div>
      )}

      <div>
        <label className="block font-medium text-gray-700 mb-1">Radiation Resistance R (Ω)</label>
        <NumberInput
          step={5}
          value={Number.isFinite(r) ? r : 50}
          onChange={v => updateData('resistance', v)}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        />
      </div>

      <div>
        <label className="block font-medium text-gray-700 mb-1">Series Reactance X (Ω)</label>
        <NumberInput
          step={5}
          value={Number.isFinite(x) ? x : 0}
          onChange={v => updateData('reactance', v)}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        />
      </div>
    </div>
  );
}

export function AntennaTxNode({ id, data, selected }: NodeProps<Node<AntennaTxData>>) {
  const designator = useDesignator(id, 'antenna_tx', typeof data.name === 'string' ? data.name : undefined);
  const r = Number(data.resistance ?? 50);
  const antType = typeof data.antennaType === 'string' ? data.antennaType : 'coax_50';
  const spec = getOnPcbAntennaSpec(antType);
  const powerDbm = typeof data.rfPowerDbm === 'number' ? `${data.rfPowerDbm.toFixed(1)}dBm` : null;

  return (
    <div className="schematic-node flex items-center justify-center relative select-none w-[64px] h-[48px]">
      <Handle type="target" position={Position.Left} id="in" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />
      <Handle type="source" position={Position.Left} id="in" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />

      <Handle type="target" position={Position.Bottom} id="gnd" className="w-2 h-2 bg-slate-500 !border-0" style={{ left: '50%' }} />
      <Handle type="source" position={Position.Bottom} id="gnd" className="w-2 h-2 bg-slate-500 !border-0" style={{ left: '50%' }} />

      <svg
        width={64}
        height={48}
        viewBox="0 0 64 48"
        fill="none"
        stroke={selected ? '#3b82f6' : 'currentColor'}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`text-slate-700 dark:text-slate-200 ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        <path d="M 0 24 H 28" />
        <path d="M 28 24 V 48" />
        <path d="M 28 24 V 8" />
        <path d="M 18 8 L 28 18 L 38 8" />
        {/* Radiating waves */}
        <path d="M 42 10 Q 48 16 42 22" strokeWidth="1.2" opacity="0.8" />
        <path d="M 48 6 Q 56 16 48 26" strokeWidth="1.2" opacity="0.6" />
      </svg>

      <SchematicLabel
        placement="below"
        name={designator}
        value={powerDbm ?? (spec && spec.id !== 'coax_50' ? spec.name : `${r}Ω TX`)}
      />
    </div>
  );
}
