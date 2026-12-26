// ============================================================================
// SEPUR SIMULATOR — ELEVENLABS STUDIO AUDIO + WEB AUDIO HYBRID ENGINE
// Plays ElevenLabs-generated MP3 assets via Web Audio AudioBuffer with instant
// playback, dynamic pitch/gain, sequential Indonesian Semboyan 40 -> 41 -> 35,
// JPL Level Crossing, and ElevenLabs Indonesian PA Station Announcer!
// ============================================================================

import { INITIAL_STATIONS } from '../sim/javaData';
import { assetUrl } from '../utils/assetUrl';
import { playKrlOtotetsuDeparture } from './krlOtotetsuSynth';
import {
  PA_TEMPLATES,
  buildPaPlaybackSchedule,
  getStationVoiceClip,
  type PaContextId,
} from './stationVoiceManifest';

const STATION_NAME_BY_ID: Record<string, string> = Object.fromEntries(
  INITIAL_STATIONS.map((s) => [s.id, s.name.replace(/\s*\([^)]*\)/g, '').trim()])
);

export type AudioAssetKey =
  | 'ui_click'
  | 'train_running'
  | 'train_idle'
  | 'train_accel'
  | 'train_brake'
  | 'train_arrival'
  | 'train_passthrough'
  | 'train_departure'
  | 'semboyan_41_whistle'
  | 'semboyan_35_horn'
  | 'jpl_crossing'
  | 'jpl_walkie'
  | 'station_bell_id'
  | 'station_ambience'
  | 'station_announcer_id'
  | 'pa_departure'
  | 'pa_welcome'
  | 'pa_arrival'
  | 'pa_safety'
  | 'stations_batch_1'
  | 'stations_batch_2'
  | 'stations_batch_3'
  | 'stations_batch_4'
  | 'stations_batch_5'
  | 'stations_batch_6'
  | 'stations_batch_7'
  | 'stations_batch_8'
  | 'stations_batch_9'
  | 'stations_batch_10'
  | 'stations_batch_11'
  | 'stations_batch_12'
  | 'stations_batch_13';

export const ASSET_PATHS: Record<AudioAssetKey, string> = {
  ui_click: '/audio/ui_click.mp3',
  train_running: '/audio/train_running.mp3',
  train_idle: '/audio/train_idle.mp3',
  train_accel: '/audio/train_accel.mp3',
  train_brake: '/audio/train_arrival.mp3',
  train_arrival: '/audio/train_arrival.mp3',
  train_passthrough: '/audio/train_passthrough.mp3',
  train_departure: '/audio/train_departure.mp3',
  semboyan_41_whistle: '/audio/semboyan_41_whistle.mp3',
  semboyan_35_horn: '/audio/semboyan_35_horn.mp3',
  jpl_crossing: '/audio/jpl_crossing.mp3',
  jpl_walkie: '/audio/jpl_walkie.mp3',
  station_bell_id: '/audio/station_bell_id.mp3',
  station_ambience: '/audio/station_ambience.mp3',
  station_announcer_id: '/audio/station_announcer_id.mp3',
  pa_departure: '/audio/pa_departure.mp3',
  pa_welcome: '/audio/pa_welcome.mp3',
  pa_arrival: '/audio/pa_arrival.mp3',
  pa_safety: '/audio/pa_safety.mp3',
  stations_batch_1: '/audio/stations_batch_1.mp3',
  stations_batch_2: '/audio/stations_batch_2.mp3',
  stations_batch_3: '/audio/stations_batch_3.mp3',
  stations_batch_4: '/audio/stations_batch_4.mp3',
  stations_batch_5: '/audio/stations_batch_5.mp3',
  stations_batch_6: '/audio/stations_batch_6.mp3',
  stations_batch_7: '/audio/stations_batch_7.mp3',
  stations_batch_8: '/audio/stations_batch_8.mp3',
  stations_batch_9: '/audio/stations_batch_9.mp3',
  stations_batch_10: '/audio/stations_batch_10.mp3',
  stations_batch_11: '/audio/stations_batch_11.mp3',
  stations_batch_12: '/audio/stations_batch_12.mp3',
  stations_batch_13: '/audio/stations_batch_13.mp3',
};

/** Core audio preloaded on first gesture; extended PA station sprites (batches 4-13) load lazily on demand */
const EAGER_PRELOAD_KEYS: AudioAssetKey[] = [
  'ui_click',
  'train_running',
  'train_idle',
  'train_accel',
  'train_arrival',
  'train_passthrough',
  'train_departure',
  'semboyan_41_whistle',
  'semboyan_35_horn',
  'jpl_crossing',
  'jpl_walkie',
  'station_bell_id',
  'station_ambience',
  'pa_departure',
  'pa_welcome',
  'pa_arrival',
  'pa_safety',
  'stations_batch_1',
  'stations_batch_2',
  'stations_batch_3',
];

class SfxEngine {
  private ctx: AudioContext | null = null;
  private buffers = new Map<AudioAssetKey, AudioBuffer>();
  private loadingPromises = new Map<AudioAssetKey, Promise<AudioBuffer | null>>();
  private loadingStarted = false;
  public muted = false;
  private masterVolume = 0.85;
  private sfxVolume = 0.85;
  private paVolume = 0.9;
  private ambienceVolume = 0.65;
  private paAnnouncementsEnabled = true;
  private uiSoundsEnabled = true;

  private lastSliderTickMs = 0;
  private lastSemboyanSeqMs = 0;
  private lastAnnounceMs = 0;

