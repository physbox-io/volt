# Volt RF & Radio Simulation Plan (Receivers, Transmitters & Programmable RF Channel)

> **Purpose**: Blueprint for a dedicated followup session adding first-class RF receiver/transmitter simulation to Volt, including a programmable RF signal + noise-floor environment (e.g., 200 kHz AM, 108.00 MHz FM, 1 GHz QAM) so users can test whether their receivers actually work under realistic SNR conditions.

---

## 1. Physics & Solver Reality Check

Volt runs **ngspice** compiled to WebAssembly (`ngspice-wasm`). That gives us real nonlinear SPICE device physics (diodes, BJTs, JFETs, MOSFETs, tanks, mixers) and native RF primitives (`AM`, `SFFM`, `TRNOISE`, `B`-sources, `T` transmission lines, `.ac`, `.noise`), subject to one fundamental transient-time-scale constraint:

| Use Case | Carrier $f_c$ | Window Needed | Timesteps ($\sim 20/f_c$) | Strategy in Volt |
| --- | --- | --- | --- | --- |
| **LW/MW AM Receiver** (e.g. 200 kHz AM, 1 kHz audio + noise) | 200 kHz | 3–5 ms (3–5 audio cycles) | 12k–20k | **Native `.tran` end-to-end** (~0.5–1.5 s in WASM). Real envelope demodulation + optional audio playback + live SNR vs. noise floor. |
| **VHF FM Front-End / IF** (e.g. 108.00 MHz FM + noise) | 108 MHz | 5–20 µs (RF burst) | 10k–40k | **Native `.tran` + FFT Spectrum** for LNA/tank/mixer/PLL verification, **`.ac` sweep** for selectivity, **IF injection / fast-mod tone** (e.g. 500 kHz mod) for discriminator testing. |
| **VHF FM Audio Playback** (108 MHz carrier, 1 kHz audio) | 108 MHz | 10 ms | ~20M (infeasible in `.tran`) | **Optional "Scaled-Carrier / IF Test Mode"** on the RF source (downshifts $f_c$ to e.g. 455 kHz while keeping modulation index & SNR identical) for audio-length runs. |
| **GHz QAM Front-End / Burst** (e.g. 1 GHz QAM + noise) | 1 GHz | 20–100 ns (fast symbol burst) | 4k–20k | **Native `.tran` (`B`-source IQ + `TRNOISE`) + `.ac` + FFT + IQ Constellation Probe** with high-speed symbols (e.g. 50–100 MSym/s) and RF transistor/T-line models. |
| **GHz QAM Long Packet / Real-Time Audio** | 1 GHz | > 1 ms | Infeasible in `.tran` | **Future Phase (Optional)**: Complex-baseband / envelope co-simulation layer (outside SPICE `.tran`). |

---

## 2. Architecture & Phased Implementation

### Phase 1: Programmable RF Signal & Noise-Floor Source (`rf_source` / RX Antenna)

Add a dedicated **`rf_source`** (Receive Antenna / RF Channel Generator) component that models an over-the-air signal + receiver noise floor feeding the user's circuit through a realistic source impedance (default $50\ \Omega$, configurable to $75\ \Omega$, $300\ \Omega$, or high-Z whip/loopstick).

