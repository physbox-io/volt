import { Handle, Position, useReactFlow } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { useCallback } from 'react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import type { ClockSourceNodeData } from '../../types/nodes';
import { SchematicLabel } from './schematic';
import { DEVICE_CARD, DEVICE_SCREEN, DEVICE_TITLE, STROKE } from './schematicStyle';
import { useDesignator } from './designatorContext';

function formatFreq(hz: number): string {
  if (hz >= 1e6) return `${Number((hz / 1e6).toPrecision(3))}MHz`;
  if (hz >= 1e3) return `${Number((hz / 1e3).toPrecision(3))}kHz`;
  return `${Number(hz.toPrecision(3))}Hz`;
}

export function ClockSourceProperties({ node, updateData }: NodePropertiesProps) {
  const manualMode = Boolean(node.data.manualMode);
  const logicHigh = Boolean(node.data.logicHigh);
  const frequency = Number.isFinite(node.data.frequency as number) ? (node.data.frequency as number) : 1000;
  const vHigh = Number.isFinite(node.data.vHigh as number) ? (node.data.vHigh as number) : 5;
  const dutyCycle = Number.isFinite(node.data.dutyCycle as number) ? (node.data.dutyCycle as number) : 50;

  return (
    <>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Mode</label>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => updateData('manualMode', false)}
            className={`flex-1 text-xs py-1.5 rounded border font-medium ${!manualMode ? 'bg-indigo-600 text-white border-indigo-600' : 'border-gray-300 dark:border-slate-700 dark:bg-slate-900 text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800'}`}
          >
            Clock
          </button>
          <button
            type="button"
            onClick={() => updateData('manualMode', true)}
            className={`flex-1 text-xs py-1.5 rounded border font-medium ${manualMode ? 'bg-indigo-600 text-white border-indigo-600' : 'border-gray-300 dark:border-slate-700 dark:bg-slate-900 text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800'}`}
          >
            Manual Toggle
          </button>
        </div>
      </div>

      {manualMode ? (
        <div className="mb-3">
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-medium text-gray-700 dark:text-slate-300">Logic Output</label>
            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${logicHigh ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}>
              {logicHigh ? 'HIGH (1)' : 'LOW (0)'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => updateData('logicHigh', !logicHigh)}
            className={`w-full py-2 rounded font-bold text-sm shadow-sm transition-all ${
              logicHigh
                ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                : 'bg-slate-600 hover:bg-slate-700 text-white'
            }`}
          >
            {logicHigh ? 'Set LOW (0)' : 'Set HIGH (1)'}
          </button>
        </div>
      ) : (
        <>
          <div className="mb-3">
            <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Frequency (Hz)</label>
            <NumberInput
              step="any"
              min={0}
              value={frequency}
              onChange={v => updateData('frequency', v)}
              className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
            />
          </div>
          <div className="mb-3">
            <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Duty Cycle (%)</label>
            <NumberInput
              min={0}
              max={100}
              value={dutyCycle}
              onChange={v => updateData('dutyCycle', v)}
              className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
            />
          </div>
        </>
      )}

      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-300 mb-1">Logic High Voltage (V)</label>
        <NumberInput
          step="any"
          value={vHigh}
          onChange={v => updateData('vHigh', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 rounded px-2 py-1"
        />
      </div>
    </>
  );
}

export function ClockSourceNode({ id, data, selected }: NodeProps<Node<ClockSourceNodeData>>) {
  const designator = useDesignator(id, 'clock', data?.name);
  const { setNodes } = useReactFlow();
  const manualMode = Boolean(data?.manualMode);
  const logicHigh = Boolean(data?.logicHigh);
  const frequency = Number.isFinite(data?.frequency) ? (data.frequency as number) : 1000;
  const vHigh = Number.isFinite(data?.vHigh) ? (data.vHigh as number) : 5;

  const toggleManual = useCallback(() => {
    if (!manualMode) return;
    setNodes(nds =>
      nds.map(n => (n.id === id ? { ...n, data: { ...n.data, logicHigh: !logicHigh } } : n)),
    );
  }, [id, manualMode, logicHigh, setNodes]);

  return (
    <div
      className={`${DEVICE_CARD} px-1.5 py-1 w-[88px] h-[64px] flex flex-col items-center justify-center gap-1 relative select-none ${selected ? 'ring-1 ring-blue-500' : ''}`}
    >
      <div className={DEVICE_TITLE}>{manualMode ? 'Logic In' : 'Clock'}</div>

      {manualMode ? (
        <button
          type="button"
          title="Click to toggle logic state"
          onPointerDown={e => e.stopPropagation()}
          onClick={toggleManual}
          className={`nodrag nopan w-full h-[24px] rounded-sm font-mono font-bold text-xs flex items-center justify-center transition-colors border ${
            logicHigh
              ? 'bg-emerald-500 text-white border-emerald-600 hover:bg-emerald-600'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-600 hover:border-emerald-400'
          }`}
        >
          {logicHigh ? '1 · HIGH' : '0 · LOW'}
        </button>
      ) : (
        <div className={`${DEVICE_SCREEN} w-full h-[22px] flex items-center justify-center`}>
          <svg width="64" height="20" viewBox="0 0 64 20" style={{ overflow: 'visible' }}>
            <path
              d="M 4 15 H 12 V 5 H 24 V 15 H 36 V 5 H 48 V 15 H 60"
              fill="none"
              strokeWidth={STROKE.line}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stroke-emerald-600 dark:stroke-emerald-400"
            />
          </svg>
        </div>
      )}

      <div className="flex items-center justify-between w-full px-0.5 text-[9px] font-mono text-slate-600 dark:text-slate-300">
        <span>{vHigh}V</span>
        <span>{manualMode ? (logicHigh ? 'HI' : 'LO') : formatFreq(frequency)}</span>
      </div>

      {/* Output (Right) */}
      <Handle type="source" position={Position.Right} id="out" className="w-2.5 h-2.5 bg-emerald-500 !border-0" />
      <Handle type="target" position={Position.Right} id="out" className="w-2.5 h-2.5 bg-emerald-500 !border-0" />

      {/* Ground (Bottom) */}
      <Handle type="source" position={Position.Bottom} id="gnd" className="w-2.5 h-2.5 bg-black !border-0" />
      <Handle type="target" position={Position.Bottom} id="gnd" className="w-2.5 h-2.5 bg-black !border-0" />

      <SchematicLabel placement="above" name={designator} />
    </div>
  );
}
