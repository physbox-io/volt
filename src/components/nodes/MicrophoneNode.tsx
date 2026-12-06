import { Handle, Position, useReactFlow } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { useCanvasState } from '../canvasState';
import { useState, useRef, useCallback, useEffect } from 'react';
import { Mic, Square } from 'lucide-react';
import type { NodePropertiesProps } from './registry';
import { DEVICE_CARD, DEVICE_TITLE } from './schematicStyle';
import { resolveOrientation } from './orientation';
import { NumberInput } from '@physbox-io/ui';
import type { MicrophoneNodeData } from '../../types/nodes';
import { SchematicLabel } from './schematic';
import { useDesignator } from './designatorContext';

export function MicrophoneProperties({ node, updateData }: NodePropertiesProps) {
  return (
    <div className="mb-3">
      <label className="block text-xs font-medium text-gray-700 mb-1">Amplification (×)</label>
      <NumberInput step={10} min={1} max={1000} value={(node.data.amplification as number) ?? 100} onChange={v => updateData('amplification', v)}
                      className="w-full text-sm border border-gray-300 rounded px-2 py-1"
                      integer
                    />
      <div className="text-[10px] text-gray-400 mt-1">Output voltage = mic × 0.05V × gain</div>
    </div>
  );
}

export function MicrophoneNode({ id, data }: NodeProps<Node<MicrophoneNodeData>>) {
  const designator = useDesignator(id, 'microphone', data?.name);
  const { isVertical } = resolveOrientation(data.orientation);
  const { simLength } = useCanvasState();
  const [isRecording, setIsRecording] = useState(false);
  const hasData = Array.isArray(data.pwlData) && data.pwlData.length > 0;
  const mediaRecorder = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const autoStopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startingRef = useRef(false);
  const chunks = useRef<Blob[]>([]);
  const { setNodes } = useReactFlow();

  const gain = data.amplification ?? 100;

  const clearAutoStop = useCallback(() => {
    if (autoStopTimer.current !== null) {
      clearTimeout(autoStopTimer.current);
      autoStopTimer.current = null;
    }
  }, []);

  useEffect(() => () => {
    clearAutoStop();
    if (mediaRecorder.current) {
      mediaRecorder.current.ondataavailable = null;
      mediaRecorder.current.onstop = null;
      if (mediaRecorder.current.state === 'recording') {
        try { mediaRecorder.current.stop(); } catch { /* ignore */ }
      }
      mediaRecorder.current = null;
    }
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
  }, [clearAutoStop]);

  const updateNodeData = useCallback((updates: Partial<MicrophoneNodeData>) => {
    setNodes(nds => nds.map(n =>
      n.id === id
        ? { ...n, data: { ...n.data, ...updates } }
        : n
    ));
  }, [id, setNodes]);

  const toggleRecord = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isRecording) {
      clearAutoStop();
      if (mediaRecorder.current && mediaRecorder.current.state === 'recording') {
        mediaRecorder.current.stop();
      }
      setIsRecording(false);
    } else {
      if (startingRef.current) return;
      startingRef.current = true;
      clearAutoStop();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        const recorder = new MediaRecorder(stream);
        mediaRecorder.current = recorder;
        chunks.current = [];
        
        recorder.ondataavailable = (evt) => {
          if (evt.data && evt.data.size > 0) {
            chunks.current.push(evt.data);
          }
        };
        
        recorder.onstop = async () => {
          clearAutoStop();
          let audioCtx: AudioContext | null = null;
          try {
            if (chunks.current.length === 0) return;
            const mimeType = recorder.mimeType || 'audio/webm';
            const blob = new Blob(chunks.current, { type: mimeType });
            const arrayBuffer = await blob.arrayBuffer();
            audioCtx = new (window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)();
            const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
            
            const rawData = audioBuffer.getChannelData(0);
            const sampleRate = audioBuffer.sampleRate;
            
            // Decimate to ~8kHz with boxcar averaging (anti-aliasing) to keep PWL manageable
            const targetSampleRate = 8000;
            const decimationFactor = Math.max(1, Math.floor(sampleRate / targetSampleRate)); 
            const points: { t: number; v: number }[] = [];
            
            for (let i = 0; i < rawData.length; i += decimationFactor) {
              const end = Math.min(rawData.length, i + decimationFactor);
              let sum = 0;
              for (let j = i; j < end; j++) sum += rawData[j];
              points.push({ t: i / sampleRate, v: sum / (end - i) });
            }
            
            // Properly update node data through React Flow state
            updateNodeData({ pwlData: points });
          } catch (err) {
            console.error('Failed to decode microphone audio', err);
          } finally {
            stream.getTracks().forEach(track => track.stop());
            if (streamRef.current === stream) streamRef.current = null;
            audioCtx?.close().catch(() => {});
          }
        };
        
        recorder.start(100);
        setIsRecording(true);
        
        // Auto stop after the simulation duration (capped at 5s)
        const recordMs = Math.max(500, Math.min(simLength * 1000, 5000));
        autoStopTimer.current = setTimeout(() => {
          autoStopTimer.current = null;
          if (recorder.state === 'recording') {
            recorder.stop();
            setIsRecording(false);
          }
        }, recordMs);
      } catch (err) {
        console.error('Mic access denied', err);
      } finally {
        startingRef.current = false;
      }
    }
  };

  return (
    /*
     * Height fixed at a multiple of 8 so the side pin, which sits at the card's
     * vertical centre, lands on the 4px snap grid. At its natural 53px the pin
     * sat at 26.5 — half a pixel off every other part's, and unreachable by
     * dragging, so a wire into it could never be made straight.
     */
    <div className={`${DEVICE_CARD} px-1.5 py-1 w-16 h-[56px] flex flex-col items-center justify-center gap-0.5 relative`}>
      <button
        type="button"
        onClick={toggleRecord}
        className={`nodrag nopan w-6 h-6 rounded-full flex items-center justify-center text-white ${isRecording ? 'bg-red-500 animate-pulse' : 'bg-slate-700 dark:bg-slate-600'}`}
      >
        {isRecording ? <Square size={11} /> : <Mic size={11} />}
      </button>
      <div className={DEVICE_TITLE}>
        Mic{hasData && <span className="text-emerald-600 dark:text-emerald-400"> ●</span>}
      </div>
      <div className="text-[7px] font-mono leading-none text-slate-400 dark:text-slate-500">{gain}×</div>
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