#### Component Data Schema
- `mode`: `'cw' | 'am' | 'fm' | 'ssb' | 'ook' | 'fsk' | 'psk_qam' | 'multi'` (covering classic analog radio plus common ISM/digital schemes like OOK/ASK, 2-FSK, BPSK/QPSK, and QAM)
- `carrierFreqHz`: number (e.g. `200e3`, `108e6`, `1e9`)
- `signalLevelDbm`: number (e.g. `-40` dBm to `+10` dBm; auto-converted to open-circuit peak voltage $V_{\text{oc,pk}} = 2 \cdot \sqrt{2 \cdot R_s \cdot 10^{(P_{\text{dBm}}-30)/10}}$ so a matched $R_s$ load receives exact `signalLevelDbm`)
- `noiseFloorDbmHz`: number (or `noiseVrms`: number, e.g. `-174` dBm/Hz thermal floor up to `-80` dBm/Hz noisy urban band; converted to band-limited `TRNOISE` RMS voltage over the simulation Nyquist bandwidth $B = 1 / (2 \cdot \Delta t_{\text{noise}})$)
- `sourceImpedanceOhm`: number (default `50`)
- **Modulation parameters** (mode-dependent):
  - `am`: `modFreqHz` (e.g. `1000`), `modDepth` (`0..1`, default `0.7`), or external `mod_in` pin
  - `fm`: `modFreqHz`, `freqDevHz` (e.g. `75e3` for broadcast FM, or `5e6` for short-window testing)
  - `ook` / `fsk` / `psk_qam`: `symbolRateHz`, `freqShiftHz` (for FSK), `constellation` (`OOK | 2FSK | BPSK | QPSK | 16QAM`), `bitPattern` / `prbsSeed` (deterministic bit/symbol stream)
  - `multi`: array of `{ freqHz, levelDbm, mode, ... }` interferer/adjacent-channel stations (lets users test selectivity & adjacent-channel rejection!)
- `noiseSeed`: number (deterministic default for reproducible tests, optional randomize)

#### ngspice Netlist Emission (`src/utils/netlist/parts/rfSource.ts`)
- **CW**: `V_rf_<id> <n_sig> <gnd> SINE(0 <Voc> <fc>) AC <Voc>`
- **AM**: `V_rf_<id> <n_sig> <gnd> AM(<Va> <oc> <fm> <fc> 0) AC <Voc>` (or `B_rf_<id>` when driven by external `mod_in` pin: `V = <Voc> * (1 + <m> * V(<mod_in>)) * sin(2*pi*<fc>*time)`)
- **FM**: `V_rf_<id> <n_sig> <gnd> SFFM(0 <Voc> <fc> <mdi> <fm>) AC <Voc>` where $\text{mdi} = \Delta f / f_m$
- **QAM**: `B_rf_<id> <n_sig> <gnd> V = <Voc> * (V(<n_I>)*cos(2*pi*<fc>*time) - V(<n_Q>)*sin(2*pi*<fc>*time))` driven by piecewise-linear (`PWL`) baseband $I(t), Q(t)$ symbol trains generated deterministically from `prbsSeed` and `qamOrder`
- **Noise Floor**: Series `V_noise_<id> <n_noise> <n_sig> TRNOISE(<na> <nt> 0 0)` where `nt` is the noise sample interval ($\le \frac{1}{4 f_c}$ or bandwidth-matched) and `na` is the RMS noise voltage computed from `noiseFloorDbmHz` + bandwidth.
- **Source Impedance**: `R_src_<id> <n_noise> <out> <sourceImpedanceOhm>`

---

### Phase 2: Core RF Components & Realistic Device Models

1. **RF Device Models (`src/utils/deviceModels.ts`)**:
   - **Detector diodes**: `1N34A` (Germanium, $V_f \approx 0.25\text{ V}$, low `CJO`), `1N5711` / `BAT54` (RF Schottky, low capacitance).
   - **RF BJTs & JFETs**: `2N3904`, `2N2222A`, `MPSH10` ($f_T \approx 650\text{ MHz}$), `BF199`, `BFR92A` ($f_T \approx 5\text{ GHz}$), `J310` / `2N3819` (N-channel RF JFET for oscillators/LNAs/mixers).
2. **Varactor Diode (`varactor`)**:
   - Reverse-biased tuning diode (`BB105`, `MV2109`, `SMV1231`) with realistic `CJO`, `VJ`, `M` so users can build VCOs, FM modulators, and electronically tuned receivers.
3. **Variable / Trimmer Capacitor (`varcap`)**:
   - Interactive capacitance knob/slider (`minCapacitance`, `maxCapacitance`, `position: 0..1`) controllable in UI and via `circuit_update_component` for live receiver tuning.
4. **Quartz Crystal (`crystal`)**:
   - Butterworth–Van Dyke equivalent circuit (`Lm`, `Cm`, `Rm`, `C0`) with preset frequencies (`455 kHz`, `3.579 MHz`, `10.7 MHz`, `16 MHz`, `27 MHz`, `100 MHz`) and configurable `Q`.
