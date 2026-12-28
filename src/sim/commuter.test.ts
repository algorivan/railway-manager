import { describe, it, expect } from 'vitest';
import { buyTrainsetAction, createNewGame, createRouteAction, tickSimulation } from './engine';
import {
  command,
  initialDraft,
  inspect,
  path,
  tariff,
  formationError,
  formation,
  quote,
  stats,
  advanceCommuter,
  net,
  templates,
  upkeep,
} from './commuter';
import { FINANCIAL_CYCLE_DAYS } from './economy';
function game() {
  const g = createNewGame(
    {
      name: 'KRL',
      code: 'KRL',
      primaryColor: '#abc',
      accentColor: '#123',
      tempoMode: 'realistic',
      startingHub: 'west',
      gameMode: 'sandbox',
      createdAtRealMs: 1,
    },
    1,
  );
  g.cash = 1e12;
  return g;
}
describe('Commuter Line', () => {
  it('validates formations, access and cash before paying once', () => {
    const g = game(),
      draft = initialDraft();
    expect(inspect(g, draft).errors).toEqual([]);
    expect(path(g, 'JAKK', 'MRI', 'GMR')?.km).toBeCloseTo(14.0, 1);
    expect(path(g, 'JAKK', 'MRI', 'GMR')?.stations).toContain('GMR');
    const mriLoop = path(g, 'MRI', 'MRI', 'KPB');
    expect(mriLoop).toBeDefined();
    expect(mriLoop!.stations[0]).toBe('MRI');
    expect(mriLoop!.stations[mriLoop!.stations.length - 1]).toBe('MRI');
    expect(mriLoop!.stations).toContain('KPB');
    expect(mriLoop!.stations).toContain('THB');
    expect(templates).toContainEqual(['JAKK', 'MRI', 'GMR']);
    expect(templates).toContainEqual(['MRI', 'MRI', 'KPB']);
    expect(templates).not.toContainEqual(['JAKK', 'MRI', 'DU']);
    expect(formationError('205', formation(12))).toBe('');
    expect(formationError('205', formation(10))).toBe('');
    expect(formationError('205', formation(8).reverse())).toBe('');
    expect(command(g, { type: 'launch', draft: { ...draft, cars: ['T'] } })).toBe(g);
    const bought = command(g, { type: 'launch', draft });
    expect(bought.cash).toBe(g.cash - 20e9);
    expect(g.commuter).toBeUndefined();
    g.segments.SEG_CUSTOM_JAKK_JAY_51624.isElectrified = false;
    expect(path(g, 'JAKK', 'MRI', 'GMR')).toBeUndefined();
    const poor = { ...g, cash: 0 };
    expect(command(poor, { type: 'launch', draft })).toBe(poor);
  });
  it('only pays completed OD groups and leaves diesel untouched', () => {
    const draft = { ...initialDraft(), minutes: [400] };
    const start = command(game(), { type: 'launch', draft });
    const onBoard = tickSimulation(start, 600, 1, false).state;
    expect(onBoard.commuter!.lines[0].fleet[0].run?.onboard.length).toBeGreaterThan(0);
    expect(onBoard.finance.todayGovSubsidyRevenue).toBe(0);
    let g = JSON.parse(JSON.stringify(onBoard));
    for (let i = 0; i < 50; i++) g = tickSimulation(g, 120, 1, false).state;
    const t = stats(g.commuter);
    expect(t.trips).toBe(2);
    expect(t.pax).toBeGreaterThan(0);
    expect(g.finance.todayGovSubsidyRevenue).toBe(t.pax * 3500 * FINANCIAL_CYCLE_DAYS);
    expect(g.finance.todayTicketRevenue).toBe(t.pax * 3000 * FINANCIAL_CYCLE_DAYS);
    expect(g.cash - start.cash).toBe(net(t));
    expect(g.fuel.currentLiters).toBe(start.fuel.currentLiters);
    expect(tariff(25).fare).toBe(3000);
    expect(tariff(26).fare).toBe(4000);
    expect(tariff(300).subsidy).toBe(8000);
  });
  it('stops at every installment and activates power only after certification', () => {
    let g = game();
    const route = ['DU', 'THB', 'KAT', 'SUD', 'MRI', 'CKI'];
    const ids = ['SEG_DU_THB', 'SEG_THB_KAT', 'SEG_KAT_SUD', 'SEG_SUD_MRI', 'SEG_CKI_MRI'];
    for (const s of Object.values(g.segments)) {
      s.unlocked = ids.includes(s.id);
      s.isElectrified = false;
      s.distanceKm = 10;
      s.isDoubleTrack = true;
    }
    const from = route[0],
      to = route.at(-1)!,
      via = '';
    expect(quote(g, from, to)).toMatchObject({ cost: 210e9, days: 25 });
    const start = g.simTimeSec;
    g = command(g, { type: 'build', from, to, via });
    for (let i = 0; i < 5; i++) {
      if (i) g = command(g, { type: 'pay', index: 0 });
      const finish = g.commuter!.projects[0].finish;
      expect(finish).toBeGreaterThan(g.simTimeSec);
      g = advanceCommuter(g, finish);
      g.simTimeSec = finish;
      expect(g.commuter!.projects[0].finish).toBe(0);
      expect(g.segments[ids[0]].isElectrified).toBe(i === 4);
    }
    expect(g.simTimeSec - start).toBe(25 * 86400);
    expect(g.cash).toBe(790e9);
  });
  it('runs 90 days through automatic servicing with finite shared demand', () => {
    let g = command(game(), { type: 'launch', draft: initialDraft() });
    for (let i = 1; i <= 90; i++) {
      const end = i * 86400;
      g = advanceCommuter(g, end);
      g.simTimeSec = end;
      if (i % 30 === 0) {
        const c = g.commuter!,
          t = stats(c);
        const profit = net(t) - upkeep(c) * i;
        const margin = profit / (t.ticket + t.subsidy);
        expect(margin).toBeGreaterThanOrEqual(0.25);
        expect(margin).toBeLessThanOrEqual(0.4);
        expect(20e9 / (profit / i)).toBeGreaterThanOrEqual(8);
        expect(20e9 / (profit / i)).toBeLessThanOrEqual(14);
        expect(t.load / t.capacity).toBeGreaterThan(0.6);
        expect(t.load / t.capacity).toBeLessThan(0.85);
        expect(c.days.at(-1)!.trips).toBeGreaterThan(0);
        expect(t.load).toBeLessThanOrEqual(t.capacity);
      }
    }
  }, 15_000);
});
describe('KRL operational and financial regressions', () => {
  it('compares presets and overlapping routes with one demand pool', () => {
    const g = game();
    for (const pattern of ['Hemat', 'Seimbang', 'Padat'] as const) {
      const d = { ...initialDraft(), pattern };
      const q = inspect(g, d);
      const a = command(g, { type: 'launch', draft: d });
      const b = command(a, { type: 'launch', draft: d });
      const one = stats(advanceCommuter(a, 86400).commuter!);
      const two = stats(advanceCommuter(b, 86400).commuter!);
      expect(q.profit).toBeGreaterThan(0);
      expect(two.pax).toBeLessThan(one.pax * 1.5);
      expect(net(two)).toBeLessThan(net(one));
    }
  });
  it('prevents unpaid rebuilds, reuses loose cars and retains progress', () => {
    const draft = initialDraft();
    let g = command(game(), { type: 'launch', draft });
    const id = g.commuter!.lines[0].id;
    const longer = { ...draft, cars: formation(10) };
    expect(command(g, { type: 'edit', id, draft: longer })).toBe(g);
    g = command(g, { type: 'pause', id });
    const before = g.cash;
    g = command(g, { type: 'edit', id, draft: longer });
    expect(before - g.cash).toBe(4e9);
    const after = g.cash;
    g = command(g, { type: 'edit', id, draft });
    expect(g.commuter?.inventory['JAKK/205/T']).toBe(2);
    g = command(g, { type: 'edit', id, draft: longer });
    expect(g.cash).toBe(after);
    expect(g.commuter?.inventory['JAKK/205/T']).toBe(0);
  });
  it('keeps offline dispatch deterministic across save and resume', () => {
    const g = command(game(), { type: 'launch', draft: initialDraft() });
    const whole = advanceCommuter(g, 86400);
    let partial = g;
    for (let t = g.simTimeSec + 120; t <= 86400; t += 120) {
      partial = advanceCommuter(partial, t);
      partial = { ...partial, simTimeSec: t };
      if (t === 43200) partial = JSON.parse(JSON.stringify(partial));
    }
    expect(partial.commuter).toEqual(whole.commuter);
    expect(partial.cash).toBe(whole.cash);
    expect(partial.research).toEqual(whole.research);
  });
  it('respects research and depot and platform limits, and rejects overlapping slots', () => {
    const g = game();
    const d = initialDraft();
    const locked = {
      ...g,
      company: { ...g.company, gameMode: 'career' as const },
      research: { ...g.research!, unlockedExpansions: [], unlockedNodeIds: [] },
    };
    expect(command(locked, { type: 'launch', draft: d })).toBe(locked);
    expect(command(g, { type: 'launch', draft: { ...d, units: 5 } })).toBe(g);
    expect(command(g, { type: 'launch', draft: { ...d, minutes: [300, 301] } })).toBe(g);
    g.stations.GMR.platformLengthM = 100;
    expect(command(g, { type: 'launch', draft: d })).toBe(g);
  });
  it('makes low-demand routes unprofitable', () => {
    const g = game();
    for (const s of Object.values(g.stations)) s.dailyDemand = 100;
    expect(inspect(g, initialDraft()).profit).toBeLessThan(0);
  });
});
describe('Network integration', () => {
  it('audits starter lines after unlocking rail access', () => {
    const g = game();
    for (const s of Object.values(g.stations)) s.unlocked = true;
    for (const s of Object.values(g.segments)) s.unlocked = true;
    for (const [from, to, via, depot] of [
      ['JAKK', 'MRI', 'GMR', 'JAKK'],
      ['MRI', 'MRI', 'KPB', 'MRI'],
      ['YK', 'SLO', '', 'YK'],
      ['JAKK', 'BOO', 'MRI', 'DP'],
      ['THB', 'RK', '', 'MRI'],
    ]) {
      const q = inspect(g, { ...initialDraft(), from, to, via, depot });
      const margin = q.profit / (q.profit + q.dailyCost);
      expect(margin).toBeGreaterThanOrEqual(0.25);
      expect(margin).toBeLessThanOrEqual(0.4);
      expect(q.errors).toEqual([]);
      expect(q.timing!.departures.length).toBeGreaterThan(0);
    }
  });
  it('records electricity separately and settles the daily ledger', () => {
    const start = command(game(), { type: 'launch', draft: initialDraft() });
    const g = tickSimulation(start, 86400 - start.simTimeSec, 1, false).state;
    const snapshot = g.finance.dailyHistory!.at(-1)!;
    const t = g.commuter!.days.at(-1)!;
    expect(snapshot.electricityCost).toBe(t.power);
    expect(snapshot.revenue).toBe(t.ticket + t.subsidy);
    expect(snapshot.netProfit).toBe(g.cash - start.cash);
    expect(g.finance.todayElectricityCost).toBe(0);
  });
  it('respects electrical supply and handles a blocked segment', () => {
    const start = command(game(), { type: 'launch', draft: { ...initialDraft(), minutes: [400] } });
    start.segments.SEG_CUSTOM_JAKK_JAY_51624.isElectrified = false;
    const g = advanceCommuter(start, 26000);
    expect(g.commuter!.lines[0].fleet[0].run?.hold).toBe('LAA tidak tersedia');
    expect(g.finance.lifetimeRevenue).toBe(start.finance.lifetimeRevenue);
  });
});

