import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import type { NodePropertiesProps } from './registry';
import { SchematicLabel } from './schematic';
import { useDesignator } from './designatorContext';
import { JFET_NJF_MODELS, JFET_PJF_MODELS, resolveJfetParams } from '../../utils/deviceModels';

type JfetData = Record<string, unknown>;

export function JfetProperties({ node, updateData }: NodePropertiesProps) {
  const polarity: 'njf' | 'pjf' = node.type === 'pjf' ? 'pjf' : 'njf';
  const models = polarity === 'njf' ? JFET_NJF_MODELS : JFET_PJF_MODELS;
  const d = (node.data ?? {}) as JfetData;
  const model = String(d.model ?? (polarity === 'njf' ? 'j310' : '2n5460'));
  const resolved = resolveJfetParams(polarity, d);

  return (
    <div className="space-y-2 text-xs">
      <div>
        <label className="block font-medium text-gray-700 mb-1">JFET Model</label>
        <select
          value={model}
          onChange={e => updateData('model', e.target.value)}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        >
          {models.map(m => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </select>
      </div>
      <div className="text-[10px] text-gray-500">
        Vto={resolved.vto}V, Beta={resolved.beta}, Cgs={resolved.cgs}, Cgd={resolved.cgd}
      </div>
    </div>
  );
}

function JfetSymbol({ id, data, selected, polarity }: NodeProps<Node<JfetData>> & { polarity: 'njf' | 'pjf' }) {
  const designator = useDesignator(id, polarity, typeof data.name === 'string' ? data.name : undefined);
  const label = String(data.model ?? (polarity === 'njf' ? 'J310' : '2N5460')).toUpperCase();

  return (
    <div className="schematic-node flex items-center justify-center relative select-none w-[48px] h-[48px]">
      <Handle type="target" position={Position.Left} id="g" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />
      <Handle type="source" position={Position.Left} id="g" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />

      <Handle type="source" position={Position.Top} id="d" className="w-2 h-2 bg-emerald-500 !border-0" style={{ left: '32px' }} />
      <Handle type="target" position={Position.Top} id="d" className="w-2 h-2 bg-emerald-500 !border-0" style={{ left: '32px' }} />

      <Handle type="source" position={Position.Bottom} id="s" className="w-2 h-2 bg-emerald-500 !border-0" style={{ left: '32px' }} />
      <Handle type="target" position={Position.Bottom} id="s" className="w-2 h-2 bg-emerald-500 !border-0" style={{ left: '32px' }} />

      <svg
        width={48}
        height={48}
        viewBox="0 0 48 48"
        fill="none"
        stroke={selected ? '#3b82f6' : 'currentColor'}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`text-slate-700 dark:text-slate-200 ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
      >
        <circle cx="24" cy="24" r="16" strokeWidth="1.2" opacity="0.5" />
        {/* Channel bar */}
        <path d="M 22 12 V 36" strokeWidth="2.2" />
        {/* Drain & Source leads */}
        <path d="M 22 16 H 32 V 0" />
        <path d="M 22 32 H 32 V 48" />
        {/* Gate lead & arrow */}
        <path d="M 0 24 H 22" />
        {polarity === 'njf' ? (
          <path d="M 15 20 L 21 24 L 15 28 Z" fill={selected ? '#3b82f6' : 'currentColor'} />
        ) : (
          <path d="M 20 20 L 14 24 L 20 28 Z" fill={selected ? '#3b82f6' : 'currentColor'} />
        )}
      </svg>

      <SchematicLabel placement="right" name={designator} value={label} />
    </div>
  );
}

export function NjfNode(props: NodeProps<Node<JfetData>>) {
  return <JfetSymbol {...props} polarity="njf" />;
}

export function PjfNode(props: NodeProps<Node<JfetData>>) {
  return <JfetSymbol {...props} polarity="pjf" />;
}
