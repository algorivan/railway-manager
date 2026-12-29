import { describe, expect, it } from 'vitest';
import { firstStage, getJourneyView, type LaunchStageId } from './journeyStages';

describe('loading journey stages', () => {
  it('advances in the order the save is opened and never claims to be finished early', () => {
    const order: LaunchStageId[] = ['save', 'network', 'offline', 'timetable', 'map'];
    const progress = order.map((stage) => getJourneyView({ kind: 'load', stage, percent: null }).progress);
    expect(progress).toEqual([...progress].sort((a, b) => a - b));
    expect(progress[0]).toBe(0);
    expect(progress[4]).toBeLessThan(1);
  });

  it('marks a stop as reached only after its work is done', () => {
    const view = getJourneyView({ kind: 'load', stage: 'offline', percent: 50 });
    expect(view.progress).toBeCloseTo(0.5);
    expect(view.stops.filter((s) => s.done).map((s) => s.name)).toEqual(['Simpanan', 'Jaringan']);
  });

  it('uses a shorter line for a new company', () => {
    expect(firstStage('new')).toBe('network');
    expect(getJourneyView({ kind: 'new', stage: 'map', percent: null }).stops).toHaveLength(3);
  });
});
