import { type Node, type Edge } from '@xyflow/react';

export interface CircuitPreset {
  name: string;
  nodes: Node[];
  edges: Edge[];
  recommendedSimLength?: number;
  noteCard?: string;
}

// Keep this a plain simulated circuit: presets containing a Heltec HIL node try to
// reach the board over ws://, which the browser blocks as mixed content on the
// deployed (https) site and can knock out WebSerial along with it.
export const DEFAULT_PRESET_KEY = 'basicBlink';

export const empty: CircuitPreset = {
  name: 'Empty',
  nodes: [],
  edges: []
};

export const basicBlink: CircuitPreset = {
  name: 'Basic Blink',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'sg1', type: 'signalgen', position: { x: 120, y: 136 }, data: { label: 'SIGNALGEN', waveform: 'square', frequency: 1, amplitude: 5 } },
    { id: 'r1', type: 'resistor', position: { x: 350, y: 156 }, data: { label: '330Ω' } },
    { id: 'led1', type: 'led', position: { x: 500, y: 168 }, data: { label: 'LED', color: 'red', v_drop: 2.0, max_current: 20, orientation: 'vertical' } },
    { id: 'g1', type: 'ground', position: { x: 504, y: 260 }, data: { label: 'GND' } },
    { id: 'g2', type: 'ground', position: { x: 152, y: 260 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-sg1-r1', source: 'sg1', target: 'r1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-r1-led1', source: 'r1', target: 'led1', sourceHandle: 'out', targetHandle: 'anode', type: 'smoothstep' },
    { id: 'e-led1-g1', source: 'led1', target: 'g1', sourceHandle: 'cathode', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-sg1-g2', source: 'sg1', target: 'g2', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const timer555Blink: CircuitPreset = {
  name: '555 Blinker',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'v1', type: 'voltage', position: { x: 100, y: 80 }, data: { label: '5V' } },
    { id: 't555', type: 'timer555', position: { x: 400, y: 200 }, data: { label: '555 Timer' } },
    { id: 'r1', type: 'resistor', position: { x: 580, y: 48 }, data: { label: '10kΩ', orientation: 'vertical' } },
    { id: 'r2', type: 'resistor', position: { x: 580, y: 148 }, data: { label: '47kΩ', orientation: 'vertical' } },
    { id: 'c1', type: 'capacitor', position: { x: 580, y: 264 }, data: { label: '10µF', orientation: 'vertical' } },
    { id: 'r3', type: 'resistor', position: { x: 280, y: 280 }, data: { label: '330Ω', orientation: 'left' } },
    { id: 'led1', type: 'led', position: { x: 180, y: 276 }, data: { label: 'LED', color: 'blue', v_drop: 2.0, max_current: 20, orientation: 'left' } },
    { id: 'g1', type: 'ground', position: { x: 100, y: 292 }, data: { label: 'GND' } },
    { id: 'g2', type: 'ground', position: { x: 580, y: 348 }, data: { label: 'GND' } },
  ],
  edges: [
    // Power
    { id: 'e-v1-r1', source: 'v1', target: 'r1', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-v1-t4', source: 'v1', target: 't555', sourceHandle: 'pos', targetHandle: '4', type: 'smoothstep' }, // RST to VCC
    { id: 'e-t8-r1', source: 't555', target: 'r1', sourceHandle: '8', targetHandle: 'in', type: 'smoothstep' }, // VCC pin 8 to R1 top
    { id: 'e-v1-g1', source: 'v1', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-t1-g1', source: 't555', target: 'g1', sourceHandle: '1', targetHandle: 'in', type: 'smoothstep' },
    
    // Astable network
    { id: 'e-r1-r2', source: 'r1', target: 'r2', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-t7-r2', source: 't555', target: 'r2', sourceHandle: '7', targetHandle: 'in', type: 'smoothstep' }, // DIS connects directly to R2 top
    { id: 'e-r2-c1', source: 'r2', target: 'c1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-t6-c1', source: 't555', target: 'c1', sourceHandle: '6', targetHandle: 'in', type: 'smoothstep' }, // THR connects directly to C1 top
    { id: 'e-t2-c1', source: 't555', target: 'c1', sourceHandle: '2', targetHandle: 'in', type: 'smoothstep' }, // TRIG connects directly to C1 top
    { id: 'e-c1-g2', source: 'c1', target: 'g2', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    
    // Output
    { id: 'e-t3-r3', source: 't555', target: 'r3', sourceHandle: '3', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-r3-led1', source: 'r3', target: 'led1', sourceHandle: 'out', targetHandle: 'anode', type: 'smoothstep' },
    { id: 'e-led1-g1', source: 'led1', target: 'g1', sourceHandle: 'cathode', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const sineAudio: CircuitPreset = {
  name: 'Sine Wave Audio',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'sg1', type: 'signalgen', position: { x: 100, y: 152 }, data: { label: 'Tone', waveform: 'sine', frequency: 440, amplitude: 2 } },
    { id: 'spk1', type: 'speaker', position: { x: 400, y: 160 }, data: { label: 'Speaker' } },
    { id: 'g1', type: 'ground', position: { x: 412, y: 300 }, data: { label: 'GND' } },
    { id: 'g2', type: 'ground', position: { x: 100, y: 300 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-sg1-spk1', source: 'sg1', target: 'spk1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-sg1-g2', source: 'sg1', target: 'g2', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-spk1-g1', source: 'spk1', target: 'g1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const bjtAmp: CircuitPreset = {
  name: 'BJT Audio Amp',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'v1', type: 'voltage', position: { x: 100, y: 50 }, data: { label: '12V VCC' } },
    { id: 'mic1', type: 'microphone', position: { x: 100, y: 300 }, data: { label: 'Mic', pwlData: [{t:0,v:0}, {t:0.001,v:0.02}, {t:0.002,v:-0.02}, {t:0.003,v:0}] } },
    
    // Input coupling
    { id: 'cin', type: 'capacitor', position: { x: 252, y: 316 }, data: { label: '10µF' } },
    
    // Bias
    { id: 'r1', type: 'resistor', position: { x: 400, y: 150 }, data: { label: '47kΩ', orientation: 'vertical' } },
    { id: 'r2', type: 'resistor', position: { x: 400, y: 400 }, data: { label: '10kΩ', orientation: 'vertical' } },
    { id: 'j_bias', type: 'junction', position: { x: 411.5, y: 327.5 }, data: {} },
    
    // Transistor
    // Named as the part it is, rather than labelled '2N3904' over a hand-set
    // β=300 that belongs to no real device — the catalogue's 2N3904 is β=200
    // with VAF=74 and RB=20, and now that the netlist resolves data.model this
    // amp is simulated with the transistor its schematic claims.
    { id: 'q1', type: 'npn', position: { x: 600, y: 312 }, data: { label: '2N3904', model: '2n3904' } },
    
    // Collector & Emitter resistors
    { id: 'rc', type: 'resistor', position: { x: 612, y: 150 }, data: { label: '2.2kΩ', orientation: 'vertical' } },
    { id: 're', type: 'resistor', position: { x: 612, y: 450 }, data: { label: '1kΩ', orientation: 'vertical' } },
    
    // Output coupling & Speaker
    { id: 'cout', type: 'capacitor', position: { x: 800, y: 298.5 }, data: { label: '470µF' } },
    { id: 'spk1', type: 'speaker', position: { x: 1000, y: 286.5 }, data: { label: 'Speaker', acCouple: true, normalize: true } },
    
    // Grounds
    { id: 'g1', type: 'ground', position: { x: 120, y: 600 }, data: { label: 'GND' } },
  ],
  edges: [
    // Power rails
    { id: 'e-v1-rc', source: 'v1', target: 'rc', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-v1-r1', source: 'v1', target: 'r1', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-v1-g1', source: 'v1', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
    
    // Mic
    { id: 'e-mic-cin', source: 'mic1', target: 'cin', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mic-g1', source: 'mic1', target: 'g1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    
    // Bias divider & Base
    { id: 'e-r1-j', source: 'r1', target: 'j_bias', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-j-r2', source: 'j_bias', target: 'r2', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-cin-j', source: 'cin', target: 'j_bias', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-j-b', source: 'j_bias', target: 'q1', sourceHandle: 'out', targetHandle: 'b', type: 'smoothstep' },
    { id: 'e-r2-g1', source: 'r2', target: 'g1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    
    // Collector
    { id: 'e-rc-c', source: 'rc', target: 'q1', sourceHandle: 'out', targetHandle: 'c', type: 'smoothstep' },
    { id: 'e-c-cout', source: 'q1', target: 'cout', sourceHandle: 'c', targetHandle: 'in', type: 'smoothstep' },
    
    // Emitter
    { id: 'e-q1-re', source: 'q1', target: 're', sourceHandle: 'e', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-re-g1', source: 're', target: 'g1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    
    // Speaker
    { id: 'e-cout-spk', source: 'cout', target: 'spk1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-spk-g1', source: 'spk1', target: 'g1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const micSpeaker: CircuitPreset = {
  name: 'Mic → Speaker',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'mic1', type: 'microphone', position: { x: 100, y: 200 }, data: { label: 'Mic', amplification: 100 } },
    { id: 'spk1', type: 'speaker', position: { x: 400, y: 204 }, data: { label: 'Speaker', acCouple: true, normalize: true } },
    { id: 'g1', type: 'ground', position: { x: 250, y: 400 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-mic-spk', source: 'mic1', target: 'spk1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mic-g1', source: 'mic1', target: 'g1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-spk-g1', source: 'spk1', target: 'g1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const classBamp: CircuitPreset = {
  name: 'Class B Push-Pull',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'v1', type: 'voltage', position: { x: 50, y: 50 }, data: { label: '12V' } },
    { id: 'mic1', type: 'microphone', position: { x: 52, y: 300 }, data: { label: 'Mic', amplification: 50 } },
    { id: 'cin', type: 'capacitor', position: { x: 250, y: 316 }, data: { label: '10uF' } },
    { id: 'r1', type: 'resistor', position: { x: 400, y: 150 }, data: { label: '10k' } },
    { id: 'r2', type: 'resistor', position: { x: 400, y: 450 }, data: { orientation: 'left', label: '10k' } },
    { id: 'q1', type: 'npn', position: { x: 600, y: 200 }, data: { label: 'NPN', bf: 200 } },
    { id: 'q2', type: 'pnp', position: { x: 600, y: 400 }, data: { label: 'PNP', bf: 200 } },
    { id: 'cout', type: 'capacitor', position: { x: 800, y: 332 }, data: { label: '470uF' } },
    { id: 'spk1', type: 'speaker', position: { x: 1000, y: 320 }, data: { label: 'Speaker', acCouple: true, normalize: true } },
    { id: 'g1', type: 'ground', position: { x: 72, y: 550 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-v1-q1c', source: 'v1', target: 'q1', sourceHandle: 'pos', targetHandle: 'c', type: 'smoothstep' },
    { id: 'e-v1-r1', source: 'v1', target: 'r1', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-v1-g1', source: 'v1', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-r1-q1b', source: 'r1', target: 'q1', sourceHandle: 'out', targetHandle: 'b', type: 'smoothstep' },
    { id: 'e-r1-q2b', source: 'r1', target: 'q2', sourceHandle: 'out', targetHandle: 'b', type: 'smoothstep' },
    { id: 'e-r1-r2', source: 'r1', target: 'r2', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-r2-gnd', source: 'r2', target: 'g1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mic-cin', source: 'mic1', target: 'cin', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-cin-base', source: 'cin', target: 'r1', sourceHandle: 'out', targetHandle: 'out', type: 'smoothstep' },
    { id: 'e-mic-gnd', source: 'mic1', target: 'g1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-q1e-cout', source: 'q1', target: 'cout', sourceHandle: 'e', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-q2e-cout', source: 'q2', target: 'cout', sourceHandle: 'e', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-q2c-gnd', source: 'q2', target: 'g1', sourceHandle: 'c', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-cout-spk', source: 'cout', target: 'spk1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-spk-gnd', source: 'spk1', target: 'g1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
  ]
};

// Class AB: series bias resistor (Rbias=1.1k) between NPN and PNP base taps
// Bias chain: VCC → R1(4.7k) → [NPN.b] → Rbias(1.1k) → [PNP.b] → R2(4.7k) → GND
// Rbias drops ~1.3V at divider current, matching 2×Vbe to eliminate crossover dead zone
export const classABamp: CircuitPreset = {
  name: 'Class AB Push-Pull',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'v1', type: 'voltage', position: { x: 50, y: 50 }, data: { label: '12V' } },
    { id: 'mic1', type: 'microphone', position: { x: 52, y: 352 }, data: { label: 'Mic', amplification: 50 } },
    { id: 'cin', type: 'capacitor', position: { x: 250, y: 368 }, data: { label: '10uF' } },
    { id: 'r1', type: 'resistor', position: { x: 420, y: 100 }, data: { label: '4.7k' } },
    { id: 'rbias', type: 'resistor', position: { x: 520, y: 340 }, data: { label: '1.1k' } },
    { id: 'r2', type: 'resistor', position: { x: 420, y: 560 }, data: { orientation: 'horizontal', label: '4.7k' } },
    { id: 'q1', type: 'npn', position: { x: 680, y: 220 }, data: { label: 'NPN', bf: 200 } },
    { id: 'q2', type: 'pnp', position: { x: 680, y: 452 }, data: { label: 'PNP', bf: 200 } },
    { id: 're1', type: 'resistor', position: { x: 850, y: 290 }, data: { label: '22' } },
    { id: 're2', type: 'resistor', position: { x: 850, y: 440 }, data: { label: '22' } },
    { id: 'cout', type: 'capacitor', position: { x: 1020, y: 364 }, data: { label: '470uF' } },
    { id: 'spk1', type: 'speaker', position: { x: 1200, y: 352 }, data: { label: 'Speaker', acCouple: true, normalize: true } },
    { id: 'g1', type: 'ground', position: { x: 72, y: 650 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-v1-q1c', source: 'v1', target: 'q1', sourceHandle: 'pos', targetHandle: 'c', type: 'smoothstep' },
    { id: 'e-v1-r1', source: 'v1', target: 'r1', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-v1-g1', source: 'v1', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
    // Bias chain: R1.out = NPN.b, then Rbias, then Rbias.out = PNP.b
    { id: 'e-r1-q1b', source: 'r1', target: 'q1', sourceHandle: 'out', targetHandle: 'b', type: 'smoothstep' },
    { id: 'e-r1-rbias', source: 'r1', target: 'rbias', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-rbias-q2b', source: 'rbias', target: 'q2', sourceHandle: 'out', targetHandle: 'b', type: 'smoothstep' },
    { id: 'e-rbias-r2', source: 'rbias', target: 'r2', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-r2-gnd', source: 'r2', target: 'g1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    // Input coupling: mic → Cin → NPN base node
    { id: 'e-mic-cin', source: 'mic1', target: 'cin', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-cin-bias', source: 'cin', target: 'r1', sourceHandle: 'out', targetHandle: 'out', type: 'smoothstep' },
    { id: 'e-mic-gnd', source: 'mic1', target: 'g1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    // Emitter resistors → output
    { id: 'e-q1e-re1', source: 'q1', target: 're1', sourceHandle: 'e', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-q2e-re2', source: 'q2', target: 're2', sourceHandle: 'e', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-re1-cout', source: 're1', target: 'cout', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-re2-cout', source: 're2', target: 'cout', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-q2c-gnd', source: 'q2', target: 'g1', sourceHandle: 'c', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-cout-spk', source: 'cout', target: 'spk1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-spk-gnd', source: 'spk1', target: 'g1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const bridgeRectifier: CircuitPreset = {
  name: 'Full Bridge Rectifier',
  recommendedSimLength: 1.0,
  nodes: [
    // Drawn as the canonical two-leg bridge: each vertical leg carries a pair of
    // diodes (cathode up), the AC taps sit at the leg midpoints, V+ is the top
    // rail and V- the bottom rail. A true 45-degree diamond needs diagonal
    // symbols the renderer does not have, so this is its axis-aligned equal.
    { id: 'vac', type: 'acvoltage', position: { x: 100, y: 200 }, data: { label: '10V 60Hz', amplitude: 10, frequency: 60 } },

    // Left leg: AC+ tap between d1 (up to V+) and d2 (down to V-)
    { id: 'd1', type: 'diode', position: { x: 300, y: 140 }, data: { label: 'D1', orientation: 'up' } },
    { id: 'd2', type: 'diode', position: { x: 300, y: 260 }, data: { label: 'D2', orientation: 'up' } },
    // Right leg: AC- tap between d3 and d4
    { id: 'd3', type: 'diode', position: { x: 500, y: 140 }, data: { label: 'D3', orientation: 'up' } },
    { id: 'd4', type: 'diode', position: { x: 500, y: 260 }, data: { label: 'D4', orientation: 'up' } },

    // Load & filter hang between the two rails
    { id: 'rload', type: 'resistor', position: { x: 690, y: 160 }, data: { label: '1k', orientation: 'vertical' } },
    { id: 'cfilter', type: 'capacitor', position: { x: 820, y: 160 }, data: { label: '100u', orientation: 'vertical' } },

    { id: 'scope1', type: 'scope', position: { x: 950, y: 120 }, data: { label: 'Input vs Output' } },

    { id: 'gnd1', type: 'ground', position: { x: 588, y: 380 }, data: { label: 'GND' } },
  ],
  edges: [
    // AC Source to bridge
    { id: 'e-vac-pos-d1', source: 'vac', target: 'd1', sourceHandle: 'pos', targetHandle: 'anode', type: 'smoothstep' },
    { id: 'e-vac-pos-d2', source: 'vac', target: 'd2', sourceHandle: 'pos', targetHandle: 'cathode', type: 'smoothstep' },
    { id: 'e-vac-neg-d3', source: 'vac', target: 'd3', sourceHandle: 'neg', targetHandle: 'anode', type: 'smoothstep' },
    { id: 'e-vac-neg-d4', source: 'vac', target: 'd4', sourceHandle: 'neg', targetHandle: 'cathode', type: 'smoothstep' },
    
    // Bridge Positive output
    { id: 'e-d1-pos', source: 'd1', target: 'rload', sourceHandle: 'cathode', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-d3-pos', source: 'd3', target: 'rload', sourceHandle: 'cathode', targetHandle: 'in', type: 'smoothstep' },
    
    // Bridge Negative output (GND)
    { id: 'e-d2-neg', source: 'd2', target: 'gnd1', sourceHandle: 'anode', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-d4-neg', source: 'd4', target: 'gnd1', sourceHandle: 'anode', targetHandle: 'in', type: 'smoothstep' },
    
    // Load and Filter connections
    { id: 'e-rl-c', source: 'rload', target: 'cfilter', sourceHandle: 'in', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-rl-gnd', source: 'rload', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-c-gnd', source: 'cfilter', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    
    // Scope connections
    { id: 'e-scope-ch1', source: 'vac', target: 'scope1', sourceHandle: 'pos', targetHandle: 'ch1', type: 'smoothstep' },
    { id: 'e-scope-ch2', source: 'rload', target: 'scope1', sourceHandle: 'in', targetHandle: 'ch2', type: 'smoothstep' },
    { id: 'e-scope-gnd', source: 'scope1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const mcuBlink: CircuitPreset = {
  name: 'MCU Blink',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'mcu1', type: 'mcu', position: { x: 100, y: 152 }, data: { label: 'Microcontroller', code: "pinMode('D0', 'OUTPUT');\n\nwhile(true) {\n  digitalWrite('D0', 1);\n  sleep(500);\n  digitalWrite('D0', 0);\n  sleep(500);\n}" } },
    { id: 'r1', type: 'resistor', position: { x: 400, y: 176 }, data: { label: '330Ω' } },
    { id: 'led1', type: 'led', position: { x: 600, y: 172 }, data: { label: 'LED', color: 'blue', v_drop: 2.0, max_current: 20 } },
    { id: 'g1', type: 'ground', position: { x: 604, y: 350 }, data: { label: 'GND' } },
    { id: 'g2', type: 'ground', position: { x: 200, y: 350 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-mcu-r1', source: 'mcu1', target: 'r1', sourceHandle: 'D0', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-r1-led1', source: 'r1', target: 'led1', sourceHandle: 'out', targetHandle: 'anode', type: 'smoothstep' },
    { id: 'e-led1-g1', source: 'led1', target: 'g1', sourceHandle: 'cathode', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mcu-g2', source: 'mcu1', target: 'g2', sourceHandle: 'GND', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const mcuSpeaker: CircuitPreset = {
  name: 'MCU Speaker Tone',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'mcu1', type: 'mcu', position: { x: 100, y: 152 }, data: { label: 'Microcontroller', code: "pinMode('D1', 'OUTPUT');\n\n// Generate 500Hz square wave\nconst halfPeriod = 1;\nwhile(true) {\n  digitalWrite('D1', 1);\n  sleep(halfPeriod);\n  digitalWrite('D1', 0);\n  sleep(halfPeriod);\n}" } },
    { id: 'spk1', type: 'speaker', position: { x: 400, y: 188 }, data: { label: 'Speaker' } },
    { id: 'g1', type: 'ground', position: { x: 412, y: 300 }, data: { label: 'GND' } },
    { id: 'g2', type: 'ground', position: { x: 200, y: 350 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-mcu-spk1', source: 'mcu1', target: 'spk1', sourceHandle: 'D1', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-spk1-g1', source: 'spk1', target: 'g1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mcu-g2', source: 'mcu1', target: 'g2', sourceHandle: 'GND', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const mcuAnalogOut: CircuitPreset = {
  name: 'MCU Sine Wave (A0)',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'mcu1', type: 'mcu', position: { x: 100, y: 164 }, data: { label: 'Microcontroller', code: "pinMode('A0', 'OUTPUT');\n\n// Generate ~5Hz sine wave\nconst freq = 5;\nconst points = 20;\nconst dt = 1000 / (freq * points);\n\nwhile(true) {\n  for(let i=0; i<points; i++) {\n    const rad = (i / points) * 2 * Math.PI;\n    const val = (Math.sin(rad) + 1) * 127;\n    analogWrite('A0', val);\n    \n    // Log first period\n    if (millis() < 1000 / freq) {\n      Serial.println(`t=${millis().toFixed(0)} val=${val.toFixed(0)}`);\n    }\n    sleep(dt);\n  }\n}" } },
    { id: 'scope1', type: 'scope', position: { x: 400, y: 151.1 }, data: { label: 'A0 Output' } },
    { id: 'g1', type: 'ground', position: { x: 356, y: 332 }, data: { label: 'GND' } },
    { id: 'g2', type: 'ground', position: { x: 200, y: 350 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-mcu-scope', source: 'mcu1', target: 'scope1', sourceHandle: 'A0', targetHandle: 'ch1', type: 'smoothstep' },
    { id: 'e-scope-g1', source: 'scope1', target: 'g1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mcu-g2', source: 'mcu1', target: 'g2', sourceHandle: 'GND', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const mcuAnalogIn: CircuitPreset = {
  name: 'MCU Analog Read (A0)',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'vac1', type: 'acvoltage', position: { x: 52, y: 184 }, data: { label: '5V 40Hz', amplitude: 5, frequency: 40 } },
    { id: 'mcu1', type: 'mcu', position: { x: 300, y: 148.5 }, data: { label: 'Microcontroller', code: "pinMode('A0', 'INPUT');\n\n// Read A0 every 5ms and log it\nwhile(true) {\n  const val = analogRead('A0');\n  Serial.println(`t=${millis()}ms -> A0: ${val}`);\n  sleep(5);\n}" } },
    { id: 'g1', type: 'ground', position: { x: 60, y: 300 }, data: { label: 'GND' } },
    { id: 'g2', type: 'ground', position: { x: 300, y: 350 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-vac-mcu', source: 'vac1', target: 'mcu1', sourceHandle: 'pos', targetHandle: 'A0', type: 'smoothstep' },
    { id: 'e-vac-gnd', source: 'vac1', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mcu-gnd', source: 'mcu1', target: 'g2', sourceHandle: 'GND', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const mcuPassThrough: CircuitPreset = {
  name: 'MCU Audio Sampler',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'sg1', type: 'signalgen', position: { x: 50, y: 164 }, data: { label: '440Hz Sine', waveform: 'sine', frequency: 440, amplitude: 5 } },
    { id: 'mcu1', type: 'mcu', position: { x: 300, y: 157.5 }, data: { label: 'Microcontroller', code: "pinMode('A0', 'INPUT');\npinMode('A1', 'OUTPUT');\n\n// Pass-through sampling at 1kHz (1ms)\nwhile(true) {\n  const val = analogRead('A0');\n  // Convert 10-bit ADC to 8-bit DAC\n  analogWrite('A1', val / 4);\n  sleep(1);\n}" } },
    { id: 'spk1', type: 'speaker', position: { x: 600, y: 181 }, data: { label: 'Speaker' } },
    { id: 'g1', type: 'ground', position: { x: 50, y: 300 }, data: { label: 'GND' } },
    { id: 'g2', type: 'ground', position: { x: 300, y: 350 }, data: { label: 'GND' } },
    { id: 'g3', type: 'ground', position: { x: 612, y: 300 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-sg-mcu', source: 'sg1', target: 'mcu1', sourceHandle: 'out', targetHandle: 'A0', type: 'smoothstep' },
    { id: 'e-sg-gnd', source: 'sg1', target: 'g1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mcu-spk', source: 'mcu1', target: 'spk1', sourceHandle: 'A1', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-spk-gnd', source: 'spk1', target: 'g3', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mcu-gnd', source: 'mcu1', target: 'g2', sourceHandle: 'GND', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const mcuCleanAudioSampler: CircuitPreset = {
  name: 'MCU Clean Audio Sampler',
  recommendedSimLength: 1.0,
  nodes: [
    // Signal generation (2V amplitude so it swings 0.5V to 4.5V when biased at 2.5V)
    { id: 'sg1', type: 'signalgen', position: { x: 50, y: 300 }, data: { label: '440Hz Sine', waveform: 'sine', frequency: 440, amplitude: 2 } },
    { id: 'cin', type: 'capacitor', position: { x: 200, y: 320 }, data: { label: '10µF AC Couple', capacitance: 10e-6 } },
    
    // DC Bias network
    { id: 'v1', type: 'voltage', position: { x: 352, y: 50 }, data: { label: '5V' } },
    { id: 'r1', type: 'resistor', position: { x: 364, y: 150 }, data: { label: '10k' } },
    { id: 'r2', type: 'resistor', position: { x: 350, y: 400 }, data: { orientation: 'left', label: '10k' } },
    
    // Microcontroller
    { id: 'mcu1', type: 'mcu', position: { x: 550, y: 250 }, data: { label: 'Microcontroller', code: "pinMode('A0', 'INPUT');\npinMode('A1', 'OUTPUT');\n\n// 10kHz sampling for high fidelity\nwhile(true) {\n  const val = analogRead('A0');\n  analogWrite('A1', val / 4);\n  sleep(0.1);\n}" } },
    
    // Reconstruction Low-Pass Filter
    { id: 'rout', type: 'resistor', position: { x: 800, y: 264 }, data: { label: '1k' } },
    { id: 'cout', type: 'capacitor', position: { x: 950, y: 400 }, data: { label: '0.1µF LPF' } },
    
    // Output
    { id: 'spk1', type: 'speaker', position: { x: 1100, y: 252 }, data: { label: 'Speaker' } },
    
    // Grounds
    { id: 'g1', type: 'ground', position: { x: 50, y: 500 }, data: { label: 'GND' } },
    { id: 'g2', type: 'ground', position: { x: 350, y: 500 }, data: { label: 'GND' } },
    { id: 'g3', type: 'ground', position: { x: 950, y: 500 }, data: { label: 'GND' } },
  ],
  edges: [
    // Signal source
    { id: 'e-sg-cin', source: 'sg1', target: 'cin', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-sg-g1', source: 'sg1', target: 'g1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    
    // Bias divider & AC coupling mix
    { id: 'e-v1-r1', source: 'v1', target: 'r1', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-v1-g2', source: 'v1', target: 'g2', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-r1-mix', source: 'r1', target: 'r2', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-r2-g2', source: 'r2', target: 'g2', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-cin-mix', source: 'cin', target: 'r2', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    
    // MCU input
    { id: 'e-mix-mcu', source: 'r2', target: 'mcu1', sourceHandle: 'in', targetHandle: 'A0', type: 'smoothstep' },
    { id: 'e-mcu-g2', source: 'mcu1', target: 'g2', sourceHandle: 'GND', targetHandle: 'in', type: 'smoothstep' },
    
    // MCU output to Filter
    { id: 'e-mcu-rout', source: 'mcu1', target: 'rout', sourceHandle: 'A1', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-rout-cout', source: 'rout', target: 'cout', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-cout-g3', source: 'cout', target: 'g3', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    
    // Filter to Speaker
    { id: 'e-filt-spk', source: 'rout', target: 'spk1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-spk-g3', source: 'spk1', target: 'g3', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const mixedLogicBlink: CircuitPreset = {
  name: 'Mixed Logic Blink',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'sg1', type: 'signalgen', position: { x: 50, y: 100 }, data: { label: 'Clock 1Hz', waveform: 'square', frequency: 1, amplitude: 5 } },
    { id: 'sg2', type: 'signalgen', position: { x: 50, y: 300 }, data: { label: 'Clock 2Hz', waveform: 'square', frequency: 2, amplitude: 5 } },
    { id: 'and1', type: 'and', position: { x: 300, y: 200 }, data: { label: 'AND Gate' } },
    { id: 'r1', type: 'resistor', position: { x: 500, y: 200 }, data: { label: '330Ω' } },
    { id: 'led1', type: 'led', position: { x: 700, y: 196 }, data: { label: 'Output', color: 'lime', v_drop: 2.0, max_current: 20 } },
    { id: 'g1', type: 'ground', position: { x: 704, y: 350 }, data: { label: 'GND' } },
    { id: 'g2', type: 'ground', position: { x: 50, y: 200 }, data: { label: 'GND' } },
    { id: 'g3', type: 'ground', position: { x: 50, y: 400 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-sg1-and', source: 'sg1', target: 'and1', sourceHandle: 'out', targetHandle: 'in1', type: 'smoothstep' },
    { id: 'e-sg2-and', source: 'sg2', target: 'and1', sourceHandle: 'out', targetHandle: 'in2', type: 'smoothstep' },
    { id: 'e-sg1-gnd', source: 'sg1', target: 'g2', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-sg2-gnd', source: 'sg2', target: 'g3', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-and-r1', source: 'and1', target: 'r1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-r1-led', source: 'r1', target: 'led1', sourceHandle: 'out', targetHandle: 'anode', type: 'smoothstep' },
    { id: 'e-led-gnd', source: 'led1', target: 'g1', sourceHandle: 'cathode', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const opAmpAmp: CircuitPreset = {
  name: 'Op-Amp Audio Amp',
  nodes: [
    { id: 'vcc', type: 'voltage', position: { x: 100, y: 50 }, data: { label: '12V' } },
    { id: 'g_vcc', type: 'ground', position: { x: 100, y: 120 }, data: { label: 'GND' } },
    
    { id: 'mic1', type: 'microphone', position: { x: 52, y: 180 }, data: { label: 'Mic', amplification: 1 } },
    { id: 'g_mic', type: 'ground', position: { x: 72, y: 280 }, data: { label: 'GND' } },
    
    { id: 'cin', type: 'capacitor', position: { x: 200, y: 196 }, data: { label: '0.1uF' } },
    
    // Bias divider for single supply op-amp
    { id: 'r_b1', type: 'resistor', position: { x: 352, y: 152 }, data: { label: '100k', orientation: 'vertical' } },
    { id: 'r_b2', type: 'resistor', position: { x: 352, y: 252 }, data: { label: '100k', orientation: 'vertical' } },
    { id: 'g_rb2', type: 'ground', position: { x: 352, y: 332 }, data: { label: 'GND' } },
    { id: 'j_op_bias', type: 'junction', position: { x: 363.5, y: 207.5 }, data: {} },
    
    // Op-amp
    { id: 'oa1', type: 'opamp', position: { x: 452, y: 152 }, data: { label: 'LM358' } },
    { id: 'g_oa', type: 'ground', position: { x: 480, y: 260 }, data: { label: 'GND' } },
    
    // Feedback network (Gain = 1 + Rf/Rg)
    { id: 'rf', type: 'resistor', position: { x: 462, y: 50 }, data: { orientation: 'left', label: '10k' } },
    { id: 'rg', type: 'resistor', position: { x: 300, y: 152 }, data: { label: '1k', orientation: 'vertical' } },
    { id: 'cg', type: 'capacitor', position: { x: 300, y: 232 }, data: { label: '100uF', orientation: 'vertical' } },
    { id: 'g_cg', type: 'ground', position: { x: 300, y: 312 }, data: { label: 'GND' } },
    
    // Output coupling
    { id: 'cout', type: 'capacitor', position: { x: 600, y: 180 }, data: { label: '47uF' } },
    { id: 'spk1', type: 'speaker', position: { x: 720, y: 168 }, data: { label: 'Speaker', acCouple: true, normalize: true } },
    { id: 'g_spk', type: 'ground', position: { x: 732, y: 270 }, data: { label: 'GND' } },
  ],
  edges: [
    // Power
    { id: 'e-vcc-rb1', source: 'vcc', target: 'r_b1', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-vcc-oa', source: 'vcc', target: 'oa1', sourceHandle: 'pos', targetHandle: 'vcc', type: 'smoothstep' },
    { id: 'e-vcc-gnd', source: 'vcc', target: 'g_vcc', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-oa-vee', source: 'oa1', target: 'g_oa', sourceHandle: 'vee', targetHandle: 'in', type: 'smoothstep' },
    
    // Bias Divider
    { id: 'e-rb1-j', source: 'r_b1', target: 'j_op_bias', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-j-rb2', source: 'j_op_bias', target: 'r_b2', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-rb2-gnd', source: 'r_b2', target: 'g_rb2', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    
    // Input Signal
    { id: 'e-mic-cin', source: 'mic1', target: 'cin', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mic-gnd', source: 'mic1', target: 'g_mic', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-cin-j', source: 'cin', target: 'j_op_bias', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-j-oanon', source: 'j_op_bias', target: 'oa1', sourceHandle: 'out', targetHandle: 'in_non', type: 'smoothstep' },
    
    // Feedback
    { id: 'e-oaout-rf', source: 'oa1', target: 'rf', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-rf-oainv', source: 'rf', target: 'oa1', sourceHandle: 'out', targetHandle: 'in_inv', type: 'smoothstep' },
    { id: 'e-rg-oainv', source: 'rg', target: 'oa1', sourceHandle: 'in', targetHandle: 'in_inv', type: 'smoothstep' },
    { id: 'e-rg-cg', source: 'rg', target: 'cg', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-cg-gnd', source: 'cg', target: 'g_cg', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    
    // Output
    { id: 'e-oaout-cout', source: 'oa1', target: 'cout', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-cout-spk', source: 'cout', target: 'spk1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-spk-gnd', source: 'spk1', target: 'g_spk', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const boostConverter: CircuitPreset = {
  name: 'Boost Converter (5V → 25V)',
  recommendedSimLength: 0.05,
  nodes: [
    { id: 'v5v', type: 'voltage', position: { x: 50, y: 250 }, data: { label: '5V IN' } },
    { id: 'l1', type: 'inductor', position: { x: 252, y: 150 }, data: { label: '100uH' } },
    { id: 'sw1', type: 'nmos', position: { x: 452, y: 300 }, data: { label: 'Switch', vto: 2.0, kp: 0.5 } },
    { id: 'pwm1', type: 'signalgen', position: { x: 50, y: 450 }, data: { label: 'PWM 50kHz', waveform: 'square', frequency: 50000, amplitude: 5, dutyCycle: 50 } },
    
    { id: 'd1', type: 'diode', position: { x: 550, y: 150 }, data: { label: 'Schottky', v_drop: 0.3 } },
    { id: 'c1', type: 'capacitor', position: { x: 750, y: 250 }, data: { label: '100uF' } },
    { id: 'rload', type: 'resistor', position: { x: 900, y: 250 }, data: { orientation: 'left', label: '1k Load' } },
    
    { id: 'mm_in', type: 'multimeter', position: { x: 218, y: 400 }, data: { label: 'Input Voltage' } },
    { id: 'mm_out', type: 'multimeter', position: { x: 1000, y: 250 }, data: { label: 'Output Voltage' } },
    
    { id: 'g1', type: 'ground', position: { x: 476, y: 550 }, data: { label: 'GND' } },
  ],
  edges: [
    // Power in
    { id: 'e-v5v-l1', source: 'v5v', target: 'l1', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-v5v-gnd', source: 'v5v', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mmin-pos', source: 'l1', target: 'mm_in', sourceHandle: 'in', targetHandle: 'pos', type: 'smoothstep' },
    { id: 'e-mmin-neg', source: 'mm_in', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },

    // Switching node
    { id: 'e-l1-sw', source: 'l1', target: 'sw1', sourceHandle: 'out', targetHandle: 'd', type: 'smoothstep' },
    { id: 'e-l1-d1', source: 'l1', target: 'd1', sourceHandle: 'out', targetHandle: 'anode', type: 'smoothstep' },
    { id: 'e-sw-gnd', source: 'sw1', target: 'g1', sourceHandle: 's', targetHandle: 'in', type: 'smoothstep' },
    
    // PWM Control
    { id: 'e-pwm-sw', source: 'pwm1', target: 'sw1', sourceHandle: 'out', targetHandle: 'g', type: 'smoothstep' },
    { id: 'e-pwm-gnd', source: 'pwm1', target: 'g1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },

    // Output
    { id: 'e-d1-c1', source: 'd1', target: 'c1', sourceHandle: 'cathode', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-c1-rl', source: 'c1', target: 'rload', sourceHandle: 'in', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-rl-mmout', source: 'rload', target: 'mm_out', sourceHandle: 'in', targetHandle: 'pos', type: 'smoothstep' },
    { id: 'e-c1-gnd', source: 'c1', target: 'g1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-rl-gnd', source: 'rload', target: 'g1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'mmout-neg', source: 'mm_out', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const bistableMultivibrator: CircuitPreset = {
  name: 'Bistable Multivibrator',
  recommendedSimLength: 2.0,
  nodes: [
    { id: 'vcc', type: 'voltage', position: { x: 320, y: 48 }, data: { label: '5V' } },
    { id: 'q1', type: 'npn', position: { x: 208, y: 352 }, data: { label: 'Q1' } },
    { id: 'q2', type: 'npn', position: { x: 400, y: 352 }, data: { label: 'Q2' } },
    
    // Collector loads
    { id: 'rc1', type: 'resistor', position: { x: 220, y: 144 }, data: { label: '1k', orientation: 'vertical' } },
    { id: 'rc2', type: 'resistor', position: { x: 412, y: 144 }, data: { label: '1.02k', orientation: 'vertical' } },
    
    // LEDs to show state
    { id: 'led1', type: 'led', position: { x: 116, y: 224 }, data: { label: 'L1', color: 'red', orientation: 'vertical' } },
    { id: 'led2', type: 'led', position: { x: 508, y: 224 }, data: { label: 'L2', color: 'blue', orientation: 'vertical' } },
    { id: 'rl1', type: 'resistor', position: { x: 120, y: 144 }, data: { label: '330', orientation: 'vertical' } },
    { id: 'rl2', type: 'resistor', position: { x: 512, y: 144 }, data: { label: '330', orientation: 'vertical' } },

    // Cross-coupling resistors
    { id: 'rb1', type: 'resistor', position: { x: 300, y: 240 }, data: { label: '10k' } },
    { id: 'rb2', type: 'resistor', position: { x: 300, y: 300 }, data: { label: '10k' } },
    
    // Triggers (Set/Reset switches)
    { id: 'sw1', type: 'switch', position: { x: 50, y: 448 }, data: { label: 'SET', isOpen: true } },
    { id: 'sw2', type: 'switch', position: { x: 550, y: 448 }, data: { label: 'RESET', isOpen: true, orientation: 'left' } },
    { id: 'r_trig1', type: 'resistor', position: { x: 132, y: 456 }, data: { label: '1k' } },
    { id: 'r_trig2', type: 'resistor', position: { x: 468, y: 456 }, data: { label: '1k', orientation: 'left' } },
    
    { id: 'g1', type: 'ground', position: { x: 320, y: 560 }, data: { label: 'GND' } },
  ],
  edges: [
    // Power
    { id: 'e-vcc-rc1', source: 'vcc', target: 'rc1', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-vcc-rc2', source: 'vcc', target: 'rc2', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-vcc-rl1', source: 'vcc', target: 'rl1', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-vcc-rl2', source: 'vcc', target: 'rl2', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-vcc-gnd', source: 'vcc', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },

    // Collector loads to transistors
    { id: 'e-rc1-q1', source: 'rc1', target: 'q1', sourceHandle: 'out', targetHandle: 'c', type: 'smoothstep' },
    { id: 'e-rc2-q2', source: 'rc2', target: 'q2', sourceHandle: 'out', targetHandle: 'c', type: 'smoothstep' },

    // LEDs
    { id: 'e-rl1-led1', source: 'rl1', target: 'led1', sourceHandle: 'out', targetHandle: 'anode', type: 'smoothstep' },
    { id: 'e-led1-q1', source: 'led1', target: 'q1', sourceHandle: 'cathode', targetHandle: 'c', type: 'smoothstep' },
    { id: 'e-rl2-led2', source: 'rl2', target: 'led2', sourceHandle: 'out', targetHandle: 'anode', type: 'smoothstep' },
    { id: 'e-led2-q2', source: 'led2', target: 'q2', sourceHandle: 'cathode', targetHandle: 'c', type: 'smoothstep' },

    // Cross-coupling: Collector of one to Base of other
    { id: 'e-q1c-rb2', source: 'q1', target: 'rb2', sourceHandle: 'c', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-rb2-q2b', source: 'rb2', target: 'q2', sourceHandle: 'out', targetHandle: 'b', type: 'smoothstep' },
    { id: 'e-q2c-rb1', source: 'q2', target: 'rb1', sourceHandle: 'c', targetHandle: 'out', type: 'smoothstep' },
    { id: 'e-rb1-q1b', source: 'rb1', target: 'q1', sourceHandle: 'in', targetHandle: 'b', type: 'smoothstep' },

    // Emitters to ground
    { id: 'e-q1-gnd', source: 'q1', target: 'g1', sourceHandle: 'e', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-q2-gnd', source: 'q2', target: 'g1', sourceHandle: 'e', targetHandle: 'in', type: 'smoothstep' },

    // Triggers to bases
    { id: 'e-vcc-sw1', source: 'vcc', target: 'sw1', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-vcc-sw2', source: 'vcc', target: 'sw2', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-sw1-rt1', source: 'sw1', target: 'r_trig1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-sw2-rt2', source: 'sw2', target: 'r_trig2', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-rt1-q1b', source: 'r_trig1', target: 'q1', sourceHandle: 'out', targetHandle: 'b', type: 'smoothstep' },
    { id: 'e-rt2-q2b', source: 'r_trig2', target: 'q2', sourceHandle: 'out', targetHandle: 'b', type: 'smoothstep' },
  ]
};

export const astableMultivibrator: CircuitPreset = {
  name: 'Astable Multivibrator (Blinker)',
  recommendedSimLength: 2.0,
  nodes: [
    { id: 'vcc', type: 'voltage', position: { x: 340, y: 48 }, data: { label: '5V' } },
    { id: 'q1', type: 'npn', position: { x: 232, y: 352 }, data: { label: 'Q1' } },
    { id: 'q2', type: 'npn', position: { x: 400, y: 352 }, data: { label: 'Q2' } },
    { id: 'rc1', type: 'resistor', position: { x: 220, y: 144 }, data: { label: '330', orientation: 'vertical' } },
    { id: 'rc2', type: 'resistor', position: { x: 412, y: 144 }, data: { label: '330', orientation: 'vertical' } },
    { id: 'rb1', type: 'resistor', position: { x: 292, y: 144 }, data: { label: '47k', orientation: 'vertical' } },
    { id: 'rb2', type: 'resistor', position: { x: 340, y: 144 }, data: { label: '48k', orientation: 'vertical' } },
    { id: 'c1', type: 'capacitor', position: { x: 256, y: 288 }, data: { label: '10uF' } },
    { id: 'c2', type: 'capacitor', position: { x: 320, y: 288 }, data: { label: '10uF' } },
    { id: 'led1', type: 'led', position: { x: 216, y: 224 }, data: { label: 'L1', color: 'red', orientation: 'vertical' } },
    { id: 'led2', type: 'led', position: { x: 408, y: 224 }, data: { label: 'L2', color: 'green', orientation: 'vertical' } },
    { id: 'g1', type: 'ground', position: { x: 320, y: 504 }, data: { label: 'GND' } },
  ],
  edges: [
     { id: 'e-v-rc1', source: 'vcc', target: 'rc1', sourceHandle: 'pos', targetHandle: 'in' },
     { id: 'e-v-rc2', source: 'vcc', target: 'rc2', sourceHandle: 'pos', targetHandle: 'in' },
     { id: 'e-v-rb1', source: 'vcc', target: 'rb1', sourceHandle: 'pos', targetHandle: 'in' },
     { id: 'e-v-rb2', source: 'vcc', target: 'rb2', sourceHandle: 'pos', targetHandle: 'in' },
     { id: 'e-v-gnd', source: 'vcc', target: 'g1', sourceHandle: 'neg', targetHandle: 'in' },
     { id: 'e-led1-q1', source: 'led1', target: 'q1', sourceHandle: 'cathode', targetHandle: 'c' },
     { id: 'e-rc1-led1', source: 'rc1', target: 'led1', sourceHandle: 'out', targetHandle: 'anode' },
     { id: 'e-led2-q2', source: 'led2', target: 'q2', sourceHandle: 'cathode', targetHandle: 'c' },
     { id: 'e-rc2-led2', source: 'rc2', target: 'led2', sourceHandle: 'out', targetHandle: 'anode' },
     { id: 'e-q1c-c1', source: 'q1', target: 'c1', sourceHandle: 'c', targetHandle: 'in' },
     { id: 'e-c1-q2b', source: 'c1', target: 'q2', sourceHandle: 'out', targetHandle: 'b' },
     { id: 'e-q2c-c2', source: 'q2', target: 'c2', sourceHandle: 'c', targetHandle: 'out' },
     { id: 'e-c2-q1b', source: 'c2', target: 'q1', sourceHandle: 'in', targetHandle: 'b' },
     { id: 'e-rb1-q1b', source: 'rb1', target: 'q1', sourceHandle: 'out', targetHandle: 'b' },
     { id: 'e-rb2-q2b', source: 'rb2', target: 'q2', sourceHandle: 'out', targetHandle: 'b' },
     { id: 'e-q1e-gnd', source: 'q1', target: 'g1', sourceHandle: 'e', targetHandle: 'in' },
     { id: 'e-q2e-gnd', source: 'q2', target: 'g1', sourceHandle: 'e', targetHandle: 'in' },
  ]
};

export const potDimmer: CircuitPreset = {
  name: 'Pot LED Dimmer',
  recommendedSimLength: 0.5,
  nodes: [
    { id: 'v1', type: 'voltage', position: { x: 50, y: 172 }, data: { label: '5V' } },
    { id: 'pot1', type: 'potentiometer', position: { x: 250, y: 152 }, data: { label: '1k', position: 50 } },
    { id: 'r1', type: 'resistor', position: { x: 450, y: 140 }, data: { label: '100' } },
    { id: 'led1', type: 'led', position: { x: 650, y: 136 }, data: { label: 'LED', color: 'lime', v_drop: 2.0, max_current: 20 } },
    { id: 'mm1', type: 'multimeter', position: { x: 350, y: 20 }, data: { label: 'Wiper V' } },
    { id: 'g1', type: 'ground', position: { x: 350, y: 350 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-v1-pot', source: 'v1', target: 'pot1', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-pot-gnd', source: 'pot1', target: 'g1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-wiper-r1', source: 'pot1', target: 'r1', sourceHandle: 'wiper', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-r1-led', source: 'r1', target: 'led1', sourceHandle: 'out', targetHandle: 'anode', type: 'smoothstep' },
    { id: 'e-led-gnd', source: 'led1', target: 'g1', sourceHandle: 'cathode', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-v1-gnd', source: 'v1', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mm-pos', source: 'pot1', target: 'mm1', sourceHandle: 'wiper', targetHandle: 'pos', type: 'smoothstep' },
    { id: 'e-mm-neg', source: 'mm1', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const sevenSegDirect: CircuitPreset = {
  name: '7-Segment Display',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'v1', type: 'voltage', position: { x: 50, y: 50 }, data: { label: '5V' } },
    // Direct drive: wire 5V to segments a,b,c,d,e,f to show "0"
    { id: 'seg1', type: 'sevenseg', position: { x: 400, y: 148.3 }, data: { label: '7-SEG' } },
    { id: 'ra', type: 'resistor', position: { x: 200, y: 80 }, data: { label: '330' } },
    { id: 'rb', type: 'resistor', position: { x: 200, y: 160.3 }, data: { label: '330' } },
    { id: 'rc', type: 'resistor', position: { x: 200, y: 200 }, data: { label: '330' } },
    { id: 'rd', type: 'resistor', position: { x: 200, y: 260 }, data: { label: '330' } },
    { id: 're', type: 'resistor', position: { x: 200, y: 320 }, data: { label: '330' } },
    { id: 'rf', type: 'resistor', position: { x: 200, y: 380 }, data: { label: '330' } },
    { id: 'g1', type: 'ground', position: { x: 420, y: 400 }, data: { label: 'GND' } },
  ],
  edges: [
    // Resistors from 5V
    { id: 'e-v-ra', source: 'v1', target: 'ra', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-v-rb', source: 'v1', target: 'rb', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-v-rc', source: 'v1', target: 'rc', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-v-rd', source: 'v1', target: 'rd', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-v-re', source: 'v1', target: 're', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-v-rf', source: 'v1', target: 'rf', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    // Segments
    { id: 'e-ra-a', source: 'ra', target: 'seg1', sourceHandle: 'out', targetHandle: 'a', type: 'smoothstep' },
    { id: 'e-rb-b', source: 'rb', target: 'seg1', sourceHandle: 'out', targetHandle: 'b', type: 'smoothstep' },
    { id: 'e-rc-c', source: 'rc', target: 'seg1', sourceHandle: 'out', targetHandle: 'c', type: 'smoothstep' },
    { id: 'e-rd-d', source: 'rd', target: 'seg1', sourceHandle: 'out', targetHandle: 'd', type: 'smoothstep' },
    { id: 'e-re-e', source: 're', target: 'seg1', sourceHandle: 'out', targetHandle: 'e', type: 'smoothstep' },
    { id: 'e-rf-f', source: 'rf', target: 'seg1', sourceHandle: 'out', targetHandle: 'f', type: 'smoothstep' },
    // Common cathode and GND
    { id: 'e-seg-gnd', source: 'seg1', target: 'g1', sourceHandle: 'common', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-v-gnd', source: 'v1', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const currentMirror: CircuitPreset = {
  name: 'Current Mirror',
  recommendedSimLength: 0.5,
  nodes: [
    { id: 'v1', type: 'voltage', position: { x: 300, y: 50 }, data: { label: '12V' } },
    { id: 'isrc', type: 'currentsource', position: { x: 150, y: 180 }, data: { label: '5m' } },
    { id: 'q1', type: 'npn', position: { x: 220, y: 450 }, data: { label: 'Q1 (ref)' } },
    { id: 'q2', type: 'npn', position: { x: 380, y: 450 }, data: { label: 'Q2 (mirror)' } },
    { id: 'rload', type: 'resistor', position: { x: 450, y: 180 }, data: { label: '1k' } },
    { id: 'mm1', type: 'multimeter', position: { x: 50, y: 300 }, data: { label: 'I_ref', mode: 'current' } },
    { id: 'mm2', type: 'multimeter', position: { x: 550, y: 300 }, data: { label: 'I_mirror', mode: 'current' } },
    { id: 'g1', type: 'ground', position: { x: 300, y: 580 }, data: { label: 'GND' } },
  ],
  edges: [
    // Reference branch: V+ → current source → mm1 → Q1 collector (diode-connected)
    { id: 'e-v-isrc', source: 'v1', target: 'isrc', sourceHandle: 'pos', targetHandle: 'neg', type: 'smoothstep' },
    { id: 'e-isrc-mm1', source: 'isrc', target: 'mm1', sourceHandle: 'pos', targetHandle: 'pos', type: 'smoothstep' },
    { id: 'e-mm1-q1c', source: 'mm1', target: 'q1', sourceHandle: 'neg', targetHandle: 'c', type: 'smoothstep' },
    // Q1 diode-connected: base tied to collector
    { id: 'e-q1c-q1b', source: 'q1', target: 'q1', sourceHandle: 'c', targetHandle: 'b', type: 'smoothstep' },
    // Mirror: Q1.base → Q2.base
    { id: 'e-q1b-q2b', source: 'q1', target: 'q2', sourceHandle: 'b', targetHandle: 'b', type: 'smoothstep' },
    // Mirror branch: V+ → Rload → mm2 → Q2 collector
    { id: 'e-v-rload', source: 'v1', target: 'rload', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-rload-mm2', source: 'rload', target: 'mm2', sourceHandle: 'out', targetHandle: 'pos', type: 'smoothstep' },
    { id: 'e-mm2-q2c', source: 'mm2', target: 'q2', sourceHandle: 'neg', targetHandle: 'c', type: 'smoothstep' },
    // Emitters to ground
    { id: 'e-q1e-gnd', source: 'q1', target: 'g1', sourceHandle: 'e', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-q2e-gnd', source: 'q2', target: 'g1', sourceHandle: 'e', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-v-gnd', source: 'v1', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const buckConverter: CircuitPreset = {
  name: 'Buck Converter (24V → 5V)',
  recommendedSimLength: 0.05,
  nodes: [
    { id: 'v1',    type: 'voltage',    position: { x: 50,   y: 250 }, data: { label: '24V IN', value: 24 } },
    { id: 'sw1',   type: 'nmos',       position: { x: 308,  y: 300 }, data: { label: 'NMOS Switch', vto: 2.0, kp: 0.5 } },
    { id: 'pwm1',  type: 'signalgen',  position: { x: 300,  y: 500 }, data: { label: 'PWM 1kHz 22%', waveform: 'square', frequency: 1000, amplitude: 10, dutyCycle: 22 } },
    { id: 'd1',    type: 'diode',      position: { x: 500,  y: 400 }, data: { label: 'Schottky', v_drop: 0.3, orientation: 'left' } },
    { id: 'l1',    type: 'inductor',   position: { x: 650,  y: 250 }, data: { label: '2mH' } },
    { id: 'c1',    type: 'capacitor',  position: { x: 850,  y: 350 }, data: { label: '1000uF' } },
    { id: 'rload', type: 'resistor',   position: { x: 1000, y: 350 }, data: { label: '5R Load' } },
    { id: 'mm1',   type: 'multimeter', position: { x: 1150, y: 350 }, data: { label: 'Output V' } },
    { id: 'g1',    type: 'ground',     position: { x: 600,  y: 600 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-v1-sw-d',    source: 'v1',   target: 'sw1',   sourceHandle: 'pos',     targetHandle: 'd',   type: 'smoothstep' },
    { id: 'e-v1-gnd',     source: 'v1',   target: 'g1',    sourceHandle: 'neg',     targetHandle: 'in',  type: 'smoothstep' },
    { id: 'e-sw-s-l1',    source: 'sw1',  target: 'l1',    sourceHandle: 's',       targetHandle: 'in',  type: 'smoothstep' },
    { id: 'e-pwm-gate',   source: 'pwm1', target: 'sw1',   sourceHandle: 'out',     targetHandle: 'g',   type: 'smoothstep' },
    { id: 'e-pwm-source', source: 'pwm1', target: 'sw1',   sourceHandle: 'gnd',     targetHandle: 's',   type: 'smoothstep' },
    { id: 'e-d1-sw-node', source: 'd1',   target: 'sw1',   sourceHandle: 'cathode', targetHandle: 's',   type: 'smoothstep' },
    { id: 'e-d1-gnd',     source: 'd1',   target: 'g1',    sourceHandle: 'anode',   targetHandle: 'in',  type: 'smoothstep' },
    { id: 'e-l1-c1',      source: 'l1',   target: 'c1',    sourceHandle: 'out',     targetHandle: 'in',  type: 'smoothstep' },
    { id: 'e-c1-rload',   source: 'c1',   target: 'rload', sourceHandle: 'in',      targetHandle: 'in',  type: 'smoothstep' },
    { id: 'e-c1-gnd',     source: 'c1',   target: 'g1',    sourceHandle: 'out',     targetHandle: 'in',  type: 'smoothstep' },
    { id: 'e-rload-gnd',  source: 'rload', target: 'g1',   sourceHandle: 'out',     targetHandle: 'in',  type: 'smoothstep' },
    { id: 'e-rload-mm',   source: 'rload', target: 'mm1',  sourceHandle: 'in',      targetHandle: 'pos', type: 'smoothstep' },
    { id: 'e-mm-gnd',     source: 'mm1',  target: 'g1',    sourceHandle: 'neg',     targetHandle: 'in',  type: 'smoothstep' },
  ]
};

export const transformerRectifier: CircuitPreset = {
  name: 'Transformer Rectifier (AC → DC)',
  recommendedSimLength: 0.1,
  nodes: [
    { id: 'vac1', type: 'acvoltage', position: { x: 50, y: 200 }, data: { label: '24V 60Hz', amplitude: 24, frequency: 60 } },
    { id: 'xfmr1', type: 'transformer', position: { x: 250, y: 188 }, data: { label: 'Step Down', l_pri: '1H', l_sec: '75mH', k: 0.99, l_pri_label: '1H', l_sec_label: '75mH' } },
    { id: 'd1', type: 'diode', position: { x: 450, y: 120 }, data: { label: 'D1' } },
    { id: 'd2', type: 'diode', position: { x: 450, y: 280 }, data: { label: 'D2', orientation: 'left' } },
    { id: 'd3', type: 'diode', position: { x: 580, y: 120 }, data: { label: 'D3' } },
    { id: 'd4', type: 'diode', position: { x: 580, y: 280 }, data: { label: 'D4', orientation: 'left' } },
    { id: 'c1', type: 'capacitor', position: { x: 750, y: 200 }, data: { label: '220u' } },
    { id: 'r1', type: 'resistor', position: { x: 900, y: 200 }, data: { orientation: 'left', label: '1kΩ' } },
    { id: 'mm1', type: 'multimeter', position: { x: 1050, y: 200 }, data: { label: 'DC Output' } },
    { id: 'g1', type: 'ground', position: { x: 510, y: 420 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-vac-p1', source: 'vac1', target: 'xfmr1', sourceHandle: 'pos', targetHandle: 'p1', type: 'smoothstep' },
    { id: 'e-vac-p2', source: 'vac1', target: 'xfmr1', sourceHandle: 'neg', targetHandle: 'p2', type: 'smoothstep' },
    { id: 'e-xfmr-s1-d1', source: 'xfmr1', target: 'd1', sourceHandle: 's1', targetHandle: 'anode', type: 'smoothstep' },
    { id: 'e-xfmr-s1-d2', source: 'xfmr1', target: 'd2', sourceHandle: 's1', targetHandle: 'cathode', type: 'smoothstep' },
    { id: 'e-xfmr-s2-d3', source: 'xfmr1', target: 'd3', sourceHandle: 's2', targetHandle: 'anode', type: 'smoothstep' },
    { id: 'e-xfmr-s2-d4', source: 'xfmr1', target: 'd4', sourceHandle: 's2', targetHandle: 'cathode', type: 'smoothstep' },
    { id: 'e-d1-c1', source: 'd1', target: 'c1', sourceHandle: 'cathode', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-d3-c1', source: 'd3', target: 'c1', sourceHandle: 'cathode', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-d2-gnd', source: 'd2', target: 'g1', sourceHandle: 'anode', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-d4-gnd', source: 'd4', target: 'g1', sourceHandle: 'anode', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-c1-r1', source: 'c1', target: 'r1', sourceHandle: 'in', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-r1-mm1', source: 'r1', target: 'mm1', sourceHandle: 'in', targetHandle: 'pos', type: 'smoothstep' },
    { id: 'e-c1-gnd', source: 'c1', target: 'g1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-r1-gnd', source: 'r1', target: 'g1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mm1-gnd', source: 'mm1', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-pri-ref-gnd', source: 'xfmr1', target: 'g1', sourceHandle: 'p2', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const dffBlinker: CircuitPreset = {
  name: 'D Flip-Flop Clock-Divider',
  recommendedSimLength: 2.0,
  nodes: [
    { id: 'sg1', type: 'signalgen', position: { x: 50, y: 200 }, data: { label: 'Clock 2Hz', waveform: 'square', frequency: 2, amplitude: 5 } },
    { id: 'dff1', type: 'dff', position: { x: 280, y: 176 }, data: { label: 'Divider' } },
    { id: 'r1', type: 'resistor', position: { x: 520, y: 132 }, data: { label: '330Ω' } },
    { id: 'led1', type: 'led', position: { x: 670, y: 128 }, data: { label: 'Q LED', color: 'cyan', v_drop: 2.0 } },
    { id: 'g1', type: 'ground', position: { x: 450, y: 350 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-clk-in', source: 'sg1', target: 'dff1', sourceHandle: 'out', targetHandle: 'clk', type: 'smoothstep' },
    { id: 'e-qbar-d', source: 'dff1', target: 'dff1', sourceHandle: 'qbar', targetHandle: 'd', type: 'smoothstep' },
    { id: 'e-q-r1', source: 'dff1', target: 'r1', sourceHandle: 'q', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-r1-led1', source: 'r1', target: 'led1', sourceHandle: 'out', targetHandle: 'anode', type: 'smoothstep' },
    { id: 'e-led1-gnd', source: 'led1', target: 'g1', sourceHandle: 'cathode', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-sg1-gnd', source: 'sg1', target: 'g1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const heltecLightToFreqHIL: CircuitPreset = {
  name: 'Heltec LDR Light-to-Freq HIL',
  recommendedSimLength: 0.05,
  nodes: [
    { id: 'heltec1', type: 'heltec_v4', position: { x: 100, y: 150 }, data: {
      label: 'Heltec V4',
      ip: '192.168.1.244',
      pins: {
        GPIO_1: 'analog_in',
        GPIO_3: 'digital_out'
      },
      pinVoltages: {
        GPIO_1: 0.0,
        GPIO_3: 0.0
      },
      isConnected: false
    } },
    
    // VCO
    { id: 'r_c1', type: 'resistor', position: { x: 400, y: 100 }, data: { label: '1kΩ', resistance: 1000, orientation: 'vertical' } },
    { id: 'r_b1', type: 'resistor', position: { x: 480, y: 100 }, data: { label: '27kΩ', resistance: 27000, orientation: 'vertical' } },
    { id: 'r_b2', type: 'resistor', position: { x: 560, y: 100 }, data: { label: '28kΩ', resistance: 28000, orientation: 'vertical' } },
    { id: 'r_c2', type: 'resistor', position: { x: 640, y: 100 }, data: { label: '1kΩ', resistance: 1000, orientation: 'vertical' } },
    { id: 'c1', type: 'capacitor', position: { x: 480, y: 200 }, data: { label: '4.7µF', capacitance: 4.7e-6 } },
    { id: 'c2', type: 'capacitor', position: { x: 560, y: 200 }, data: { label: '4.7µF', capacitance: 4.7e-6 } },
    { id: 'q1', type: 'npn', position: { x: 456, y: 280 }, data: { label: 'Q1' } },
    { id: 'q2', type: 'npn', position: { x: 600, y: 280 }, data: { label: 'Q2' } },
    { id: 'scope1', type: 'scope', position: { x: 740, y: 120 }, data: { label: 'Oscilloscope', width: 240, height: 160 } },
    { id: 'gnd_osc', type: 'ground', position: { x: 520, y: 400 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-3v3-rc1', source: 'heltec1', target: 'r_c1', sourceHandle: '3V3', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-gpio1-rb1', source: 'heltec1', target: 'r_b1', sourceHandle: 'GPIO_1', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-gpio1-rb2', source: 'heltec1', target: 'r_b2', sourceHandle: 'GPIO_1', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-3v3-rc2', source: 'heltec1', target: 'r_c2', sourceHandle: '3V3', targetHandle: 'in', type: 'smoothstep' },
    
    { id: 'e-rc1-q1c', source: 'r_c1', target: 'q1', sourceHandle: 'out', targetHandle: 'c', type: 'smoothstep' },
    { id: 'e-c1-q1c', source: 'c1', target: 'q1', sourceHandle: 'in', targetHandle: 'c', type: 'smoothstep' },
    { id: 'e-c2-q1b', source: 'c2', target: 'q1', sourceHandle: 'out', targetHandle: 'b', type: 'smoothstep' },
    { id: 'e-rb1-q1b', source: 'r_b1', target: 'q1', sourceHandle: 'out', targetHandle: 'b', type: 'smoothstep' },
    { id: 'e-q1e-gnd', source: 'q1', target: 'gnd_osc', sourceHandle: 'e', targetHandle: 'in', type: 'smoothstep' },
    
    { id: 'e-rc2-q2c', source: 'r_c2', target: 'q2', sourceHandle: 'out', targetHandle: 'c', type: 'smoothstep' },
    { id: 'e-c2-q2c', source: 'c2', target: 'q2', sourceHandle: 'in', targetHandle: 'c', type: 'smoothstep' },
    { id: 'e-c1-q2b', source: 'c1', target: 'q2', sourceHandle: 'out', targetHandle: 'b', type: 'smoothstep' },
    { id: 'e-rb2-q2b', source: 'r_b2', target: 'q2', sourceHandle: 'out', targetHandle: 'b', type: 'smoothstep' },
    { id: 'e-q2e-gnd', source: 'q2', target: 'gnd_osc', sourceHandle: 'e', targetHandle: 'in', type: 'smoothstep' },
    
    { id: 'e-q2c-gpio3', source: 'q2', target: 'heltec1', sourceHandle: 'c', targetHandle: 'GPIO_3', type: 'smoothstep' },
    { id: 'e-q2c-scope', source: 'q2', target: 'scope1', sourceHandle: 'c', targetHandle: 'ch1', type: 'smoothstep' },
    { id: 'e-scope-gnd', source: 'scope1', target: 'gnd_osc', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' }
  ]
};

export const heltecGPIOToCYDSpeakerHIL: CircuitPreset = {
  name: 'Heltec GPIO to CYD Speaker HIL',
  recommendedSimLength: 0.05,
  nodes: [
    { id: 'heltec1', type: 'heltec_v4', position: { x: 100, y: 150 }, data: {
      label: 'Heltec V4',
      ip: '192.168.1.244',
      pins: {
        GPIO_1: 'analog_in'
      },
      pinVoltages: {
        GPIO_1: 0.0
      },
      isConnected: false
    } },
    { id: 'mcu1', type: 'mcu', position: { x: 350, y: 158 }, data: {
      label: 'Microcontroller',
      code: "pinMode('A0', 'INPUT');\npinMode('D1', 'OUTPUT');\n\nwhile (true) {\n  const val = analogRead('A0');\n  const freq = 200 + val * 0.84;\n  const halfPeriod = 1000 / (2 * freq);\n  digitalWrite('D1', 1);\n  sleep(halfPeriod);\n  digitalWrite('D1', 0);\n  sleep(halfPeriod);\n}"
    } },
    { id: 'spk1', type: 'speaker', position: { x: 600, y: 150 }, data: {
      label: 'CYD Speaker',
      outputTarget: 'cyd'
    } },
    { id: 'g1', type: 'ground', position: { x: 350, y: 350 }, data: {
      label: 'GND'
    } }
  ],
  edges: [
    { id: 'e-gpio1-mcu', source: 'heltec1', target: 'mcu1', sourceHandle: 'GPIO_1', targetHandle: 'A0', type: 'smoothstep' },
    { id: 'e-mcu-spk1', source: 'mcu1', target: 'spk1', sourceHandle: 'D1', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mcu-gnd', source: 'mcu1', target: 'g1', sourceHandle: 'GND', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-spk1-gnd', source: 'spk1', target: 'g1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-heltec-gnd', source: 'heltec1', target: 'g1', sourceHandle: 'GND', targetHandle: 'in', type: 'smoothstep' }
  ]
};

export const ldrWebcamDemo: CircuitPreset = {
  name: 'Webcam LDR / LED Photodiode Demo',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'v1', type: 'voltage', position: { x: 50, y: 180 }, data: { label: '5V' } },
    { id: 'ldr1', type: 'ldr', position: { x: 220, y: 80 }, data: { label: 'LDR Sensor', r_dark: 100000, r_dark_label: '100k', lightLevel: 0.5 } },
    { id: 'r1', type: 'resistor', position: { x: 220, y: 220 }, data: { label: '10kΩ', orientation: 'vertical' } },
    { id: 'mm1', type: 'multimeter', position: { x: 384, y: 100 }, data: { label: 'LDR Out V' } },
    { id: 'led1', type: 'led', position: { x: 552, y: 80 }, data: { label: 'Photo-LED', color: 'gold', photodiodeMode: true, lightSensitivity: 50, lightLevel: 0.5, orientation: 'vertical' } },
    { id: 'r2', type: 'resistor', position: { x: 556, y: 220 }, data: { label: '100kΩ', orientation: 'vertical' } },
    { id: 'mm2', type: 'multimeter', position: { x: 700, y: 100 }, data: { label: 'LED Out V' } },
    { id: 'g1', type: 'ground', position: { x: 450, y: 400 }, data: { label: 'GND' } },
  ],
  edges: [
    // LDR voltage divider
    { id: 'e-v1-ldr', source: 'v1', target: 'ldr1', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-ldr-r1', source: 'ldr1', target: 'r1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-r1-gnd', source: 'r1', target: 'g1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mm1-pos', source: 'ldr1', target: 'mm1', sourceHandle: 'out', targetHandle: 'pos', type: 'smoothstep' },
    { id: 'e-mm1-neg', source: 'mm1', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
    
    // Reverse-biased Photo-LED divider
    { id: 'e-v1-led-cathode', source: 'v1', target: 'led1', sourceHandle: 'pos', targetHandle: 'cathode', type: 'smoothstep' },
    { id: 'e-led-r2', source: 'led1', target: 'r2', sourceHandle: 'anode', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-r2-gnd', source: 'r2', target: 'g1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mm2-pos', source: 'led1', target: 'mm2', sourceHandle: 'anode', targetHandle: 'pos', type: 'smoothstep' },
    { id: 'e-mm2-neg', source: 'mm2', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },

    // Ground reference for source
    { id: 'e-v1-gnd', source: 'v1', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
  ]
};

export const voltageComparator: CircuitPreset = {
  name: '2.1V Comparator',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'v1', type: 'voltage', position: { x: 250, y: 210 }, data: {'label': '5V', 'voltage': 5, 'orientation': 'vertical'} },
    { id: 'pot1', type: 'potentiometer', position: { x: 400, y: 208 }, data: {'label': '10k', 'position': 60, 'orientation': 'vertical'} },
    { id: 'mm1', type: 'multimeter', position: { x: 330, y: 400 }, data: {'label': 'Vin', 'orientation': 'horizontal'} },
    { id: 'rtop', type: 'resistor', position: { x: 560, y: 140 }, data: {'label': '2.9k', 'orientation': 'vertical'} },
    { id: 'rbot', type: 'resistor', position: { x: 560, y: 290 }, data: {'label': '2.1k', 'orientation': 'vertical'} },
    { id: 'op1', type: 'opamp', position: { x: 700, y: 184 }, data: {'label': 'Comparator', 'orientation': 'horizontal'} },
    { id: 'r3', type: 'resistor', position: { x: 860, y: 212 }, data: {'label': '330', 'orientation': 'horizontal'} },
    { id: 'led1', type: 'led', position: { x: 980, y: 208 }, data: {'label': 'Red LED', 'color': 'red', 'v_drop': 2, 'max_current': 20, 'orientation': 'horizontal'} },
    { id: 'gnd1', type: 'ground', position: { x: 570, y: 470 }, data: {'label': 'GND', 'orientation': 'horizontal'} },
  ],
  edges: [
    { id: 'e-v1-pot', source: 'v1', target: 'pot1', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-v1-rtop', source: 'v1', target: 'rtop', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-v1-vcc', source: 'v1', target: 'op1', sourceHandle: 'pos', targetHandle: 'vcc', type: 'smoothstep' },
    { id: 'e-v1-gnd', source: 'v1', target: 'gnd1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-pot-gnd', source: 'pot1', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-pot-in', source: 'pot1', target: 'op1', sourceHandle: 'wiper', targetHandle: 'in_non', type: 'smoothstep' },
    { id: 'e-pot-mm', source: 'pot1', target: 'mm1', sourceHandle: 'wiper', targetHandle: 'pos', type: 'smoothstep' },
    { id: 'e-mm-gnd', source: 'mm1', target: 'gnd1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-rtop-rbot', source: 'rtop', target: 'rbot', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-ref-inv', source: 'rtop', target: 'op1', sourceHandle: 'out', targetHandle: 'in_inv', type: 'smoothstep' },
    { id: 'e-rbot-gnd', source: 'rbot', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-op-vee', source: 'op1', target: 'gnd1', sourceHandle: 'vee', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-op-r3', source: 'op1', target: 'r3', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-r3-led', source: 'r3', target: 'led1', sourceHandle: 'out', targetHandle: 'anode', type: 'smoothstep' },
    { id: 'e-led-gnd', source: 'led1', target: 'gnd1', sourceHandle: 'cathode', targetHandle: 'in', type: 'smoothstep' },
  ]
};



/*
 * Sallen-Key low-pass — the circuit the frequency sweep exists for.
 *
 * Unity-gain, equal resistors: fc = 1 / (2*pi*R*sqrt(C1*C2)) and Q =
 * sqrt(C1/C2) / 2. With 10k, 22n and 10n that is about 1.07kHz at Q 0.74,
 * which is close enough to Butterworth to look flat in the passband and still
 * show a little lift at the corner. Second order, so it falls at 40dB per
 * decade and the phase runs all the way to -180 - both of which are things a
 * transient trace cannot show you and a Bode plot says at a glance.
 */
export const sallenKeyFilter: CircuitPreset = {
  name: 'Sallen-Key Low-Pass (Bode)',
  recommendedSimLength: 0.02,
  nodes: [
    { id: 'sg1', type: 'signalgen', position: { x: 60, y: 200 }, data: { label: 'SIGNALGEN', waveform: 'sine', frequency: 300, amplitude: 1 } },
    { id: 'r1', type: 'resistor', position: { x: 280, y: 220 }, data: { label: '10kΩ' } },
    { id: 'r2', type: 'resistor', position: { x: 420, y: 220 }, data: { label: '10kΩ' } },
    { id: 'c1', type: 'capacitor', position: { x: 360, y: 100 }, data: { label: '22nF' } },
    { id: 'c2', type: 'capacitor', position: { x: 512, y: 300 }, data: { label: '10nF', orientation: 'vertical' } },
    { id: 'u1', type: 'opamp', position: { x: 600, y: 190 }, data: { label: 'OPAMP' } },
    { id: 'pr1', type: 'powerrail', position: { x: 600, y: 90 }, data: { rail: '+12V', voltage: 12 } },
    { id: 'pr2', type: 'powerrail', position: { x: 600, y: 320 }, data: { rail: '-12V', voltage: -12 } },
    { id: 'scope1', type: 'scope', position: { x: 800, y: 150 }, data: { label: 'SCOPE' } },
    { id: 'g1', type: 'ground', position: { x: 92, y: 300 }, data: { label: 'GND' } },
    { id: 'g2', type: 'ground', position: { x: 512, y: 390 }, data: { label: 'GND' } },
    { id: 'g3', type: 'ground', position: { x: 756, y: 332 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-sg1-r1', source: 'sg1', target: 'r1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-sg1-g1', source: 'sg1', target: 'g1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-r1-r2', source: 'r1', target: 'r2', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    // C1 is the feedback leg: from the node between the resistors back to the
    // output. That is what makes this second order rather than two RCs in a row.
    { id: 'e-r1-c1', source: 'r1', target: 'c1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-c1-u1out', source: 'c1', target: 'u1', sourceHandle: 'out', targetHandle: 'out', type: 'smoothstep' },
    { id: 'e-r2-u1', source: 'r2', target: 'u1', sourceHandle: 'out', targetHandle: 'in_non', type: 'smoothstep' },
    { id: 'e-r2-c2', source: 'r2', target: 'c2', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-c2-g2', source: 'c2', target: 'g2', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
    // Unity-gain follower: the output is the inverting input.
    { id: 'e-u1-fb', source: 'u1', target: 'u1', sourceHandle: 'out', targetHandle: 'in_inv', type: 'smoothstep' },
    { id: 'e-u1-vcc', source: 'u1', target: 'pr1', sourceHandle: 'vcc', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-u1-vee', source: 'u1', target: 'pr2', sourceHandle: 'vee', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-u1-scope', source: 'u1', target: 'scope1', sourceHandle: 'out', targetHandle: 'ch1', type: 'smoothstep' },
    { id: 'e-sg1-scope', source: 'sg1', target: 'scope1', sourceHandle: 'out', targetHandle: 'ch2', type: 'smoothstep' },
    { id: 'e-scope-g3', source: 'scope1', target: 'g3', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
  ]
};


/*
 * Electromechanical presets. A gearmotor: an N20-style 6V motor behind a
 * 100:1 gearbox, ~115rpm free and 0.6N·m stalled, behind a fuse sized to
 * carry it running and to blow on a stall or on reversing it at speed.
 */
const GEARMOTOR = { windingR: 5, windingL: '0.5m', kt: 0.005, inertia: '0.1u', friction: '0.1u', gearRatio: 100 };
const GEARMOTOR_FUSE = { rating: 0.5, i2t: 0.02 };

export const gearmotorTrip: CircuitPreset = {
  name: 'Gearmotor Overcurrent Trip',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'v1', type: 'voltage', position: { x: 40, y: 96 }, data: { label: '6V', voltage: 6 } },
    { id: 'g1', type: 'ground', position: { x: 48, y: 240 }, data: { label: 'GND' } },
    { id: 'f1', type: 'fuse', position: { x: 160, y: 72 }, data: { label: 'Fuse', ...GEARMOTOR_FUSE } },
    { id: 'h1', type: 'hbridge', position: { x: 304, y: 72 }, data: { label: 'H-Bridge' } },
    { id: 'm1', type: 'dcmotor', position: { x: 488, y: 72 }, data: { label: 'Gearmotor', ...GEARMOTOR } },
    { id: 'g2', type: 'ground', position: { x: 240, y: 240 }, data: { label: 'GND' } },
    { id: 'mcu1', type: 'mcu', position: { x: 40, y: 320 }, data: { label: 'Microcontroller', code: "pinMode('D0', 'OUTPUT');\npinMode('D1', 'OUTPUT');\n\n// Forward for 0.4s…\ndigitalWrite('D0', 1);\ndigitalWrite('D1', 0);\nsleep(400);\n\n// …then straight into reverse at full speed. The motor's back-EMF now\n// adds to the supply instead of opposing it, and the fuse goes.\n// Brake first (both inputs high) and it survives:\n//   digitalWrite('D1', 1); sleep(200);\ndigitalWrite('D0', 0);\ndigitalWrite('D1', 1);\n\nwhile (true) sleep(100);" } },
    { id: 'g3', type: 'ground', position: { x: 144, y: 520 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-v1-f1', source: 'v1', target: 'f1', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-f1-h1', source: 'f1', target: 'h1', sourceHandle: 'out', targetHandle: 'vm', type: 'smoothstep' },
    { id: 'e-v1-g1', source: 'v1', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-h1-g2', source: 'h1', target: 'g2', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mcu-in1', source: 'mcu1', target: 'h1', sourceHandle: 'D0', targetHandle: 'in1', type: 'smoothstep' },
    { id: 'e-mcu-in2', source: 'mcu1', target: 'h1', sourceHandle: 'D1', targetHandle: 'in2', type: 'smoothstep' },
    { id: 'e-mcu-g3', source: 'mcu1', target: 'g3', sourceHandle: 'GND', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-h1-m1a', source: 'h1', target: 'm1', sourceHandle: 'out1', targetHandle: 'a', type: 'smoothstep' },
    { id: 'e-h1-m1b', source: 'h1', target: 'm1', sourceHandle: 'out2', targetHandle: 'b', type: 'smoothstep' },
  ],
};

export const nema17Stepper: CircuitPreset = {
  name: 'NEMA 17 Stepper',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'v1', type: 'voltage', position: { x: 40, y: 96 }, data: { label: '12V', voltage: 12 } },
    { id: 'g1', type: 'ground', position: { x: 48, y: 240 }, data: { label: 'GND' } },
    { id: 'mcu1', type: 'mcu', position: { x: 40, y: 320 }, data: { label: 'Microcontroller', code: "pinMode('D0', 'OUTPUT'); // STEP\npinMode('D1', 'OUTPUT'); // DIR\n\n// 200 steps a second at 1/4 stepping: 90° a second.\n// 100 steps (45°) one way, then back. STEP goes low before\n// each rise, so the first step counts even from power-up.\nwhile (true) {\n  digitalWrite('D1', 1);\n  for (let i = 0; i < 100; i++) {\n    digitalWrite('D0', 0); sleep(2.5);\n    digitalWrite('D0', 1); sleep(2.5);\n  }\n  digitalWrite('D1', 0);\n  for (let i = 0; i < 100; i++) {\n    digitalWrite('D0', 0); sleep(2.5);\n    digitalWrite('D0', 1); sleep(2.5);\n  }\n}" } },
    { id: 'g2', type: 'ground', position: { x: 144, y: 520 }, data: { label: 'GND' } },
    { id: 'd1', type: 'stepdriver', position: { x: 304, y: 72 }, data: { label: 'Step Driver', microsteps: 4, currentLimit: 1 } },
    { id: 'g3', type: 'ground', position: { x: 240, y: 240 }, data: { label: 'GND' } },
    { id: 's1', type: 'stepper', position: { x: 504, y: 72 }, data: { label: 'NEMA 17', shaftJoint: 'stepper_shaft' } },
  ],
  edges: [
    { id: 'e-v1-d1', source: 'v1', target: 'd1', sourceHandle: 'pos', targetHandle: 'vm', type: 'smoothstep' },
    { id: 'e-v1-g1', source: 'v1', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-d1-g3', source: 'd1', target: 'g3', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-d1-en', source: 'd1', target: 'g3', sourceHandle: 'en', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mcu-step', source: 'mcu1', target: 'd1', sourceHandle: 'D0', targetHandle: 'step', type: 'smoothstep' },
    { id: 'e-mcu-dir', source: 'mcu1', target: 'd1', sourceHandle: 'D1', targetHandle: 'dir', type: 'smoothstep' },
    { id: 'e-mcu-g2', source: 'mcu1', target: 'g2', sourceHandle: 'GND', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-d1-a1', source: 'd1', target: 's1', sourceHandle: 'a1', targetHandle: 'a1', type: 'smoothstep' },
    { id: 'e-d1-a2', source: 'd1', target: 's1', sourceHandle: 'a2', targetHandle: 'a2', type: 'smoothstep' },
    { id: 'e-d1-b1', source: 'd1', target: 's1', sourceHandle: 'b1', targetHandle: 'b1', type: 'smoothstep' },
    { id: 'e-d1-b2', source: 'd1', target: 's1', sourceHandle: 'b2', targetHandle: 'b2', type: 'smoothstep' },
  ],
};

export const gripperLimitSwitch: CircuitPreset = {
  name: 'Gripper with Limit Switch',
  recommendedSimLength: 1.0,
  nodes: [
    { id: 'v1', type: 'voltage', position: { x: 40, y: 96 }, data: { label: '6V', voltage: 6 } },
    { id: 'g1', type: 'ground', position: { x: 48, y: 240 }, data: { label: 'GND' } },
    { id: 'f1', type: 'fuse', position: { x: 160, y: 72 }, data: { label: 'Fuse', ...GEARMOTOR_FUSE } },
    { id: 'h1', type: 'hbridge', position: { x: 304, y: 72 }, data: { label: 'H-Bridge' } },
    { id: 'm1', type: 'dcmotor', position: { x: 488, y: 72 }, data: { label: 'Jaw Gearmotor', ...GEARMOTOR, shaftJoint: 'jaw_hinge' } },
    { id: 'g2', type: 'ground', position: { x: 240, y: 240 }, data: { label: 'GND' } },
    { id: 'mcu1', type: 'mcu', position: { x: 40, y: 320 }, data: { label: 'Microcontroller', code: "pinMode('D0', 'OUTPUT');\npinMode('D1', 'OUTPUT');\npinMode('D2', 'INPUT'); // the limit switch\n\n// Close the jaw until the switch says it is shut, then brake.\ndigitalWrite('D0', 1);\ndigitalWrite('D1', 0);\nwhile (digitalRead('D2') === 0) sleep(1);\ndigitalWrite('D1', 1);\nSerial.println(`jaw shut at ${millis().toFixed(0)}ms`);\n\nwhile (true) sleep(100);" } },
    { id: 'g3', type: 'ground', position: { x: 144, y: 520 }, data: { label: 'GND' } },
    { id: 'sw1', type: 'meshsignal', position: { x: 304, y: 336 }, data: { label: 'Limit Switch', channel: 'joint:jaw_hinge.pos', threshold: 1.15, hysteresis: 0.05, high: 5, low: 0 } },
    { id: 'g4', type: 'ground', position: { x: 432, y: 432 }, data: { label: 'GND' } },
  ],
  edges: [
    { id: 'e-v1-f1', source: 'v1', target: 'f1', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-f1-h1', source: 'f1', target: 'h1', sourceHandle: 'out', targetHandle: 'vm', type: 'smoothstep' },
    { id: 'e-v1-g1', source: 'v1', target: 'g1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-h1-g2', source: 'h1', target: 'g2', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-mcu-in1', source: 'mcu1', target: 'h1', sourceHandle: 'D0', targetHandle: 'in1', type: 'smoothstep' },
    { id: 'e-mcu-in2', source: 'mcu1', target: 'h1', sourceHandle: 'D1', targetHandle: 'in2', type: 'smoothstep' },
    { id: 'e-mcu-g3', source: 'mcu1', target: 'g3', sourceHandle: 'GND', targetHandle: 'in', type: 'smoothstep' },
    { id: 'e-h1-m1a', source: 'h1', target: 'm1', sourceHandle: 'out1', targetHandle: 'a', type: 'smoothstep' },
    { id: 'e-h1-m1b', source: 'h1', target: 'm1', sourceHandle: 'out2', targetHandle: 'b', type: 'smoothstep' },
    { id: 'e-sw1-mcu', source: 'sw1', target: 'mcu1', sourceHandle: 'out', targetHandle: 'D2', type: 'smoothstep' },
    { id: 'e-sw1-g4', source: 'sw1', target: 'g4', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
  ],
};

export const presets: Record<string, CircuitPreset> = {
  empty: {
    ...empty,
    noteCard: `# Empty Canvas ⬜\n\nDrag and drop components from the left sidebar to start building your own custom circuits!\n\n- Click and drag components to move them.\n- Hover over handles and drag to make wire connections.\n- Click components to edit their properties in the sidebar.\n- Click **Run** in the toolbar to start simulating.`
  },
  sallenKeyFilter: {
    ...sallenKeyFilter,
    noteCard: `# Sallen-Key Low-Pass 〰️\n\nA second-order active filter — the circuit to have open when you press **Bode**.\n\n### Try this first\n1. Click **Bode** in the status bar along the bottom.\n2. It sweeps straight away. Read the **−3dB** badge in the panel header: about **1.07 kHz**.\n3. Hover the plot to read frequency, gain and phase at any point.\n\n### What you are looking at\n- **Magnitude** is flat at 0dB through the passband, then falls at **40dB per decade** — twice the slope of a plain RC, because there are two poles.\n- **Phase** runs all the way to **−180°**. That is the thing a transient trace cannot show you, and the reason a filter can turn into an oscillator when you wrap feedback around it.\n\n### The design\n- \`fc = 1 / (2π·R·√(C1·C2))\` → 10kΩ with 22nF and 10nF gives **1.07 kHz**.\n- \`Q = ½·√(C1/C2)\` → **0.74**, near Butterworth, so the corner has only a little lift.\n- **Change a value and sweep again.** Make C1 100nF and Q climbs to 1.6 — the peak at the corner appears and the passband stops being flat.\n\n### The rest of the bar\n- **Run** still does what it always did: a transient run, here 20ms of a 300Hz sine. The scope shows input on ch2 and output on ch1, barely attenuated at 300Hz.\n- **DC** paints the bias point onto the wires — all zero here, because a filter at rest is a filter with nothing in it. It earns its keep on an amplifier.`
  },
  voltageComparator: {
    ...voltageComparator,
    noteCard: `# 2.1V Comparator \ud83d\udd0d\n\nAn op-amp comparator that lights an LED whenever the input rises above **2.1V**, running from a single 5V rail.\n\n### How it works:\n- **Divider (2.9k / 2.1k)**: Splits the 5V rail down to exactly 2.1V and feeds the inverting input - the threshold.\n- **Potentiometer (10k)**: Stands in for the sensed voltage. Its wiper drives the non-inverting input; drag the **Wiper Position** slider to sweep it from 0V to 5V.\n- **Op-amp**: Run open-loop, so its output slams to the rail it is on the right side of - 5V above the threshold, 0V below it.\n- **330\u03a9 + LED**: About 11mA when lit, well inside the 20mA rating.\n\nThe threshold is sharp: at a wiper of 42% the LED is dark, at 44% it is on.`
  },
  basicBlink: {
    ...basicBlink,
    noteCard: `# Basic Blink 💡\n\nA simple circuit that blinks an LED using a square-wave signal generator.\n\n### How it works:\n- **Signal Generator**: Outputs a 1Hz square wave (0V to 5V).\n- **Resistor (330Ω)**: Limits current to prevent the LED from burning out.\n- **LED**: Emits light when forward-biased.`
  },
  astableMultivibrator: {
    ...astableMultivibrator,
    noteCard: `# Astable Multivibrator 🔄\n\nA classic analog oscillator circuit that uses two BJTs (bipolar transistors) to alternately blink two LEDs.\n\n### How it works:\n- **BJTs**: Act as electronic switches.\n- **Capacitors**: Charge and discharge to control the switching timing.\n- **Feedback Loop**: Keeps the circuit oscillating continuously.`
  },
  timer555Blink: {
    ...timer555Blink,
    noteCard: `# 555 Blinker ⏱️\n\nUses the iconic NE555 Timer chip configured in Astable mode to flash a blue LED.\n\n### How it works:\n- **Astable Mode**: Generates a continuous square wave output.\n- **RC Network (R1, R2, C1)**: Determines the frequency and duty cycle of the pulses.`
  },
  sineAudio: {
    ...sineAudio,
    noteCard: `# Sine Wave Audio 🎵\n\nRoutes a 440Hz sine wave tone from a signal generator directly to the Speaker component.\n\n### How it works:\n- **Signal Generator**: Outputs a 440Hz A4 pitch.\n- **Speaker**: Plays the audio stream when you run the simulation.`
  },
  micSpeaker: {
    ...micSpeaker,
    noteCard: `# Mic to Speaker 🎤\n\nConnects the Microphone input directly to the Speaker output.\n\n### How it works:\n- **Microphone**: Records your live audio stream.\n- **Speaker**: Plays back the live recording, showcasing the real-time audio pipeline.`
  },
  bjtAmp: {
    ...bjtAmp,
    noteCard: `# BJT Audio Amp 🔊\n\nA common-emitter transistor amplifier that boosts a small microphone signal to drive a speaker.\n\n### How it works:\n- **BJT (NPN)**: Amplifies the base current.\n- **Coupling Capacitors**: Block DC voltages while passing AC audio signals.\n- **Voltage Divider Bias**: Sets the transistor's operating point.`
  },
  opAmpAmp: {
    ...opAmpAmp,
    noteCard: `# Op-Amp Amplifier ⚡\n\nAn active amplifier using an operational amplifier in a non-inverting configuration.\n\n### How it works:\n- **Op-Amp**: Multiplies the input voltage.\n- **Feedback Resistors**: Set the amplifier gain.`
  },
  bistableMultivibrator: {
    ...bistableMultivibrator,
    noteCard: `# Bistable Multivibrator (Flip-Flop) 🔀\n\nA two-button latch circuit (Set/Reset) using cross-coupled transistors.\n\n### How it works:\n- **Bistable**: Holds either of its two states (ON or OFF) indefinitely.\n- **Switches**: Pressing a switch changes the active latch state.`
  },
  classBamp: {
    ...classBamp,
    noteCard: `# Class B Amplifier 🔌\n\nUses complementary push-pull transistors (NPN and PNP) to drive a speaker.\n\n### How it works:\n- **Push-Pull**: NPN amplifies positive cycles; PNP amplifies negative cycles.\n- **Crossover Distortion**: Noticeable flat spot in the output waveform near 0V.`
  },
  classABamp: {
    ...classABamp,
    noteCard: `# Class AB Amplifier 📈\n\nImproves on Class B by adding diode biasing to eliminate crossover distortion.\n\n### How it works:\n- **Diodes**: Pre-bias the transistors so they conduct slightly even at 0V input.\n- **Efficiency/Clarity**: Provides high fidelity audio amplification.`
  },
  bridgeRectifier: {
    ...bridgeRectifier,
    noteCard: `# Bridge Rectifier 🌉\n\nUses four diodes in a bridge configuration to convert alternating current (AC) to direct current (DC).\n\n### How it works:\n- **Full-Bridge**: Rectifies both the positive and negative halves of the AC wave.\n- **Filter Capacitor**: Smoothes out the ripples into steady DC.`
  },
  boostConverter: {
    ...boostConverter,
    noteCard: `# Boost Converter (5V → 12V) 🚀\n\nA step-up DC-DC power converter that increases voltage from 5V to 12V.\n\n### How it works:\n- **Inductor**: Stores energy in a magnetic field.\n- **MOSFET Switch**: Toggles at high speed to transfer energy.\n- **Diode/Capacitor**: Rectify and filter the boosted output.`
  },
  buckConverter: {
    ...buckConverter,
    noteCard: `# Buck Converter (24V → 5V) 📉\n\nA step-down DC-DC power converter that decreases voltage from 24V to 5V.\n\n### How it works:\n- **MOSFET Switch**: Controls duty cycle of input power.\n- **Schottky Diode**: Provides a freewheeling path for inductor current.\n- **LC Filter**: Filters pulsed output into smooth DC.`
  },
  potDimmer: {
    ...potDimmer,
    noteCard: `# Potentiometer Dimmer 🎛️\n\nAdjusts the brightness of a red LED using a potentiometer as a variable voltage divider.\n\n### How it works:\n- **Potentiometer**: Changes the resistance ratio as you drag the Wiper slider.\n- **Current limiting**: Resistor prevents LED damage at 100% position.`
  },
  sevenSegDirect: {
    ...sevenSegDirect,
    noteCard: `# Seven-Segment Display 🔢\n\nConnects seven segment inputs directly to 5V control lines to form numeric digits.\n\n### How it works:\n- **Common Cathode**: Connected to GND.\n- **Anodes (a-g)**: Connected through resistors to illuminate individual segments.`
  },
  currentMirror: {
    ...currentMirror,
    noteCard: `# BJT Current Mirror 🪞\n\nA circuit designed to copy the current flowing through one branch into another branch.\n\n### How it works:\n- **Matched BJTs**: Base-emitter voltages are tied together.\n- **Constant Current**: Output current is regulated regardless of output voltage.\n- **Ammeter Multimeters**: The multimeters are connected in series with the branches in **Ammeter Mode** to measure the reference and mirror currents (both should show ~5mA).`
  },
  mcuBlink: {
    ...mcuBlink,
    noteCard: `# MCU Blinky 🤖\n\nAn idealized microcontroller board running a script to toggle pin PB0 and blink a yellow LED.\n\n### How it works:\n- **MCU Script**: Controls pin state dynamically.\n- **Frequency**: 1Hz toggle loop.`
  },
  mcuSpeaker: {
    ...mcuSpeaker,
    noteCard: `# MCU Speaker Output 🔊\n\nAn MCU programmed to output a square-wave audio frequency tone on a GPIO pin.\n\n### How it works:\n- **GPIO Output**: Drives a speaker to play a programmed sound pitch.`
  },
  mcuAnalogOut: {
    ...mcuAnalogOut,
    noteCard: `# MCU Analog Output (DAC/PWM) 🎚️\n\nUses the MCU's analog write API to output a smooth sine wave voltage.\n\n### How it works:\n- **DAC/PWM**: Synthesizes analog voltage waveforms.\n- **Oscilloscope**: Visualizes the smooth output wave.`
  },
  mcuAnalogIn: {
    ...mcuAnalogIn,
    noteCard: `# MCU Analog Input 📊\n\nReads analog voltage from a signal generator and prints the value to the serial console.\n\n### How it works:\n- **ADC (Analog-to-Digital)**: Samples input voltage.\n- **Serial Console**: Displays the converted raw reading.`
  },
  mcuPassThrough: {
    ...mcuPassThrough,
    noteCard: `# MCU Audio Pass-Through 🔄\n\nMicrocontroller acts as a digital pass-through, sampling mic audio and writing it directly to the speaker.\n\n### How it works:\n- **ADC / DAC**: Digitizes and reconstructs audio signals.`
  },
  mcuCleanAudioSampler: {
    ...mcuCleanAudioSampler,
    noteCard: `# MCU Clean Audio Sampler 🎵\n\nMicrocontroller runs a high-speed DSP processing loop to sample, filter, and output mic audio.\n\n### How it works:\n- **DSP Loop**: Demonstrates real-time audio sampling and processing.`
  },
  mixedLogicBlink: {
    ...mixedLogicBlink,
    noteCard: `# Mixed Logic Blinky 🔣\n\nAn MCU pin output routed through AND/OR digital logic gates to control an LED.\n\n### How it works:\n- **Logic Gates**: AND, OR gates combine signals to determine the LED state.`
  },
  transformerRectifier: {
    ...transformerRectifier,
    noteCard: `# Transformer Rectifier (AC → DC) 🔌\n\nSteps down a 24V AC source to a 5V DC output.\n\n### How it works:\n- **Transformer**: Magnetically steps down the AC voltage from 24V peak to ~6.5V peak (using a 75mH secondary for a ~3.65:1 turns ratio: N = √(L_pri/L_sec) = √(1H/75mH) ≈ 3.65).\n- **Diode Bridge**: Full-wave rectifies the secondary voltage, dropping ~1.4V across two series diodes.\n- **Capacitor (220µF)**: Smoothes AC ripple to a steady 5V DC.`
  },
  dffBlinker: {
    ...dffBlinker,
    noteCard: `# D Flip-Flop Clock-Divider ⏱️\n\nUses a D Flip-Flop connected in a toggle configuration to divide a clock signal's frequency by 2.\n\n### How it works:\n- **CLK Input**: Driven by a 2Hz square wave.\n- **D Input**: Tied to Q̅, forcing Q to toggle on every positive clock edge.\n- **Output (Q)**: Blinks a cyan LED at 1Hz (half the input frequency).`
  },
  ldrWebcamDemo: {
    ...ldrWebcamDemo,
    noteCard: `# LDR & Photodiode Demo 📸\n\nThis example compares two methods of sensing light:\n- **Left (LDR Sensor)**: A Light Dependent Resistor. Higher light decreases resistance, raising the output voltage on the **LDR Out V** multimeter.\n- **Right (Photo-LED)**: An LED operated in reverse-bias. Higher light generates reverse photocurrent, raising the output voltage on the **LED Out V** multimeter.\n\n### How to use:\n1. Select either the **LDR Sensor** or **Photo-LED** node to view its properties in the sidebar.\n2. Toggle **Use Webcam Sensor** to activate your webcam.\n3. Wave your hand or shine a phone flash at your camera to see the exposure levels update.\n4. Click **Run** in the top toolbar to see the live voltage levels change on the multimeters!\n5. Or, click **Record Light Stream** to capture a light recording, then click **Run** to simulate that recording over time!`
  },
  heltecLightToFreqHIL: {
    ...heltecLightToFreqHIL,
    noteCard: `# Heltec LDR Light-to-Freq HIL 🌐\n\nThis is a Hardware-in-the-Loop (HIL) example linking the physical Heltec CYD Board with the SPICE simulator!\n\n### Connections:\n- Connect a physical **LDR sensor** to **GPIO 1** of your Heltec V4 board.\n- Connect a physical **LED** (with a series resistor) to **GPIO 3** of your Heltec board.\n\n### Simulation Details:\n- **Physical Input**: The simulator reads the analog voltage from the LDR via **GPIO 1**.\n- **Virtual Oscillator**: The read voltage acts as the power supply for a virtual BJT astable multivibrator.\n- **Oscillation Output**: The frequency of the virtual oscillator controls the blinking of a virtual LED, and is sent back via WebSocket to blink the physical LED connected to **GPIO 3**.\n- **Real-Time Scope**: Use the virtual Oscilloscope to visualize the real-time blinking frequency!`
  },
  heltecGPIOToCYDSpeakerHIL: {
    ...heltecGPIOToCYDSpeakerHIL,
    noteCard: `# Heltec GPIO to CYD Speaker HIL 🌐\n\nThis Hardware-in-the-Loop (HIL) example reads real analog voltage from Heltec GPIO 1 and plays a mapped frequency tone on the physical CYD speaker!\n\n### How it works:\n- **Heltec V4**: The physical analog voltage (e.g. from a potentiometer or LDR) on **GPIO 1** is sampled.\n- **MCU Component**: Runs custom JavaScript code in the simulator to read **A0** (wired to GPIO 1), map the level to a frequency, and generate a square wave on **D1**.\n- **CYD Speaker**: The virtual speaker plays the sound locally, and its waveform is also resampled to 16kHz and streamed as binary frames to the physical CYD speaker!`
  },
  heltecCc1101: {
    name: 'Heltec V4 + CC1101 RF Transceiver',
    recommendedSimLength: 1.0,
    nodes: [
      {
        id: 'heltec1',
        type: 'heltec_v4',
        position: { x: 120, y: 100 },
        data: {
          label: 'Heltec V4',
          ip: '192.168.1.244',
          hilExecutionMode: 'native',
          packageId: 'HELTEC-V4',
        },
      },
      {
        id: 'cc1101',
        type: 'mcu',
        position: { x: 500, y: 100 },
        data: {
          label: 'CC1101 Transceiver',
          packageId: 'CC1101',
          mcuConfig: {
            presetKey: 'cc1101',
            style: 'header_matrix',
            pinCount: 8,
            widthMm: 19.0,
            heightMm: 17.0,
            pitchMm: 2.54,
            rowSpacingMm: 2.54,
            isSmd: false,
            drillDiaMm: 1.0,
            padWidthMm: 1.8,
            padHeightMm: 1.8,
            pins: [
              { id: 'VCC', label: 'VCC (3V3)', type: 'power', side: 'left', pinNumber: 1, voltage: 3.3 },
              { id: 'GND', label: 'GND', type: 'ground', side: 'left', pinNumber: 2 },
              { id: 'MOSI', label: 'SI/MOSI', type: 'io', side: 'left', pinNumber: 3 },
              { id: 'SCLK', label: 'SCLK', type: 'io', side: 'left', pinNumber: 4 },
              { id: 'MISO', label: 'SO/MISO', type: 'io', side: 'right', pinNumber: 5 },
              { id: 'GDO2', label: 'GDO2', type: 'io', side: 'right', pinNumber: 6 },
              { id: 'GDO0', label: 'GDO0', type: 'io', side: 'right', pinNumber: 7 },
              { id: 'CSN', label: 'CSN', type: 'io', side: 'right', pinNumber: 8 },
            ],
          },
          code: `// CC1101 Sub-1GHz RF Transceiver SPI Interface
pinMode('CSN', 'OUTPUT');
pinMode('SCLK', 'OUTPUT');
pinMode('MOSI', 'OUTPUT');
pinMode('MISO', 'INPUT');
pinMode('GDO0', 'INPUT');

digitalWrite('CSN', 1);
digitalWrite('SCLK', 0);
Serial.println("CC1101 Initialized ready for RF TX/RX");
`,
        },
      },
      {
        id: 'gnd1',
        type: 'ground',
        position: { x: 380, y: 350 },
        data: { label: 'GND' },
      },
    ],
    edges: [
      {
        id: 'e_vcc',
        source: 'heltec1',
        sourceHandle: '3V3',
        target: 'cc1101',
        targetHandle: 'VCC',
        type: 'smoothstep',
      },
      {
        id: 'e_gnd',
        source: 'heltec1',
        sourceHandle: 'GND',
        target: 'gnd1',
        targetHandle: 'in',
        type: 'smoothstep',
      },
      {
        id: 'e_cc_gnd',
        source: 'cc1101',
        sourceHandle: 'GND',
        target: 'gnd1',
        targetHandle: 'in',
        type: 'smoothstep',
      },
      {
        id: 'e_mosi',
        source: 'heltec1',
        sourceHandle: 'GPIO_3',
        target: 'cc1101',
        targetHandle: 'MOSI',
        type: 'smoothstep',
      },
      {
        id: 'e_miso',
        source: 'heltec1',
        sourceHandle: 'GPIO_1',
        target: 'cc1101',
        targetHandle: 'MISO',
        type: 'smoothstep',
      },
      {
        id: 'e_sclk',
        source: 'heltec1',
        sourceHandle: 'GPIO_33',
        target: 'cc1101',
        targetHandle: 'SCLK',
        type: 'smoothstep',
      },
      {
        id: 'e_csn',
        source: 'heltec1',
        sourceHandle: 'GPIO_36',
        target: 'cc1101',
        targetHandle: 'CSN',
        type: 'smoothstep',
      },
      {
        id: 'e_gdo0',
        source: 'heltec1',
        sourceHandle: 'GPIO_37',
        target: 'cc1101',
        targetHandle: 'GDO0',
        type: 'smoothstep',
      },
    ],
    noteCard: `# Heltec V4 + CC1101 RF Transceiver 📻\n\nConnects the **Heltec WiFi LoRa 32 V4** development board to an external **CC1101 Sub-1GHz RF Transceiver module** via an 8-pin (2x4) Dupont connector.\n\n### Connections:\n- **VCC (3.3V)**: Powered from Heltec 3V3 rail.\n- **GND**: Shared system ground.\n- **MOSI (SI)**: Heltec GPIO 3.\n- **MISO (SO)**: Heltec GPIO 1 (ADC/IO).\n- **SCLK**: Heltec GPIO 33.\n- **CSN**: Heltec GPIO 36 (Chip Select Active Low).\n- **GDO0**: Heltec GPIO 37 (Packet TX/RX Interrupt).\n\n### PCB Milling & CAM Routing:\nClick **Export PCB / G-Code** to see the full dual-layer board layout, $2.54\\text{ mm}$ Dupont matrix footprint for CC1101, and CNC milling isolation toolpaths routed directly to all pins!`
  },
  gearmotorTrip: {
    ...gearmotorTrip,
    noteCard: `# Gearmotor Overcurrent Trip ⚡\n\nA 6V gearmotor (100:1, ~115rpm) driven forward, then thrown straight into reverse.\n\n### What happens\n- **Running**, it draws ~25mA. The **0.5A fuse** carries that indefinitely.\n- **Reversed at speed**, the motor's back-EMF stops opposing the supply and adds to it: ~2A for a moment. That is past the fuse's **I²t**, so it blows at ~0.41s — its card turns **BLOWN** and the motor coasts to a stop.\n\n### Try this\n- In the sketch, **brake before reversing** (uncomment the two lines): both bridge inputs high for 200ms stops the motor, and the reversal then peaks near 1A — the fuse survives.\n- Raise **Load torque** on the motor past ~0.6N·m and it stalls instead: 1.2A, and the fuse goes in ~17ms.\n- **Reset** fits a new fuse.`,
  },
  nema17Stepper: {
    ...nema17Stepper,
    noteCard: `# NEMA 17 Stepper 🔩\n\nAn MCU sketch steps a NEMA 17 through an A4988-style driver: 200 steps a second at 1/4 stepping, 45° one way and back.\n\n### What to look at\n- The **stepper's card** shows the shaft angle after a run; the **driver** regulates each coil to its 1A limit on the sine table.\n- Change **Microstepping** on the driver: at full step the same 100 pulses turn 180°.\n\n### Linked to Mesh\nThe shaft is bound to a Mesh joint called **stepper_shaft**. Open Mesh's **Volt Stepper Dial** scene, press **Link Mesh** here and **Run**: the dial turns step for step, in real time. Mesh does the mechanics; Volt the electrics.`,
  },
  gripperLimitSwitch: {
    ...gripperLimitSwitch,
    noteCard: `# Gripper with Limit Switch 🦾\n\nA gearmotor closes a jaw until a limit switch says it is shut. Made to run against Mesh.\n\n### Run it linked\n1. Open Mesh's **Volt Gripper** scene, then press **Link Mesh** here.\n2. **Run.** The jaw swings shut; the **Limit Switch** (a Mesh Signal on the jaw's hinge angle) goes high at 1.15 rad and the sketch brakes the motor.\n\n### Wedge it\nDrag the block into the jaw's path in Mesh and run again. The jaw stalls on it before the switch can close, the motor draws its stall current (1.2A), and the **fuse** blows within a few tens of milliseconds.\n\nUnlinked, the switch reads 0 and the motor just runs.`,
  },
  /*
   * The Thiele-Small speaker in the ported box its defaults describe, driven
   * from a tone through a ×3 op-amp on ±12V rails. Direct-coupled: a coupling
   * capacitor into 7Ω would cut the very bass the box is there to make.
   */
  portedSpeaker: {
    name: 'Ported 3" Speaker',
    recommendedSimLength: 0.2,
    nodes: [
      { id: 'vpos', type: 'voltage', position: { x: 100, y: 50 }, data: { label: '+12V', voltage: 12 } },
      { id: 'g_vpos', type: 'ground', position: { x: 100, y: 120 }, data: { label: 'GND' } },
      { id: 'vneg', type: 'voltage', position: { x: 600, y: 360 }, data: { label: '-12V', voltage: 12 } },
      { id: 'g_vneg', type: 'ground', position: { x: 600, y: 440 }, data: { label: 'GND' } },
      { id: 'sg1', type: 'signalgen', position: { x: 160, y: 176 }, data: { label: 'Tone', waveform: 'sine', frequency: 100, amplitude: 1 } },
      { id: 'g_sg', type: 'ground', position: { x: 180, y: 280 }, data: { label: 'GND' } },
      { id: 'oa1', type: 'opamp', position: { x: 452, y: 152 }, data: { label: 'Amp ×3' } },
      { id: 'rf', type: 'resistor', position: { x: 462, y: 50 }, data: { orientation: 'left', label: '20k' } },
      { id: 'rg', type: 'resistor', position: { x: 352, y: 232 }, data: { label: '10k', orientation: 'vertical' } },
      { id: 'g_rg', type: 'ground', position: { x: 352, y: 312 }, data: { label: 'GND' } },
      {
        id: 'spk1', type: 'speaker', position: { x: 720, y: 168 },
        data: { label: 'Speaker', acCouple: true, normalize: true, driverModel: 'thiele-small', enclosure: 'ported' },
      },
      { id: 'g_spk', type: 'ground', position: { x: 732, y: 270 }, data: { label: 'GND' } },
    ],
    edges: [
      { id: 'e-vpos-oa', source: 'vpos', target: 'oa1', sourceHandle: 'pos', targetHandle: 'vcc', type: 'smoothstep' },
      { id: 'e-vpos-gnd', source: 'vpos', target: 'g_vpos', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-vneg-gnd', source: 'vneg', target: 'g_vneg', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-vneg-oa', source: 'vneg', target: 'oa1', sourceHandle: 'neg', targetHandle: 'vee', type: 'smoothstep' },
      { id: 'e-sg-oa', source: 'sg1', target: 'oa1', sourceHandle: 'out', targetHandle: 'in_non', type: 'smoothstep' },
      { id: 'e-sg-gnd', source: 'sg1', target: 'g_sg', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-oaout-rf', source: 'oa1', target: 'rf', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-rf-oainv', source: 'rf', target: 'oa1', sourceHandle: 'out', targetHandle: 'in_inv', type: 'smoothstep' },
      { id: 'e-rg-oainv', source: 'rg', target: 'oa1', sourceHandle: 'in', targetHandle: 'in_inv', type: 'smoothstep' },
      { id: 'e-rg-gnd', source: 'rg', target: 'g_rg', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-oaout-spk', source: 'oa1', target: 'spk1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-spk-gnd', source: 'spk1', target: 'g_spk', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    ],
    noteCard: `# Ported 3" Speaker 🔊\n\nA tone through a ×3 op-amp into a **Thiele-Small speaker**: a 3" driver (fs ≈ 92Hz) in a 1L box with a 5cm port of 1cm radius, tuned to fb ≈ 119Hz.\n\n### Try:\n- **AC sweep** from *Tone*, 20Hz–2kHz. The current out of the amp shows the two impedance peaks of a ported box with the dip at fb between them, and the node **int_spk1_spl** in dB is the SPL at 1m (for the 3V the amp makes from 1V).\n- Change the **Enclosure** in the speaker's inspector to *Sealed* or *None* and sweep again.\n- **Link Mesh**, measure a body's cavity there, and bind the box volume and port to it.\n\nSwitch **Driver model** back to *8Ω resistor* for the plain load every other circuit uses.`
  },

  amEnvelopeReceiver: {
    name: '200 kHz AM Envelope Receiver',
    recommendedSimLength: 0.003,
    nodes: [
      {
        id: 'rf1', type: 'rf_source', position: { x: 80, y: 160 },
        data: {
          label: '200kHz AM',
          mode: 'am',
          carrierFreqHz: 200e3,
          signalLevelDbm: 10,
          noiseFloorDbmHz: -140,
          sourceImpedanceOhm: 50,
          modFreqHz: 1000,
          modDepth: 0.7,
        },
      },
      { id: 'r_cpl', type: 'resistor', position: { x: 200, y: 160 }, data: { label: '220', resistance: 220 } },
      { id: 'l_tank', type: 'inductor', position: { x: 300, y: 220 }, data: { label: '1mH', inductance: '1m', dcr: 5, orientation: 'vertical' } },
      { id: 'vc_tune', type: 'varcap', position: { x: 380, y: 220 }, data: { label: 'Tune', minCapacitance: '300p', maxCapacitance: '1000p', position: 0.476 } },
      { id: 'd_det', type: 'diode', position: { x: 440, y: 160 }, data: { label: '1N34A', model: '1n34a', v_drop: 0.25 } },
      { id: 'c_env', type: 'capacitor', position: { x: 540, y: 220 }, data: { label: '10n', capacitance: '10n', orientation: 'vertical' } },
      { id: 'r_load', type: 'resistor', position: { x: 620, y: 220 }, data: { label: '10k', resistance: 10000, orientation: 'vertical' } },
      { id: 'scope1', type: 'scope', position: { x: 700, y: 140 }, data: { label: 'Demod Audio' } },
      { id: 'gnd1', type: 'ground', position: { x: 380, y: 320 }, data: { label: 'GND' } },
    ],
    edges: [
      { id: 'e-rf-rcpl', source: 'rf1', target: 'r_cpl', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-rcpl-lt', source: 'r_cpl', target: 'l_tank', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-lt-vc', source: 'l_tank', target: 'vc_tune', sourceHandle: 'in', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-lt-det', source: 'l_tank', target: 'd_det', sourceHandle: 'in', targetHandle: 'anode', type: 'smoothstep' },
      { id: 'e-det-cenv', source: 'd_det', target: 'c_env', sourceHandle: 'cathode', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-cenv-rload', source: 'c_env', target: 'r_load', sourceHandle: 'in', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-rload-scope', source: 'r_load', target: 'scope1', sourceHandle: 'in', targetHandle: 'ch1', type: 'smoothstep' },
      { id: 'e-rf-gnd', source: 'rf1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-lt-gnd', source: 'l_tank', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-vc-gnd', source: 'vc_tune', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-cenv-gnd', source: 'c_env', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-rload-gnd', source: 'r_load', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-scope-gnd', source: 'scope1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    ],
    noteCard: `# 200 kHz AM Envelope Receiver 📻\n\n### When you hit Play:\n- **Scope Ch1** shows the demodulated **1 kHz audio sine wave** recovered by the 1N34A germanium diode and RC envelope filter from the 200 kHz AM carrier.\n\n### Try:\n- Adjust **Noise Floor** or **Signal Level** on the RF Source and re-run to watch the 1 kHz audio emerge from static.\n- Sweep **Variable Capacitor** position to detune/tune the 200 kHz LC tank.`
  },

  colpittsAmTransmitter: {
    name: '500 kHz Colpitts RF Oscillator',
    recommendedSimLength: 0.0002,
    nodes: [
      { id: 'vcc', type: 'voltage', position: { x: 80, y: 120 }, data: { label: '9V', voltage: 9 } },
      { id: 'r1', type: 'resistor', position: { x: 180, y: 140 }, data: { label: '10k', resistance: 10000, orientation: 'vertical' } },
      { id: 'r2', type: 'resistor', position: { x: 180, y: 240 }, data: { label: '3.3k', resistance: 3300, orientation: 'vertical' } },
      { id: 'cb', type: 'capacitor', position: { x: 240, y: 240 }, data: { label: '100n', capacitance: '100n', orientation: 'vertical' } },
      { id: 'q1', type: 'npn', position: { x: 320, y: 180 }, data: { label: '2N3904', model: '2n3904' } },
      { id: 're', type: 'resistor', position: { x: 332, y: 280 }, data: { label: '1k', resistance: 1000, orientation: 'vertical' } },
      { id: 'l1', type: 'inductor', position: { x: 332, y: 80 }, data: { label: '100uH', inductance: '100u', dcr: 1, ic: 1e-4, orientation: 'vertical' } },
      { id: 'c1', type: 'capacitor', position: { x: 420, y: 140 }, data: { label: '2n', capacitance: '2n', orientation: 'vertical' } },
      { id: 'c2', type: 'capacitor', position: { x: 420, y: 240 }, data: { label: '2n', capacitance: '2n', orientation: 'vertical' } },
      { id: 'ccpl', type: 'capacitor', position: { x: 500, y: 120 }, data: { label: '220p', capacitance: '220p' } },
      { id: 'ant1', type: 'antenna_tx', position: { x: 600, y: 120 }, data: { label: '50Ω TX', resistance: 50, antennaType: 'coax_50' } },
      { id: 'scope1', type: 'scope', position: { x: 600, y: 220 }, data: { label: 'RF Out' } },
      { id: 'gnd1', type: 'ground', position: { x: 320, y: 360 }, data: { label: 'GND' } },
    ],
    edges: [
      { id: 'e-vcc-r1', source: 'vcc', target: 'r1', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-vcc-l1', source: 'vcc', target: 'l1', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-r1-r2', source: 'r1', target: 'r2', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-r1-cb', source: 'r1', target: 'cb', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-r1-q1b', source: 'r1', target: 'q1', sourceHandle: 'out', targetHandle: 'b', type: 'smoothstep' },
      { id: 'e-l1-q1c', source: 'l1', target: 'q1', sourceHandle: 'out', targetHandle: 'c', type: 'smoothstep' },
      { id: 'e-q1c-c1', source: 'q1', target: 'c1', sourceHandle: 'c', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-c1-q1e', source: 'c1', target: 'q1', sourceHandle: 'out', targetHandle: 'e', type: 'smoothstep' },
      { id: 'e-q1e-c2', source: 'q1', target: 'c2', sourceHandle: 'e', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-q1e-re', source: 'q1', target: 're', sourceHandle: 'e', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-q1c-ccpl', source: 'q1', target: 'ccpl', sourceHandle: 'c', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-ccpl-ant', source: 'ccpl', target: 'ant1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-ccpl-scope', source: 'ccpl', target: 'scope1', sourceHandle: 'out', targetHandle: 'ch1', type: 'smoothstep' },
      { id: 'e-vcc-gnd', source: 'vcc', target: 'gnd1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-r2-gnd', source: 'r2', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-cb-gnd', source: 'cb', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-re-gnd', source: 're', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-c2-gnd', source: 'c2', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-ant-gnd', source: 'ant1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-scope-gnd', source: 'scope1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    ],
    noteCard: `# 500 kHz Colpitts RF Oscillator 📡\n\n### When you hit Play:\n- **Scope Ch1** shows the self-starting **~503 kHz RF sine wave** growing from startup into steady oscillation across the **50 Ω TX Antenna** load.\n- **50 Ω TX** displays the live RF output power (dBm/mW) and VSWR.\n\n### Try:\n- Toggle **FFT** on the scope to inspect the 503 kHz fundamental and harmonics.\n- Change \`C1\` / \`C2\` or \`L1\` (100 µH) to shift the oscillation frequency.`
  },

  fm108FrontEnd: {
    name: '108 MHz FM Front-End LNA',
    recommendedSimLength: 5e-6,
    nodes: [
      {
        id: 'rf1', type: 'rf_source', position: { x: 80, y: 160 },
        data: {
          label: '108MHz FM',
          mode: 'fm',
          carrierFreqHz: 108e6,
          signalLevelDbm: -20,
          noiseFloorDbmHz: -150,
          sourceImpedanceOhm: 50,
          modFreqHz: 500e3,
          freqDevHz: 75e3,
        },
      },
      { id: 'r_in', type: 'resistor', position: { x: 200, y: 160 }, data: { label: '2.2k', resistance: 2200 } },
      { id: 'l_tank', type: 'inductor', position: { x: 300, y: 220 }, data: { label: '100nH', inductance: '100n', dcr: 1, orientation: 'vertical' } },
      { id: 'c_tank', type: 'capacitor', position: { x: 380, y: 220 }, data: { label: '21.7p', capacitance: '21.7p', orientation: 'vertical' } },
      { id: 'scope1', type: 'scope', position: { x: 500, y: 140 }, data: { label: 'VHF Tank' } },
      { id: 'gnd1', type: 'ground', position: { x: 300, y: 320 }, data: { label: 'GND' } },
    ],
    edges: [
      { id: 'e-rf-rin', source: 'rf1', target: 'r_in', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-rin-lt', source: 'r_in', target: 'l_tank', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-lt-ct', source: 'l_tank', target: 'c_tank', sourceHandle: 'in', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-lt-scope', source: 'l_tank', target: 'scope1', sourceHandle: 'in', targetHandle: 'ch1', type: 'smoothstep' },
      { id: 'e-rf-gnd', source: 'rf1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-lt-gnd', source: 'l_tank', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-ct-gnd', source: 'c_tank', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-scope-gnd', source: 'scope1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    ],
    noteCard: `# 108 MHz FM Front-End Tuned Filter 📻\n\n### When you hit Play:\n- **Scope Ch1** shows the **108 MHz FM carrier** filtered cleanly through the high-Q LC tank ($L = 100\\text{ nH}, C = 21.7\\text{ pF}$), rejecting out-of-band noise.\n\n### Try:\n- Turn on **FFT** on the scope to see the 108 MHz FM spectrum peak above the noise floor.\n- Run an **AC Sweep** (80–140 MHz) to measure center frequency, -3 dB bandwidth, and loaded Q.`
  },

  qam1GhzMixer: {
    name: '1 GHz 16-QAM Downconverter Mixer',
    recommendedSimLength: 80e-9,
    nodes: [
      {
        id: 'rf_qam', type: 'rf_source', position: { x: 80, y: 180 },
        data: {
          label: '1GHz 16QAM',
          mode: 'psk_qam',
          constellation: '16QAM',
          carrierFreqHz: 1e9,
          symbolRateHz: 100e6,
          signalLevelDbm: -10,
          noiseFloorDbmHz: -160,
          sourceImpedanceOhm: 50,
          antennaType: 'pcb_ifa_2g4',
        },
      },
      {
        id: 'lo1', type: 'rf_source', position: { x: 260, y: 60 },
        data: {
          label: '1GHz LO',
          mode: 'cw',
          carrierFreqHz: 1e9,
          signalLevelDbm: 10,
          noiseEnabled: false,
          sourceImpedanceOhm: 50,
        },
      },
      { id: 'mix1', type: 'rf_mixer', position: { x: 260, y: 180 }, data: { label: 'RF Mixer', conversionLossDb: 6, portImpedanceOhm: 50 } },
      { id: 'r_lpf', type: 'resistor', position: { x: 380, y: 180 }, data: { label: '50', resistance: 50 } },
      { id: 'c_lpf', type: 'capacitor', position: { x: 460, y: 240 }, data: { label: '10p', capacitance: '10p', orientation: 'vertical' } },
      { id: 'scope1', type: 'scope', position: { x: 560, y: 160 }, data: { label: 'Baseband Q' } },
      { id: 'gnd1', type: 'ground', position: { x: 260, y: 320 }, data: { label: 'GND' } },
    ],
    edges: [
      { id: 'e-qam-mix', source: 'rf_qam', target: 'mix1', sourceHandle: 'out', targetHandle: 'rf_in', type: 'smoothstep' },
      { id: 'e-lo-mix', source: 'lo1', target: 'mix1', sourceHandle: 'out', targetHandle: 'lo_in', type: 'smoothstep' },
      { id: 'e-mix-rlpf', source: 'mix1', target: 'r_lpf', sourceHandle: 'if_out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-rlpf-clpf', source: 'r_lpf', target: 'c_lpf', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-rlpf-scope', source: 'r_lpf', target: 'scope1', sourceHandle: 'out', targetHandle: 'ch1', type: 'smoothstep' },
      { id: 'e-qam-gnd', source: 'rf_qam', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-lo-gnd', source: 'lo1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-mix-gnd', source: 'mix1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-clpf-gnd', source: 'c_lpf', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-scope-gnd', source: 'scope1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    ],
    noteCard: `# 1 GHz 16-QAM Downconverter Mixer 🛰️\n\n### When you hit Play:\n- **Scope Ch1** shows the **baseband 16-QAM symbol steps** (at 100 MSym/s) after the **RF Mixer** multiplies the 1 GHz RF signal with the 1 GHz LO and the RC low-pass filter strips the 2 GHz sum product.\n\n### Try:\n- Detune the **1 GHz LO** slightly (e.g. 990 MHz) to watch the baseband turn into a 10 MHz IF beat.`
  },

  pllSynthesizer: {
    name: 'PLL Frequency Synthesizer (CD4046)',
    recommendedSimLength: 0.02,
    nodes: [
      { id: 'clk1', type: 'clock', position: { x: 80, y: 140 }, data: { label: '600Hz Ref', frequency: 600, vHigh: 5, dutyCycle: 50 } },
      { id: 'pll1', type: 'pll', position: { x: 260, y: 140 }, data: { label: 'CD4046', pdMode: 'pfd', fMin: 200, fMax: 1600, divideN: 1, vdd: 5 } },
      { id: 'r_lf', type: 'resistor', position: { x: 460, y: 100 }, data: { label: '10k', resistance: 10000 } },
      { id: 'c_lf', type: 'capacitor', position: { x: 540, y: 180 }, data: { label: '470n', capacitance: 4.7e-7, orientation: 'vertical' } },
      { id: 'scope1', type: 'scope', position: { x: 640, y: 120 }, data: { label: 'VCO & Ctrl' } },
      { id: 'gnd1', type: 'ground', position: { x: 300, y: 340 }, data: { label: 'GND' } },
    ],
    edges: [
      { id: 'e-clk-ref', source: 'clk1', target: 'pll1', sourceHandle: 'out', targetHandle: 'ref', type: 'smoothstep' },
      { id: 'e-vco-sig', source: 'pll1', target: 'pll1', sourceHandle: 'vco_out', targetHandle: 'sig_in', type: 'smoothstep' },
      { id: 'e-pc-rlf', source: 'pll1', target: 'r_lf', sourceHandle: 'pc_out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-rlf-clf', source: 'r_lf', target: 'c_lf', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-rlf-vcoin', source: 'r_lf', target: 'pll1', sourceHandle: 'out', targetHandle: 'vco_in', type: 'smoothstep' },
      { id: 'e-vco-ch1', source: 'pll1', target: 'scope1', sourceHandle: 'vco_out', targetHandle: 'ch1', type: 'smoothstep' },
      { id: 'e-vcoin-ch2', source: 'r_lf', target: 'scope1', sourceHandle: 'out', targetHandle: 'ch2', type: 'smoothstep' },
      { id: 'e-clk-gnd', source: 'clk1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-pll-gnd', source: 'pll1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-clf-gnd', source: 'c_lf', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-scp-gnd', source: 'scope1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    ],
    noteCard: `# PLL Frequency Synthesizer (CD4046) 🔒\n\n### When you hit Play:\n- **Scope Ch1 (yellow)** is the **locked 600 Hz VCO output** — the CD4046 Type-II PFD locks the VCO right onto the 600 Hz reference.\n- **Scope Ch2 (cyan)** is the **filtered VCO control voltage (\`vco_in\`)** settling near **~1.43 V** across the 10 kΩ / 470 nF loop filter (VCO range \`200–1600 Hz\`).\n\n### Try:\n- Change the **Clock** frequency between \`300 Hz\` and \`1400 Hz\` and re-run — watch **Ch2 (\`vco_in\`)** move up or down to track the new frequency while **Ch1** stays locked.\n- Change \`divideN\` on the PLL to \`2\` to synthesize **1.2 kHz** (\`vco_in\` rises to ~3.6 V).`
  },

  piezoBuzzer555: {
    name: 'Piezo Buzzer Tone (Real Audio)',
    recommendedSimLength: 0.25,
    nodes: [
      { id: 'clk1', type: 'clock', position: { x: 100, y: 160 }, data: { label: '2.7kHz', frequency: 2700, vHigh: 5, dutyCycle: 50 } },
      { id: 'r1', type: 'resistor', position: { x: 260, y: 160 }, data: { label: '100', resistance: 100 } },
      { id: 'bz1', type: 'piezo', position: { x: 420, y: 160 }, data: { label: '2.7kHz Piezo', piezoMode: 'passive', resonantFreq: 2700, capacitanceNf: 20 } },
      { id: 'scope1', type: 'scope', position: { x: 580, y: 120 }, data: { label: 'Piezo Drive', tDiv: 0.2 } },
      { id: 'gnd1', type: 'ground', position: { x: 340, y: 300 }, data: { label: 'GND' } },
    ],
    edges: [
      { id: 'e-clk-r1', source: 'clk1', target: 'r1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-r1-bz', source: 'r1', target: 'bz1', sourceHandle: 'out', targetHandle: 'pos', type: 'smoothstep' },
      { id: 'e-r1-ch1', source: 'r1', target: 'scope1', sourceHandle: 'out', targetHandle: 'ch1', type: 'smoothstep' },
      { id: 'e-clk-gnd', source: 'clk1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-bz-gnd', source: 'bz1', target: 'gnd1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-scp-gnd', source: 'scope1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    ],
    noteCard: `# Piezo Buzzer Tone (Real Audio) 🔔\n\n### When you hit Play:\n- **You'll hear a crisp 2.7 kHz piezo tone** synthesized in real time through your computer speakers from the passive Butterworth–Van Dyke piezo model.\n- **Scope Ch1** shows the 2.7 kHz drive voltage across the piezo disc (with slight capacitive rounding from its 20 nF capacitance and 100 Ω series resistor).\n\n### Try:\n- Shift the clock off resonance (e.g. 800 Hz) to hear the resonant filtering.\n- Switch the piezo to **Active** mode and drive it with plain 5V DC.`
  },

  piezoKnockDetector: {
    name: 'Piezo Knock Sensor → LM393',
    recommendedSimLength: 0.05,
    nodes: [
      { id: 'bz1', type: 'piezo', position: { x: 80, y: 160 }, data: { label: 'Knock Disc', piezoMode: 'passive', sensorMode: 'tap', tapVoltage: 4, tapTimeMs: 10, resonantFreq: 2700, muted: true } },
      { id: 'r_bleed', type: 'resistor', position: { x: 200, y: 240 }, data: { label: '1M', resistance: 1e6, orientation: 'vertical' } },
      { id: 'dz1', type: 'zener', position: { x: 270, y: 240 }, data: { label: '5.1V', zenerVoltage: 5.1, orientation: 'up' } },
      { id: 'vref', type: 'voltage', position: { x: 220, y: 60 }, data: { label: '0.5V', voltage: 0.5 } },
      { id: 'vcc', type: 'voltage', position: { x: 420, y: 40 }, data: { label: '5V', voltage: 5 } },
      { id: 'cmp1', type: 'comparator', position: { x: 380, y: 160 }, data: { label: 'LM393', model: 'lm393', outputStage: 'open-collector', hysteresisMv: 10 } },
      { id: 'r_pu', type: 'resistor', position: { x: 520, y: 100 }, data: { label: '1k', resistance: 1000, orientation: 'vertical' } },
      { id: 'scope1', type: 'scope', position: { x: 600, y: 150 }, data: { label: 'Tap & Trigger' } },
      { id: 'gnd1', type: 'ground', position: { x: 340, y: 360 }, data: { label: 'GND' } },
    ],
    edges: [
      { id: 'e-bz-rb', source: 'bz1', target: 'r_bleed', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-bz-dz', source: 'bz1', target: 'dz1', sourceHandle: 'pos', targetHandle: 'cathode', type: 'smoothstep' },
      { id: 'e-bz-cmp', source: 'bz1', target: 'cmp1', sourceHandle: 'pos', targetHandle: 'in_pos', type: 'smoothstep' },
      { id: 'e-bz-ch1', source: 'bz1', target: 'scope1', sourceHandle: 'pos', targetHandle: 'ch1', type: 'smoothstep' },
      { id: 'e-vref-cmp', source: 'vref', target: 'cmp1', sourceHandle: 'pos', targetHandle: 'in_neg', type: 'smoothstep' },
      { id: 'e-vcc-cmp', source: 'vcc', target: 'cmp1', sourceHandle: 'pos', targetHandle: 'vcc', type: 'smoothstep' },
      { id: 'e-vcc-rpu', source: 'vcc', target: 'r_pu', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-rpu-out', source: 'r_pu', target: 'cmp1', sourceHandle: 'out', targetHandle: 'out', type: 'smoothstep' },
      { id: 'e-out-ch2', source: 'cmp1', target: 'scope1', sourceHandle: 'out', targetHandle: 'ch2', type: 'smoothstep' },
      { id: 'e-bz-gnd', source: 'bz1', target: 'gnd1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-rb-gnd', source: 'r_bleed', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-dz-gnd', source: 'dz1', target: 'gnd1', sourceHandle: 'anode', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-vref-gnd', source: 'vref', target: 'gnd1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-vcc-gnd', source: 'vcc', target: 'gnd1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-cmp-gnd', source: 'cmp1', target: 'gnd1', sourceHandle: 'vee', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-scp-gnd', source: 'scope1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    ],
    noteCard: `# Piezo Knock Sensor → LM393 🥁\n\n### When you hit Play:\n- **Scope Ch1** shows a **damped 2.7 kHz voltage spike** at $t = 10\\text{ ms}$ generated by the piezo disc's simulated mechanical knock (clamped by the 5.1 V Zener).\n- **Scope Ch2** shows the **LM393 open-collector comparator output** snapping from 0 V to 5 V (via the 1 kΩ pull-up) each time the knock pulse crosses the 0.5 V threshold.\n\n### Try:\n- Raise \`vref\` from 0.5 V to 2.0 V to make the knock detector less sensitive.\n- Switch the piezo's \`sensorMode\` from **Tap** to **Vibration** for continuous sensing.`
  },

  regulated5vSupply: {
    name: '7805 Regulated 5V Power Supply',
    recommendedSimLength: 0.05,
    nodes: [
      { id: 'ac1', type: 'acvoltage', position: { x: 80, y: 160 }, data: { label: '12V 60Hz', amplitude: 12, frequency: 60 } },
      { id: 'br1', type: 'bridge_rect', position: { x: 240, y: 160 }, data: { label: 'Bridge', v_drop: 0.7 } },
      { id: 'c_bulk', type: 'capacitor', position: { x: 380, y: 220 }, data: { label: '470u', capacitance: 470e-6, polarized: true, orientation: 'vertical' } },
      { id: 'reg1', type: 'vreg', position: { x: 470, y: 150 }, data: { label: '7805', regModel: '7805', vOut: 5, vDropout: 2.0, iLimit: 1.0 } },
      { id: 'r_load', type: 'resistor', position: { x: 600, y: 220 }, data: { label: '100', resistance: 100, orientation: 'vertical' } },
      { id: 'scope1', type: 'scope', position: { x: 680, y: 120 }, data: { label: 'Unreg vs 5V' } },
      { id: 'gnd1', type: 'ground', position: { x: 420, y: 340 }, data: { label: 'GND' } },
    ],
    edges: [
      { id: 'e-ac-br1', source: 'ac1', target: 'br1', sourceHandle: 'pos', targetHandle: 'ac1', type: 'smoothstep' },
      { id: 'e-ac-br2', source: 'ac1', target: 'br1', sourceHandle: 'neg', targetHandle: 'ac2', type: 'smoothstep' },
      { id: 'e-br-c', source: 'br1', target: 'c_bulk', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-br-reg', source: 'br1', target: 'reg1', sourceHandle: 'pos', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-br-ch1', source: 'br1', target: 'scope1', sourceHandle: 'pos', targetHandle: 'ch1', type: 'smoothstep' },
      { id: 'e-reg-rl', source: 'reg1', target: 'r_load', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-reg-ch2', source: 'reg1', target: 'scope1', sourceHandle: 'out', targetHandle: 'ch2', type: 'smoothstep' },
      { id: 'e-br-gnd', source: 'br1', target: 'gnd1', sourceHandle: 'neg', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-c-gnd', source: 'c_bulk', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-reg-gnd', source: 'reg1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-rl-gnd', source: 'r_load', target: 'gnd1', sourceHandle: 'out', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-scp-gnd', source: 'scope1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
    ],
    noteCard: `# 7805 Regulated 5V Power Supply ⚡\n\n### When you hit Play:\n- **Scope Ch1** shows the **unregulated rectified DC** (~10.5 V with 120 Hz ripple) from the full-wave bridge rectifier and 470 µF polarized bulk capacitor.\n- **Scope Ch2** shows the **flat, regulated 5.0 V output** from the 7805 feeding the 100 Ω load.\n\n### Try:\n- Lower the AC input amplitude from 12 V to 6 V to watch the 7805 hit dropout.\n- Switch the regulator model to **AMS1117-3.3** or **7812**.`
  },

  decadeCounter7Seg: {
    name: 'Decade Counter → 7-Segment Display',
    recommendedSimLength: 0.08,
    nodes: [
      { id: 'clk1', type: 'clock', position: { x: 80, y: 160 }, data: { label: '100Hz', frequency: 100, vHigh: 5, dutyCycle: 50 } },
      { id: 'cnt1', type: 'counter', position: { x: 240, y: 140 }, data: { label: 'Decade', modulus: 10, vdd: 5 } },
      { id: 'dec1', type: 'bcd_decoder', position: { x: 430, y: 130 }, data: { label: 'CD4511', vdd: 5 } },
      { id: 'seg1', type: 'sevenseg', position: { x: 640, y: 130 }, data: { label: 'Digit', common: 'cathode' } },
      { id: 'gnd1', type: 'ground', position: { x: 320, y: 340 }, data: { label: 'GND' } },
    ],
    edges: [
      { id: 'e-clk-cnt', source: 'clk1', target: 'cnt1', sourceHandle: 'out', targetHandle: 'clk', type: 'smoothstep' },
      { id: 'e-rst-gnd', source: 'cnt1', target: 'gnd1', sourceHandle: 'rst', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-q0-b0', source: 'cnt1', target: 'dec1', sourceHandle: 'q0', targetHandle: 'b0', type: 'smoothstep' },
      { id: 'e-q1-b1', source: 'cnt1', target: 'dec1', sourceHandle: 'q1', targetHandle: 'b1', type: 'smoothstep' },
      { id: 'e-q2-b2', source: 'cnt1', target: 'dec1', sourceHandle: 'q2', targetHandle: 'b2', type: 'smoothstep' },
      { id: 'e-q3-b3', source: 'cnt1', target: 'dec1', sourceHandle: 'q3', targetHandle: 'b3', type: 'smoothstep' },
      { id: 'e-a', source: 'dec1', target: 'seg1', sourceHandle: 'a', targetHandle: 'a', type: 'smoothstep' },
      { id: 'e-b', source: 'dec1', target: 'seg1', sourceHandle: 'b', targetHandle: 'b', type: 'smoothstep' },
      { id: 'e-c', source: 'dec1', target: 'seg1', sourceHandle: 'c', targetHandle: 'c', type: 'smoothstep' },
      { id: 'e-d', source: 'dec1', target: 'seg1', sourceHandle: 'd', targetHandle: 'd', type: 'smoothstep' },
      { id: 'e-e', source: 'dec1', target: 'seg1', sourceHandle: 'e', targetHandle: 'e', type: 'smoothstep' },
      { id: 'e-f', source: 'dec1', target: 'seg1', sourceHandle: 'f', targetHandle: 'f', type: 'smoothstep' },
      { id: 'e-g', source: 'dec1', target: 'seg1', sourceHandle: 'g', targetHandle: 'g', type: 'smoothstep' },
      { id: 'e-clk-gnd', source: 'clk1', target: 'gnd1', sourceHandle: 'gnd', targetHandle: 'in', type: 'smoothstep' },
      { id: 'e-seg-gnd', source: 'seg1', target: 'gnd1', sourceHandle: 'common', targetHandle: 'in', type: 'smoothstep' },
    ],
    noteCard: `# Decade Counter → 7-Segment Display 🔢\n\n### When you hit Play:\n- **The 7-Segment Display lights up and counts** from \`0\` upward at 100 Hz as the **Mod-10 Counter** steps through binary 0–9 and the **CD4511 BCD decoder** drives segments \`a\`–\`g\`.\n\n### Try:\n- Slow the clock to \`20 Hz\` and scrub the simulation timeline to watch each digit \`0\` through \`9\` roll over back to \`0\`.`
  }
};
