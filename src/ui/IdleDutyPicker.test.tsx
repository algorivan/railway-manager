import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { getRecommendedFares } from '../sim/economy';
import {
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  cheatUnlockAllNetworkAction,
  createNewGame,
  createRouteAction,
  updateRouteScheduleAction,
} from '../sim/engine';
import { useGameStore } from '../store/useGameStore';
import { IdleDutyPicker } from './IdleDutyPicker';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

it('lists idle duty routes from BOTH origin and terminus stations without slicing off terminus routes', () => {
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
  game = cheatUnlockAllNetworkAction(game);
  game = { ...game, cash: 50_000_000_000, tutorialStep: 'done' };
  game = buyFuelAction(game, 50_000);

  // Create 7 West Java routes first (previously .slice(0, 6) hid East Java terminus routes!)
  for (let i = 1; i <= 7; i++) {
    game = createRouteAction(game, {
      name: `KA Jabar ${i}`,
      fromId: 'GMR',
      toId: 'BD',
      fares: getRecommendedFares(175),
    });
  }
  // Create unrelated Central Java route (should NOT appear for GMR <-> ML train)
  game = createRouteAction(game, {
    name: 'KA Semarang Lokal',
    fromId: 'SMT',
    toId: 'SLO',
    fares: getRecommendedFares(110),
  });
  // Create East Java terminus route at ML (MUST appear!)
  game = createRouteAction(game, {
    name: 'KA Malang Surabaya',
    fromId: 'ML',
    toId: 'SGU',
    fares: getRecommendedFares(95),
  });
  const mlRouteId = Object.values(game.routes).find((r) => r.name === 'KA Malang Surabaya')!.id;
  game = updateRouteScheduleAction(game, mlRouteId, {
    firstDepartureMin: 8 * 60,
    returnDepartureMin: 10 * 60 + 30,
    tripsPerDay: 1,
    headwayMin: 360,
    configured: true,
  });

  // Primary Gajayana route GMR <-> ML
  game = createRouteAction(game, {
    name: 'KA Gajayana',
    fromId: 'ML',
    toId: 'GMR',
    fares: getRecommendedFares(900),
  });
  const gajId = Object.values(game.routes).find((r) => r.name === 'KA Gajayana')!.id;
  game = updateRouteScheduleAction(game, gajId, {
    firstDepartureMin: 18 * 60,
    returnDepartureMin: 24 * 60 + 18 * 60,
    tripsPerDay: 1,
    headwayMin: 1440,
    configured: true,
  });

  game = buyTrainsetAction(game, {
    name: 'Gajayana 1',
    livery: 'stainless',
    locoSpecId: 'CC206',
    carriageSpecIds: ['K1_EXEC', 'P_POWER'],
  });
  const trainId = Object.keys(game.trainsets)[0];
  game = assignTrainsetToRouteAction(
    game,
    trainId,
    gajId,
    { slotId: 'out_1', direction: 1, tripNo: 1, departureMin: 18 * 60 },
    'manual'
  );

  const store = {
    game,
    addRouteToTrainsetRoster: vi.fn(),
    adaptRouteForIdleTrain: vi.fn(),
    removeRouteFromTrainsetRoster: vi.fn(),
    openRouteBuilderFromStation: vi.fn(),
  } as unknown as ReturnType<typeof useGameStore.getState>;
  vi.mocked(useGameStore).mockImplementation((select) => select(store));

  const markup = renderToStaticMarkup(<IdleDutyPicker game={game} train={game.trainsets[trainId]} />);
  expect(markup).toContain('KA Malang Surabaya');
  expect(markup).toContain('KA Jabar 1');
  expect(markup).not.toContain('KA Semarang Lokal');
  expect(markup).toContain('+ Relasi ML');
  expect(markup).toContain('+ Relasi GMR');
});