5. **RF Transformer / Tapped Inductor / Balun (extend `src/utils/netlist/parts/transformer.ts`)**:
   - Support arbitrary coupling factor `k` (`0.01..0.999`), explicit `Lp`/`Ls` (not just turns ratio), center-tapped secondary (for Foster-Seeley / ratio detectors & double-balanced mixers), and IF transformer presets (`455 kHz`, `10.7 MHz`).
6. **Transmission Line (`tline`)**:
   - ngspice lossless `T` element (`Z0`, `TD` / electrical length at $f_0$) for VHF/UHF impedance matching, quarter-wave stubs, and coax feeds.
7. **TX Antenna / RF Load (`antenna_tx`) & On-PCB Antennas**:
   - Configurable radiation resistance (default $50\ \Omega$, optional reactive mismatch $R + jX$) with real-time readout of **RF power (mW / dBm)**, **peak voltage**, and **VSWR**.
   - **On-PCB Antenna Modes & Footprints** (`pcb_ifa_2g4`, `pcb_meander_915`, `pcb_meander_433`, `pcb_loop_nfc`, `pcb_patch_2g4`): selectable on both `rf_source` (RX) and `antenna_tx` (TX), with resonant RLC feedpoint impedance modeling in SPICE (realistic bandwidth / off-resonance VSWR) and real copper trace geometry + ground-pour keepout zones on the PCB layout and Gerber/milling export.

---

### Phase 3: Frequency-Aware Simulation, Oscillator Startup & Spectrum Analysis

1. **Auto-Scaled Transient Timestep & Window (`src/utils/spice.ts`)**:
   - Currently `.tran` defaults to `1m` / `0.05m` max step, which completely aliases any RF signal above ~10 kHz.
   - Inspect all active RF sources, `signalgen` frequencies, and LC tank resonant frequencies $f_0 = \frac{1}{2\pi\sqrt{LC}}$ to compute `fMax`:
     - Set `tmax <= 1 / (20 * fMax)` (capped by a configurable safety budget, e.g. `maxPoints = 50_000` by default, overrideable via MCP/UI).
     - Auto-recommend `simLength` so the user gets a useful window (e.g. 50–200 carrier cycles for CW/VHF/UHF, or 2–5 modulation cycles for AM) instead of an aliased 50 ms run that hangs WASM.
     - Return a clear, structured diagnostic if `simLength * fMax` exceeds the step budget, suggesting either a shorter window or IF/scaled-carrier mode.
2. **Reliable Oscillator Self-Start**:
   - Symmetric LC oscillators (Colpitts, Hartley, Pierce) often sit at an unstable DC equilibrium in noiseless SPICE.
   - Add an automatic (or opt-in, default-on for LC/crystal oscillators) tiny startup impulse / initial inductor current (`IC=...` with `UIC`) or minimal thermal `TRNOISE` floor so transmitters oscillate reliably out of the box.
3. **Uniform-Resampled Spectrum Analyzer & RF Metrics (`src/utils/fft.ts` + MCP)**:
   - **Critical fix**: ngspice `.tran` outputs **non-uniform timesteps**; feeding raw SPICE samples directly into `computeFFT` distorts frequencies and noise floors. Add linear/cubic uniform resampling to `fs = 1 / dt_uniform` before windowing + FFT.
   - Compute and expose in UI (Spectrum tab on Scope/Waveform viewer) and MCP (`circuit_get_waveforms` / `circuit_get_spectrum` / `circuit_get_summary`):
     - Magnitude in **dBV** and **dBm (50 Ω)**
     - **Carrier frequency & power (dBm)**
     - **Estimated noise floor (dBm / dBm/Hz)**
     - **SNR (dB)**, **SFDR (dB)**, **THD (%)**, and **occupied bandwidth**
     - For QAM/IQ probes: **constellation points** & **EVM (%)**