  /** Tracks AudioContext timestamp (seconds) when each active full-duration sample finishes */
  private activeUntilSec = new Map<AudioAssetKey, number>();
  /** Tracks minimum AudioContext timestamp (seconds) before a sample may re-trigger */
  private cooldownUntilSec = new Map<AudioAssetKey, number>();
  /** Active long-running sample gains so mute toggle, mixer sliders & PA ducking work smoothly mid-playback */
  private activeNodes = new Set<{
    gain: GainNode;
    baseVol: number;
    channel: 'ui' | 'sfx' | 'pa' | 'ambience';
    isPa?: boolean;
  }>();
  /** Dedicated DynamicsCompressor bus for crisp 175% PA Announcer loudness without harsh clipping */
  private paCompressor: DynamicsCompressorNode | null = null;
  /** Active PA announcer nodes + exclusive lock window so two PAs never overlap */
  private activePaNodes = new Set<{ src: AudioBufferSourceNode; gain: GainNode; baseVol?: number }>();
  private paActiveUntilSec = 0;
  private paCooldownUntilSec = 0;
  private paSequenceToken = 0;

  private classifyChannel(key: AudioAssetKey): 'ui' | 'sfx' | 'pa' | 'ambience' {
    if (key === 'ui_click') return 'ui';
    if (key === 'station_ambience') return 'ambience';
    if (
      key === 'station_bell_id' ||
      key === 'station_announcer_id' ||
      key === 'pa_departure' ||
      key === 'pa_welcome' ||
      key === 'pa_arrival' ||
      key === 'pa_safety' ||
      key.startsWith('stations_batch_')
    ) {
      return 'pa';
    }
    return 'sfx';
  }

  private getChannelGain(channel: 'ui' | 'sfx' | 'pa' | 'ambience'): number {
    if (this.muted || this.masterVolume <= 0.001) return 0;
    if (channel === 'ui') {
      return this.uiSoundsEnabled ? this.masterVolume * Math.max(0.25, this.ambienceVolume) : 0;
    }
    if (channel === 'ambience') return this.masterVolume * this.ambienceVolume;
    if (channel === 'pa') return this.paAnnouncementsEnabled ? this.masterVolume * this.paVolume : 0;
    return this.masterVolume * this.sfxVolume;
  }