describe('Mixed fleet', () => {
  it('dispatches with 50 electric sets and 30 conventional sets in the same save', () => {
    let g = game();
    g.cash = 10e12;
    for (const s of Object.values(g.stations)) s.unlocked = true;
    for (const s of Object.values(g.segments)) s.unlocked = true;
    for (let i = 0; i < 30; i++)
      g = buyTrainsetAction(g, {
        name: 'KA ' + i,
        livery: 'stainless',
        locoSpecId: 'CC203',
        carriageSpecIds: ['K1_GEN2', 'K1_GEN2', 'M1_DINING', 'P_POWER'],
      });
    for (const [from, to, via, depot, units] of [
      ['JAKK', 'MRI', 'GMR', 'JAKK', 20],
      ['YK', 'SLO', '', 'YK', 20],
      ['BOO', 'MRI', '', 'DP', 10],
    ] as const) {
      const draft = { ...initialDraft(), from, to, via, depot, pattern: 'Padat' as const };
      g = command(g, { type: 'launch', draft });
      g = command(g, { type: 'upgrade', depot });
      g = command(g, { type: 'upgrade', depot });
      const id = g.commuter!.lines.at(-1)!.id;
      g = command(g, { type: 'pause', id });
      g = command(g, { type: 'edit', id, draft: { ...draft, units } });
      g = command(g, { type: 'pause', id });
    }
    expect(g.commuter!.lines.flatMap((l) => l.fleet)).toHaveLength(50);
    expect(Object.keys(g.trainsets)).toHaveLength(30);
    for (let i = 0; i < 60; i++) g = tickSimulation(g, 120, 1, false).state;
    expect(stats(g.commuter!).pax).toBeGreaterThan(0);
    expect(Number.isFinite(g.cash)).toBe(true);
  }, 20000);
});

