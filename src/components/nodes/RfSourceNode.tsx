import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import type { NodePropertiesProps } from './registry';
import { SchematicLabel } from './schematic';
import { NumberInput } from '@physbox-io/ui';
import { useDesignator } from './designatorContext';
import { ON_PCB_ANTENNA_SPECS } from '../../utils/netlist/parts/rfLoad';
import { formatHz } from '../../utils/analysisResults';

type RfSourceData = Record<string, unknown>;

export function RfSourceProperties({ node, updateData }: NodePropertiesProps) {
  const d = (node.data ?? {}) as RfSourceData;
  const mode = String(d.mode ?? 'am');
  const fc = Number(d.carrierFreqHz ?? 200e3);
  const levelDbm = Number(d.signalLevelDbm ?? -20);
  const noiseDbmHz = Number(d.noiseFloorDbmHz ?? -140);
  const rs = Number(d.sourceImpedanceOhm ?? 50);
  const antType = String(d.antennaType ?? 'coax_50');

  return (
    <div className="space-y-2.5 text-xs">
      <div>
        <label className="block font-medium text-gray-700 mb-1">Modulation Mode</label>
        <select
          value={mode}
          onChange={e => updateData('mode', e.target.value)}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        >
          <option value="rx">Wireless RX (Coupled from TX Antenna)</option>
          <option value="cw">CW (Unmodulated Carrier)</option>
          <option value="am">AM (Amplitude Modulation)</option>
          <option value="fm">FM (Frequency Modulation)</option>
          <option value="ssb">SSB (Single Sideband)</option>
          <option value="ook">OOK / ASK (Digital)</option>
          <option value="fsk">2-FSK (Digital)</option>
          <option value="psk_qam">BPSK / QPSK / 16-QAM</option>
          <option value="multi">Multi-Station / Interferers</option>
        </select>
      </div>

      {mode === 'rx' ? (
        <div>
          <div className="flex justify-between mb-0.5">
            <label className="font-medium text-gray-700">Wireless Path Loss</label>
            <span className="font-mono text-gray-600">{Number(d.pathLossDb ?? 6).toFixed(0)} dB</span>
          </div>
          <input
            type="range"
            min={0}
            max={80}
            step={1}
            value={Number.isFinite(Number(d.pathLossDb)) ? Number(d.pathLossDb) : 6}
            onChange={e => updateData('pathLossDb', Number(e.target.value))}
            className="w-full accent-emerald-600"
          />
          <p className="text-[10px] text-gray-500 mt-0.5">
            Receives wirelessly from any TX Antenna in the scene — no connecting wire needed.
          </p>
        </div>
      ) : (
        <>
          <div>
            <label className="block font-medium text-gray-700 mb-1">Carrier Frequency (Hz)</label>
            <NumberInput
              step={1000}
              value={Number.isFinite(fc) ? fc : 200e3}
              onChange={v => updateData('carrierFreqHz', v)}
              className="w-full text-xs border border-gray-300 rounded px-2 py-1"
            />
          </div>

          <div>
            <div className="flex justify-between mb-0.5">
              <label className="font-medium text-gray-700">Signal Level</label>
              <span className="font-mono text-gray-600">{levelDbm.toFixed(0)} dBm</span>
            </div>
            <input
              type="range"
              min={-110}
              max={20}
              step={1}
              value={Number.isFinite(levelDbm) ? levelDbm : -20}
              onChange={e => updateData('signalLevelDbm', Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
          </div>
        </>
      )}

      <div>
        <div className="flex justify-between mb-0.5">
          <label className="font-medium text-gray-700">Noise Floor</label>
          <span className="font-mono text-gray-600">{noiseDbmHz.toFixed(0)} dBm/Hz</span>
        </div>
        <input
          type="range"
          min={-174}
          max={-60}
          step={1}
          value={Number.isFinite(noiseDbmHz) ? noiseDbmHz : -140}
          onChange={e => updateData('noiseFloorDbmHz', Number(e.target.value))}
          className="w-full accent-amber-600"
        />
      </div>

      <div>
        <label className="block font-medium text-gray-700 mb-1">Source Impedance (Ω)</label>
        <NumberInput
          step={5}
          value={Number.isFinite(rs) ? rs : 50}
          onChange={v => updateData('sourceImpedanceOhm', v)}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        />
      </div>

      {(mode === 'am' || mode === 'fm' || mode === 'ssb') && (
        <div>
          <label className="block font-medium text-gray-700 mb-1">Modulation Freq (Hz)</label>
          <NumberInput
            step={100}
            value={Number(d.modFreqHz ?? 1000)}
            onChange={v => updateData('modFreqHz', v)}
            className="w-full text-xs border border-gray-300 rounded px-2 py-1"
          />
        </div>
      )}

      {mode === 'am' && (
        <div>
          <label className="block font-medium text-gray-700 mb-1">AM Depth (0–1)</label>
          <NumberInput
            step={0.1}
            value={Number(d.modDepth ?? 0.7)}
            onChange={v => updateData('modDepth', v)}
            className="w-full text-xs border border-gray-300 rounded px-2 py-1"
          />
        </div>
      )}

      {mode === 'fm' && (
        <div>
          <label className="block font-medium text-gray-700 mb-1">FM Deviation (Hz)</label>
          <NumberInput
            step={5000}
            value={Number(d.freqDevHz ?? 75e3)}
            onChange={v => updateData('freqDevHz', v)}
            className="w-full text-xs border border-gray-300 rounded px-2 py-1"
          />
        </div>
      )}

      {(mode === 'ook' || mode === 'fsk' || mode === 'psk_qam') && (
        <div>
          <label className="block font-medium text-gray-700 mb-1">Symbol Rate (Hz)</label>
          <NumberInput
            step={1e6}
            value={Number(d.symbolRateHz ?? 50e6)}
            onChange={v => updateData('symbolRateHz', v)}
            className="w-full text-xs border border-gray-300 rounded px-2 py-1"
          />
        </div>
      )}

      <div>
        <label className="block font-medium text-gray-700 mb-1">Antenna / PCB Footprint</label>
        <select
          value={antType}
          onChange={e => updateData('antennaType', e.target.value)}
          className="w-full text-xs border border-gray-300 rounded px-2 py-1"
        >
          {ON_PCB_ANTENNA_SPECS.map(s => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>

      {antType.startsWith('pcb_') && (
        <div>
          <label className="block font-medium text-gray-700 mb-1">PCB Antenna Frequency (Hz)</label>
          <NumberInput
            step={1e6}
            value={Number(d.antennaFreqHz ?? fc)}
            onChange={v => updateData('antennaFreqHz', v)}
            className="w-full text-xs border border-gray-300 rounded px-2 py-1"
          />
        </div>
      )}
    </div>
  );
}

export function RfSourceNode({ id, data, selected }: NodeProps<Node<RfSourceData>>) {
  const designator = useDesignator(id, 'rf_source', typeof data.name === 'string' ? data.name : undefined);
  const mode = String(data.mode ?? 'am').toUpperCase();
  const fc = Number(data.scaledCarrierHz || data.carrierFreqHz || 200e3);
  const levelDbm = Number(data.signalLevelDbm ?? -20);

  return (
    <div className="schematic-node flex items-center justify-center relative select-none w-[64px] h-[48px]">
      {/* RF Out (right) */}
      <Handle type="source" position={Position.Right} id="out" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />
      <Handle type="target" position={Position.Right} id="out" className="w-2 h-2 bg-emerald-500 !border-0" style={{ top: '50%' }} />

      {/* GND (bottom) */}
      <Handle type="source" position={Position.Bottom} id="gnd" className="w-2 h-2 bg-slate-500 !border-0" style={{ left: '50%' }} />
      <Handle type="target" position={Position.Bottom} id="gnd" className="w-2 h-2 bg-slate-500 !border-0" style={{ left: '50%' }} />

      {/* Optional External Modulation Input (left) */}
      <Handle type="target" position={Position.Left} id="mod_in" className="w-2 h-2 bg-amber-500 !border-0" style={{ top: '50%' }} />
      <Handle type="source" position={Position.Left} id="mod_in" className="w-2 h-2 bg-amber-500 !border-0" style={{ top: '50%' }} />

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
        {/* RX Antenna symbol */}
        <path d="M 32 2 V 13" />
        <path d="M 24 2 L 32 10 L 40 2" />
        {/* Circle body centered on y=24 so left/right leads meet handles straight */}
        <circle cx="32" cy="24" r="11" />
        {/* Sine inside */}
        <path d="M 25 24 Q 28.5 18 32 24 T 39 24" />
        {/* Leads flush with handles */}
        <path d="M 43 24 H 64" />
        <path d="M 32 35 V 48" />
        <path d="M 0 24 H 21" strokeDasharray="2 2" opacity="0.5" />
      </svg>

      <SchematicLabel
        placement="above"
        name={designator}
        value={mode === 'RX'
          ? `OTA RX (-${Number(data.pathLossDb ?? 6).toFixed(0)}dB)`
          : `${mode} ${formatHz(fc)} (${levelDbm}dBm)`}
      />
    </div>
  );
}