4. **First-Class AC Sweep (`.ac`) & Noise Analysis (`.noise`)**:
   - Volt already has `.ac dec` plumbing in `src/utils/spice.ts`! Expose it cleanly in `circuit_run_sim` (`analysis: { type: 'ac', fStart, fStop, pointsPerDecade }` and `analysis: { type: 'noise', outputNode, inputSource, fStart, fStop }`) and in the UI Bode/Frequency-Response viewer so users can immediately measure filter bandwidth, tank $Q$, LNA gain, and receiver noise figure at 200 kHz, 108 MHz, or 1 GHz.

---

### Phase 4: Receiver-Sensitivity & "Does My Receiver Work?" Workflow

Give users a one-click (and MCP-accessible) **Receiver Testbench** experience:
1. **Live Sliders / `circuit_update_component`**: Drag `signalLevelDbm` down or `noiseFloorDbmHz` up and watch the demodulated waveform & FFT SNR drop in real time.
2. **Sensitivity Sweep** (extending `src/utils/parameterSweep.ts`): Sweep `signalLevelDbm` (e.g., `-90 dBm` to `-20 dBm`) at a fixed noise floor and plot **Output SNR vs. Input RF Level** to find the receiver's minimum discernible signal (MDS) / 10 dB SINAD threshold.
3. **Audio Demodulation Playback**: For AM receivers (e.g. 200 kHz AM modulated with 1 kHz tone or uploaded audio clip), connect the receiver's audio output to Volt's existing `speaker` + `circuit_download_audio` so the user can literally *hear* the station emerge from static as they tune the variable capacitor or lower the noise floor.

---

### Phase 5: RF PCB Footprints, Presets & Verification

1. **PCB Footprints & On-PCB Antennas (`src/utils/pcbFootprints.ts`)**:
   - Add footprints for `crystal` (HC-49/S), `varcap` (trimmer cap), `varactor` (SOD-323 / TO-92), `rf_source` / `antenna_tx` (SMA edge-launch / 2-pin coax header), toroidal RF inductors (`TOROID-RF`), and shielded IF transformers (`IF-CAN-5P`).
   - Add **on-PCB copper trace antennas** with copper geometry and ground-pour keepout zones: `PCB-IFA-2G4` (2.4 GHz Inverted-F), `PCB-MEANDER-915` (868/915 MHz ISM/LoRa), `PCB-MEANDER-433` (433 MHz ISM), `PCB-LOOP-NFC` (13.56 MHz planar loop), and `PCB-PATCH-2G4` (2.4 GHz microstrip patch).
2. **Shipped RF Presets (`src/utils/presets.ts`)**:
   - `amEnvelopeReceiver`: 200 kHz AM `rf_source` (with noise floor) → LC tank (`varcap` + `L`) → `1N34A` envelope detector → RC filter → BJT audio amp → `speaker`.
   - `colpittsAmTransmitter`: Self-starting 500 kHz Colpitts BJT oscillator + audio modulator + buffer → 50 Ω `antenna_tx`.
   - `fm108FrontEnd`: 108.00 MHz FM `rf_source` + noise floor → tuned RF LNA + LC filter (verified via `.ac` sweep + 10 µs `.tran` FFT).
   - `qam1GhzMixer`: 1 GHz 16-QAM `rf_source` + LO + mixer + IQ baseband low-pass filter (verified via 50 ns `.tran` + FFT + constellation readout).
3. **Automated Tests (`tests/rfSimulation.test.ts`)**:
   - Netlist unit tests for `AM`, `SFFM`, `TRNOISE`, QAM `B`-source, `crystal`, `varactor`, `tline`.
   - Uniform-resampling FFT accuracy test (carrier peak frequency within 1 bin, noise floor level within ±2 dB of analytical $P_{\text{noise}}$).
   - End-to-end ngspice WASM test: 200 kHz AM receiver demodulates 1 kHz tone with > 20 dB SNR at high signal level, and SNR degrades monotonically as `noiseFloorDbmHz` increases.
   - End-to-end ngspice WASM test: Colpitts oscillator self-starts without manual kick and oscillates within 5% of $f_0 = \frac{1}{2\pi\sqrt{L C_{\text{eq}}}}$.

---

