import type { ComponentType } from 'react';
import type { Node } from '@xyflow/react';
import type { AnyNodeData } from '../../types/nodes';

export interface NodePropertiesProps {
  /*
   * Every field of every part, rather than the one kind this panel is for.
   * `nodeRegistry` below is a `Record<string, NodeMeta>` dispatched on
   * `node.type` at run time, so there is no point at which the compiler knows
   * which entry the panel was handed — a per-kind type here would have to be
   * cast back out at the registry, which is the same hole with more ceremony.
   */
  node: Node<AnyNodeData>;
  updateData: (key: string, value: unknown) => void;
  isSimulating: boolean;
  simLength: number;
  webcam: {
    stream: MediaStream | null;
    videoRef: React.RefObject<HTMLVideoElement | null>;
    isRecordingWebcam: boolean;
    startRecordingWebcam: () => void;
  };
}

export interface NodeMeta {
  Properties?: ComponentType<NodePropertiesProps>;
  /** Extra `data` fields to seed on the node when it's dropped onto the canvas, beyond the sidebar's base label/data. */
  defaultData?: (label?: string) => AnyNodeData | Record<string, unknown>;
}

import { VoltageProperties } from './VoltageNode';
import { ACVoltageProperties } from './ACVoltageNode';
import { ResistorProperties } from './ResistorNode';
import { CapacitorProperties } from './CapacitorNode';
import { InductorProperties } from './InductorNode';
import { SwitchProperties } from './SwitchNode';
import { LEDProperties } from './LEDNode';
import { SignalGeneratorProperties } from './SignalGeneratorNode';
import { MicrocontrollerProperties } from './MicrocontrollerNode';
import { BJTProperties } from './NpnNode';
import { MosfetProperties } from './NmosNode';
import { DiodeProperties } from './DiodeNode';
import { ZenerDiodeProperties } from './ZenerDiodeNode';
import { MicrophoneProperties } from './MicrophoneNode';
import { SpeakerProperties } from './SpeakerNode';
import { ScopeProperties } from './ScopeNode';
import { MultimeterProperties } from './MultimeterNode';
import { PotentiometerProperties } from './PotentiometerNode';
import { TransformerProperties } from './TransformerNode';
import { DFlipFlopProperties } from './DFlipFlopNode';
import { LDRProperties } from './LDRNode';
import { SevenSegmentProperties } from './SevenSegmentNode';
import { CurrentSourceProperties } from './CurrentSourceNode';
import { HeltecV4Properties } from './HeltecV4Node';
import { PinHeaderProperties } from './PinHeaderNode';
import { ViaProperties } from './ViaNode';
import { MountingHoleProperties } from './MountingHoleNode';
import { JumperProperties } from './JumperNode';
import { CutoutProperties } from './CutoutNode';
// The seed data a part is dropped with lives in `partDefaults.ts` rather than
// in each part's component file: a file that exports both a component and a
// plain function loses React Fast Refresh, and a full reload on this canvas
// throws away the running simulation and the circuit view being edited.
import {
  transformerDefaultData,
  dffDefaultData,
  ldrDefaultData,
  heltecV4DefaultData,
  pinHeaderDefaultData,
  viaDefaultData,
  mountingHoleDefaultData,
  jumperDefaultData,
  cutoutDefaultData,
  netLabelDefaultData,
  powerRailDefaultData,
  rfSourceDefaultData,
  antennaTxDefaultData,
  varactorDefaultData,
  varcapDefaultData,
  crystalDefaultData,
  tlineDefaultData,
  njfDefaultData,
  pjfDefaultData,
  rfMixerDefaultData,
  zenerDefaultData,
  pllDefaultData,
  vcoDefaultData,
  comparatorDefaultData,
  vregDefaultData,
  analogSwitchDefaultData,
  relayDefaultData,
  optocouplerDefaultData,
  bridgeRectDefaultData,
  scrDefaultData,
  triacDefaultData,
  tvsDefaultData,
  counterDefaultData,
  shiftRegDefaultData,
  bcdDecoderDefaultData,
  schmittInvDefaultData,
  jkFfDefaultData,
  clockDefaultData,
  piezoDefaultData,
  servoDefaultData,
  thermistorDefaultData,
  photodiodeDefaultData,
  rgbLedDefaultData,
} from './partDefaults';
import { OpAmpProperties } from './OpAmpNode';
import { NetLabelProperties } from './NetLabelNode';
import { PowerRailProperties } from './PowerRailNode';
import { ElectromechProperties } from './ElectromechProperties';
import { RfSourceProperties } from './RfSourceNode';
import { AntennaTxProperties } from './AntennaTxNode';
import { VaractorProperties } from './VaractorNode';
import { VarcapProperties } from './VarcapNode';
import { CrystalProperties } from './CrystalNode';
import { TlineProperties } from './TlineNode';
import { JfetProperties } from './JfetNode';
import { RfMixerProperties } from './RfMixerNode';
import { LogicGateProperties } from './LogicGateProperties';
import { PllProperties } from './PllNode';
import { VcoProperties } from './VcoNode';
import { ComparatorProperties } from './ComparatorNode';
import { VoltageRegulatorProperties } from './VoltageRegulatorNode';
import { AnalogSwitchProperties } from './AnalogSwitchNode';
import { RelayProperties } from './RelayNode';
import { OptocouplerProperties } from './OptocouplerNode';
import { BridgeRectifierProperties } from './BridgeRectifierNode';
import { ThyristorProperties } from './ThyristorNode';
import { TvsDiodeProperties } from './TvsDiodeNode';
import { CounterProperties } from './CounterNode';
import { ShiftRegisterProperties } from './ShiftRegisterNode';
import { BcdDecoderProperties } from './BcdDecoderNode';
import { SchmittProperties } from './SchmittNode';
import { JkFlipFlopProperties } from './JkFlipFlopNode';
import { ClockSourceProperties } from './ClockSourceNode';
import { PiezoProperties } from './PiezoNode';
import { ServoProperties } from './ServoNode';
import { ThermistorProperties } from './ThermistorNode';
import { PhotodiodeProperties } from './PhotodiodeNode';
import { RgbLedProperties } from './RgbLedNode';

