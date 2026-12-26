import { describe, expect, it } from 'vitest';
import {
  PA_TEMPLATES,
  STATION_VOICE_CLIPS,
  buildPaPlaybackSchedule,
  getStationVoiceClip,
} from './stationVoiceManifest';
import { INITIAL_STATIONS } from '../sim/javaData';

describe('ElevenLabs Dynamic PA Announcer Manifest & Sample-Accurate Splicing', () => {
  it('covers all 367 Java stations across 13 sprites with valid non-overlapping sprite bounds', () => {
    const entries = Object.entries(STATION_VOICE_CLIPS);
    expect(entries.length).toBe(INITIAL_STATIONS.length);
    expect(entries.length).toBe(367);

    const validIds = new Set(INITIAL_STATIONS.map((s) => s.id));
    const bySprite: Record<string, Array<{ id: string; startSec: number; endSec: number }>> = {};

    for (const [id, clip] of entries) {
      expect(validIds.has(id)).toBe(true);
      expect(clip.startSec).toBeGreaterThanOrEqual(0);
      expect(clip.endSec).toBeGreaterThan(clip.startSec + 0.2);
      bySprite[clip.sprite] = bySprite[clip.sprite] ?? [];
      bySprite[clip.sprite].push({ id, startSec: clip.startSec, endSec: clip.endSec });
    }

    // Verify all 13 sprites have strictly non-overlapping sorted timestamps
    expect(Object.keys(bySprite).sort()).toEqual([
      'stations_batch_1',
      'stations_batch_10',
      'stations_batch_11',
      'stations_batch_12',
      'stations_batch_13',
      'stations_batch_2',
      'stations_batch_3',
      'stations_batch_4',
      'stations_batch_5',
      'stations_batch_6',
      'stations_batch_7',
      'stations_batch_8',
      'stations_batch_9',
    ]);
    for (const list of Object.values(bySprite)) {
      list.sort((a, b) => a.startSec - b.startSec);
      for (let i = 1; i < list.length; i++) {
        expect(list[i].startSec).toBeGreaterThanOrEqual(list[i - 1].endSec - 0.001);
      }
    }
  });

  it('splices newly generated station names (batches 4-13) seamlessly into departure and arrival PAs', () => {
    const sampleNewIds = ['PLR', 'KRP', 'AWN', 'KRR', 'MGW', 'SBP', 'SPJ', 'UI', 'BKD', 'BKST', 'CBN'];
    for (const id of sampleNewIds) {
      const clip = getStationVoiceClip(id);
      expect(clip).not.toBeNull();
      const dep = buildPaPlaybackSchedule('departure', 26.776, clip);
      expect(dep.segments).toHaveLength(3);
      expect(dep.segments[1].bufferKey).toBe(clip!.sprite);
      const arr = buildPaPlaybackSchedule('arrival', 30.224, clip);
      expect(arr.segments).toHaveLength(5);
      expect(arr.segments[1].bufferKey).toBe(clip!.sprite);
      expect(arr.segments[3].bufferKey).toBe(clip!.sprite);
    }
  });

  it('splices station voice clip cleanly into departure (1 slot) and arrival (2 slots) with exact non-overlapping timing', () => {
    const bd = getStationVoiceClip('BD');
    expect(bd).not.toBeNull();
    const bdDur = bd!.endSec - bd!.startSec;

    // Departure: Part A (0..5.34) -> Bandung -> Part B (5.74..26.776)
    const dep = buildPaPlaybackSchedule('departure', 26.776, bd);
    expect(dep.segments).toHaveLength(3);
    expect(dep.segments[0]).toMatchObject({
      bufferKey: 'pa_departure',
      startAtOffsetSec: 0,
      offsetSec: 0,
      durationSec: PA_TEMPLATES.departure.slots[0].cutEndSec,
    });
    expect(dep.segments[1].bufferKey).toBe(bd!.sprite);
    expect(dep.segments[1].startAtOffsetSec).toBeCloseTo(5.38, 3);
    expect(dep.segments[1].durationSec).toBeCloseTo(bdDur, 3);
    expect(dep.segments[2].bufferKey).toBe('pa_departure');
    expect(dep.segments[2].offsetSec).toBe(5.74);
    expect(dep.segments[2].startAtOffsetSec).toBeCloseTo(5.38 + bdDur + 0.22, 3);

    // Arrival: Part A -> Yogyakarta -> Part B -> Yogyakarta -> Part C (5 segments total)
    const yk = getStationVoiceClip('YK');
    expect(yk).not.toBeNull();
    const arr = buildPaPlaybackSchedule('arrival', 30.224, yk);
    expect(arr.segments).toHaveLength(5);
    expect(arr.segments.map((s) => s.bufferKey)).toEqual([
      'pa_arrival',
      yk!.sprite,
      'pa_arrival',
      yk!.sprite,
      'pa_arrival',
    ]);
    // Ensure strictly monotonic non-overlapping schedule
    for (let i = 1; i < arr.segments.length; i++) {
      const prevEnd = arr.segments[i - 1].startAtOffsetSec + arr.segments[i - 1].durationSec;
      expect(arr.segments[i].startAtOffsetSec).toBeGreaterThanOrEqual(prevEnd);
    }

    // Welcome & Safety play as single unmodified full-duration clips
    expect(buildPaPlaybackSchedule('welcome', 29.492, bd).segments).toHaveLength(1);
    expect(buildPaPlaybackSchedule('safety', 31.347, bd).segments).toHaveLength(1);
    // Fallback when station has no voice clip -> plays template cleanly without gaps
    expect(buildPaPlaybackSchedule('departure', 26.776, null).segments).toHaveLength(1);
  });
});
