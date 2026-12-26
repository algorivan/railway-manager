import { sfx, type AudioAssetKey } from './sfx';

export interface SpatialAudioFrame {
  runningProximity: number;
  speedNorm: number;
  brakingIntensity: number;
  idleProximity: number;
  stationProximity: number;
}

interface LoopingLayer {
  key: AudioAssetKey;
  source: AudioBufferSourceNode | null;
  gain: GainNode | null;
  started: boolean;
}

/**
 * Continuous Spatial Audio Engine:
 * - Running & idle train loops
 * - Pure Station Crowd Ambience (gentle lively hall murmur + footsteps, NO PA voice announcer!)
 */
class SpatialAmbientEngine {
  private runningLayer: LoopingLayer = { key: 'train_running', source: null, gain: null, started: false };
  private idleLayer: LoopingLayer = { key: 'train_idle', source: null, gain: null, started: false };
  private stationLayer: LoopingLayer = { key: 'station_ambience', source: null, gain: null, started: false };
  private synthCrowdGain: GainNode | null = null;
  private synthCrowdStarted = false;

  private wasBraking = false;
  private prevSpeedNorm = 0;

  private ensureLoopRunning(layer: LoopingLayer): boolean {
    if (layer.started) return true;
    const ctx = sfx.getContext();
    const buf = sfx.getBuffer(layer.key);
    if (!ctx || ctx.state !== 'running' || !buf) return false;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    // station_ambience & train_idle are mastered as exact seamless equal-power loops (0..duration)
    const isSeamlessMaster = layer.key === 'station_ambience' || layer.key === 'train_idle';
    src.loopStart = isSeamlessMaster ? 0 : 0.08;
    src.loopEnd = isSeamlessMaster ? buf.duration : Math.max(0.5, buf.duration - 0.12);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0, ctx.currentTime);

    src.connect(gain).connect(ctx.destination);
    src.start();

    layer.source = src;
    layer.gain = gain;
    layer.started = true;
    return true;
  }

  /** Warm procedural crowd station ambience (gentle murmuring passenger hall — zero announcer) */
  private ensureCrowdSynth(): boolean {
    if (this.synthCrowdStarted) return true;
    const ctx = sfx.getContext();
    if (!ctx || ctx.state !== 'running') return false;

    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    // Pink-ish noise for warm crowd murmur
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      // Gentle crowd chatter amplitude modulation
      const mod = 0.78 + 0.22 * Math.sin((i / sampleRate) * 2.4) * Math.cos((i / sampleRate) * 0.9);
      data[i] = (b0 + b1 + b2) * 0.45 * mod;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(620, ctx.currentTime);
    bandpass.Q.setValueAtTime(0.75, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);

    src.connect(bandpass).connect(gain).connect(ctx.destination);
    src.start();

    this.synthCrowdGain = gain;
    this.synthCrowdStarted = true;
    return true;
  }

  public update(frame: SpatialAudioFrame): void {
    const ctx = sfx.getContext();
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    if (sfx.muted) {
      this.runningLayer.gain?.gain.setTargetAtTime(0, now, 0.08);
      this.idleLayer.gain?.gain.setTargetAtTime(0, now, 0.08);
      this.stationLayer.gain?.gain.setTargetAtTime(0, now, 0.08);
      this.synthCrowdGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    // Duck background train/crowd ambience smoothly while ElevenLabs PA Announcer is speaking
    const paDuck = sfx.isPaAnnouncementPlaying() ? 0.35 : 1.0;
    // Attenuate generic running loop while long-distance/freight pass-through or departure master plays
    const passThroughDuck = sfx.isSamplePlaying('train_passthrough')
      ? 0.22
      : sfx.isSamplePlaying('train_departure') || sfx.isSamplePlaying('train_arrival')
        ? 0.45
        : 1.0;

    // 1. Running Train Loop
    if (this.ensureLoopRunning(this.runningLayer) && this.runningLayer.gain && this.runningLayer.source) {
      const speedBoost = 0.55 + frame.speedNorm * 0.65;
      const targetGain = frame.runningProximity * 0.40 * speedBoost * paDuck * passThroughDuck;
      const targetRate = 0.84 + frame.speedNorm * 0.34 - frame.brakingIntensity * 0.18;

      this.runningLayer.gain.gain.setTargetAtTime(targetGain, now, 0.18);
      this.runningLayer.source.playbackRate.setTargetAtTime(
        Math.max(0.68, Math.min(1.28, targetRate)),
        now,
        0.22
      );
    }

    // 2. Stationary Diesel Locomotive Engine Idle Loop
    if (this.ensureLoopRunning(this.idleLayer) && this.idleLayer.gain) {
      const idleDuck = sfx.isSamplePlaying('train_departure') ? 0.32 : 1.0;
      this.idleLayer.gain.gain.setTargetAtTime(frame.idleProximity * 0.38 * paDuck * idleDuck, now, 0.22);
    }

    // 3. Authentic Station Background Ambience (pure mastered recording; procedural synth only as pre-load fallback)
    const hasSample = this.ensureLoopRunning(this.stationLayer);
    if (hasSample && this.stationLayer.gain) {
      this.stationLayer.gain.gain.setTargetAtTime(frame.stationProximity * 0.42 * paDuck, now, 0.28);
    }
    if (this.ensureCrowdSynth() && this.synthCrowdGain) {
      const crowdGain = hasSample ? 0 : frame.stationProximity * 0.18 * paDuck;
      this.synthCrowdGain.gain.setTargetAtTime(crowdGain, now, 0.28);
    }

    // 4. Braking / Arrival Sound (avoid overlapping if arrival already triggered cleanly)
    const isBrakingNow = frame.runningProximity > 0.32 && frame.brakingIntensity > 0.35;
    if (isBrakingNow && !this.wasBraking && !sfx.isSamplePlaying('train_arrival')) {
      sfx.playTrainArrival(frame.runningProximity * 0.52);
    }
    this.wasBraking = isBrakingNow;

    // 5. Acceleration Surge (skip if cohesive locomotive departure master is already playing)
    if (
      frame.runningProximity > 0.38 &&
      frame.speedNorm - this.prevSpeedNorm > 0.18 &&
      !sfx.isSamplePlaying('train_departure') &&
      !sfx.isSamplePlaying('train_passthrough')
    ) {
      sfx.playTrainAccelerate(frame.runningProximity * 0.42);
    }
    this.prevSpeedNorm = frame.speedNorm;
  }

  public silence(): void {
    const ctx = sfx.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.runningLayer.gain?.gain.setTargetAtTime(0, now, 0.1);
    this.idleLayer.gain?.gain.setTargetAtTime(0, now, 0.1);
    this.stationLayer.gain?.gain.setTargetAtTime(0, now, 0.1);
    this.synthCrowdGain?.gain.setTargetAtTime(0, now, 0.1);
  }
}

export const spatialAudio = new SpatialAmbientEngine();
