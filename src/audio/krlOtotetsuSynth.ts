// ============================================================================
// SEPUR SIMULATOR — OTOTETSU (音鉄) KRL ELECTRIC EMU FREQUENCY GENERATOR
// Authentic Web Audio VVVF Inverter & Field-Chopper Departure Synthesizer
// Models real Japanese/Indonesian commuter traction inverter acoustics:
//  - Chopper / DC motor whine (Tokyu 8500, JR 203, JR 205)
//  - GTO / 3-Level VVVF stepping carrier (Tokyo Metro 6000, TM 7000)
//  - 2-Level IGBT Musical Singing Inverter (KfW i9000, INKA EA203)
//  - Modern SiC-MOSFET / PMSM VVVF Sweep (CRRC/INKA CLI-125, CLI-225)
// ============================================================================

export type KrlOtotetsuProfile = 'chopper' | 'vvvf_gto' | 'vvvf_igbt' | 'vvvf_sic_pmsm';

export interface KrlOtotetsuOptions {
  locoSpecId?: string | null;
  volume?: number;
  delaySec?: number;
  durationSec?: number;
  /** Optional callback to register the master GainNode for mute/PA ducking tracking */
  onTrackGain?: (gain: GainNode, baseVol: number) => () => void;
}

/**
 * Resolves the authentic traction inverter acoustic profile for any KRL EMU spec ID.
 */
export function resolveKrlOtotetsuProfile(locoSpecId?: string | null): KrlOtotetsuProfile {
  const id = (locoSpecId ?? '').toUpperCase();
  if (id.includes('T8500') || id.includes('KRL_203') || id.includes('KRL_205')) {
    return 'chopper';
  }
  if (id.includes('TM6000') || id.includes('TM7000')) {
    return 'vvvf_gto';
  }
  if (id.includes('CLI225') || id.includes('CLI')) {
    return 'vvvf_sic_pmsm';
  }
  if (id.includes('I9000') || id.includes('EA203')) {
    return 'vvvf_igbt';
  }
  return 'vvvf_igbt';
}

interface InverterKeyframe {
  tFrac: number;
  carrierHz: number;
  motorHz: number;
  sidebandGain: number;
}

const PROFILE_KEYFRAMES: Record<
  KrlOtotetsuProfile,
  {
    carrierWave: OscillatorType;
    motorWave: OscillatorType;
    filterQ: number;
    filterStartHz: number;
    filterEndHz: number;
    keyframes: InverterKeyframe[];
  }
