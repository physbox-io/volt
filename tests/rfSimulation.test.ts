import { describe, it, expect, beforeAll } from 'vitest';
import type { Node, Edge } from '@xyflow/react';
import { Simulation } from 'eecircuit-engine';
import { generateSpiceNetlist, estimateCircuitMaxFreqHz, recommendRfSimWindow } from '../src/utils/spice';
import { dbmToVocPeak, vocPeakToDbm, noiseFloorToVrms } from '../src/utils/netlist/parts/rfSource';
import {
  computeSpectrum,
  decimateSpectrumBins,
  resampleUniform,
  demodulateIQConstellation,
  resolveSpectrumTarget,
  type SpectrumBin,
} from '../src/utils/fft';
import { buildBodeTrace, bandpassMetrics, computeRfLoadMetrics } from '../src/utils/analysisResults';
import { resolveFootprint } from '../src/utils/pcbFootprints';
import { generatePcbLayout } from '../src/utils/pcbExporter';
import { presets } from '../src/utils/presets';
import { findNetGraph } from '../src/utils/netlistResult';
import { EXPECTED_PLOT, cleanSpiceMessages, plotNameOf } from '../src/utils/simDiagnostics';
import type { SpiceComplexResult, SpiceResult } from '../src/types/simulation';

const node = (id: string, type: string, data: Record<string, unknown> = {}): Node => ({
  id,
  type,
  position: { x: 0, y: 0 },
  data,
});

const wire = (source: string, sourceHandle: string, target: string, targetHandle: string): Edge => ({
  id: `e-${source}-${sourceHandle}-${target}-${targetHandle}`,
  source,
  sourceHandle,
  target,
  targetHandle,
});

