import { useEffect, useRef } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import { NumberInput } from '@physbox-io/ui';
import type { NodePropertiesProps } from './registry';
import type { PiezoNodeData } from '../../types/nodes';
import { LeadHandles, RotatedSymbol, SchematicLabel } from './schematic';
import { leadBoxStyle, resolveOrientation } from './orientation';
import { useDesignator } from './designatorContext';
import { synthesizePiezoAudio } from '../../utils/piezoAudio';
import { PIEZO_DEFAULTS } from '../../utils/netlist/parts/piezo';

export function PiezoProperties({ node, updateData }: NodePropertiesProps) {
  const mode = (node.data.piezoMode as 'passive' | 'active') ?? 'passive';
  const sensorMode = (node.data.sensorMode as 'none' | 'tap' | 'vibration') ?? 'none';

  return (
    <>
      <div className="mb-3">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
          Piezo Mode
        </label>
        <select
          value={mode}
          onChange={e => updateData('piezoMode', e.target.value)}
          className="w-full text-xs border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
        >
          <option value="passive">Passive (BVD Transducer / Sensor)</option>
          <option value="active">Active (DC Buzzer)</option>
        </select>
      </div>

      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-400 mb-1">
          Resonant Frequency (Hz)
        </label>
        <NumberInput
          min={100}
          max={20000}
          step={100}
          value={Number.isFinite(node.data.resonantFreq as number) ? (node.data.resonantFreq as number) : PIEZO_DEFAULTS.resonantFreq}
          onChange={v => updateData('resonantFreq', v)}
          className="w-full text-sm border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
        />
      </div>

      {mode === 'active' ? (
        <div className="mb-3">
          <label className="block text-xs font-medium text-gray-700 dark:text-slate-400 mb-1">
            Turn-on Threshold (V)
          </label>
          <NumberInput
            min={0.5}
            max={24}
            step={0.1}
            value={Number.isFinite(node.data.vThreshold as number) ? (node.data.vThreshold as number) : PIEZO_DEFAULTS.vThreshold}
            onChange={v => updateData('vThreshold', v)}
            className="w-full text-sm border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
          />
          <div className="text-[10px] text-gray-400 mt-1">
            Plays resonant buzzer tone when |V| ≥ threshold
          </div>
        </div>
      ) : (
        <>
          <div className="mb-3">
            <label className="block text-xs font-medium text-gray-700 dark:text-slate-400 mb-1">
              Static Capacitance Cp (nF)
            </label>
            <NumberInput
              min={0.1}
              max={1000}
              step={1}
              value={Number.isFinite(node.data.capacitanceNf as number) ? (node.data.capacitanceNf as number) : PIEZO_DEFAULTS.capacitanceNf}
              onChange={v => updateData('capacitanceNf', v)}
              className="w-full text-sm border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="mb-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Mechanical Sensor Excitation
            </label>
            <select
              value={sensorMode}
              onChange={e => updateData('sensorMode', e.target.value)}
              className="w-full text-xs border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
            >
              <option value="none">None (Driven Buzzer)</option>
              <option value="tap">Knock / Tap Impulse</option>
              <option value="vibration">Continuous Vibration</option>
            </select>
          </div>

          {sensorMode !== 'none' && (
            <div className="mb-3">
              <label className="block text-xs font-medium text-gray-700 dark:text-slate-400 mb-1">
                Peak Excitation Voltage (V)
              </label>
              <NumberInput
                min={0.1}
                max={30}
                step={0.5}
                value={Number.isFinite(node.data.tapVoltage as number) ? (node.data.tapVoltage as number) : PIEZO_DEFAULTS.tapVoltage}
                onChange={v => updateData('tapVoltage', v)}
                className="w-full text-sm border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}

          {sensorMode === 'tap' && (
            <div className="mb-3">
              <label className="block text-xs font-medium text-gray-700 dark:text-slate-400 mb-1">
                Tap Time (ms)
              </label>
              <NumberInput
                min={0}
                max={1000}
                step={1}
                value={Number.isFinite(node.data.tapTimeMs as number) ? (node.data.tapTimeMs as number) : PIEZO_DEFAULTS.tapTimeMs}
                onChange={v => updateData('tapTimeMs', v)}
                className="w-full text-sm border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}

          {sensorMode === 'vibration' && (
            <div className="mb-3">
              <label className="block text-xs font-medium text-gray-700 dark:text-slate-400 mb-1">
                Vibration Frequency (Hz)
              </label>
              <NumberInput
                min={1}
                max={10000}
                step={10}
                value={Number.isFinite(node.data.vibrationFreq as number) ? (node.data.vibrationFreq as number) : PIEZO_DEFAULTS.vibrationFreq}
                onChange={v => updateData('vibrationFreq', v)}
                className="w-full text-sm border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}

          <div className="mb-3">
            <label className="block text-xs font-medium text-gray-700 dark:text-slate-400 mb-1">
              Audio Voltage Scale (V)
            </label>
            <NumberInput
              min={0.1}
              step={1}
              value={Number.isFinite(node.data.voltageScale as number) ? (node.data.voltageScale as number) : 5}
              onChange={v => updateData('voltageScale', v)}
              className="w-full text-sm border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </>
      )}

      <div className="mb-2 flex items-center gap-2">
        <input
          type="checkbox"
          id="piezo-muted"
          checked={!!node.data.muted}
          onChange={e => updateData('muted', e.target.checked)}
          className="cursor-pointer"
        />
        <label htmlFor="piezo-muted" className="text-xs text-gray-700 dark:text-slate-300 select-none cursor-pointer">
          Mute Audio Output
        </label>
      </div>
    </>
  );
}

export function PiezoNode({ id, data, selected }: NodeProps<Node<PiezoNodeData>>) {
  const designator = useDesignator(id, 'piezo', data?.name);
  const orientation = resolveOrientation(data.orientation);
  const audioCtx = useRef<AudioContext | null>(null);

  const mode = data.piezoMode ?? 'passive';
  const sensorMode = data.sensorMode ?? 'none';
  const resonantFreq = data.resonantFreq ?? PIEZO_DEFAULTS.resonantFreq;
  const vThreshold = data.vThreshold ?? PIEZO_DEFAULTS.vThreshold;
  const voltageScale = data.voltageScale ?? 5;
  const muted = !!data.muted;

  useEffect(() => () => {
    audioCtx.current?.close().catch(() => {});
    audioCtx.current = null;
  }, []);

  useEffect(() => {
    if (!data.voltageData || data.voltageData.length < 2 || muted || (data.sensorMode && data.sensorMode !== 'none')) return;

    const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!audioCtx.current) {
      audioCtx.current = new AudioCtx();
    }
    const ctx = audioCtx.current;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const samples = synthesizePiezoAudio(data.voltageData, ctx.sampleRate, {
      mode,
      resonantFreq,
      vThreshold,
      voltageScale,
    });
    if (samples.length === 0) return;

    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(ctx.destination);
    source.start();

    return () => {
      try {
        source.stop();
      } catch {
        // Already stopped.
      }
    };
  }, [data.voltageData, data.sensorMode, mode, resonantFreq, vThreshold, voltageScale, muted]);

  const badge =
    mode === 'active'
      ? 'ACTIVE'
      : sensorMode !== 'none'
        ? 'SENSOR'
        : 'PASSIVE';

  const freqLabel = resonantFreq >= 1000 ? `${(resonantFreq / 1000).toFixed(1)}kHz` : `${resonantFreq}Hz`;

  return (
    <div
      className="schematic-node flex items-center justify-center relative select-none"
      style={leadBoxStyle(orientation, 56, 48)}
    >
      <LeadHandles first="pos" second="neg" orientation={orientation} />

      <RotatedSymbol orientation={orientation} width={56} height={48}>
        <svg
          width="56"
          height="48"
          viewBox="0 0 56 48"
          fill="none"
          stroke={selected ? '#3b82f6' : 'currentColor'}
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ overflow: 'visible' }}
          className={`text-slate-700 dark:text-slate-200 transition-colors ${selected ? 'drop-shadow-[0_0_3px_rgba(59,130,246,0.65)]' : ''}`}
        >
          {/* Left (+) and Right (-) leads */}
          <path d="M 0 24 H 14" />
          <path d="M 42 24 H 56" />

          {/* Outer piezo disc housing */}
          <circle cx="28" cy="24" r="14" className="fill-white/80 dark:fill-slate-900/80" />

          {/* Electrodes */}
          <path d="M 19 16 V 32" strokeWidth="2" />
          <path d="M 37 16 V 32" strokeWidth="2" />

          {/* Central piezoelectric crystal element */}
          <rect x="23" y="16" width="10" height="16" rx="1" strokeWidth="1.4" />

          {/* Polarity '+' mark on positive lead */}
          <path d="M 6 17 H 10 M 8 15 V 19" strokeWidth="1" />

          {/* Acoustic waves above housing */}
          {!muted && (
            <>
              <path d="M 23 6 A 7 7 0 0 1 33 6" strokeWidth="1" />
              <path d="M 20 3 A 11 11 0 0 1 36 3" strokeWidth="1" />
            </>
          )}
        </svg>
      </RotatedSymbol>

      <span
        className={`absolute -top-2.5 right-0 px-1 py-[1px] rounded text-[7px] font-mono font-bold tracking-tight pointer-events-none select-none ${
          mode === 'active'
            ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
            : sensorMode !== 'none'
              ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300'
              : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
        }`}
      >
        {muted ? 'MUTE' : badge}
      </span>

      <SchematicLabel
        placement={orientation.labelPlacement}
        name={designator}
        value={freqLabel}
      />
    </div>
  );
}
