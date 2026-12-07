import { describe, it, expect, beforeAll } from 'vitest';
import type { Node } from '@xyflow/react';
import { Simulation } from 'eecircuit-engine';
import type { EmitContext, PartEmitter } from '../src/utils/netlist/part';
import { pll } from '../src/utils/netlist/parts/pll';
import { vco } from '../src/utils/netlist/parts/vco';
import { comparator } from '../src/utils/netlist/parts/comparator';
import { vreg } from '../src/utils/netlist/parts/vreg';
import { analogSwitch } from '../src/utils/netlist/parts/analogSwitch';
import { generateSpiceNetlist } from '../src/utils/spice';
import { presets } from '../src/utils/presets';
import { findNetGraph } from '../src/utils/netlistResult';
import { EXPECTED_PLOT, cleanSpiceMessages, plotNameOf } from '../src/utils/simDiagnostics';
import type { SpiceResult } from '../src/types/simulation';

const mkNode = (id: string, type: string, data: Record<string, unknown> = {}): Node => ({
  id,
  type,
  position: { x: 0, y: 0 },
  data,
});

function mkCtx(netMap: Record<string, string>, simLength = 0.01): EmitContext {
  let floatIdx = 1;
  return {
    net: (handle: string) => {
      if (handle in netMap) return netMap[handle];
      const f = `NC_${floatIdx++}`;
      netMap[handle] = f;
      return f;
    },
    acDrive: '',
    time: 0,
    length: simLength,
    logic: () => null,
    realtime: false,
  };
}