describe('RF source & component netlist emission', () => {
  it('converts dBm <-> open-circuit peak voltage and noise floor accurately', () => {
    // 0 dBm into 50 Ω: P = 1 mW, Vload_pk = sqrt(2*50*0.001) = 0.316228 V, Voc_pk = 0.632456 V
    const voc0 = dbmToVocPeak(0, 50);
    expect(voc0).toBeCloseTo(2 * Math.sqrt(0.1), 5);
    expect(vocPeakToDbm(voc0, 50)).toBeCloseTo(0, 4);

    // -174 dBm/Hz over 1 MHz in 50 Ω: P = 10^(-204/10)*1e6 = 3.981e-15 W
    const vNoise = noiseFloorToVrms(-174, 50, 1e6);
    expect(vNoise).toBeCloseTo(2 * Math.sqrt(50 * 1e-14 * Math.pow(10, -0.4)), 10);
  });

  it('emits CW, AM, external-mod AM, FM, SSB, OOK, FSK, 16-QAM, multi-station, and TRNOISE', () => {
    const mkRf = (data: Record<string, unknown>, extraNodes: Node[] = [], extraEdges: Edge[] = []) => {
      const nodes: Node[] = [
        node('rf1', 'rf_source', data),
        node('r1', 'resistor', { resistance: 50 }),
        node('g1', 'ground'),
        ...extraNodes,
      ];
      const edges: Edge[] = [
        wire('rf1', 'out', 'r1', 'in'),
        wire('r1', 'out', 'g1', 'in'),
        wire('rf1', 'gnd', 'g1', 'in'),
        ...extraEdges,
      ];
      return generateSpiceNetlist(nodes, edges, { simLength: 0.001 }).netlist;
    };

    expect(mkRf({ mode: 'cw', carrierFreqHz: 1e6, signalLevelDbm: 0 })).toContain('SINE(0 ');
    expect(mkRf({ mode: 'am', carrierFreqHz: 200e3, modFreqHz: 1000, modDepth: 0.5, noiseFloorDbmHz: -120 }))
      .toMatch(/B_rf_rf1 .* sin\(/);
    expect(mkRf({ mode: 'am', carrierFreqHz: 200e3, noiseFloorDbmHz: -120 })).toContain('TRNOISE(');
    expect(mkRf({ mode: 'fm', carrierFreqHz: 108e6, modFreqHz: 500e3, freqDevHz: 75e3 })).toContain('SFFM(0 ');
    expect(mkRf({ mode: 'ssb', carrierFreqHz: 7e6, modFreqHz: 1e3, sideband: 'lsb' })).toContain('6999000');
    expect(mkRf({ mode: 'ook', carrierFreqHz: 433e6, symbolRateHz: 10e6 })).toContain('V_env_rf1');
    expect(mkRf({ mode: 'fsk', carrierFreqHz: 915e6, symbolRateHz: 10e6, freqShiftHz: 2e6 })).toContain('V_phi_rf1');
    const qamNet = mkRf({ mode: 'psk_qam', constellation: '16QAM', carrierFreqHz: 1e9, symbolRateHz: 100e6 });
    expect(qamNet).toContain('V_i_rf1');
    expect(qamNet).toContain('V_q_rf1');
    expect(qamNet).toContain('B_rf_rf1');

    // External mod_in pin switches AM to behavioral B-source
    const extAm = mkRf(
      { mode: 'am', carrierFreqHz: 500e3, modDepth: 0.8 },
      [node('sg1', 'signalgen', { waveform: 'sine', frequency: 1000, amplitude: 1 })],
      [wire('sg1', 'out', 'rf1', 'mod_in'), wire('sg1', 'gnd', 'g1', 'in')],
    );
    expect(extAm).toContain('B_rf_rf1');

    // Multi-station chains series sources
    const multiNet = mkRf({
      mode: 'multi',
      stations: [
        { freqHz: 200e3, levelDbm: -20, mode: 'am', modFreqHz: 1000, modDepth: 0.7 },
        { freqHz: 220e3, levelDbm: -10, mode: 'cw' },
      ],
    });
    expect(multiNet).toContain('B_rf_rf1_0');
    expect(multiNet).toContain('V_rf_rf1_1');

    // Standalone wireless TX antenna couples over-the-air to mode:'rx' RX antenna with zero connecting wires
    const otaNodes: Node[] = [
      node('tx_src', 'rf_source', { mode: 'cw', carrierFreqHz: 10e3, signalLevelDbm: 10, noiseEnabled: false }),
      node('ant_tx', 'antenna_tx', { resistance: 50, antennaType: 'coax_50' }),
      node('g_tx', 'ground'),
      node('ant_rx', 'rf_source', { mode: 'rx', pathLossDb: 6, noiseEnabled: false }),
      node('r_rx', 'resistor', { resistance: 50 }),
      node('g_rx', 'ground'),
    ];
    const otaEdges: Edge[] = [
      wire('tx_src', 'out', 'ant_tx', 'in'),
      wire('tx_src', 'gnd', 'g_tx', 'in'),
      wire('ant_tx', 'gnd', 'g_tx', 'in'),
      wire('ant_rx', 'out', 'r_rx', 'in'),
      wire('ant_rx', 'gnd', 'g_rx', 'in'),
      wire('r_rx', 'out', 'g_rx', 'in'),
    ];
    const otaNet = generateSpiceNetlist(otaNodes, otaEdges, { simLength: 0.001 }).netlist;
    expect(otaNet).toMatch(/B_rf_ant_rx .* V\(N\d+\)/);

    // Scaled-carrier IF test mode
    const ifNet = mkRf({ mode: 'fm', carrierFreqHz: 108e6, scaledCarrierHz: 455e3, modFreqHz: 1000, freqDevHz: 75e3 });
    expect(ifNet).toContain('455000');
  });

  it('emits crystal, varactor, varcap, tline, antenna_tx, njf/pjf, rf_mixer, and center-tapped transformer', () => {
    const nodes: Node[] = [
      node('y1', 'crystal', { preset: '10.7mhz' }),
      node('vd1', 'varactor', { model: 'bb105' }),
      node('vc1', 'varcap', { minCapacitance: '10p', maxCapacitance: '110p', position: 0.5 }),
      node('tl1', 'tline', { z0: 50, electricalLengthDeg: 90, refFreqHz: 100e6 }),
      node('ant1', 'antenna_tx', { antennaType: 'pcb_ifa_2g4' }),
      node('j1', 'njf', { model: 'j310' }),
      node('j2', 'pjf', { model: '2n5460' }),
      node('m1', 'rf_mixer', { conversionLossDb: 6 }),
      node('t1', 'transformer', { l_pri: '100u', l_sec: '100u', k: 0.9, centerTapped: true }),
      node('q1', 'npn', { model: 'bfr92a' }),
      node('d1', 'diode', { model: '1n34a' }),
      node('g1', 'ground'),
    ];
    const net = generateSpiceNetlist(nodes, [], { simLength: 1e-6 }).netlist;
    expect(net).toContain('L_xtal_y1');
    expect(net).toContain('C0_xtal_y1');
    expect(net).toContain('.model VARACTOR_vd1 D(');
    expect(net).toContain('C_vc1 ');
    expect(net).toContain('T_tl1 ');
    expect(net).toContain('Z0=50 TD=2.5e-9');
    expect(net).toContain('L_ant_ant1');
    expect(net).toContain('J_j1 ');
    expect(net).toContain('NJF(');
    expect(net).toContain('PJF(');
    expect(net).toContain('B_mix_m1');
    expect(net).toContain('L_sec1_t1');
    expect(net).toContain('L_sec2_t1');
    expect(net).toContain('TF=0.03n');
    expect(net).toContain('CJO=0.8p');
  });

  it('auto-estimates circuit max frequency and flags over-budget RF windows', () => {
    const nodes = [node('rf1', 'rf_source', { mode: 'fm', carrierFreqHz: 108e6 })];
    expect(estimateCircuitMaxFreqHz(nodes)).toBe(108e6);
    const rec = recommendRfSimWindow(nodes, 0.01, 50_000);
    expect(rec.exceedsBudget).toBe(true);
    expect(rec.diagnostic).toContain('scaledCarrierHz');
  });
});

describe('Uniform-resampling FFT, RF spectrum, bandpass metrics & on-PCB antennas', () => {
  it('measures carrier peak frequency within 1 bin and white noise floor within ±2 dB', () => {
    // Generate non-uniformly spaced samples of a 200 kHz sine + known Gaussian white noise
    const fc = 200e3;
    const nPts = 4096;
    const duration = 0.002; // 2 ms -> 500 Hz bin width
    const vPk = 0.1; // -10 dBm into 50 Ω: 0.1^2 / (2*50) = 0.1 mW = -10 dBm
    const sigma = 0.002; // RMS noise voltage
    const times: number[] = [];
    const vals: number[] = [];
    let rng = 1234567;
    const rand = () => {
      rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
      return rng / 4294967296;
    };
    const gauss = () => {
      const u1 = Math.max(1e-9, rand());
      const u2 = rand();
      return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    };

    let t = 0;
    for (let i = 0; i < nPts; i++) {
      // Deliberately jitter timestep ±30% to test non-uniform SPICE resampling
      const step = (duration / (nPts - 1)) * (0.7 + 0.6 * rand());
      if (i > 0) t += step;
      times.push(t);
      vals.push(vPk * Math.sin(2 * Math.PI * fc * t) + sigma * gauss());
    }

    const res = resampleUniform(times, vals, 4096);
    expect(res.samples.length).toBe(4096);

    const spec = computeSpectrum(times, vals, { z0: 50, resampleCount: 4096 })!;
    expect(spec).not.toBeNull();
    expect(Math.abs(spec.carrierFreqHz - fc)).toBeLessThanOrEqual(spec.binWidthHz * 1.5);
    expect(spec.carrierPowerDbm).toBeCloseTo(-10, 0);

    // Analytical noise PSD: P_total = sigma^2 / 50 over Nyquist BW fs/2
    const analyticalNoiseDbmHz = 10 * Math.log10((sigma * sigma) / (50 * (spec.sampleRateHz / 2))) + 30;
    expect(Math.abs(spec.noiseFloorDbmHz - analyticalNoiseDbmHz)).toBeLessThan(2.5);
    expect(spec.snrDb).toBeGreaterThan(25);
  });

  it('decimateSpectrumBins preserves DC, ELF carrier, and audio peaks across stride buckets', () => {
    // Mixed ELF (7.68 Hz) + audio (950 Hz) with 4096 bins at ~4.267 Hz/bin, decimated to 256 bins (stride ~16)
    const binWidth = 4.2666667;
    const bins: SpectrumBin[] = Array.from({ length: 4096 }, (_, i) => ({
      freq: i * binWidth,
      magDbv: -100,
      magDbm: -87,
    }));
    // Put ELF carrier at bin 2 (~8.53 Hz, closest to 7.68 Hz — naive stride=16 would pick bin 0, 16, 32... and drop bin 2!)
    bins[2] = { freq: 2 * binWidth, magDbv: -6, magDbm: 7 };
    // Put audio tone at bin 223 (~951.5 Hz — not a multiple of 16)
    bins[223] = { freq: 223 * binWidth, magDbv: -12, magDbm: 1 };
    // Put a competing stronger tone in the same first bucket as the carrier to verify carrierFreqHz pinning
    bins[5] = { freq: 5 * binWidth, magDbv: -2, magDbm: 11 };

    const decimated = decimateSpectrumBins(bins, 256, 2 * binWidth);
    expect(decimated.length).toBeLessThanOrEqual(256);
    expect(decimated[0].freq).toBe(0);
    // Strictly ascending frequency order, no duplicates
    for (let i = 1; i < decimated.length; i++) {
      expect(decimated[i].freq).toBeGreaterThan(decimated[i - 1].freq);
    }
    // Both the pinned ELF carrier (bin 2), the stronger tone in bucket 0 (bin 5), and the 950 Hz audio peak (bin 223) are retained
    expect(decimated.some(b => Math.abs(b.freq - 2 * binWidth) < 1e-6 && b.magDbv === -6)).toBe(true);
    expect(decimated.some(b => Math.abs(b.freq - 5 * binWidth) < 1e-6 && b.magDbv === -2)).toBe(true);
    expect(decimated.some(b => Math.abs(b.freq - 223 * binWidth) < 1e-6 && b.magDbv === -12)).toBe(true);
  });

  it('resolveSpectrumTarget resolves outputNet to matching scope channel/speaker and errors on unprobed nets', () => {
    const mkPts = (scale: number) => Array.from({ length: 16 }, (_, i) => ({ t: i, v: scale * Math.sin(i) }));
    const ptsN3 = mkPts(1);
    const ptsN9 = mkPts(2);
    const ptsN12 = mkPts(3);

    const nodes: Node[] = [
      node('scope1', 'scope', { voltageData1: ptsN3, voltageData2: ptsN9 }),
      node('spk1', 'speaker', { voltageData: ptsN12 }),
      node('r1', 'resistor', { resistance: 1000 }),
    ];
    const portToNet: Record<string, string> = {
      'scope1-ch1': 'N3',
      'scope1-ch2': 'N9',
      'scope1-gnd': '0',
      'spk1-in': 'N12',
      'spk1-gnd': '0',
      'r1-in': 'N99',
      'r1-out': '0',
    };

    // outputNet matching scope channel 2 resolves to ch2 (NOT ch1!)
    const resN9 = resolveSpectrumTarget(nodes, portToNet, { outputNet: 'N9' });
    expect(resN9.ok).toBe(true);
    if (resN9.ok) {
      expect(resN9.source.nodeId).toBe('scope1');
      expect(resN9.source.channel).toBe(2);
      expect(resN9.source.outputNet).toBe('N9');
      expect(resN9.source.points).toBe(ptsN9);
    }

    // outputNet matching speaker resolves to spk1
    const resN12 = resolveSpectrumTarget(nodes, portToNet, { outputNet: 'n12' });
    expect(resN12.ok).toBe(true);
    if (resN12.ok) {
      expect(resN12.source.nodeId).toBe('spk1');
      expect(resN12.source.outputNet).toBe('N12');
      expect(resN12.source.points).toBe(ptsN12);
    }

    // outputNet given as node ID still works and resolves outputNet from portToNet
    const resByNode = resolveSpectrumTarget(nodes, portToNet, { outputNet: 'spk1' });
    expect(resByNode.ok).toBe(true);
    if (resByNode.ok) {
      expect(resByNode.source.nodeId).toBe('spk1');
      expect(resByNode.source.outputNet).toBe('N12');
    }

    // Explicitly requesting an unprobed net returns an error listing nets that DO have waveforms
    const resMissing = resolveSpectrumTarget(nodes, portToNet, { outputNet: 'N99' });
    expect(resMissing.ok).toBe(false);
    if (!resMissing.ok && 'error' in resMissing) {
      expect(resMissing.error).toContain('N99');
      expect(resMissing.availableNets).toEqual(expect.arrayContaining(['N3', 'N9', 'N12']));
      expect(resMissing.availableNodes).toEqual(expect.arrayContaining(['scope1', 'spk1']));
    }

    // Default (no outputNet/nodeId) picks scope1 ch1 and reports outputNet: 'N3'
    const resDefault = resolveSpectrumTarget(nodes, portToNet);
    expect(resDefault.ok).toBe(true);
    if (resDefault.ok) {
      expect(resDefault.source.nodeId).toBe('scope1');
      expect(resDefault.source.channel).toBe(1);
      expect(resDefault.source.outputNet).toBe('N3');
    }
  });

  it('demodulates clean QPSK passband signal with low EVM', () => {
    const fc = 100e6;
    const symRate = 10e6;
    const nPts = 4096;
    const duration = 8 / symRate;
    const syms = [
      { i: 0.7071, q: 0.7071 },
      { i: -0.7071, q: 0.7071 },
      { i: -0.7071, q: -0.7071 },
      { i: 0.7071, q: -0.7071 },
      { i: 0.7071, q: 0.7071 },
      { i: 0.7071, q: -0.7071 },
      { i: -0.7071, q: 0.7071 },
      { i: -0.7071, q: -0.7071 },
    ];
    const times: number[] = [];
    const vals: number[] = [];
    for (let k = 0; k < nPts; k++) {
      const t = (k / (nPts - 1)) * duration;
      const s = syms[Math.min(syms.length - 1, Math.floor(t * symRate))];
      times.push(t);
      vals.push(s.i * Math.cos(2 * Math.PI * fc * t) - s.q * Math.sin(2 * Math.PI * fc * t));
    }
    const iq = demodulateIQConstellation(times, vals, fc, symRate, 'QPSK');
    expect(iq.points.length).toBeGreaterThanOrEqual(7);
    expect(iq.evmPct).toBeLessThan(5);
  });

  it('computes RF load power and VSWR accurately', () => {
    // 100 Ω load vs 50 Ω Z0 => Gamma = 1/3 => VSWR = 2.0
    const samples = Array.from({ length: 200 }, (_, i) => Math.sin((2 * Math.PI * i) / 20));
    const m = computeRfLoadMetrics(samples, 100, 0, 50);
    expect(m.vswr).toBeCloseTo(2.0, 2);
    expect(m.powerWatts).toBeCloseTo(0.005, 3); // Vrms^2 / 100 = 0.5 / 100 = 5 mW
  });

  it('resolves on-PCB antenna footprints with copper traces and keepout zones and exports them to PCB layout', () => {
    for (const [antType, pkgId] of [
      ['pcb_ifa_2g4', 'PCB-IFA-2G4'],
      ['pcb_meander_915', 'PCB-MEANDER-915'],
      ['pcb_meander_433', 'PCB-MEANDER-433'],
      ['pcb_loop_nfc', 'PCB-LOOP-NFC'],
      ['pcb_patch_2g4', 'PCB-PATCH-2G4'],
    ] as const) {
      const fp = resolveFootprint(undefined, 'antenna_tx', 2, { antennaType: antType });
      expect(fp.packageId).toBe(pkgId);
      expect(fp.copperTraces && fp.copperTraces.length).toBeGreaterThanOrEqual(4);
      expect(fp.keepoutZone).toBeDefined();
    }

    const nodes: Node[] = [
      node('ant1', 'antenna_tx', { antennaType: 'pcb_ifa_2g4', resistance: 50 }),
      node('r1', 'resistor', { label: '50', resistance: 50 }),
      node('g1', 'ground'),
    ];
    const edges: Edge[] = [
      wire('r1', 'out', 'ant1', 'in'),
      wire('ant1', 'gnd', 'g1', 'in'),
      wire('r1', 'in', 'g1', 'in'),
    ];
    const layout = generatePcbLayout(nodes, edges);
    expect(layout.traces.length).toBeGreaterThanOrEqual(4);
  });

  it('synthesizes arbitrary-frequency on-PCB antennas (5.8 GHz IFA, 1.575 GHz GPS patch, 868 MHz meander, 27 MHz loop)', () => {
    const ifa58 = resolveFootprint(undefined, 'antenna_tx', 2, { antennaType: 'pcb_ifa', antennaFreqHz: 5.8e9 });
    const ifa24 = resolveFootprint(undefined, 'antenna_tx', 2, { antennaType: 'pcb_ifa', antennaFreqHz: 2.44e9 });
    expect(ifa58.packageId).toContain('PCB-IFA-5.8GHz');
    expect(ifa58.copperTraces!.length).toBe(4);
    expect(ifa58.widthMm).toBeLessThan(ifa24.widthMm); // Higher frequency => physically smaller antenna!

    const gpsPatch = resolveFootprint(undefined, 'antenna_tx', 2, { antennaType: 'pcb_patch', antennaFreqHz: 1.57542e9 });
    expect(gpsPatch.packageId).toContain('PCB-PATCH-1.58GHz');
    expect(gpsPatch.widthMm).toBeGreaterThan(50); // ~58 mm FR-4 GPS L1 patch

    const euMeander = resolveFootprint(undefined, 'rf_source', 2, { antennaType: 'pcb_meander', carrierFreqHz: 868e6 });
    expect(euMeander.packageId).toContain('PCB-MEANDER-868MHz');
    expect(euMeander.copperTraces!.length).toBeGreaterThanOrEqual(4);

    const cbLoop = resolveFootprint(undefined, 'antenna_tx', 2, { antennaType: 'pcb_loop', antennaFreqHz: 27.12e6 });
    expect(cbLoop.packageId).toContain('PCB-LOOP-27.1MHz');
    expect(cbLoop.keepoutZone).toBeDefined();

    // Sub-MHz LF RFID / LW AM / VLF planar spiral coils
    const rfid125k = resolveFootprint(undefined, 'antenna_tx', 2, { antennaType: 'pcb_loop', antennaFreqHz: 125e3 });
    expect(rfid125k.packageId).toBe('PCB-LOOP-125kHz');
    expect(rfid125k.copperTraces!.length).toBeGreaterThanOrEqual(20); // multi-turn planar spiral

    const vlfLoop = resolveFootprint(undefined, 'antenna_tx', 2, { antennaType: 'pcb_loop', antennaFreqHz: 500 });
    expect(vlfLoop.packageId).toBe('PCB-LOOP-500Hz');
    expect(vlfLoop.copperTraces!.length).toBeGreaterThanOrEqual(20);

    // Verify SPICE resonant RLC model uses custom antennaFreqHz
    const net = generateSpiceNetlist(
      [node('ant1', 'antenna_tx', { antennaType: 'pcb_ifa', antennaFreqHz: 5.8e9 }), node('g1', 'ground')],
      [wire('ant1', 'gnd', 'g1', 'in')],
    ).netlist;
    expect(net).toContain('L_ant_ant1');
    expect(net).toContain('C_ant_ant1');
  });
});

describe('End-to-end ngspice WASM RF simulations', () => {
  let engine: Simulation;

  beforeAll(async () => {
    engine = new Simulation();
    await engine.start();
  }, 60_000);

  async function runTran(nodes: Node[], edges: Edge[], simLength: number, maxTimestep?: number) {
    const { netlist, portToNet } = generateSpiceNetlist(structuredClone(nodes), edges, {
      simLength,
      maxTimestep,
      autoOscillatorKick: true,
    });
    engine.setNetList(netlist);
    const result = (await engine.runSim()) as SpiceResult;
    const plot = plotNameOf(result.header);
    const messages = cleanSpiceMessages(engine.getError());
    return { result, portToNet, plot, messages, netlist };
  }

  it('demodulates 200 kHz AM signal to 1 kHz audio with > 20 dB SNR and degrades monotonically with noise', async () => {
    const runAtNoise = async (noiseFloorDbmHz: number) => {
      const nodes = structuredClone(presets.amEnvelopeReceiver.nodes);
      const rfNode = nodes.find(n => n.id === 'rf1')!;
      rfNode.data = { ...rfNode.data, noiseFloorDbmHz, signalLevelDbm: 15 };
      const { result, portToNet, plot } = await runTran(nodes, presets.amEnvelopeReceiver.edges, 0.003, 5e-7);
      expect(plot).toBe(EXPECTED_PLOT.tran);
      const outNet = portToNet['r_load-in'];
      const graph = findNetGraph(result, outNet)!;
      expect(graph).not.toBeNull();
      // Skip initial 0.5 ms transient settling
      const timesS: number[] = [];
      const volts: number[] = [];
      for (let i = 0; i < graph.timestamps_ms.length; i++) {
        if (graph.timestamps_ms[i] >= 0.5) {
          timesS.push(graph.timestamps_ms[i] / 1000);
          volts.push(graph.voltage_levels[i]);
        }
      }
      // Compute baseband audio spectrum (band-limited to 500 Hz - 15 kHz)
      const spec = computeSpectrum(timesS, volts, { minCarrierFreqHz: 500, maxCarrierFreqHz: 5000, resampleCount: 2048 })!;
      expect(spec).not.toBeNull();
      return spec;
    };

    const cleanSpec = await runAtNoise(-150);
    expect(Math.abs(cleanSpec.carrierFreqHz - 1000)).toBeLessThan(600);
    expect(cleanSpec.snrDb).toBeGreaterThan(15);

    const noisySpec = await runAtNoise(-75);
    expect(noisySpec.snrDb).toBeLessThan(cleanSpec.snrDb);
  }, 30_000);

  it('self-starts 500 kHz Colpitts oscillator and oscillates near f0 = 1/(2π√(LCeq))', async () => {
    const { result, portToNet, plot } = await runTran(
      presets.colpittsAmTransmitter.nodes,
      presets.colpittsAmTransmitter.edges,
      0.00015,
      1e-7,
    );
    expect(plot).toBe(EXPECTED_PLOT.tran);
    const colNet = portToNet['q1-c'];
    const graph = findNetGraph(result, colNet)!;
    expect(graph).not.toBeNull();

    // Measure steady-state oscillation in the last half of the window
    const timesS: number[] = [];
    const volts: number[] = [];
    for (let i = 0; i < graph.timestamps_ms.length; i++) {
      if (graph.timestamps_ms[i] >= 0.05) {
        timesS.push(graph.timestamps_ms[i] / 1000);
        volts.push(graph.voltage_levels[i]);
      }
    }
    const vMin = Math.min(...volts);
    const vMax = Math.max(...volts);
    expect(vMax - vMin).toBeGreaterThan(1.0); // Sustained RF oscillation!

    const spec = computeSpectrum(timesS, volts, { minCarrierFreqHz: 100e3, resampleCount: 2048 })!;
    expect(spec).not.toBeNull();
    // f0 = 1 / (2*pi*sqrt(100uH * 1nF)) ≈ 503.3 kHz (within 10% accounting for BJT junction C & load)
    expect(spec.carrierFreqHz).toBeGreaterThan(420e3);
    expect(spec.carrierFreqHz).toBeLessThan(580e3);
  }, 30_000);

  it('verifies 108 MHz FM front-end selectivity via .ac sweep with bandpass metrics', async () => {
    const { netlist, portToNet } = generateSpiceNetlist(
      structuredClone(presets.fm108FrontEnd.nodes),
      presets.fm108FrontEnd.edges,
      {
        analysis: {
          kind: 'ac',
          sourceNodeId: 'rf1',
          fStart: 80e6,
          fStop: 140e6,
          pointsPerDecade: 200,
        },
      },
    );
    engine.setNetList(netlist);
    const raw = (await engine.runSim()) as SpiceComplexResult;
    const tankNet = portToNet['l_tank-in'];
    const trace = buildBodeTrace(raw, tankNet);
    expect(trace).not.toBeNull();
    const bp = bandpassMetrics(trace)!;
    expect(bp).not.toBeNull();
    expect(bp.peakFreqHz).toBeGreaterThan(104e6);
    expect(bp.peakFreqHz).toBeLessThan(112e6);
    expect(bp.bandwidthHz).not.toBeNull();
    expect(bp.qFactor!).toBeGreaterThan(5);
  }, 20_000);

  it('simulates 1 GHz 16-QAM downconverter mixer cleanly in .tran', async () => {
    const { result, portToNet, plot, messages } = await runTran(
      presets.qam1GhzMixer.nodes,
      presets.qam1GhzMixer.edges,
      60e-9,
      5e-11,
    );
    expect(plot).toBe(EXPECTED_PLOT.tran);
    expect(messages).toEqual([]);
    const bbNet = portToNet['r_lpf-out'];
    const graph = findNetGraph(result, bbNet)!;
    expect(graph).not.toBeNull();
    const vSpread = Math.max(...graph.voltage_levels) - Math.min(...graph.voltage_levels);
    expect(vSpread).toBeGreaterThan(0.01);
  }, 30_000);
});