> = {
  // Tokyu 8500 / JR 203 / JR 205: warm field-chopper hum + bold rising DC gear whine
  chopper: {
    carrierWave: 'triangle',
    motorWave: 'sawtooth',
    filterQ: 2.6,
    filterStartHz: 420,
    filterEndHz: 1550,
    keyframes: [
      { tFrac: 0.0, carrierHz: 245, motorHz: 75, sidebandGain: 0.34 },
      { tFrac: 0.16, carrierHz: 268, motorHz: 125, sidebandGain: 0.42 },
      { tFrac: 0.36, carrierHz: 295, motorHz: 215, sidebandGain: 0.45 },
      { tFrac: 0.62, carrierHz: 325, motorHz: 350, sidebandGain: 0.35 },
      { tFrac: 0.85, carrierHz: 340, motorHz: 490, sidebandGain: 0.22 },
      { tFrac: 1.0, carrierHz: 350, motorHz: 560, sidebandGain: 0.14 },
    ],
  },
  // Tokyo Metro 6000 / 7000: iconic asynchronous-to-synchronous GTO-VVVF stepping scale
  vvvf_gto: {
    carrierWave: 'sawtooth',
    motorWave: 'triangle',
    filterQ: 3.1,
    filterStartHz: 580,
    filterEndHz: 1850,
    keyframes: [
      { tFrac: 0.0, carrierHz: 310, motorHz: 48, sidebandGain: 0.48 },
      { tFrac: 0.18, carrierHz: 310, motorHz: 86, sidebandGain: 0.52 },
      // Async -> 9-pulse -> 5-pulse -> 3-pulse stepping harmonics!
      { tFrac: 0.24, carrierHz: 440, motorHz: 108, sidebandGain: 0.55 },
      { tFrac: 0.42, carrierHz: 560, motorHz: 165, sidebandGain: 0.52 },
      { tFrac: 0.50, carrierHz: 495, motorHz: 195, sidebandGain: 0.46 },
      { tFrac: 0.68, carrierHz: 680, motorHz: 270, sidebandGain: 0.42 },
      { tFrac: 0.76, carrierHz: 580, motorHz: 310, sidebandGain: 0.32 },
      { tFrac: 1.0, carrierHz: 790, motorHz: 430, sidebandGain: 0.2 },
    ],
  },
  // KfW i9000 / INKA EA203: crisp 2-level IGBT singing inverter with bright harmonic shimmer
  vvvf_igbt: {
    carrierWave: 'sine',
    motorWave: 'triangle',
    filterQ: 2.2,
    filterStartHz: 820,
    filterEndHz: 2400,
    keyframes: [
      { tFrac: 0.0, carrierHz: 880, motorHz: 58, sidebandGain: 0.44 },
      { tFrac: 0.22, carrierHz: 940, motorHz: 120, sidebandGain: 0.50 },
      { tFrac: 0.44, carrierHz: 1080, motorHz: 220, sidebandGain: 0.48 },
      { tFrac: 0.58, carrierHz: 980, motorHz: 295, sidebandGain: 0.38 },
      { tFrac: 0.80, carrierHz: 1180, motorHz: 420, sidebandGain: 0.28 },
      { tFrac: 1.0, carrierHz: 1280, motorHz: 540, sidebandGain: 0.16 },
    ],
  },
  // CLI-125 / CLI-225: silky high-frequency SiC-MOSFET / PMSM modern commuter inverter
  vvvf_sic_pmsm: {
    carrierWave: 'sine',
    motorWave: 'sine',
    filterQ: 1.8,
    filterStartHz: 1150,
    filterEndHz: 3200,
    keyframes: [
      { tFrac: 0.0, carrierHz: 1380, motorHz: 72, sidebandGain: 0.36 },
      { tFrac: 0.25, carrierHz: 1460, motorHz: 175, sidebandGain: 0.44 },
      { tFrac: 0.52, carrierHz: 1580, motorHz: 340, sidebandGain: 0.42 },
      { tFrac: 0.78, carrierHz: 1690, motorHz: 510, sidebandGain: 0.30 },
      { tFrac: 1.0, carrierHz: 1760, motorHz: 660, sidebandGain: 0.18 },
    ],
  },
};

/**
 * Synthesizes an authentic OTOTETSU-style KRL electric commuter train departure:
 *  1. Pneumatic parking-brake release hiss + high-voltage contactor clunk
 *  2. Multi-voice VVVF carrier + upper/lower PWM sidebands + rising traction gear whine
 *  3. Gentle rolling wheel-rail air shimmer as the EMU pulls smoothly out of the platform
 *
 * Returns total playback duration in seconds.
 */