## 3. Dogfooding Session Findings (Radio Receiver & Radio Transmitter)

Two black-box dogfooding agents built and verified real RF circuits on Volt (`tab_34wwdbip`: **550 kHz MW AM Broadcast Receiver**; `tab_i950y0t8`: **193 kHz 3-Stage Colpitts AM Transmitter**, also tested at 386 kHz and 1.96 MHz). Both simulated and laid out cleanly, and surfaced the following concrete gaps to prioritize in the RF followup session:

### Missing RF Components (Observed in Practice)
- **Native AM / FM / Digital RF Signal Source & Antenna** (with configurable `sourceImpedance` e.g. 50 Ω and `TRNOISE` floor): the Receiver agent had to hand-build an NMOS triode attenuator + DC bias source just to synthesize an AM carrier.
- **Quartz Crystal / Ceramic Resonator** (BVD `Lm/Cm/Rm/C0` model with presets: 455 kHz, 1 MHz, 3.579 MHz, 10.7 MHz, 27 MHz).
- **Varactor / Varicap Diode** (`cjo`, `vj`, `m`) and **Interactive Variable / Trimmer Capacitor** (`cMin`, `cMax`, `position` slider like `potentiometer`) for VCOs, FM modulation, and live AM receiver tuning.
- **JFET (`njf`/`pjf`, e.g. J310, MPF102, 2N5457)** & **Dual-Gate MOSFET (BF998)** for RF LNAs, oscillators, mixers, and AGC.
- **RF BJT Models with Transit Time (`tf`/`tr`)** (`2N5179`, `BF199`, `BFR91`, `2N3866`) and **RF/Detector Diode Models** (`1N34A` Ge, `1N5711` Schottky with `cjo`, `tt`, `is`, `n`).
- **Tapped Inductor & Multi-Winding / Center-Tapped RF Transformer** (for Hartley oscillators, Foster-Seeley/ratio detectors, diode ring mixers, baluns) plus **non-ideal passive `ESR` / `DCR` / `Q`** on inductors and transformers.
- **Analog Multiplier / RF Mixer** (for superheterodyne RF × LO → IF conversion).
- **Transmission Line (`T` element)** and **TX Antenna Load** (complex `R + jX`, VSWR, delivered RF power in mW/dBm).

### Missing RF Simulation & Analysis Capabilities
- **FFT / Spectrum Analyzer (`analysis: "fft"` / `spectrum` instrument)** with uniform resampling, carrier/sideband/harmonic (dBc), modulation index, noise floor, SNR, and THD readouts.
- **Bandpass / Resonant Metrics in `.ac` Analysis**: currently `.ac` only reports `-3 dB` upper `cornerHz`; add `peakFreqHz`, `peakMagDb`, `-3 dB` `bandwidthHz`, and loaded `Q` for LC tanks and IF filters.
- **Explicit Transient Solver Controls**: `maxTimestep` (`tMax`), `uic`, and optional `ic` on capacitors/inductors so LC oscillators self-start cleanly without an artificial `vkick` pulse source.
- **Impedance / S-Parameter / Smith Chart Analysis**: $Z_{\text{in}}(f)$, $Z_{\text{out}}(f)$, $S_{11}/S_{21}$, return loss, and VSWR for RF matching networks.
- **Sweepable `transformer` parameters** (`l_pri`, `l_sec`, `k`) in `analysis: "step"`.
- **Arbitrary Net Voltage Query & Zoom Window on `circuit_get_waveforms`**: optional `nets?: string[]`, `tStart`/`tEnd`, and min/max envelope-preserving decimation so RF envelopes aren't aliased into bogus low-frequency beats.

### Missing RF PCB Layout Features
- **Ground Plane / Copper Pour** (currently GND is routed as thin daisy-chained traces with high RF loop inductance) and **2-layer 50 Ω controlled-impedance routing + via stitching**.
- **RF Footprints**: SMA/BNC/u.FL coax connectors, toroidal/radial RF inductors (currently forced to `AXIAL-0.3`), trimmer capacitors, HC-49 crystals, and RF shield cans / keepout zones.
