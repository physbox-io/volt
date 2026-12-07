import { Handle, Position, useReactFlow } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { AlertCircle } from 'lucide-react';
import type { NodePropertiesProps } from './registry';
import { useCallback } from 'react';
import { NumberInput } from '@physbox-io/ui';
import { DeviceField, SchematicLabel } from './schematic';
import { DEVICE_CARD, DEVICE_SCREEN, DEVICE_TITLE, STROKE } from './schematicStyle';
import { resolveOrientation } from './orientation';
import type { SignalGeneratorNodeData } from '../../types/nodes';
import { useDesignator } from './designatorContext';

export function SignalGeneratorProperties({ node, updateData, simLength }: NodePropertiesProps) {
  const waveform = (node.data.waveform as string) || 'sine';
  return (
    <>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Waveform</label>
        <select value={waveform} onChange={e => updateData('waveform', e.target.value)} className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1">
          <option value="sine">Sine</option>
          <option value="square">Square</option>
          <option value="triangle">Triangle</option>
          <option value="sawtooth">Sawtooth</option>
          <option value="pulse">Pulse</option>
        </select>
      </div>
      {(waveform === 'square' || waveform === 'pulse') && (
        <div className="mb-3">
          <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Duty Cycle (%)</label>
          <NumberInput min={1} max={99}
          value={Number.isFinite(node.data.dutyCycle as number) ? (node.data.dutyCycle as number) : 50}
          onChange={v => updateData('dutyCycle', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
        </div>
      )}
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Frequency (Hz)</label>
        {/*
          * NumberInput, so the box can be emptied and retyped: it holds its own
          * text while focused and reports a number only once one parses. The
          * raw field this replaced ran `parseInt('')` on a backspace and stored
          * the NaN, and a NaN frequency is not equal to itself — which sent the
          * canvas field into an unbounded re-render and took the app down.
          */}
        <NumberInput
          step="any"
          min={0}
          value={Number.isFinite(node.data.frequency as number) ? (node.data.frequency as number) : 1}
          onChange={v => updateData('frequency', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Amplitude (V)</label>
        <NumberInput
          step="any"
          value={Number.isFinite(node.data.amplitude as number) ? (node.data.amplitude as number) : 5}
          onChange={v => updateData('amplitude', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
      {((node.data.frequency as number) > 10000 && simLength > 0.5) && (
        <div className="mb-3 p-2 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded text-[10px] text-amber-800 dark:text-amber-200 flex items-start gap-2 shadow-sm animate-pulse">
          <AlertCircle size={14} className="mt-0.5 flex-shrink-0" />
          <span>Warning: High frequency with long duration may slow down simulation or lock UI. Consider reducing duration below 0.5s.</span>
        </div>
      )}
    </>
  );
}

const WAVEFORM_ORDER: Array<'sine' | 'square' | 'triangle' | 'sawtooth' | 'pulse'> = [
  'sine',
  'square',
  'triangle',
  'sawtooth',
  'pulse',
];

/** One cycle of the selected waveform, drawn to fill the node's screen area. */
function WaveformPath({ type }: { type: string }) {
  let d: string;
  switch (type) {
    case 'square':
      d = 'M 2 18 H 12 V 6 H 26 V 18 H 40 V 6 H 50 V 18 H 62';
      break;
    case 'triangle':
      d = 'M 2 12 L 12 4 L 32 20 L 52 4 L 62 12';
      break;
    case 'sawtooth':
      d = 'M 2 18 L 28 6 V 18 L 54 6 V 18 H 62';
      break;
    case 'pulse':
      d = 'M 2 18 H 12 V 6 H 18 V 18 H 42 V 6 H 48 V 18 H 62';
      break;
    default:
      d = 'M 2 12 C 8 2, 14 2, 20 12 S 32 22, 38 12 S 50 2, 56 12 L 62 12';
      break;
  }
  return (
    <path
      d={d}
      fill="none"
      strokeWidth={STROKE.line}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="stroke-slate-700 dark:stroke-slate-200"
    />
  );
}

export function SignalGeneratorNode({ id, data }: NodeProps<Node<SignalGeneratorNodeData>>) {
  const designator = useDesignator(id, 'signalgen', data?.name);
  const { isVertical } = resolveOrientation(data.orientation);
  const { setNodes } = useReactFlow();
  const type = data.waveform || 'sine';
  // `??`, not `||`: 0V and 0Hz are values someone can scrub to, and `||` sent
  // the field springing back to the default the moment it reached zero.
  const freq = Number.isFinite(data.frequency) ? (data.frequency as number) : 1;
  const amp = Number.isFinite(data.amplitude) ? (data.amplitude as number) : 5;

  const update = useCallback((patch: Partial<SignalGeneratorNodeData>) => {
    setNodes(nds => nds.map(n => n.id === id ? { ...n, data: { ...n.data, ...patch } } : n));
  }, [id, setNodes]);

  /*
   * The card's height is fixed at a multiple of 8 so the side pin, which sits
   * at its vertical centre, lands on the 4px snap grid. At its natural 58px the
   * pin sat 29px down, and 29 is not a multiple of 4 — so the offset between
   * this pin and a resistor's could never be closed by dragging, however
   * carefully, and every wire between them stayed 1-3px out of true.
   * `justify-center` keeps the contents centred in the slightly taller box.
   */
  return (
    <div className={`${DEVICE_CARD} px-1.5 py-1 w-[88px] h-[64px] flex flex-col items-center justify-center gap-1 relative`}>
      <div className={DEVICE_TITLE}>Sig Gen</div>

      {/* The waveform is the component's identity, and doubles as its toggle. */}
      <button
        type="button"
        title={`Waveform: ${type} (click to switch)`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => {
          const idx = WAVEFORM_ORDER.indexOf(type as typeof WAVEFORM_ORDER[number]);
          const next = WAVEFORM_ORDER[(idx + 1) % WAVEFORM_ORDER.length];
          update({ waveform: next });
        }}
        className={`nodrag nopan ${DEVICE_SCREEN} w-full h-[22px] flex items-center justify-center
                    hover:border-emerald-400 dark:hover:border-emerald-600 transition-colors`}
      >
        <svg width="64" height="24" viewBox="0 0 64 24" style={{ overflow: 'visible' }}>
          <WaveformPath type={type} />
        </svg>
      </button>

      <div className="flex items-baseline justify-between w-full px-[1px]">
        <DeviceField
          value={amp}
          unit="V"
          step={0.1}
          title="Amplitude"
          onCommit={(v) => update({ amplitude: v })}
        />
        <DeviceField
          value={freq >= 1e6 ? Number((freq / 1e6).toPrecision(3)) : freq >= 1e3 ? Number((freq / 1e3).toPrecision(3)) : freq}
          unit={freq >= 1e6 ? 'MHz' : freq >= 1e3 ? 'kHz' : 'Hz'}
          min={0}
          step={0.1}
          title="Frequency"
          onCommit={(v) => {
            const scale = freq >= 1e6 ? 1e6 : freq >= 1e3 ? 1e3 : 1;
            update({ frequency: v * scale });
          }}
        />
      </div>

      {/* The signal lead leaves sideways and ground drops down, which is how
          these read on a horizontal rail. Vertical puts the signal on top and
          ground at the bottom, for a part drawn on end. */}
      <Handle type="target" position={isVertical ? Position.Top : Position.Right} id="out" className="w-3 h-3 bg-emerald-500" />
      <Handle type="source" position={isVertical ? Position.Top : Position.Right} id="out" className="w-3 h-3 bg-emerald-500" />
      <Handle type="source" position={Position.Bottom} id="gnd" className="w-3 h-3 bg-black" style={isVertical ? { left: '50%' } : undefined} />
      <Handle type="target" position={Position.Bottom} id="gnd" className="w-3 h-3 bg-black" style={isVertical ? { left: '50%' } : undefined} />
      <SchematicLabel placement="above" name={designator} />
    </div>
  );
}