  public applyAudioSettings(cfg: {
    muted?: boolean;
    masterVolume?: number;
    sfxVolume?: number;
    paVolume?: number;
    ambienceVolume?: number;
    paAnnouncementsEnabled?: boolean;
    uiSoundsEnabled?: boolean;
  }): void {
    if (typeof cfg.masterVolume === 'number') {
      this.masterVolume = Math.max(0, Math.min(1, cfg.masterVolume / 100));
    }
    if (typeof cfg.sfxVolume === 'number') {
      this.sfxVolume = Math.max(0, Math.min(1, cfg.sfxVolume / 100));
    }
    if (typeof cfg.paVolume === 'number') {
      this.paVolume = Math.max(0, Math.min(1, cfg.paVolume / 100));
    }
    if (typeof cfg.ambienceVolume === 'number') {
      this.ambienceVolume = Math.max(0, Math.min(1, cfg.ambienceVolume / 100));
    }
    if (typeof cfg.paAnnouncementsEnabled === 'boolean') {
      this.paAnnouncementsEnabled = cfg.paAnnouncementsEnabled;
    }
    if (typeof cfg.uiSoundsEnabled === 'boolean') {
      this.uiSoundsEnabled = cfg.uiSoundsEnabled;
    }
    if (typeof cfg.muted === 'boolean') {
      this.setMuted(cfg.muted);
    }
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const item of this.activeNodes) {
      try {
        const eff = Math.max(0.0001, item.baseVol * this.getChannelGain(item.channel));
        item.gain.gain.cancelScheduledValues(now);
        item.gain.gain.setTargetAtTime(this.muted ? 0.0001 : eff, now, 0.05);
      } catch {
        // Ignore ended nodes
      }
    }
    for (const pa of this.activePaNodes) {
      try {
        const base = pa.baseVol ?? 1.4;
        const eff = Math.max(0.0001, base * this.getChannelGain('pa'));
        pa.gain.gain.cancelScheduledValues(now);
        pa.gain.gain.setTargetAtTime(this.muted ? 0.0001 : eff, now, 0.05);
      } catch {
        // Ignore ended PA nodes
      }
    }
  }

  public isSamplePlaying(key: AudioAssetKey): boolean {
    const ctx = this.ctx;
    if (!ctx) return false;
    return ctx.currentTime < (this.activeUntilSec.get(key) ?? 0);
  }

  private isSampleCoolingDown(key: AudioAssetKey): boolean {
    const ctx = this.ctx;
    if (!ctx) return false;
    const until = Math.max(
      this.activeUntilSec.get(key) ?? 0,
      this.cooldownUntilSec.get(key) ?? 0
    );
    return ctx.currentTime < until;
  }

  public getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private loadBuffer(key: AudioAssetKey): Promise<AudioBuffer | null> {
    const canonicalKey: AudioAssetKey = key === 'train_brake' ? 'train_arrival' : key;
    const existing = this.buffers.get(canonicalKey);
    if (existing) return Promise.resolve(existing);
    const inFlight = this.loadingPromises.get(canonicalKey);
    if (inFlight) return inFlight;

    const url = assetUrl(ASSET_PATHS[canonicalKey]);
    const promise = fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr && this.ctx ? this.ctx.decodeAudioData(arr) : null))
      .then((decoded) => {
        if (decoded) {
          this.buffers.set(canonicalKey, decoded);
          if (canonicalKey === 'train_arrival') {
            this.buffers.set('train_brake', decoded);
          }
        }
        return decoded;
      })
      .catch(() => null)
      .finally(() => {
        this.loadingPromises.delete(canonicalKey);
      });

    this.loadingPromises.set(canonicalKey, promise);
    return promise;
  }

  /** Must be called on first user gesture to unlock AudioContext & preload core ElevenLabs MP3s */
  public unlockAndPreload(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (this.loadingStarted) return;
    this.loadingStarted = true;

    EAGER_PRELOAD_KEYS.forEach((key) => {
      void this.loadBuffer(key);
    });
  }

  public getBuffer(key: AudioAssetKey): AudioBuffer | null {
    return this.buffers.get(key) ?? null;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (m && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.paSequenceToken += 1;
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser TTS cancel errors
      }
    }
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const item of this.activeNodes) {
      try {
        const eff = Math.max(0.0001, item.baseVol * this.getChannelGain(item.channel));
        item.gain.gain.cancelScheduledValues(now);
        item.gain.gain.setTargetAtTime(m ? 0.0001 : eff, now, 0.06);
      } catch {
        // Ignore already-ended nodes
      }
    }
  }

  /**
   * Plays a loaded AudioBuffer.
   * When `maxDurationSec` is omitted, plays the 100% FULL natural duration with ZERO cutoff!
   * When `preventOverlap` is true, skips if the same sample is still playing or cooling down.
   */
  public playSample(
    key: AudioAssetKey,
    opts?: {
      volume?: number;
      playbackRate?: number;
      delaySec?: number;
      maxDurationSec?: number;
      preventOverlap?: boolean;
      cooldownAfterEndSec?: number;
      fadeInSec?: number;
      fadeOutSec?: number;
      pan?: number;
    }
  ): number {
    const canonicalKey: AudioAssetKey = key === 'train_brake' ? 'train_arrival' : key;
    const channel = this.classifyChannel(canonicalKey);
    const channelGain = this.getChannelGain(channel);
    if (channelGain <= 0.0005) return 0;

    const ctx = this.getContext();
    const buf = this.buffers.get(canonicalKey);
    if (!ctx || !buf) return 0;

    if (opts?.preventOverlap && this.isSampleCoolingDown(canonicalKey)) {
      return 0;
    }

    const rate = opts?.playbackRate ?? 1.0;
    const startAt = ctx.currentTime + (opts?.delaySec ?? 0);
    const naturalDur = buf.duration / Math.max(0.1, rate);
    const hasCutoff =
      typeof opts?.maxDurationSec === 'number' &&
      opts.maxDurationSec > 0 &&
      opts.maxDurationSec < naturalDur;
    const playDur = hasCutoff ? (opts!.maxDurationSec as number) : naturalDur;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    if (opts?.playbackRate) src.playbackRate.setValueAtTime(rate, startAt);

    const gain = ctx.createGain();
    const rawVol = opts?.volume ?? 0.55;
    const duckFactor = this.isPaAnnouncementPlaying() && canonicalKey !== 'ui_click' ? 0.35 : 1.0;
    const vol = Math.max(0.001, rawVol * duckFactor * channelGain);
    const targetVol = this.muted ? 0.0001 : vol;

    const fadeInSec = Math.min(Math.max(0, opts?.fadeInSec ?? 0), playDur * 0.4);
    const fadeOutSec = Math.min(
      Math.max(0, opts?.fadeOutSec ?? (hasCutoff ? 0.16 : 0)),
      playDur * 0.45
    );

    if (fadeInSec > 0.01 && !this.muted) {
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.linearRampToValueAtTime(targetVol, startAt + fadeInSec);
    } else {
      gain.gain.setValueAtTime(targetVol, startAt);
    }

    if (fadeOutSec > 0.01 && !this.muted) {
      const fadeOutStart = Math.max(startAt + fadeInSec + 0.02, startAt + playDur - fadeOutSec);
      gain.gain.setValueAtTime(targetVol, fadeOutStart);
      gain.gain.linearRampToValueAtTime(0.0001, startAt + playDur);
    }

    const tracked = { gain, baseVol: rawVol, channel, isPa: channel === 'pa' };
    this.activeNodes.add(tracked);
    src.onended = () => {
      this.activeNodes.delete(tracked);
    };

    let dest: AudioNode = ctx.destination;
    if (
      typeof opts?.pan === 'number' &&
      Math.abs(opts.pan) > 0.01 &&
      typeof ctx.createStereoPanner === 'function'
    ) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, opts.pan)), startAt);
      panner.connect(ctx.destination);
      dest = panner;
    }

    src.connect(gain).connect(dest);
    src.start(startAt);
    if (hasCutoff) {
      src.stop(startAt + playDur + 0.03);
    }

    const endAt = startAt + playDur;
    const prevEnd = this.activeUntilSec.get(canonicalKey) ?? 0;
    if (endAt > prevEnd) this.activeUntilSec.set(canonicalKey, endAt);
    if (opts?.cooldownAfterEndSec && opts.cooldownAfterEndSec > 0) {
      const coolAt = endAt + opts.cooldownAfterEndSec;
      const prevCool = this.cooldownUntilSec.get(canonicalKey) ?? 0;
      if (coolAt > prevCool) this.cooldownUntilSec.set(canonicalKey, coolAt);
    }

    return playDur;
  }

  // --------------------------------------------------------------------------
  // 1. UI CLICK & RESPONSE SFX (ElevenLabs ui_click + Crisp Synth Responses)
  // --------------------------------------------------------------------------

  public click(): void {
    if (!this.uiSoundsEnabled || this.muted || this.masterVolume <= 0.001) return;
    this.unlockAndPreload();
    if (this.playSample('ui_click', { volume: 0.42, playbackRate: 1.05 })) return;
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.04);
    gain.gain.setValueAtTime(Math.max(0.001, 0.07 * this.getChannelGain('ui')), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public tabSwitch(): void {
    this.unlockAndPreload();
    if (this.playSample('ui_click', { volume: 0.28, playbackRate: 1.32 })) return;
    this.click();
  }

  public sliderTick(): void {
    const nowMs = Date.now();
    if (nowMs - this.lastSliderTickMs < 75) return;
    this.lastSliderTickMs = nowMs;
    if (this.playSample('ui_click', { volume: 0.18, playbackRate: 1.55 })) return;
  }

  public commsBeep(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1174].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.045);
      gain.gain.setValueAtTime(0.016, now + i * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.045);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.05);
    });
  }

  public coin(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1174.66, 1318.5].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.055);
      gain.gain.setValueAtTime(0.055, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.24);
    });
  }

  public fuelPump(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.095;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190 + i * 42, t);
      osc.frequency.exponentialRampToValueAtTime(340 + i * 55, t + 0.075);
      gain.gain.setValueAtTime(0.068, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.09);
    }
  }

  public repair(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1100 + i * 160, t);
      osc.frequency.exponentialRampToValueAtTime(520, t + 0.06);
      gain.gain.setValueAtTime(0.036, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.075);
    }
  }

  public milestone(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.085);
      gain.gain.setValueAtTime(0.075, now + i * 0.085);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.085 + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.085);
      osc.stop(now + i * 0.085 + 0.36);
    });
  }

  public alert(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 349.23].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, now + i * 0.15);
      gain.gain.setValueAtTime(0.038, now + i * 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.15 + 0.13);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.15);
      osc.stop(now + i * 0.15 + 0.14);
    });
  }

  // --------------------------------------------------------------------------
  // 2. SEMBOYAN-SEMBOYAN PERKERETAAPIAN INDONESIA (BERURUTAN!)
  //    Semboyan 40 (Sinyal PPKA Aman) -> Semboyan 41 (Peluit Kondektur ElevenLabs)
  //    -> Semboyan 35 (Suling Lokomotif ElevenLabs) -> Akselerasi Mesin!
  // --------------------------------------------------------------------------

  /** Semboyan 40: Crisp mechanical station signal bell / green paddle clearance chime */
  public semboyan40(startOffsetSec = 0): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime + startOffsetSec;
    [784, 1046.5].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + idx * 0.09);
      gain.gain.setValueAtTime(0.029, t + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.09 + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t + idx * 0.09);
      osc.stop(t + idx * 0.09 + 0.32);
    });
  }

  /** Semboyan 41: Realistic trilled conductor pea-whistle (full natural duration) */
  public whistle(startOffsetSec = 0, volume = 0.45): void {
    this.unlockAndPreload();
    if (
      this.playSample('semboyan_41_whistle', {
        delaySec: startOffsetSec,
        volume,
        preventOverlap: true,
      }) > 0
    ) {
      return;
    }
    if (this.isSamplePlaying('semboyan_41_whistle')) return;
    // Fallback synth while buffer loads
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime + startOffsetSec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2520, t);
    gain.gain.setValueAtTime(0.045, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.45);
  }

  /** Semboyan 35: Realistic multi-tone diesel locomotive air horn (full duration by default) */
  public horn(startOffsetSec = 0, volume = 0.55, maxDurationSec?: number): void {
    this.unlockAndPreload();
    if (
      this.playSample('semboyan_35_horn', {
        delaySec: startOffsetSec,
        volume,
        maxDurationSec,
      }) > 0
    ) {
      return;
    }
    const ctx = this.getContext();
    if (!ctx) return;
    const t = ctx.currentTime + startOffsetSec;
    [293.66, 369.99, 440.0].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(idx === 0 ? 0.05 : 0.032, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.68);
    });
  }

  /**
   * Authentic Indonesian Station Bell (uses real Bel Stasiun Kereta Api Indonesia.mp3).
   * Plays 100% FULL natural duration (~75s) with ZERO cutoff and single-instance protection!
   * Falls back to slow soft-synth Westminster chime only while MP3 buffer is still decoding.
   */
  public playWestminsterChime(repeats = 1, volume = 0.72, force = false): number {
    this.unlockAndPreload();

    // Never cut off or overlap an already-playing station bell!
    if (this.isSamplePlaying('station_bell_id')) return 0;
    if (!force && this.isSampleCoolingDown('station_bell_id')) return 0;

    const effectiveVol = volume * 0.5;
    const playedDur = this.playSample('station_bell_id', {
      volume: Math.min(0.32, Math.max(0.09, effectiveVol * 0.78)),
      preventOverlap: !force,
      cooldownAfterEndSec: 10,
    });
    if (playedDur > 0) {
      return playedDur;
    }

    const ctx = this.getContext();
    if (!ctx) return 0;
    const baseNow = ctx.currentTime;

    // Slower, calmer tempo (~0.68s per note, gentle pause in middle)
    const phrase: Array<{ freq: number; offset: number; dur: number }> = [
      { freq: 659.25, offset: 0.0, dur: 0.92 }, // E5
      { freq: 523.25, offset: 0.68, dur: 0.92 }, // C5
      { freq: 587.33, offset: 1.36, dur: 0.92 }, // D5
      { freq: 392.0, offset: 2.04, dur: 1.48 }, // G4 (held)
      { freq: 392.0, offset: 3.45, dur: 0.92 }, // G4
      { freq: 587.33, offset: 4.13, dur: 0.92 }, // D5
      { freq: 659.25, offset: 4.81, dur: 0.92 }, // E5
      { freq: 523.25, offset: 5.49, dur: 1.65 }, // C5 (held)
    ];

    const phraseDuration = 7.2;
    const totalSynthDur = repeats * phraseDuration;
    this.activeUntilSec.set('station_bell_id', baseNow + totalSynthDur);
    this.cooldownUntilSec.set('station_bell_id', baseNow + totalSynthDur + 10);

    for (let r = 0; r < repeats; r++) {
      const repOffset = r * phraseDuration;
      for (const note of phrase) {
        const t = baseNow + repOffset + note.offset;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1450, t);
        filter.Q.setValueAtTime(0.8, t);
        filter.connect(ctx.destination);

        // Warm soft synth voices: pure sine + slightly detuned triangle pad
        const voices: Array<{ type: OscillatorType; detune: number; peak: number }> = [
          { type: 'sine', detune: 0, peak: 0.055 * effectiveVol },
          { type: 'triangle', detune: 4, peak: 0.028 * effectiveVol },
          { type: 'triangle', detune: -4, peak: 0.022 * effectiveVol },
        ];

        for (const v of voices) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = v.type;
          osc.frequency.setValueAtTime(note.freq, t);
          osc.detune.setValueAtTime(v.detune, t);
          gain.gain.setValueAtTime(0.0005, t);
          gain.gain.linearRampToValueAtTime(v.peak, t + 0.055);
          gain.gain.setValueAtTime(v.peak * 0.82, t + note.dur * 0.52);
          gain.gain.exponentialRampToValueAtTime(0.0005, t + note.dur);
          osc.connect(gain).connect(filter);
          osc.start(t);
          osc.stop(t + note.dur + 0.06);
        }
      }
    }

    return totalSynthDur;
  }

  /** Semantic trigger: Full-duration Bel Stasiun on scheduled station arrival or boarding */
  public playStationArrivalBell(volume = 0.68): number {
    return this.playWestminsterChime(1, volume, false);
  }

  /**
   * Authentic Sequential Indonesian Departure Sequence:
   * - Diesel Locomotive (KA Jarak Jauh / Barang):
   *   Station Bell -> Semboyan 40 -> Semboyan 41 (Whistle) ->
   *   Clarified train_departure.mp3 (Semboyan 35 Horn + Rising Diesel Traction Engine Roar!)
   * - Electric KRL Commuter (`isLocomotive === false`):
   *   Semboyan 40 -> Semboyan 41 (Whistle) -> OTOTETSU VVVF Inverter Frequency Generator!
   */
  public playDepartureSemboyanSequence(
    force = false,
    opts?: {
      isLocomotive?: boolean;
      locoSpecId?: string | null;
      volume?: number;
      pan?: number;
    }
  ): void {
    const nowMs = Date.now();
    if (!force && nowMs - this.lastSemboyanSeqMs < 14_000) return;
    this.lastSemboyanSeqMs = nowMs;

    const isLocomotive = opts?.isLocomotive ?? true;
    const volScale = opts?.volume ?? 1.0;

    if (!isLocomotive) {
      this.semboyan40(0);
      this.whistle(0.45, Math.min(0.45, 0.36 * volScale));
      this.playKrlDeparture(opts?.locoSpecId, Math.min(0.56, 0.44 * volScale), 1.05);
      return;
    }

    // Play FULL station bell without cutting it off!
    const bellDur = this.playWestminsterChime(1, 0.56, force);
    const seqStart = bellDur > 0 ? Math.min(2.0, Math.max(0.7, bellDur * 0.22)) : 0;

    this.semboyan40(seqStart);
    this.whistle(seqStart + 0.5, 0.42);

    // Use the cohesive ElevenLabs-clarified departure master (Semboyan 35 horn + rising traction roar!)
    const depPlayed = this.playTrainDeparture(Math.min(0.68, 0.58 * volScale), {
      delaySec: seqStart + 1.35,
      force,
      pan: opts?.pan,
    });
    if (depPlayed <= 0) {
      // Fallback while train_departure buffer is still decoding
      this.horn(seqStart + 1.85, 0.52);
      this.playSample('train_accel', {
        delaySec: seqStart + 3.0,
        volume: 0.34,
        preventOverlap: true,
        cooldownAfterEndSec: 5,
      });
    }
  }

  /** OTOTETSU-style VVVF Inverter / Chopper Frequency Generator for departing KRL Electric EMUs */
  public playKrlDeparture(locoSpecId?: string | null, volume = 0.46, delaySec = 0): number {
    const channelGain = this.getChannelGain('sfx');
    if (channelGain <= 0.0005) return 0;
    this.unlockAndPreload();
    const ctx = this.getContext();
    if (!ctx || this.muted) return 0;

    const duckFactor = this.isPaAnnouncementPlaying() ? 0.35 : 1.0;
    const effVol = volume * duckFactor * channelGain;
    return playKrlOtotetsuDeparture(ctx, ctx.destination, {
      locoSpecId,
      volume: effVol,
      delaySec,
      onTrackGain: (gain, baseVol) => {
        const tracked = { gain, baseVol: volume, channel: 'sfx' as const, isPa: false };
        this.activeNodes.add(tracked);
        if (this.muted) {
          gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        } else if (baseVol !== effVol) {
          gain.gain.setValueAtTime(baseVol, ctx.currentTime);
        }
        return () => {
          this.activeNodes.delete(tracked);
        };
      },
    });
  }

  /** Semboyan 39: 3x short urgent danger horn blasts on train breakdown! */
  public playSemboyan39Danger(): void {
    this.horn(0.0, 0.55, 0.42);
    this.horn(0.5, 0.55, 0.42);
    this.horn(1.0, 0.6, 0.65);
  }

  // --------------------------------------------------------------------------
  // 3. TRAIN ARRIVAL, LONG-DISTANCE/FREIGHT PASS-THROUGH (LS), DEPARTURE & JPL
  // --------------------------------------------------------------------------

  public playTrainAccelerate(volume = 0.38): void {
    this.unlockAndPreload();
    if (this.isSamplePlaying('train_departure')) return;
    // Plays FULL train_accel.mp3 without cutoff
    this.playSample('train_accel', {
      volume,
      preventOverlap: true,
      cooldownAfterEndSec: 6,
    });
  }

  /** ElevenLabs-clarified Train Arrival sound (replaces legacy train_brake) */
  public playTrainArrival(volume = 0.56, opts?: { pan?: number; force?: boolean }): number {
    this.unlockAndPreload();
    return this.playSample('train_arrival', {
      volume,
      pan: opts?.pan,
      preventOverlap: !opts?.force,
      cooldownAfterEndSec: 6,
    });
  }

  /** Backward-compatible alias delegating to the ElevenLabs-clarified train_arrival asset */
  public playTrainBrake(volume = 0.54): void {
    this.playTrainArrival(volume);
  }

  /**
   * Long-Distance (KA Jarak Jauh) / Freight (KA Barang) Non-Stop Pass-Through (LS)
   * with explicit smooth fade-in and fade-out envelope!
   */
  public playTrainPassThrough(
    volume = 0.62,
    opts?: { fadeInSec?: number; fadeOutSec?: number; pan?: number; force?: boolean }
  ): number {
    this.unlockAndPreload();
    return this.playSample('train_passthrough', {
      volume,
      fadeInSec: opts?.fadeInSec ?? 1.6,
      fadeOutSec: opts?.fadeOutSec ?? 2.2,
      pan: opts?.pan,
      preventOverlap: !opts?.force,
      cooldownAfterEndSec: 5,
    });
  }

  /**
   * Locomotive Departure (Clarified Semboyan 35 Horn + Increasing Traction Engine Roar)
   */
  public playTrainDeparture(
    volume = 0.58,
    opts?: { delaySec?: number; pan?: number; force?: boolean }
  ): number {
    this.unlockAndPreload();
    return this.playSample('train_departure', {
      volume,
      delaySec: opts?.delaySec ?? 0,
      pan: opts?.pan,
      preventOverlap: !opts?.force,
      cooldownAfterEndSec: 6,
    });
  }

  /**
   * Authentic Indonesian JPL Level Crossing (FULL DURATION, ZERO CUTOFF!):
   * 1. Walkie-talkie JPL dispatch ring ("Suara dering walkie talkie jpl kereta api.mp3", full ~12.1s)
   * 2. Followed at +2.2s by real Indonesian crossing gate alarm ("Indonesian railroad crossing sound effect...mp3", full ~30.2s)
   * Single-instance protected until the entire crossing gate sequence completes!
   */
  public playLevelCrossingBell(volume = 0.48): void {
    this.unlockAndPreload();

    // Never overlap or cut off while walkie-talkie or palang pintu alarm is still active/cooling down!
    if (
      this.isSampleCoolingDown('jpl_crossing') ||
      this.isSamplePlaying('jpl_walkie')
    ) {
      return;
    }

    const safeVol = Math.min(0.31, Math.max(0.09, volume * 0.5));
    this.playSample('jpl_walkie', {
      delaySec: 0,
      volume: safeVol * 0.78,
      preventOverlap: true,
      cooldownAfterEndSec: 8,
    });
    const jplPlayed = this.playSample('jpl_crossing', {
      delaySec: 2.2,
      volume: safeVol,
      preventOverlap: true,
      cooldownAfterEndSec: 8,
    });
    if (jplPlayed > 0) {
      return;
    }

    const ctx = this.getContext();
    if (!ctx) return;
    const baseNow = ctx.currentTime;

    // Alternating high (698 Hz / F5) and low (523 Hz / C5) long sustained tones (0.64s each)
    const tones = [698.46, 523.25, 698.46, 523.25, 698.46, 523.25];
    const stepSec = 0.66;
    const synthTotalDur = tones.length * stepSec;
    this.activeUntilSec.set('jpl_crossing', baseNow + synthTotalDur);
    this.cooldownUntilSec.set('jpl_crossing', baseNow + synthTotalDur + 8);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1650, baseNow);
    filter.connect(ctx.destination);

    tones.forEach((freq, idx) => {
      const t = baseNow + idx * stepSec;
      const dur = 0.58;
      // Gentle envelope swell in the middle (train approaching & passing crossing)
      const envScale = idx === 0 ? 0.65 : idx === tones.length - 1 ? 0.55 : 1.0;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      // Subtle second harmonic for authentic outdoor speaker resonance
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, t);

      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.068 * safeVol * envScale, t + 0.045);
      gain.gain.setValueAtTime(0.064 * safeVol * envScale, t + dur - 0.09);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + dur);

      gain2.gain.setValueAtTime(0.0004, t);
      gain2.gain.linearRampToValueAtTime(0.018 * safeVol * envScale, t + 0.045);
      gain2.gain.exponentialRampToValueAtTime(0.0004, t + dur);

      osc.connect(gain).connect(filter);
      osc2.connect(gain2).connect(filter);
      osc.start(t);
      osc2.start(t);
      osc.stop(t + dur + 0.03);
      osc2.stop(t + dur + 0.03);
    });
  }

  // --------------------------------------------------------------------------
  // 4. DYNAMIC ELEVENLABS PA STATION ANNOUNCER (4 CONTEXTS + 89 STATION NAMES)
  //    Sample-accurate Web Audio splicing right into each "stasiun [PAUSE]" slot!
  // --------------------------------------------------------------------------

  private getPaDestination(ctx: AudioContext): AudioNode {
    if (!this.paCompressor) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-2.5, ctx.currentTime);
      comp.knee.setValueAtTime(8, ctx.currentTime);
      comp.ratio.setValueAtTime(4, ctx.currentTime);
      comp.attack.setValueAtTime(0.003, ctx.currentTime);
      comp.release.setValueAtTime(0.14, ctx.currentTime);
      comp.connect(ctx.destination);
      this.paCompressor = comp;
    }
    return this.paCompressor;
  }

  private duckNonPaSamples(startAt: number, endAt: number): void {
    if (this.muted) return;
    for (const item of this.activeNodes) {
      if (item.isPa) continue;
      try {
        const ducked = Math.max(0.001, item.baseVol * 0.35);
        item.gain.gain.setTargetAtTime(ducked, startAt, 0.08);
        item.gain.gain.setTargetAtTime(item.baseVol, endAt, 0.25);
      } catch {
        // Ignore ended nodes
      }
    }
  }

  public isPaAnnouncementPlaying(): boolean {
    const ctx = this.ctx;
    if (!ctx) return false;
    return ctx.currentTime < this.paActiveUntilSec;
  }

  public stopActivePaAnnouncement(): void {
    this.paSequenceToken += 1;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser TTS cancel errors
      }
    }
    const ctx = this.ctx;
    const now = ctx?.currentTime ?? 0;
    for (const node of this.activePaNodes) {
      try {
        node.gain.gain.cancelScheduledValues(now);
        node.gain.gain.setTargetAtTime(0.0001, now, 0.02);
        node.src.stop(now + 0.06);
      } catch {
        // Already stopped
      }
    }
    this.activePaNodes.clear();
    this.paActiveUntilSec = now;
  }

  private playPaSliceAndWait(
    ctx: AudioContext,
    buf: AudioBuffer,
    dest: AudioNode,
    offsetSec: number,
    durationSec: number,
    vol: number,
    delaySec = 0.01,
    token: number
  ): Promise<void> {
    if (token !== this.paSequenceToken || this.muted || durationSec <= 0.02) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const segStart = ctx.currentTime + Math.max(0.005, delaySec);
      const segEnd = segStart + durationSec;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const gain = ctx.createGain();
      const fadeSec = Math.min(0.012, durationSec * 0.25);
      const needsFadeIn = offsetSec > 0.01;
      const needsFadeOut = offsetSec + durationSec < buf.duration - 0.02;

      if (needsFadeIn) {
        gain.gain.setValueAtTime(0.0001, segStart);
        gain.gain.linearRampToValueAtTime(vol, segStart + fadeSec);
      } else {
        gain.gain.setValueAtTime(vol, segStart);
      }
      if (needsFadeOut) {
        gain.gain.setValueAtTime(vol, Math.max(segStart + fadeSec, segEnd - fadeSec));
        gain.gain.linearRampToValueAtTime(0.0001, segEnd);
      }

      src.connect(gain).connect(dest);
      const trackedMute = { gain, baseVol: vol, channel: 'pa' as const, isPa: true };
      const trackedPa = { src, gain, baseVol: vol };
      this.activeNodes.add(trackedMute);
      this.activePaNodes.add(trackedPa);

      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        this.activeNodes.delete(trackedMute);
        this.activePaNodes.delete(trackedPa);
        resolve();
      };
      src.onended = done;
      window.setTimeout(done, Math.ceil((delaySec + durationSec + 0.25) * 1000));
      src.start(segStart, offsetSec, durationSec);
    });
  }

  private speakStationNameBrowserTts(stationName: string, token: number): Promise<void> {
    if (
      token !== this.paSequenceToken ||
      this.muted ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const synth = window.speechSynthesis;
      const utt = new SpeechSynthesisUtterance(stationName);
      utt.lang = 'id-ID';
      utt.rate = 0.92;
      utt.pitch = 0.86;
      utt.volume = 1.0;

      const voices = synth.getVoices?.() ?? [];
      const idVoice =
        voices.find((v) => /id[-_]?id/i.test(v.lang) && /male|pria|ardi|damayanti/i.test(v.name)) ??
        voices.find((v) => /^id/i.test(v.lang));
      if (idVoice) utt.voice = idVoice;

      let settled = false;
      const estMs = Math.max(900, Math.min(3500, Math.round((0.45 + stationName.length * 0.085) * 1000)));
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      utt.onend = done;
      utt.onerror = done;
      window.setTimeout(done, estMs + 1400);

      try {
        synth.cancel();
        synth.speak(utt);
      } catch {
        done();
      }
    });
  }

  /**
   * Plays one of the 4 ElevenLabs Indonesian Male Railway Announcer contexts
   * ('departure' | 'welcome' | 'arrival' | 'safety'), dynamically inserting the
   * ElevenLabs-generated station name voice clip at the exact millisecond after "stasiun",
   * or falling back seamlessly to Browser Indonesian TTS for non-indexed small stations.
   */
  public async playDynamicPaAnnouncement(
    context: PaContextId,
    stationId?: string | null,
    opts?: {
      volume?: number;
      delaySec?: number;
      force?: boolean;
      cooldownAfterEndSec?: number;
      stationName?: string;
    }
  ): Promise<number> {
    this.unlockAndPreload();
    const ctx = this.getContext();
    const paChannelGain = this.getChannelGain('pa');
    if (!ctx || this.muted || !this.paAnnouncementsEnabled || paChannelGain <= 0.0005) return 0;

    const now = ctx.currentTime;
    const force = Boolean(opts?.force);
    if (!force && now < Math.max(this.paActiveUntilSec, this.paCooldownUntilSec)) {
      return 0;
    }

    const tpl = PA_TEMPLATES[context];
    const stationClip = tpl.slots.length > 0 ? getStationVoiceClip(stationId) : null;
    const fallbackStationName =
      !stationClip && tpl.slots.length > 0
        ? (opts?.stationName ?? (stationId ? STATION_NAME_BY_ID[stationId] : undefined))
        : undefined;

    // Reserve PA lock immediately while async buffers decode to prevent concurrent triggers
    this.paActiveUntilSec = Math.max(this.paActiveUntilSec, now + 5);

    const [tplBuf, spriteBuf] = await Promise.all([
      this.loadBuffer(tpl.bufferKey),
      stationClip ? this.loadBuffer(stationClip.sprite) : Promise.resolve(null),
    ]);

    const liveCtx = this.getContext();
    if (!liveCtx || this.muted || !this.paAnnouncementsEnabled || !tplBuf) {
      this.paActiveUntilSec = liveCtx?.currentTime ?? 0;
      return 0;
    }

    if (force) {
      this.stopActivePaAnnouncement();
    }

    const resolvedClip = stationClip && spriteBuf ? stationClip : null;
    const PA_VOLUME_BOOST = 1.75; // 175% clear broadcast loudness above station bells & ambient
    const baseVol = Math.min(1.0, Math.max(0.28, opts?.volume ?? 0.92));
    const vol = Math.max(0.0001, baseVol * PA_VOLUME_BOOST * this.getChannelGain('pa'));
    const paDest = this.getPaDestination(liveCtx);

    // Hybrid Browser TTS Fallback for non-indexed small stations:
    // Plays ElevenLabs template slices around each "stasiun [PAUSE]" slot and speaks the station name via id-ID Web Speech API!
    if (
      !resolvedClip &&
      tpl.slots.length > 0 &&
      fallbackStationName &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      const myToken = ++this.paSequenceToken;
      const approxTotal = tplBuf.duration + tpl.slots.length * 1.4;
      const baseStart = liveCtx.currentTime + Math.max(0.02, opts?.delaySec ?? 0.04);
      this.paActiveUntilSec = baseStart + approxTotal;
      this.duckNonPaSamples(baseStart, baseStart + approxTotal);

      let cursorSec = 0;
      let firstDelay = Math.max(0.02, opts?.delaySec ?? 0.04);
      for (const slot of tpl.slots) {
        if (myToken !== this.paSequenceToken || this.muted) return 0;
        const partEnd = Math.min(tplBuf.duration, slot.cutEndSec);
        if (partEnd > cursorSec) {
          await this.playPaSliceAndWait(
            liveCtx,
            tplBuf,
            paDest,
            cursorSec,
            partEnd - cursorSec,
            vol,
            firstDelay,
            myToken
          );
          firstDelay = 0.01;
        }
        if (myToken !== this.paSequenceToken || this.muted) return 0;
        this.paActiveUntilSec = liveCtx.currentTime + (tplBuf.duration - slot.resumeStartSec) + 3;
        await this.speakStationNameBrowserTts(fallbackStationName, myToken);
        if (myToken !== this.paSequenceToken || this.muted) return 0;
        if (slot.postGapSec > 0) {
          await new Promise((r) => window.setTimeout(r, Math.round(slot.postGapSec * 1000)));
        }
        cursorSec = Math.min(tplBuf.duration, slot.resumeStartSec);
      }
      if (myToken === this.paSequenceToken && !this.muted && cursorSec < tplBuf.duration) {
        const tailDur = tplBuf.duration - cursorSec;
        this.paActiveUntilSec = liveCtx.currentTime + tailDur + 0.1;
        await this.playPaSliceAndWait(liveCtx, tplBuf, paDest, cursorSec, tailDur, vol, 0.01, myToken);
      }
      if (myToken === this.paSequenceToken) {
        this.paActiveUntilSec = liveCtx.currentTime;
        this.paCooldownUntilSec = liveCtx.currentTime + (opts?.cooldownAfterEndSec ?? 14);
      }
      return approxTotal;
    }

    const { segments, totalDurationSec } = buildPaPlaybackSchedule(
      context,
      tplBuf.duration,
      resolvedClip
    );
    if (segments.length === 0) return 0;

    const baseStart = liveCtx.currentTime + Math.max(0.02, opts?.delaySec ?? 0.04);
    const fadeSec = 0.012;
    const endAt = baseStart + totalDurationSec;

    // Duck active bells/brakes/ambient while PA announcer is speaking
    this.duckNonPaSamples(baseStart, endAt);

    for (const seg of segments) {
      const buf = seg.bufferKey === tpl.bufferKey ? tplBuf : spriteBuf;
      if (!buf) continue;

      const src = liveCtx.createBufferSource();
      src.buffer = buf;

      const gain = liveCtx.createGain();
      const segStart = baseStart + seg.startAtOffsetSec;
      const segEnd = segStart + seg.durationSec;

      if (this.muted) {
        gain.gain.setValueAtTime(0.0001, segStart);
      } else {
        const needsFadeIn = seg.offsetSec > 0.01;
        const needsFadeOut = seg.offsetSec + seg.durationSec < buf.duration - 0.02;
        const effFade = Math.min(fadeSec, seg.durationSec * 0.25);

        if (needsFadeIn) {
          gain.gain.setValueAtTime(0.0001, segStart);
          gain.gain.linearRampToValueAtTime(vol, segStart + effFade);
        } else {
          gain.gain.setValueAtTime(vol, segStart);
        }

        if (needsFadeOut) {
          gain.gain.setValueAtTime(vol, Math.max(segStart + effFade, segEnd - effFade));
          gain.gain.linearRampToValueAtTime(0.0001, segEnd);
        }
      }

      src.connect(gain).connect(paDest);
      const trackedMute = { gain, baseVol: vol, channel: 'pa' as const, isPa: true };
      const trackedPa = { src, gain, baseVol: vol };
      this.activeNodes.add(trackedMute);
      this.activePaNodes.add(trackedPa);
      src.onended = () => {
        this.activeNodes.delete(trackedMute);
        this.activePaNodes.delete(trackedPa);
      };

      src.start(segStart, seg.offsetSec, seg.durationSec);
    }

    this.paActiveUntilSec = endAt;
    this.paCooldownUntilSec = endAt + (opts?.cooldownAfterEndSec ?? 14);
    return totalDurationSec;
  }

  public playStationAnnouncement(volume = 0.58, stationId?: string | null): void {
    const nowMs = Date.now();
    if (nowMs - this.lastAnnounceMs < 20_000) return;
    this.lastAnnounceMs = nowMs;

    this.playStationArrivalBell(Math.min(0.54, volume * 0.85));
    void this.playDynamicPaAnnouncement('arrival', stationId, {
      volume: Math.min(0.68, volume),
      delaySec: 1.4,
    });
  }
}

export const sfx = new SfxEngine();
