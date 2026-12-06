import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import type { NodePropertiesProps } from './registry';
import { SchematicLabel } from './schematic';
import { useDesignator } from './designatorContext';
import { VARACTOR_MODELS, resolveVaractorParams } from '../../utils/deviceModels';

type VaractorData = Record<string, unknown>;

export function VaractorProperties({ node, updateData }: NodePropertiesProps) {
  const d = (node.data ?? {}) as VaractorData;
  const model = String(d.model ?? 'bb105');
  const resolved = resolveVaractorParams(d);

  return (
    <div className="space-y-2 text-xs">
      <div>
        <label className="block font-medium text-gray-700 mb-1">Varactor Model</label>
        <select
          value={model}
          onChange={e => updateData('model', e.target.value)}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        >
          {VARACTOR_MODELS.map(m => (
            <option key={m.id} value={m.id}>{m.name} (Cjo={m.cjo})</option>
          ))}
        </select>
      </div>
      <div className="text-[10px] text-gray-500">
        Cjo={resolved.cjo}, Vj={resolved.vj}V, M={resolved.m}, Rs={resolved.rs}Ω
      </div>
    </div>
  );
}

export function VaractorNode({ id, data, selected }: NodeProps<Node<VaractorData>>) {
  const designator = useDesignator(id, 'varactor', typeof data.name === 'string' ? data.name : undefined);
  const modelLabel = String(data.model ?? 'BB105').toUpperCase();

  return (
    <div className="schematic-node flex items-center justify-center relative select-none w-[40px] h-[24px]">
      <Handle type="target" position={Position.Left} id="anode" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />
      <Handle type="source" position={Position.Left} id="anode" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />

      <svg
        width={40}
        height={24}
        viewBox="0 0 40 24"
        fill="none"
        stroke={selected ? '#3b82f6' : 'currentColor'}
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`text-slate-700 dark:text-slate-200 ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        <path d="M 0 12 H 12" />
        <path d="M 12 6 L 20 12 L 12 18 Z" fill={selected ? '#3b82f6' : 'currentColor'} />
        {/* Double capacitor plates at cathode */}
        <path d="M 21 5 V 19" strokeWidth="1.8" />
        <path d="M 25 5 V 19" strokeWidth="1.8" />
        <path d="M 25 12 H 40" />
      </svg>

      <SchematicLabel placement="below" name={designator} value={modelLabel} />

      <Handle type="source" position={Position.Right} id="cathode" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />
      <Handle type="target" position={Position.Right} id="cathode" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />
    </div>
  );
}