it('holds an electric departure for diesel traffic and releases it after the block clears', () => {
  let g = buyTrainsetAction(game(), {
    name: 'KA Uji',
    livery: 'stainless',
    locoSpecId: 'CC203',
    carriageSpecIds: ['K1_GEN2', 'K1_GEN2', 'M1_DINING', 'P_POWER'],
  });
  g = createRouteAction(g, {
    name: 'KA Gambir',
    fromId: 'JAKK',
    toId: 'MRI',
    viaId: 'GMR',
    fares: { economy: 10000, executive: 20000, luxury: 30000 },
  });
  const diesel = Object.values(g.trainsets)[0];
  diesel.routeId = Object.keys(g.routes)[0];
  diesel.status = 'running';
  diesel.currentSegmentIndex = 0;
  diesel.direction = 1;
  const scheduled = command(g, { type: 'launch', draft: { ...initialDraft(), minutes: [400] } });
  const waiting = advanceCommuter(scheduled, 24000);
  expect(waiting.commuter!.lines[0].fleet[0].run?.hold).toContain(diesel.code);
  expect(waiting.finance.todayElectricityCost ?? 0).toBe(0);
  const cleared = advanceCommuter({ ...waiting, simTimeSec: 24000, trainsets: {} }, 24030);
  expect(cleared.commuter!.lines[0].fleet[0].run?.moving).toBe(true);
});
