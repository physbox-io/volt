import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { useEffect, useRef } from 'react';
import type { NodePropertiesProps } from './registry';
import { DEVICE_CARD } from './schematicStyle';
import { resolveOrientation } from './orientation';
import { NumberInput } from '@physbox-io/ui';
import type { SpeakerNodeData } from '../../types/nodes';
import { SchematicLabel } from './schematic';
import { useDesignator } from './designatorContext';
import { SpeakerDriverProperties } from './SpeakerDriverProperties';


export function SpeakerProperties(props: NodePropertiesProps) {
  const { node, updateData } = props;
  return (
    <>
      <SpeakerDriverProperties {...props} />
      <div className="mb-3">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Output Target</label>
        <select 
          value={(node.data.outputTarget as string) ?? 'computer'} 
          onChange={e => updateData('outputTarget', e.target.value)} 
          className="w-full text-xs border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
        >
          <option value="computer">💻 Computer Speaker</option>
          <option value="cyd">📟 CYD Speaker (HIL)</option>
        </select>
      </div>
      <div className="mb-3">
        <label className="block text-xs font-medium text-gray-700 dark:text-slate-400 mb-1">Voltage Scale (V)</label>
        <NumberInput step={1} min={0.1} value={(node.data.voltageScale as number) ?? 5} onChange={v => updateData('voltageScale', v)}
                      className="w-full text-sm border border-gray-300 dark:border-slate-800 rounded px-2 py-1 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none" 
                    />
        <div className="text-[10px] text-gray-400 mt-1">Full-scale voltage (±V maps to ±1.0 audio)</div>
      </div>
      <div className="mb-2 flex items-center gap-2">
        <input type="checkbox" id="spk-ac" checked={!!node.data.acCouple} onChange={e => updateData('acCouple', e.target.checked)} />
        <label htmlFor="spk-ac" className="text-xs text-gray-700 dark:text-slate-300">AC Couple (remove DC offset)</label>
      </div>
      <div className="mb-2 flex items-center gap-2">
        <input type="checkbox" id="spk-norm" checked={!!node.data.normalize} onChange={e => updateData('normalize', e.target.checked)} />
        <label htmlFor="spk-norm" className="text-xs text-gray-700 dark:text-slate-300">Auto-normalize volume</label>
      </div>
    </>
  );
}

export function SpeakerNode({ id, data }: NodeProps<Node<SpeakerNodeData>>) {
  const designator = useDesignator(id, 'speaker', data?.name);
  const { isVertical } = resolveOrientation(data.orientation);
  const audioCtx = useRef<AudioContext | null>(null);

  useEffect(() => () => {
    audioCtx.current?.close().catch(() => {});
    audioCtx.current = null;
  }, []);

  useEffect(() => {
    if (data.voltageData && data.voltageData.length > 0 && data.outputTarget !== 'cyd') {
      if (!audioCtx.current) {
        audioCtx.current = new (window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)();
      }
      const ctx = audioCtx.current;
      if (ctx.state === 'suspended') ctx.resume();

      const sampleRate = ctx.sampleRate;
      const t0 = data.voltageData[0].t;
      const durationSec = Math.max(0, (data.voltageData[data.voltageData.length - 1].t - t0) / 1000);
      const frameCount = Math.max(1, Math.floor(sampleRate * durationSec));
      const buffer = ctx.createBuffer(1, frameCount, sampleRate);
      const channelData = buffer.getChannelData(0);

      // Monotone linear interpolation to audio sample rate (avoids Hermite
      // overshoot/ringing on non-uniform SPICE switching timesteps).
      const rawSamples = new Float32Array(frameCount);
      let dataIdx = 0;
      for (let i = 0; i < frameCount; i++) {
        const t_ms = t0 + (i / sampleRate) * 1000;
        
        while (dataIdx < data.voltageData.length - 2 && data.voltageData[dataIdx + 1].t < t_ms) {
          dataIdx++;
        }
        
        const p1 = data.voltageData[dataIdx];
        const p2 = data.voltageData[Math.min(data.voltageData.length - 1, dataIdx + 1)];
        
        let v = p1.v;
        if (p2.t > p1.t) {
          const frac = Math.max(0, Math.min(1, (t_ms - p1.t) / (p2.t - p1.t)));
          v = p1.v + frac * (p2.v - p1.v);
        }
        rawSamples[i] = v;
      }

      // Optional AC coupling: remove DC offset
      let dcOffset = 0;
      if (data.acCouple) {
        let sum = 0;
        for (let i = 0; i < frameCount; i++) sum += rawSamples[i];
        dcOffset = sum / frameCount;
      }

      // Optional auto-normalize: scale peak to 0.8
      let scale = 1.0 / (data.voltageScale ?? 5.0); // default: divide by 5V
      if (data.normalize) {
        let peak = 0;
        for (let i = 0; i < frameCount; i++) {
          const ac = Math.abs(rawSamples[i] - dcOffset);
          if (ac > peak) peak = ac;
        }
        scale = peak > 0.001 ? 0.8 / peak : scale;
      }

      // Write to audio buffer with a short 4ms raised-cosine edge fade so
      // looped recordings (e.g. microphone audio) never click/pop at the seam.
      const fadeSamples = Math.min(Math.floor(sampleRate * 0.004), Math.floor(frameCount / 4));
      for (let i = 0; i < frameCount; i++) {
        let v = (rawSamples[i] - dcOffset) * scale;
        if (fadeSamples > 1) {
          if (i < fadeSamples) {
            v *= 0.5 * (1 - Math.cos((Math.PI * i) / fadeSamples));
          } else if (i >= frameCount - fadeSamples) {
            const rem = frameCount - 1 - i;
            v *= 0.5 * (1 - Math.cos((Math.PI * rem) / fadeSamples));
          }
        }
        channelData[i] = Math.max(-1, Math.min(1, v));
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(ctx.destination);
      source.start();
      
      return () => {
        // Stopping a source that already ended throws; nothing to do about it.
        try { source.stop(); } catch { /* already stopped */ }
      };
    }
  }, [data.voltageData, data.acCouple, data.normalize, data.voltageScale, data.outputTarget]);

  const isCyd = data.outputTarget === 'cyd';

  return (
    <div className={`${DEVICE_CARD} ${isCyd ? '!border-emerald-500' : ''} p-1 w-12 h-12 flex flex-col items-center justify-center relative`}>
      {/* The signal lead leaves sideways and ground drops down, which is how
          these read on a horizontal rail. Vertical puts the signal on top and
          ground at the bottom, for a part drawn on end. */}
      <Handle type="target" position={isVertical ? Position.Top : Position.Left} id="in" className="w-3 h-3 bg-emerald-500" />
      <Handle type="source" position={isVertical ? Position.Top : Position.Left} id="in" className="w-3 h-3 bg-emerald-500" />
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={isCyd ? '#3b82f6' : 'currentColor'} strokeWidth="1.4" className="text-slate-700 dark:text-slate-200">
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
        <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
        <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
      </svg>
      {isCyd && (
        <span className="text-[8px] font-bold text-emerald-600 mt-0.5 uppercase tracking-wider select-none">CYD</span>
      )}
      <Handle type="source" position={Position.Bottom} id="gnd" className="w-3 h-3 bg-black" style={isVertical ? { left: '50%' } : undefined} />
      <Handle type="target" position={Position.Bottom} id="gnd" className="w-3 h-3 bg-black" style={isVertical ? { left: '50%' } : undefined} />
      <SchematicLabel placement="above" name={designator} />
    </div>
  );
}
