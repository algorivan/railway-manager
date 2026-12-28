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
  getRescueUnitConsist,
  relocateRescueUnitAction,
  rescueUnitToDisplayTrainset,
  scheduleBulkMaintenanceAction,
  tickSimulation,
  updateRescueUnitAction,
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

    // Put t1 running in critical overdue (>135% P1 limit = 27,200/20,000 km) and t2 due (105% = 21,000/20,000 km)
    g = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [t1]: {
          ...g.trainsets[t1],
          status: 'running',
          fuelLiters: 3000,
          maintenance: {
            ...g.trainsets[t1].maintenance!,
            periodicEffectiveKm: 27_200,
          },
        },
        [t2]: {
          ...g.trainsets[t2],
          status: 'running',
          fuelLiters: 3000,
          maintenance: {
            ...g.trainsets[t2].maintenance!,
            periodicEffectiveKm: 21_000,
          },
        },
      },
    };

    const tick1 = tickSimulation(g, 60, 2000);
    expect(tick1.state.trainsets[t1].wearAlertLevel).toBe('crit20');
    expect(tick1.state.newsLog.some((n) => n.title.includes('KRITIS OVERDUE'))).toBe(true);

    // Bulk maintenance schedule for all due/overdue trains queues BOTH active trains for terminus maintenance
    const bulked = scheduleBulkMaintenanceAction(tick1.state, { minUrgency: 'due' });
    expect(bulked.trainsets[t1].pendingTransition?.kind).toBe('maintenance');
    expect(bulked.trainsets[t2].pendingTransition?.kind).toBe('maintenance');
    expect(bulked.newsLog.some((n) => n.title.includes('Jadwal Perawatan Massal'))).toBe(true);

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
    expect(after6h.state.newsLog.some((n) => n.title.includes('BLB BERKEPANJANGAN'))).toBe(true);
  });

  it('stations Kereta Penolong (NR) at Big Station Depots, dispatches nearest NR, recovers train to default GAPEKA, and returns to depot', () => {
    let g = makeBase();
    g = buyFuelAction(g, 20_000);
    // Default NR-01 is stationed at Depo Jatinegara (JNG — Gambir has no depot!)
    expect(g.rescueUnits?.NR_01?.homeDepotStationId).toBe('JNG');

    // Reject placing NR at a non-big / non-depot small station (e.g. KLD)
    const rejectedSmall = buyRescueUnitAction(g, 'KLD');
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

    // Relocate NR-02 from BD to Depo Jatinegara (JNG); GMR has no depot so relocating to GMR is ignored
    const rejectedGmr = relocateRescueUnitAction(g, 'NR_02', 'GMR');
    expect(rejectedGmr.rescueUnits?.NR_02?.homeDepotStationId).toBe('BD');
    const relocated = relocateRescueUnitAction(g, 'NR_02', 'JNG');
    expect(relocated.rescueUnits?.NR_02?.homeDepotStationId).toBe('JNG');
    expect(relocated.rescueUnits?.NR_02?.status).toBe('returning');
  });

  it('gives Kereta Penolong (NR) #1 priority past passthrough stations & traffic without crossing/overtake stalls, reaching mid-track breakdowns directly', () => {
    let g = makeBase();
    g = buyFuelAction(g, 25_000);
    g = buyTrainsetAction(g, {
      name: 'KA Gangguan MRI',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_EXEC', 'P_POWER'],
    });
    g = buyTrainsetAction(g, {
      name: 'KA Reguler Mengalah',
      livery: 'modern',
      locoSpecId: 'CC206',
      carriageSpecIds: ['K1_LUXURY', 'P_POWER'],
    });
    g = createRouteAction(g, {
      name: 'GMR–BD',
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(170),
    });
    const [brokenId, otherId] = Object.keys(g.trainsets);
    const rid = Object.keys(g.routes)[0];
    g = assignTrainsetToRouteAction(g, brokenId, rid);
    g = assignTrainsetToRouteAction(g, otherId, rid);

    // Simulate broken train mid-track right after passthrough locked station MTR (SEG_MTR_JNG, progress 0.55)
    const route = g.routes[rid];
    const mriSegIdx = route.segmentIds.indexOf('SEG_MTR_JNG');
    expect(mriSegIdx).toBeGreaterThanOrEqual(0);
    // Confirm MRI & MTR are passthrough stations (unlocked: false in Career mode)
    expect(g.stations['MRI'].unlocked).toBe(false);
    expect(g.stations['MTR'].unlocked).toBe(false);

    g = {
      ...g,
      trainsets: {
        ...g.trainsets,
        [brokenId]: {
          ...g.trainsets[brokenId],
          status: 'breakdown',
          currentSegmentIndex: mriSegIdx,
          segmentProgress: 0.55,
          lastStationId: 'MTR',
          blbAtStation: false,
          breakdownSinceSimSec: g.simTimeSec,
          breakdownFixCost: 220_000_000,
        },
        // Place a high-priority Luxury train right at JNG ready to depart onto SEG_MTR_JNG (NR-01's exit segment!)
        [otherId]: {
          ...g.trainsets[otherId],
          status: 'boarding',
          direction: -1,
          currentSegmentIndex: mriSegIdx,
          segmentProgress: 0,
          lastStationId: 'JNG',
          timerSimSec: 5,
          fuelLiters: 3000,
        },
      },
    };

    // NR-01 (at Depo JNG) MUST successfully route right onto SEG_MTR_JNG!
    const est = estimateRescueDispatch(g, brokenId);
    expect(est).not.toBeNull();
    expect(est!.pathSegmentIds).toContain('SEG_MTR_JNG');

    g = dispatchRescueUnitAction(g, brokenId);
    expect(g.rescueUnits?.NR_01?.status).toBe('en_route');

    // First 10s tick: Luxury regular train at JNG yields to NR-01 (Prioritas Utama) instead of blocking it!
    const after10s = tickSimulation(g, 10, 5000, false).state;
    expect(after10s.trainsets[otherId].status).toBe('waiting_signal');
    expect(after10s.trainsets[otherId].signalBlockedByTrain).toContain('NR-01');
    expect(after10s.rescueUnits?.NR_01?.status).toBe('en_route');

    // Advance 2 hours -> NR-01 reaches mid-track broken train, finishes 30m recovery, and returns to GMR!
    g = after10s;
    for (let i = 0; i < 12; i++) {
      g = tickSimulation(g, 600, 10_000 + i * 1000, false).state;
    }
    expect(g.trainsets[brokenId].status).not.toBe('breakdown');
    expect(g.rescueUnits?.NR_01?.status).toBe('standby');
    expect(g.rescueUnits?.NR_01?.rescuesCompleted).toBe(1);
  });

  it('gives Kereta Penolong full trainset consist metadata, projects to Trainset for map/UI, and supports consist customization', () => {
    let g = makeBase();
    const nr01 = g.rescueUnits?.NR_01;
    expect(nr01).toBeDefined();

    const consist = getRescueUnitConsist(nr01!);
    expect(consist.locoSpecId).toBe('CC201');
    expect(consist.carriageSpecIds).toEqual(['NR_RESCUE', 'KRD_PENOLONG']);
    expect(consist.totalLengthM).toBeGreaterThan(45);
    expect(consist.condition).toBe(100);

    const projected = rescueUnitToDisplayTrainset(g, nr01!);
    expect(projected.id).toBe('NR_01');
    expect(projected.locoSpecId).toBe('CC201');
    expect(projected.carriageSpecIds).toEqual(['NR_RESCUE', 'KRD_PENOLONG']);
    expect(projected.stablingLocation).toBe('depot');
    expect(projected.stablingDepotStationId).toBe(nr01!.homeDepotStationId);

    g = updateRescueUnitAction(g, 'NR_01', {
      name: 'NR-01 Penolong Utama',
      locoSpecId: 'CC206',
      livery: 'modern',
      carriageSpecIds: ['NR_RESCUE', 'KRD_PENOLONG', 'P_POWER'],
    });
    const updated = g.rescueUnits!.NR_01;
    expect(updated.name).toBe('NR-01 Penolong Utama');
    expect(updated.locoSpecId).toBe('CC206');
    expect(updated.livery).toBe('modern');
    expect(updated.carriageSpecIds).toEqual(['NR_RESCUE', 'KRD_PENOLONG', 'P_POWER']);
  });
});