export function playKrlOtotetsuDeparture(
  ctx: AudioContext,
  destination: AudioNode,
  opts: KrlOtotetsuOptions = {}
): number {
  const profile = resolveKrlOtotetsuProfile(opts.locoSpecId);
  const cfg = PROFILE_KEYFRAMES[profile];
  const dur = Math.max(4.5, Math.min(12.0, opts.durationSec ?? 7.4));
  const startAt = ctx.currentTime + Math.max(0, opts.delaySec ?? 0);
  const endAt = startAt + dur;
  const baseVol = Math.min(0.85, Math.max(0.08, opts.volume ?? 0.46));

  // Master bus for this departure event (wired to caller's mute/ducking tracker)
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(baseVol, startAt);
  masterGain.connect(destination);
  const untrack = opts.onTrackGain?.(masterGain, baseVol);

  // Subtle warm low-pass cabinet/underframe shaper so raw oscillators never sound harsh
  const cabinetFilter = ctx.createBiquadFilter();
  cabinetFilter.type = 'lowpass';
  cabinetFilter.frequency.setValueAtTime(cfg.filterStartHz * 2.4, startAt);
  cabinetFilter.frequency.exponentialRampToValueAtTime(cfg.filterEndHz * 1.9, endAt - 0.8);
  cabinetFilter.Q.setValueAtTime(0.85, startAt);
  cabinetFilter.connect(masterGain);

  // --------------------------------------------------------------------------
  // STAGE 1: Pneumatic brake release hiss & line-breaker contactor clunk (0..0.42s)
  // --------------------------------------------------------------------------
  const hissDur = 0.42;
  const noiseLen = Math.max(1, Math.floor(ctx.sampleRate * hissDur));
  const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
  const noiseData = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseLen; i++) {
    noiseData[i] = Math.random() * 2 - 1;
  }
  const hissSrc = ctx.createBufferSource();
  hissSrc.buffer = noiseBuf;
  const hissBp = ctx.createBiquadFilter();
  hissBp.type = 'bandpass';
  hissBp.frequency.setValueAtTime(2800, startAt);
  hissBp.Q.setValueAtTime(1.4, startAt);
  const hissGain = ctx.createGain();
  hissGain.gain.setValueAtTime(0.0005, startAt);
  hissGain.gain.linearRampToValueAtTime(0.16, startAt + 0.045);
  hissGain.gain.exponentialRampToValueAtTime(0.0005, startAt + hissDur);
  hissSrc.connect(hissBp).connect(hissGain).connect(masterGain);
  hissSrc.start(startAt);
  hissSrc.stop(startAt + hissDur + 0.02);

  // Contactor clunk (115 Hz damped transient)
  const clunkOsc = ctx.createOscillator();
  const clunkGain = ctx.createGain();
  clunkOsc.type = 'triangle';
  clunkOsc.frequency.setValueAtTime(135, startAt + 0.14);
  clunkOsc.frequency.exponentialRampToValueAtTime(52, startAt + 0.28);
  clunkGain.gain.setValueAtTime(0.0005, startAt + 0.14);
  clunkGain.gain.linearRampToValueAtTime(0.24, startAt + 0.155);
  clunkGain.gain.exponentialRampToValueAtTime(0.0005, startAt + 0.30);
  clunkOsc.connect(clunkGain).connect(masterGain);
  clunkOsc.start(startAt + 0.14);
  clunkOsc.stop(startAt + 0.32);

  // --------------------------------------------------------------------------
  // STAGE 2: VVVF Inverter Carrier + PWM Sidebands + Traction Motor Gear Whine
  // --------------------------------------------------------------------------
  const invStart = startAt + 0.24;
  const invDur = dur - 0.24;

  // Resonant underframe bandpass gives the unmistakable metallic inverter timbre
  const invBand = ctx.createBiquadFilter();
  invBand.type = 'bandpass';
  invBand.Q.setValueAtTime(cfg.filterQ, invStart);
  invBand.frequency.setValueAtTime(cfg.filterStartHz, invStart);
  invBand.frequency.exponentialRampToValueAtTime(cfg.filterEndHz, endAt - 0.4);
  invBand.connect(cabinetFilter);

  const carrierOsc = ctx.createOscillator();
  const upperSbOsc = ctx.createOscillator();
  const lowerSbOsc = ctx.createOscillator();
  const motorOsc = ctx.createOscillator();
  const motorHarmOsc = ctx.createOscillator();

  carrierOsc.type = cfg.carrierWave;
  upperSbOsc.type = 'sine';
  lowerSbOsc.type = 'sine';
  motorOsc.type = cfg.motorWave;
  motorHarmOsc.type = 'sine';

  const carrierGain = ctx.createGain();
  const sbGain = ctx.createGain();
  const motorGain = ctx.createGain();

  // Overall smooth OTOTETSU envelope: swell as traction current ramps, glide away at tail
  const invEnv = ctx.createGain();
  invEnv.gain.setValueAtTime(0.0005, invStart);
  invEnv.gain.linearRampToValueAtTime(0.32, invStart + 0.48);
  invEnv.gain.linearRampToValueAtTime(0.42, invStart + invDur * 0.56);
  invEnv.gain.linearRampToValueAtTime(0.26, invStart + invDur * 0.80);
  invEnv.gain.exponentialRampToValueAtTime(0.0005, endAt);
  invEnv.connect(invBand);

  // Direct warm motor path (bypasses narrow bandpass so lower traction whine stays rich)
  const motorEnv = ctx.createGain();
  motorEnv.gain.setValueAtTime(0.0005, invStart);
  motorEnv.gain.linearRampToValueAtTime(0.18, invStart + 0.75);
  motorEnv.gain.linearRampToValueAtTime(0.26, invStart + invDur * 0.65);
  motorEnv.gain.exponentialRampToValueAtTime(0.0005, endAt);
  motorEnv.connect(cabinetFilter);

  carrierGain.gain.setValueAtTime(0.45, invStart);
  sbGain.gain.setValueAtTime(cfg.keyframes[0].sidebandGain, invStart);
  motorGain.gain.setValueAtTime(0.42, invStart);

  // Schedule frequency keyframes (GTO steps sharply at pulse-mode transitions; IGBT/Chopper glide smoothly)
  const isStepped = profile === 'vvvf_gto';
  cfg.keyframes.forEach((kf, idx) => {
    const t = invStart + kf.tFrac * invDur;
    const upperHz = Math.min(4800, kf.carrierHz + 2 * kf.motorHz);
    const lowerHz = Math.max(85, Math.abs(kf.carrierHz - 2 * kf.motorHz));
    const motor2Hz = Math.min(3600, kf.motorHz * 2.01);

    if (idx === 0) {
      carrierOsc.frequency.setValueAtTime(kf.carrierHz, t);
      upperSbOsc.frequency.setValueAtTime(upperHz, t);
      lowerSbOsc.frequency.setValueAtTime(lowerHz, t);
      motorOsc.frequency.setValueAtTime(kf.motorHz, t);
      motorHarmOsc.frequency.setValueAtTime(motor2Hz, t);
      sbGain.gain.setValueAtTime(kf.sidebandGain, t);
    } else if (isStepped && Math.abs(kf.carrierHz - cfg.keyframes[idx - 1].carrierHz) > 80) {
      // Crisp GTO pulse-mode gear step (quick 35ms transition!)
      const preT = Math.max(invStart + 0.02, t - 0.035);
      carrierOsc.frequency.linearRampToValueAtTime(cfg.keyframes[idx - 1].carrierHz, preT);
      carrierOsc.frequency.linearRampToValueAtTime(kf.carrierHz, t);
      upperSbOsc.frequency.linearRampToValueAtTime(upperHz, t);
      lowerSbOsc.frequency.linearRampToValueAtTime(lowerHz, t);
      motorOsc.frequency.exponentialRampToValueAtTime(Math.max(30, kf.motorHz), t);
      motorHarmOsc.frequency.exponentialRampToValueAtTime(Math.max(60, motor2Hz), t);
      sbGain.gain.linearRampToValueAtTime(kf.sidebandGain, t);
    } else {
      carrierOsc.frequency.exponentialRampToValueAtTime(Math.max(60, kf.carrierHz), t);
      upperSbOsc.frequency.exponentialRampToValueAtTime(Math.max(80, upperHz), t);
      lowerSbOsc.frequency.exponentialRampToValueAtTime(Math.max(60, lowerHz), t);
      motorOsc.frequency.exponentialRampToValueAtTime(Math.max(30, kf.motorHz), t);
      motorHarmOsc.frequency.exponentialRampToValueAtTime(Math.max(60, motor2Hz), t);
      sbGain.gain.linearRampToValueAtTime(kf.sidebandGain, t);
    }
  });

  carrierOsc.connect(carrierGain).connect(invEnv);
  upperSbOsc.connect(sbGain).connect(invEnv);
  lowerSbOsc.connect(sbGain).connect(invEnv);
  motorOsc.connect(motorGain).connect(motorEnv);
  motorHarmOsc.connect(motorGain).connect(invEnv);

  const oscs = [carrierOsc, upperSbOsc, lowerSbOsc, motorOsc, motorHarmOsc];
  for (const osc of oscs) {
    osc.start(invStart);
    osc.stop(endAt + 0.04);
  }

  // --------------------------------------------------------------------------
  // STAGE 3: Gentle wheel-rail rolling shimmer as KRL clears the platform
  // --------------------------------------------------------------------------
  const rollStart = startAt + 1.2;
  const rollDur = Math.max(1.5, endAt - rollStart);
  const rollLen = Math.max(1, Math.floor(ctx.sampleRate * Math.min(2.0, rollDur)));
  const rollBuf = ctx.createBuffer(1, rollLen, ctx.sampleRate);
  const rollData = rollBuf.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < rollLen; i++) {
    lp = lp * 0.88 + (Math.random() * 2 - 1) * 0.12;
    rollData[i] = lp;
  }
  const rollSrc = ctx.createBufferSource();
  rollSrc.buffer = rollBuf;
  rollSrc.loop = true;
  const rollFilter = ctx.createBiquadFilter();
  rollFilter.type = 'bandpass';
  rollFilter.frequency.setValueAtTime(220, rollStart);
  rollFilter.frequency.exponentialRampToValueAtTime(620, endAt);
  rollFilter.Q.setValueAtTime(0.9, rollStart);
  const rollGain = ctx.createGain();
  rollGain.gain.setValueAtTime(0.0005, rollStart);
  rollGain.gain.linearRampToValueAtTime(0.14, rollStart + rollDur * 0.55);
  rollGain.gain.exponentialRampToValueAtTime(0.0005, endAt);
  rollSrc.connect(rollFilter).connect(rollGain).connect(masterGain);
  rollSrc.start(rollStart);
  rollSrc.stop(endAt + 0.04);

  carrierOsc.onended = () => {
    untrack?.();
  };

  return dur;
}