function buildTestNetlist(
  emitter: PartEmitter,
  partNode: Node,
  pinNets: Record<string, string>,
  extraCards: string,
  tStep: string,
  tStop: string,
): string {
  const ctx = mkCtx({ ...pinNets });
  const cards = emitter.emit(partNode, ctx);
  const lib = emitter.library ? emitter.library([partNode]) : '';
  return [
    'Analog Mixed-Signal Part Test',
    cards.trimEnd(),
    extraCards.trimEnd(),
    lib.trimEnd(),
    `.tran ${tStep} ${tStop}`,
    '.end',
    '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** Count rising crossings of a threshold in a waveform slice. */
function measureFreqHz(timestampsMs: number[], voltages: number[], startMs: number, threshold: number): number {
  const crossingsS: number[] = [];
  for (let i = 1; i < timestampsMs.length; i++) {
    if (timestampsMs[i] < startMs) continue;
    if (voltages[i - 1] < threshold && voltages[i] >= threshold) {
      const frac = (threshold - voltages[i - 1]) / Math.max(1e-12, voltages[i] - voltages[i - 1]);
      const tMs = timestampsMs[i - 1] + frac * (timestampsMs[i] - timestampsMs[i - 1]);
      crossingsS.push(tMs / 1000);
    }
  }
  if (crossingsS.length < 2) return 0;
  const totalTime = crossingsS[crossingsS.length - 1] - crossingsS[0];
  return (crossingsS.length - 1) / totalTime;
}

describe('Analog & Mixed-Signal IC netlist emitters', () => {
  it('emits valid SPICE cards and libraries for pll, vco, comparator, vreg, and analog_switch', () => {
    const nPll = mkNode('pll-1', 'pll', { pdMode: 'xor', fMin: 500, fMax: 5000, vdd: 5 });
    const pllCards = pll.emit(nPll, mkCtx({ ref: 'Nref', sig_in: 'Nsig', vco_in: 'Nvin', pc_out: 'Npc', vco_out: 'Nvco', gnd: '0' }));
    expect(pllCards).toContain('B_pll_pc_pll_1');
    expect(pllCards).toContain('C_pll_phi_pll_1');
    expect(pllCards).toContain('B_pll_vco_pll_1');

    const nVco = mkNode('vco-1', 'vco', { fCenter: 1000, kvco: 500, vcoWaveform: 'sine' });
    const vcoCards = vco.emit(nVco, mkCtx({ vctrl: 'Nctrl', out: 'Nout', gnd: '0' }));
    expect(vcoCards).toContain('C_vco_phi_vco_1');
    expect(vcoCards).toContain('B_vco_out_vco_1');

    const nCmp = mkNode('cmp-1', 'comparator', { model: 'lm393', outputStage: 'open-collector', hysteresisMv: 5 });
    const cmpCards = comparator.emit(nCmp, mkCtx({ in_pos: 'Np', in_neg: 'Nn', vcc: 'Nvcc', vee: '0', out: 'Nout' }));
    const cmpLib = comparator.library!([nCmp]);
    expect(cmpCards).toContain('S_cmp_cmp_1 Nout 0 Nn Np SW_CMP_cmp_1');
    expect(cmpLib).toContain('.model SW_CMP_cmp_1 sw(');

    const nVreg = mkNode('u-reg1', 'vreg', { regModel: '7805' });
    const vregCards = vreg.emit(nVreg, mkCtx({ in: 'Nin', out: 'Nout', gnd: '0' }));
    expect(vregCards).toContain('B_vreg_v_u_reg1');
    expect(vregCards).toContain('B_vreg_iin_u_reg1');

    const nAsw = mkNode('asw-1', 'analog_switch', { rOn: 50, rOff: 1e9, vThreshold: 2.5 });
    const aswCards = analogSwitch.emit(nAsw, mkCtx({ in: 'Nin', out: 'Nout', ctrl: 'Nctrl', gnd: '0' }));
    const aswLib = analogSwitch.library!([nAsw]);
    expect(aswCards).toContain('S_asw_asw_1 Nin Nout Nctrl 0 SW_ASW_asw_1');
    expect(aswLib).toContain('.model SW_ASW_asw_1 sw(vt=2.5 vh=0.1 ron=50 roff=1000000000)');
  });
});

describe('End-to-end ngspice WASM simulations for RF, Timing & Analog/Mixed-Signal ICs', () => {
  let engine: Simulation;

  beforeAll(async () => {
    engine = new Simulation();
    await engine.start();
  }, 60_000);

  async function runNetlist(netlist: string) {
    engine.setNetList(netlist);
    const result = (await engine.runSim()) as SpiceResult;
    const plot = plotNameOf(result.header);
    const messages = cleanSpiceMessages(engine.getError());
    return { result, plot, messages };
  }

  it('VCO: frequency increases with control voltage and supports square wave mode', async () => {
    const runVco = async (vCtrl: number, vcoWaveform: 'sine' | 'square') => {
      const n = mkNode('vco1', 'vco', {
        fCenter: 1000,
        kvco: 500,
        fMin: 100,
        fMax: 10000,
        vcoWaveform,
        amplitude: 2.5,
        dcOffset: 2.5,
      });
      const netlist = buildTestNetlist(
        vco,
        n,
        { vctrl: 'Nctrl', out: 'Nout', gnd: '0' },
        `Vctrl Nctrl 0 DC ${vCtrl}\nRload Nout 0 10k\n`,
        '20u',
        '10m',
      );
      const { result, plot, messages } = await runNetlist(netlist);
      expect(plot).toBe(EXPECTED_PLOT.tran);
      expect(messages).toEqual([]);
      const g = findNetGraph(result, 'Nout')!;
      expect(g).not.toBeNull();
      const freq = measureFreqHz(g.timestamps_ms, g.voltage_levels, 1.0, 2.5);
      return { freq, vMin: Math.min(...g.voltage_levels), vMax: Math.max(...g.voltage_levels) };
    };

    const at0V = await runVco(0, 'sine');
    const at2V = await runVco(2, 'sine');
    const sq2V = await runVco(2, 'square');

    expect(at0V.freq).toBeGreaterThan(950);
    expect(at0V.freq).toBeLessThan(1050);
    expect(at2V.freq).toBeGreaterThan(1900);
    expect(at2V.freq).toBeLessThan(2100);
    expect(at2V.freq).toBeGreaterThan(at0V.freq * 1.8);
    expect(sq2V.freq).toBeGreaterThan(1900);
    expect(sq2V.vMax - sq2V.vMin).toBeGreaterThan(4.5);
  }, 30_000);

  it('Voltage Regulator: 7805 regulates 12V -> ~5V, drops out at 4V, AMS1117 -> 3.3V, LM317 -> 5V', async () => {
    const runVreg = async (data: Record<string, unknown>, vIn: number, extra = 'Rload Nout 0 50\n', pinNets: Record<string, string> = { in: 'Nin', out: 'Nout', gnd: '0' }) => {
      const n = mkNode('reg1', 'vreg', data);
      const netlist = buildTestNetlist(
        vreg,
        n,
        pinNets,
        `Vin Nin 0 DC ${vIn}\n${extra}`,
        '50u',
        '1m',
      );
      const { result, plot, messages } = await runNetlist(netlist);
      expect(plot).toBe(EXPECTED_PLOT.tran);
      expect(messages).toEqual([]);
      const gOut = findNetGraph(result, 'Nout')!;
      expect(gOut).not.toBeNull();
      return gOut.voltage_levels[gOut.voltage_levels.length - 1];
    };

    // 7805 regulating 12V -> ~5.0V (with 50 ohm load = 100mA, 0.05 ohm Rout -> ~4.995V)
    const v7805Reg = await runVreg({ regModel: '7805' }, 12);
    expect(v7805Reg).toBeGreaterThan(4.95);
    expect(v7805Reg).toBeLessThan(5.05);

    // 7805 in dropout at Vin = 4V -> ~2.0V (4V - 2V dropout)
    const v7805Drop = await runVreg({ regModel: '7805' }, 4);
    expect(v7805Drop).toBeGreaterThan(1.9);
    expect(v7805Drop).toBeLessThan(2.1);

    // AMS1117-3.3 regulating 5V -> ~3.3V
    const v3v3 = await runVreg({ regModel: 'ams1117_3v3' }, 5);
    expect(v3v3).toBeGreaterThan(3.25);
    expect(v3v3).toBeLessThan(3.35);

    // LM317 with R1=240 ohm (out->adj) and R2=1k ohm (adj->gnd) => 1.25*(1 + 1000/240) + 50uA*1k ≈ 6.51V
    const vLm317 = await runVreg(
      { regModel: 'lm317' },
      12,
      'R1 Nout Nadj 240\nR2 Nadj 0 1k\nRload Nout 0 100\n',
      { in: 'Nin', out: 'Nout', gnd: 'Nadj' },
    );
    expect(vLm317).toBeGreaterThan(6.3);
    expect(vLm317).toBeLessThan(6.7);
  }, 30_000);

  it('Comparator: LM393 open-collector pulls low and releases high with pull-up; push-pull drives rail-to-rail', async () => {
    // Open-collector LM393 with 10k pull-up to 5V, sweeping in_pos from 0V to 5V against in_neg=2.5V
    const nOc = mkNode('cmp1', 'comparator', { model: 'lm393', outputStage: 'open-collector', hysteresisMv: 10 });
    const netOc = buildTestNetlist(
      comparator,
      nOc,
      { in_pos: 'Np', in_neg: 'Nn', vcc: 'Nvcc', vee: '0', out: 'Nout' },
      [
        'Vvcc Nvcc 0 DC 5',
        'Vneg Nn 0 DC 2.5',
        'Vpos Np 0 PWL(0 0 1m 5)',
        'Rpu Nvcc Nout 10k',
      ].join('\n'),
      '10u',
      '1m',
    );
    const ocRes = await runNetlist(netOc);
    expect(ocRes.plot).toBe(EXPECTED_PLOT.tran);
    expect(ocRes.messages).toEqual([]);
    const gOc = findNetGraph(ocRes.result, 'Nout')!;
    expect(gOc.voltage_levels[0]).toBeLessThan(0.1);
    expect(gOc.voltage_levels[gOc.voltage_levels.length - 1]).toBeGreaterThan(4.9);

    // Push-pull TLV3501 with floating rails (defaults to 0V..vHigh=5V)
    const nPp = mkNode('cmp2', 'comparator', { model: 'tlv3501', outputStage: 'push-pull', hysteresisMv: 6, vHigh: 5 });
    const netPp = buildTestNetlist(
      comparator,
      nPp,
      { in_pos: 'Np', in_neg: 'Nn', out: 'Nout' },
      [
        'Vneg Nn 0 DC 2.5',
        'Vpos Np 0 PWL(0 0 1m 5)',
        'Rload Nout 0 10k',
      ].join('\n'),
      '10u',
      '1m',
    );
    const ppRes = await runNetlist(netPp);
    expect(ppRes.plot).toBe(EXPECTED_PLOT.tran);
    expect(ppRes.messages).toEqual([]);
    const gPp = findNetGraph(ppRes.result, 'Nout')!;
    expect(gPp.voltage_levels[0]).toBeLessThan(0.2);
    expect(gPp.voltage_levels[gPp.voltage_levels.length - 1]).toBeGreaterThan(4.8);
  }, 30_000);

  it('Analog Switch: passes 1 kHz sine when ctrl=5V and blocks when ctrl=0V', async () => {
    const runSwitch = async (vCtrl: number) => {
      const n = mkNode('asw1', 'analog_switch', { rOn: 50, rOff: 1e9, vThreshold: 2.5 });
      const netlist = buildTestNetlist(
        analogSwitch,
        n,
        { in: 'Nin', out: 'Nout', ctrl: 'Nctrl', gnd: '0' },
        [
          'Vin Nin 0 SIN(0 2 1000)',
          `Vctrl Nctrl 0 DC ${vCtrl}`,
          'Rload Nout 0 10k',
        ].join('\n'),
        '20u',
        '2m',
      );
      const { result, plot, messages } = await runNetlist(netlist);
      expect(plot).toBe(EXPECTED_PLOT.tran);
      expect(messages).toEqual([]);
      const g = findNetGraph(result, 'Nout')!;
      return Math.max(...g.voltage_levels.map(Math.abs));
    };

    const peakOn = await runSwitch(5);
    const peakOff = await runSwitch(0);

    // On: 2V * 10k / (10k + 50) ≈ 1.99V
    expect(peakOn).toBeGreaterThan(1.9);
    expect(peakOn).toBeLessThan(2.05);
    // Off: 2V * 10k / 1G ≈ 20uV
    expect(peakOff).toBeLessThan(0.001);
  }, 30_000);

  it('PLL: tracks a 2 kHz reference signal in closed-loop XOR mode and converges in PFD mode', async () => {
    // Closed-loop CD4046 PLL:
    // ref = 2 kHz square wave (0..5V), sig_in = vco_out, pc_out -> RC filter (10k, 100nF) -> vco_in
    const nXor = mkNode('pll1', 'pll', { pdMode: 'xor', fMin: 500, fMax: 4500, divideN: 1, vdd: 5 });
    const netXor = buildTestNetlist(
      pll,
      nXor,
      { ref: 'Nref', sig_in: 'Nvco', vco_in: 'Nvin', pc_out: 'Npc', vco_out: 'Nvco', gnd: '0' },
      [
        'Vref Nref 0 PULSE(0 5 0 1u 1u 249u 500u)',
        'Rfilt Npc Nvin 10k',
        'Cfilt Nvin 0 100n',
        'Rload Nvco 0 10k',
      ].join('\n'),
      '10u',
      '20m',
    );
    const xorRes = await runNetlist(netXor);
    expect(xorRes.plot).toBe(EXPECTED_PLOT.tran);
    expect(xorRes.messages).toEqual([]);
    const gVco = findNetGraph(xorRes.result, 'Nvco')!;
    const gVin = findNetGraph(xorRes.result, 'Nvin')!;
    expect(gVco).not.toBeNull();
    expect(gVin).not.toBeNull();

    // Measure VCO frequency over the second half (10ms..20ms) after loop lock
    const lockedFreq = measureFreqHz(gVco.timestamps_ms, gVco.voltage_levels, 10, 2.5);
    expect(lockedFreq).toBeGreaterThan(1800);
    expect(lockedFreq).toBeLessThan(2200);

    // Verify PFD mode also simulates cleanly without convergence warnings
    const nPfd = mkNode('pll2', 'pll', { pdMode: 'pfd', fMin: 500, fMax: 4500, divideN: 1, vdd: 5 });
    const netPfd = buildTestNetlist(
      pll,
      nPfd,
      { ref: 'Nref', sig_in: 'Nvco', vco_in: 'Nvin', pc_out: 'Npc', vco_out: 'Nvco', gnd: '0' },
      [
        'Vref Nref 0 PULSE(0 5 0 1u 1u 249u 500u)',
        'Rfilt Npc Nvin 10k',
        'Cfilt Nvin 0 100n',
        'Rload Nvco 0 10k',
      ].join('\n'),
      '20u',
      '10m',
    );
    const pfdRes = await runNetlist(netPfd);
    expect(pfdRes.plot).toBe(EXPECTED_PLOT.tran);
    expect(pfdRes.messages).toEqual([]);
  }, 40_000);

  it('PLL: PFD mode locks accurately at 350 Hz, 600 Hz, and 850 Hz', async () => {
    const runPfd = async (fRef: number) => {
      const periodUs = Math.round(1e6 / fRef);
      const halfUs = Math.round(periodUs / 2) - 1;
      const nPfd = mkNode('pll_pfd', 'pll', { pdMode: 'pfd', fMin: 300, fMax: 900, divideN: 1, vdd: 5 });
      const net = buildTestNetlist(
        pll,
        nPfd,
        { ref: 'Nref', sig_in: 'Nvco', vco_in: 'Nvin', pc_out: 'Npc', vco_out: 'Nvco', gnd: '0' },
        [
          `Vref Nref 0 PULSE(0 5 0 1u 1u ${halfUs}u ${periodUs}u)`,
          'Rfilt Npc Nvin 10k',
          'Cfilt Nvin 0 470n',
          'Rload Nvco 0 10k',
        ].join('\n'),
        '25u',
        '60m',
      );
      const { result, plot, messages } = await runNetlist(net);
      expect(plot).toBe(EXPECTED_PLOT.tran);
      expect(messages).toEqual([]);
      const gVco = findNetGraph(result, 'Nvco')!;
      expect(gVco).not.toBeNull();
      return measureFreqHz(gVco.timestamps_ms, gVco.voltage_levels, 35, 2.5);
    };

    const f350 = await runPfd(350);
    const f600 = await runPfd(600);
    const f850 = await runPfd(850);

    expect(f350).toBeGreaterThan(320);
    expect(f350).toBeLessThan(380);
    expect(f600).toBeGreaterThan(560);
    expect(f600).toBeLessThan(640);
    expect(f850).toBeGreaterThan(800);
    expect(f850).toBeLessThan(900);
  }, 60_000);

  it('PLL: divideN = 2 synthesizes ~1200 Hz on vco_out from a 600 Hz reference', async () => {
    const nDiv = mkNode('pll_div2', 'pll', { pdMode: 'pfd', fMin: 400, fMax: 2000, divideN: 2, vdd: 5 });
    const net = buildTestNetlist(
      pll,
      nDiv,
      { ref: 'Nref', sig_in: 'Nvco', vco_in: 'Nvin', pc_out: 'Npc', vco_out: 'Nvco', gnd: '0' },
      [
        'Vref Nref 0 PULSE(0 5 0 1u 1u 832u 1667u)',
        'Rfilt Npc Nvin 10k',
        'Cfilt Nvin 0 220n',
        'Rload Nvco 0 10k',
      ].join('\n'),
      '20u',
      '50m',
    );
    const { result, plot, messages } = await runNetlist(net);
    expect(plot).toBe(EXPECTED_PLOT.tran);
    expect(messages).toEqual([]);
    const gVco = findNetGraph(result, 'Nvco')!;
    expect(gVco).not.toBeNull();
    const fVco = measureFreqHz(gVco.timestamps_ms, gVco.voltage_levels, 25, 2.5);
    expect(fVco).toBeGreaterThan(1120);
    expect(fVco).toBeLessThan(1280);
  }, 40_000);

  it('PLL preset: locks near 600 Hz with low-ripple control voltage on Ch2', async () => {
    const p = presets.pllSynthesizer;
    const { netlist, portToNet } = generateSpiceNetlist(p.nodes as never, p.edges as never, { simLength: p.recommendedSimLength ?? 0.02 });
    const { result, plot, messages } = await runNetlist(netlist);
    expect(plot).toBe(EXPECTED_PLOT.tran);
    expect(messages).toEqual([]);
    const gOut = findNetGraph(result, portToNet['pll1-vco_out'])!;
    const gCtrl = findNetGraph(result, portToNet['pll1-vco_in'])!;
    expect(gOut).toBeDefined();
    expect(gCtrl).toBeDefined();

    // Compute expected lock control voltage from preset params: vdd * (fRef - fMin) / (fMax - fMin)
    const pllNode = p.nodes.find(n => n.id === 'pll1')!;
    const clkNode = p.nodes.find(n => n.id === 'clk1')!;
    const fMin = Number((pllNode.data as Record<string, unknown>).fMin ?? 300);
    const fMax = Number((pllNode.data as Record<string, unknown>).fMax ?? 900);
    const vdd = Number((pllNode.data as Record<string, unknown>).vdd ?? 5);
    const fRef = Number((clkNode.data as Record<string, unknown>).frequency ?? 600);
    const expectedVctrl = (vdd * (fRef - fMin)) / (fMax - fMin);

    // Verify Ch2 (vco_in) settles smoothly near expectedVctrl with low ripple (< 0.6 Vpp)
    const half = Math.floor(gCtrl.voltage_levels.length / 2);
    const tailCtrl = gCtrl.voltage_levels.slice(half);
    const minCtrl = Math.min(...tailCtrl);
    const maxCtrl = Math.max(...tailCtrl);
    expect(maxCtrl - minCtrl).toBeLessThan(0.6);
    expect((minCtrl + maxCtrl) / 2).toBeGreaterThan(expectedVctrl - 0.35);
    expect((minCtrl + maxCtrl) / 2).toBeLessThan(expectedVctrl + 0.35);

    // Verify Ch1 (vco_out) frequency in the second half is locked near 600 Hz
    const freqHz = measureFreqHz(gOut.timestamps_ms, gOut.voltage_levels, gOut.timestamps_ms[half], 2.5);
    expect(freqHz).toBeGreaterThan(520);
    expect(freqHz).toBeLessThan(680);
  }, 30_000);
});