export const nodeRegistry: Record<string, NodeMeta> = {
  voltage: { Properties: VoltageProperties },
  acvoltage: { Properties: ACVoltageProperties },
  resistor: { Properties: ResistorProperties },
  capacitor: { Properties: CapacitorProperties },
  inductor: { Properties: InductorProperties },
  switch: { Properties: SwitchProperties },
  led: { Properties: LEDProperties },
  signalgen: { Properties: SignalGeneratorProperties },
  mcu: { Properties: MicrocontrollerProperties },
  npn: { Properties: BJTProperties },
  pnp: { Properties: BJTProperties },
  nmos: { Properties: MosfetProperties },
  pmos: { Properties: MosfetProperties },
  opamp: { Properties: OpAmpProperties },
  diode: { Properties: DiodeProperties },
  zener: { Properties: ZenerDiodeProperties, defaultData: zenerDefaultData },
  microphone: { Properties: MicrophoneProperties },
  speaker: { Properties: SpeakerProperties },
  scope: { Properties: ScopeProperties },
  multimeter: { Properties: MultimeterProperties },
  potentiometer: { Properties: PotentiometerProperties },
  transformer: { Properties: TransformerProperties, defaultData: transformerDefaultData },
  dff: { Properties: DFlipFlopProperties, defaultData: dffDefaultData },
  ldr: { Properties: LDRProperties, defaultData: ldrDefaultData },
  sevenseg: { Properties: SevenSegmentProperties },
  currentsource: { Properties: CurrentSourceProperties },
  heltec_v4: { Properties: HeltecV4Properties, defaultData: heltecV4DefaultData },
  // Electromechanical: settings left blank simulate at the part's defaults.
  dcmotor: { Properties: ElectromechProperties },
  stepper: { Properties: ElectromechProperties },
  stepdriver: { Properties: ElectromechProperties },
  lm386: { Properties: ElectromechProperties },
  hbridge: { Properties: ElectromechProperties },
  fuse: { Properties: ElectromechProperties },
  meshsignal: { Properties: ElectromechProperties },
  // Mechanical / board-only parts. They never reach the SPICE netlist.
  pinheader: { Properties: PinHeaderProperties, defaultData: pinHeaderDefaultData },
  via: { Properties: ViaProperties, defaultData: viaDefaultData },
  mountinghole: { Properties: MountingHoleProperties, defaultData: mountingHoleDefaultData },
  jumper: { Properties: JumperProperties, defaultData: jumperDefaultData },
  cutout: { Properties: CutoutProperties, defaultData: cutoutDefaultData },
  // Named nets: connectivity by name rather than by wire.
  netlabel: { Properties: NetLabelProperties, defaultData: netLabelDefaultData },
  powerrail: { Properties: PowerRailProperties, defaultData: powerRailDefaultData },
  // RF & Radio
  rf_source: { Properties: RfSourceProperties, defaultData: rfSourceDefaultData },
  antenna_tx: { Properties: AntennaTxProperties, defaultData: antennaTxDefaultData },
  varactor: { Properties: VaractorProperties, defaultData: varactorDefaultData },
  varcap: { Properties: VarcapProperties, defaultData: varcapDefaultData },
  crystal: { Properties: CrystalProperties, defaultData: crystalDefaultData },
  tline: { Properties: TlineProperties, defaultData: tlineDefaultData },
  njf: { Properties: JfetProperties, defaultData: njfDefaultData },
  pjf: { Properties: JfetProperties, defaultData: pjfDefaultData },
  rf_mixer: { Properties: RfMixerProperties, defaultData: rfMixerDefaultData },
  // Logic gates (PCB family & power net config)
  and: { Properties: LogicGateProperties },
  or: { Properties: LogicGateProperties },
  not: { Properties: LogicGateProperties },
  nand: { Properties: LogicGateProperties },
  nor: { Properties: LogicGateProperties },
  xor: { Properties: LogicGateProperties },
  // RF, Timing & Analog/Mixed-Signal ICs
  pll: { Properties: PllProperties, defaultData: pllDefaultData },
  vco: { Properties: VcoProperties, defaultData: vcoDefaultData },
  comparator: { Properties: ComparatorProperties, defaultData: comparatorDefaultData },
  vreg: { Properties: VoltageRegulatorProperties, defaultData: vregDefaultData },
  analog_switch: { Properties: AnalogSwitchProperties, defaultData: analogSwitchDefaultData },
  // Power, Switching & Isolation
  relay: { Properties: RelayProperties, defaultData: relayDefaultData },
  optocoupler: { Properties: OptocouplerProperties, defaultData: optocouplerDefaultData },
  bridge_rect: { Properties: BridgeRectifierProperties, defaultData: bridgeRectDefaultData },
  scr: { Properties: ThyristorProperties, defaultData: scrDefaultData },
  triac: { Properties: ThyristorProperties, defaultData: triacDefaultData },
  tvs: { Properties: TvsDiodeProperties, defaultData: tvsDefaultData },
  // Digital ICs
  counter: { Properties: CounterProperties, defaultData: counterDefaultData },
  shift_reg: { Properties: ShiftRegisterProperties, defaultData: shiftRegDefaultData },
  bcd_decoder: { Properties: BcdDecoderProperties, defaultData: bcdDecoderDefaultData },
  schmitt_inv: { Properties: SchmittProperties, defaultData: schmittInvDefaultData },
  jk_ff: { Properties: JkFlipFlopProperties, defaultData: jkFfDefaultData },
  clock: { Properties: ClockSourceProperties, defaultData: clockDefaultData },
  // Transducers & Sensors
  piezo: { Properties: PiezoProperties, defaultData: piezoDefaultData },
  servo: { Properties: ServoProperties, defaultData: servoDefaultData },
  thermistor: { Properties: ThermistorProperties, defaultData: thermistorDefaultData },
  photodiode: { Properties: PhotodiodeProperties, defaultData: photodiodeDefaultData },
  rgb_led: { Properties: RgbLedProperties, defaultData: rgbLedDefaultData },
};
