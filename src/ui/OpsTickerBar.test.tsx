import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { getRecommendedFares } from '../sim/economy';
import {
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  updateRouteScheduleAction,
} from '../sim/engine';
import { useGameStore } from '../store/useGameStore';
import { buildOpsTickerModel, OpsTickerBar } from './OpsTickerBar';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

function makeTickerTestGame() {
  let game = createNewGame(
    {
      name: 'Kereta Nusantara',
      code: 'KN',
      primaryColor: '#184a8c',
      accentColor: '#d9381e',
      tempoMode: 'easy',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    0
  );
  // Unlock Jabodetabek stations/segments needed for KRL route
  for (const stId of ['JAKK', 'JAY', 'MGB', 'SW', 'JUA', 'GMR', 'GDD', 'CKI', 'MRI', 'TEB']) {
    if (game.stations[stId]) game.stations[stId].unlocked = true;
  }
  for (const seg of Object.values(game.segments)) {
    if (
      ['SEG_JAKK_JAY', 'SEG_JAY_MGB', 'SEG_MGB_SW', 'SEG_SW_JUA', 'SEG_JUA_GMR', 'SEG_GMR_GDD', 'SEG_GDD_CKI', 'SEG_CKI_MRI', 'SEG_MRI_TEB'].includes(
        seg.id
      )
    ) {
      seg.unlocked = true;
      seg.isElectrified = true;
    }
  }
  game = buyFuelAction(game, 20_000);
  // 1. Mainline KAJJ trainset
  game = buyTrainsetAction(game, {
    name: 'Argo Parahyangan',
    livery: 'modern',
    locoSpecId: 'CC206',
    carriageSpecIds: ['K1_EXEC', 'P_POWER'],
  });
  const kajjTrainId = Object.keys(game.trainsets)[0];
  game = createRouteAction(game, {
    name: 'Argo Parahyangan',
    fromId: 'GMR',
    toId: 'BD',
    fares: getRecommendedFares(175),
  });
  const kajjRouteId = Object.keys(game.routes)[0];
  game = updateRouteScheduleAction(game, kajjRouteId, {
    firstDepartureMin: 480,
    returnDepartureMin: 720,
    tripsPerDay: 2,
    headwayMin: 180,
    configured: true,
  });
  game = assignTrainsetToRouteAction(game, kajjTrainId, kajjRouteId, undefined, 'manual', undefined, true);

  // 2. KRL Commuter trainset + commuter route
  game = buyTrainsetAction(game, {
    name: 'KRL Bogor Express',
    livery: 'modern',
    locoSpecId: 'KRL_JR205',
    carriageSpecIds: ['KRL_M', 'KRL_T', 'KRL_M'],
  });
  const krlTrainId = Object.keys(game.trainsets).find((id) => id !== kajjTrainId)!;
  game = createRouteAction(game, {
    name: 'Commuter Line Bogor',
    fromId: 'JAKK',
    toId: 'TEB',
    serviceType: 'commuter',
    fares: { economy: 5000, executive: 5000, luxury: 5000 },
  });
  const krlRouteId = Object.keys(game.routes).find((id) => id !== kajjRouteId)!;
  game = updateRouteScheduleAction(game, krlRouteId, {
    firstDepartureMin: 300,
    returnDepartureMin: 340,
    tripsPerDay: 8,
    headwayMin: 30,
    configured: true,
  });
  game = assignTrainsetToRouteAction(game, krlTrainId, krlRouteId, undefined, 'manual', undefined, true);

  return { game, kajjTrainId, krlTrainId };
}

describe('OpsTickerBar running text rules', () => {
  it('excludes KRL/Commuter Line schedules & consists and runs at a calm, uncapped reading speed', () => {
    const { game } = makeTickerTestGame();
    const model = buildOpsTickerModel(game);

    expect(model.hasPlh).toBe(false);
    const joined = model.items.map((it) => it.text).join(' | ');
    expect(joined).toContain('Argo Parahyangan');
    expect(joined).not.toContain('KRL Bogor Express');
    expect(joined).not.toContain('Commuter Line Bogor');
    expect(model.durationSec).toBeGreaterThanOrEqual(32);

    // Ensure duration scales proportionally for large mainline fleets without speeding up at 90s cap
    const bigGame = structuredClone(game);
    const baseTrain = Object.values(bigGame.trainsets).find((t) => t.locoSpecId === 'CC206')!;
    for (let i = 0; i < 20; i++) {
      bigGame.trainsets[`EXTRA_${i}`] = {
        ...baseTrain,
        id: `EXTRA_${i}`,
        code: `KA ${100 + i}`,
        name: `Argo Ekspres ${i}`,
        status: 'running',
      };
    }
    const bigModel = buildOpsTickerModel(bigGame);
    expect(bigModel.durationSec).toBeGreaterThan(95);
  });

  it('prioritizes PLH alerts at the very front of the ticker and switches badge to PLH DARURAT', () => {
    const { game, kajjTrainId } = makeTickerTestGame();
    game.trackHazards = {
      HZ_PLH_1: {
        id: 'HZ_PLH_1',
        kind: 'derailment',
        segmentIds: ['SEG_GMR_GDD'],
        title: 'Anjlokan KA di Petak Gambir–Gondangdia',
        summary: 'Jalur terhalang evakuasi',
        createdAtSimSec: game.simTimeSec,
        totalWorkSimSec: 7200,
        remainingWorkSimSec: 7200,
        assignedRescueIds: [],
        resolved: false,
      },
    };
    game.accidentIncidents = [
      {
        id: 'ACC_1',
        kind: 'derailment',
        trainsetId: kajjTrainId,
        trainName: 'KA 1 Argo Parahyangan',
        segmentId: 'SEG_GMR_GDD',
        occurredAtSimSec: game.simTimeSec,
        passengersAboard: 120,
        passengerCasualties: 2,
        crewCasualties: 0,
        driverSurvived: true,
        totalCasualties: 2,
        compensationPaid: false,
        compensationAmount: 50_000_000,
        repPenaltyApplied: 5,
      },
    ];

    const model = buildOpsTickerModel(game);
    expect(model.hasPlh).toBe(true);
    expect(model.items[0].tone).toBe('plh');
    expect(model.items[0].text).toContain('PLH ANJLOKAN');
    expect(model.items[1].tone).toBe('plh');
    expect(model.items[1].text).toContain('Anjlokan KA di Petak Gambir–Gondangdia');

    const store = {
      game,
      activePanel: null,
      setActivePanel: vi.fn(),
      openDepotHub: vi.fn(),
      setSelectedTrainId: vi.fn(),
      setFollowTrainId: vi.fn(),
    } as unknown as ReturnType<typeof useGameStore.getState>;
    vi.mocked(useGameStore).mockImplementation((select) => select(store));

    const html = renderToStaticMarkup(<OpsTickerBar />);
    expect(html).toContain('PLH DARURAT');
    expect(html).toContain('has-plh');
    expect(html).not.toContain('Commuter Line Bogor');
  });
});
