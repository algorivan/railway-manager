import { describe, expect, it } from 'vitest';
import { getRecommendedFares } from './economy';
import {
  RESCUE_UNIT_PURCHASE_COST,
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyRescueUnitAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  dispatchRescueUnitAction,
  estimateRescueDispatch,
  relocateRescueUnitAction,
  scheduleBulkMaintenanceAction,
  tickSimulation,
} from './engine';

function makeBase() {
  let g = createNewGame(
    {
      name: 'PT Sepur Siaga',
      code: 'PSS',
      primaryColor: '#184a8c',
      accentColor: '#d9381e',
      tempoMode: 'easy',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    303
  );
  g = { ...g, cash: 80_000_000_000, tutorialStep: 'done' };
  return g;
}

describe('Late Schedule Resync, Wear <20% Alerts, Bulk Maintenance & Kereta Penolong (NR)', () => {
  it('resyncs a severely late waiting_fuel train at terminus back to its default GAPEKA departure slot upon refuel', () => {
    let g = makeBase();
    g = buyTrainsetAction(g, {
      name: 'KA Parahyangan Uji',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'KA Parahyangan',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(170),
    });
    const tid = Object.keys(g.trainsets)[0];
    const rid = Object.keys(g.routes)[0];
    g = assignTrainsetToRouteAction(g, tid, rid);

    // Simulate train stranded waiting_fuel at origin GMR for 140 minutes (2h20m late)
    g = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [tid]: {
          ...g.trainsets[tid],
          status: 'waiting_fuel',
          lastStationId: 'GMR',
          currentSegmentIndex: 0,
          segmentProgress: 0,
          direction: 1,
          delayMin: 140,
          fuelLiters: 0,
        },
      },
    };

    // Refuel depot & tick
    g = buyFuelAction(g, 15_000);
    const res = tickSimulation(g, 60, 1000);
    const t = res.state.trainsets[tid];

    // Must NOT depart recklessly off-schedule; must resync to waiting_schedule with delay reset
    expect(t.status).toBe('waiting_schedule');
    expect(t.delayMin).toBe(0);
    expect(t.scheduledDepartureMin).toBeDefined();
    expect(res.state.newsLog.some((n) => n.title.includes('Sinkronisasi Jadwal GAPEKA'))).toBe(true);
  });

  it('triggers critical Wear <20% alert, escalates prolonged breakdowns, and bulk-schedules terminus maintenance', () => {
    let g = makeBase();
    g = buyFuelAction(g, 20_000);
    g = buyTrainsetAction(g, {
      name: 'KA Argo 1',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
    });
    g = buyTrainsetAction(g, {
      name: 'KA Argo 2',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'KA Parahyangan',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(170),
    });
    const [t1, t2] = Object.keys(g.trainsets);
    const rid = Object.keys(g.routes)[0];
    g = assignTrainsetToRouteAction(g, t1, rid);
    g = assignTrainsetToRouteAction(g, t2, rid);

    // Put t1 running right above 20% wear so a tick crosses below 20%
    g = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [t1]: {
          ...g.trainsets[t1],
          status: 'running',
          condition: 20.05,
          fuelLiters: 3000,
          wearAlertLevel: 'warn25',
        },
        [t2]: {
          ...g.trainsets[t2],
          status: 'running',
          condition: 38,
          fuelLiters: 3000,
        },
      },
    };

    const tick1 = tickSimulation(g, 600, 2000);
    expect(tick1.state.trainsets[t1].condition).toBeLessThan(20);
    expect(tick1.state.trainsets[t1].wearAlertLevel).toBe('crit20');
    expect(tick1.state.newsLog.some((n) => n.title.includes('KRITIS WEAR <20%'))).toBe(true);

    // Bulk repair schedule for all trains <= 50% queues BOTH active trains for terminus maintenance
    const bulked = scheduleBulkMaintenanceAction(tick1.state, { maxConditionPct: 50 });
    expect(bulked.trainsets[t1].pendingTransition?.kind).toBe('maintenance');
    expect(bulked.trainsets[t2].pendingTransition?.kind).toBe('maintenance');
    expect(bulked.newsLog.some((n) => n.title.includes('Jadwal Servis Massal'))).toBe(true);

    // Unattended breakdown for 6+ hours escalates delay & fires prolonged outage alert
    const brokenState = {
      ...bulked,
      trainsets: {
        ...bulked.trainsets,
        [t1]: {
          ...bulked.trainsets[t1],
          status: 'breakdown' as const,
          breakdownSinceSimSec: bulked.simTimeSec,
          delayMin: 0,
        },
      },
    };
    const after6h = tickSimulation(brokenState, 6 * 3600 + 60, 5000);
    expect(after6h.state.trainsets[t1].delayMin).toBeGreaterThanOrEqual(360);
    expect(after6h.state.newsLog.some((n) => n.title.includes('MOGOK BERKEPANJANGAN'))).toBe(true);
  });

  it('stations Kereta Penolong (NR) at Big Station Depots, dispatches nearest NR, recovers train to default GAPEKA, and returns to depot', () => {
    let g = makeBase();
    g = buyFuelAction(g, 20_000);
    // Default NR-01 is stationed at GMR
    expect(g.rescueUnits?.NR_01?.homeDepotStationId).toBe('GMR');

    // Reject placing NR at a non-big / non-depot small station (e.g. JNG)
    const rejectedSmall = buyRescueUnitAction(g, 'JNG');
    expect(Object.keys(rejectedSmall.rescueUnits ?? {})).toHaveLength(1);

    // Buy NR-02 and station it at Big Station Depot Bandung (BD)
    const cashBefore = g.cash;
    g = buyRescueUnitAction(g, 'BD');
    expect(g.cash).toBe(cashBefore - RESCUE_UNIT_PURCHASE_COST);
    expect(g.rescueUnits?.NR_02?.homeDepotStationId).toBe('BD');

    // Create trainset & route GMR -> BD, then break down near Cimahi (CMI, right next to BD!)
    g = buyTrainsetAction(g, {
      name: 'KA Priangan',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'KA Parahyangan',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(170),
    });
    const tid = Object.keys(g.trainsets)[0];
    const rid = Object.keys(g.routes)[0];
    g = assignTrainsetToRouteAction(g, tid, rid);
    g = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [tid]: {
          ...g.trainsets[tid],
          status: 'breakdown',
          lastStationId: 'CMI',
          breakdownSinceSimSec: g.simTimeSec,
          breakdownFixCost: 185_000_000,
          condition: 12,
        },
      },
    };

    // Estimate must pick NR-02 (BD, ~10 km away) instead of NR-01 (GMR, ~160 km away!)
    const est = estimateRescueDispatch(g, tid);
    expect(est).not.toBeNull();
    expect(est!.rescueUnit.id).toBe('NR_02');
    expect(est!.distanceKm).toBeLessThan(30);

    // Dispatch NR-02 -> travels to CMI -> recovers train -> returns to BD
    g = dispatchRescueUnitAction(g, tid);
    expect(g.trainsets[tid].assignedRescueUnitId).toBe('NR_02');
    expect(g.rescueUnits?.NR_02?.status).toBe('en_route');

    // Advance simulation step-by-step for 2 hours (plenty to travel ~10km, recover 30m, and return to BD)
    for (let i = 0; i < 12; i++) {
      g = tickSimulation(g, 600, 10_000 + i * 1000).state;
    }

    expect(g.trainsets[tid].status).toBe('waiting_schedule');
    expect(g.trainsets[tid].condition).toBeGreaterThanOrEqual(74);
    expect(g.trainsets[tid].assignedRescueUnitId).toBeNull();
    expect(g.rescueUnits?.NR_02?.status).toBe('standby');
    expect(g.rescueUnits?.NR_02?.currentStationId).toBe('BD');
    expect(g.rescueUnits?.NR_02?.rescuesCompleted).toBe(1);

    // Relocate NR-02 from BD to GMR
    const relocated = relocateRescueUnitAction(g, 'NR_02', 'GMR');
    expect(relocated.rescueUnits?.NR_02?.homeDepotStationId).toBe('GMR');
    expect(relocated.rescueUnits?.NR_02?.status).toBe('returning');
  });
});
