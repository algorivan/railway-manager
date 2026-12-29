import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { getRecommendedFares } from '../sim/economy';
import {
  assignTrainsetToRouteAction,
  buyFuelAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  updateRouteScheduleAction,
} from '../sim/engine';
import { computeStationTimetable } from '../sim/engine';
import { useGameStore } from '../store/useGameStore';
import { RoutePanel } from './RoutePanel';
import { StationScheduleModal, StationSideDrawer } from './StationSideDrawer';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

function makeBaseGame() {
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
  game = buyFuelAction(game, 10_000);
  game = buyTrainsetAction(game, {
    name: 'Rangkaian Satu',
    livery: 'modern',
    locoSpecId: 'CC206',
    carriageSpecIds: ['K1_EXEC', 'P_POWER'],
  });
  game = createRouteAction(game, {
    name: 'Argo Parahyangan',
    fromId: 'GMR',
    toId: 'BD',
    fares: getRecommendedFares(175),
  });
  const routeId = Object.keys(game.routes)[0];
  game = updateRouteScheduleAction(game, routeId, {
    firstDepartureMin: 510, // 08:30
    returnDepartureMin: 720, // 12:00
    tripsPerDay: 2,
    headwayMin: 180,
    configured: true,
  });
  game.simTimeSec = 8 * 3600 + 21 * 60; // 08:21
  return { game, routeId, trainId: Object.keys(game.trainsets)[0] };
}

it('renders station identity, peron/jalur controls, Depo singgah, departure board, and Details/Koridor actions', () => {
  const { game: baseGame, routeId, trainId } = makeBaseGame();
  const game = assignTrainsetToRouteAction(
    baseGame,
    trainId,
    routeId,
    { slotId: 'out_1', direction: 1, tripNo: 1, departureMin: 510 },
    'manual',
    undefined,
    true
  );

  // Add a second route with no trainset so CANCELED also appears on the board
  const gameWithCanceled = createRouteAction(game, {
    name: 'Mataram',
    fromId: 'GMR',
    toId: 'BD',
    fares: getRecommendedFares(175),
  });
  const secondRouteId = Object.keys(gameWithCanceled.routes).find((id) => id !== routeId)!;
  const finalGame = updateRouteScheduleAction(gameWithCanceled, secondRouteId, {
    firstDepartureMin: 530, // 08:50
    returnDepartureMin: 740,
    tripsPerDay: 1,
    headwayMin: 240,
    configured: true,
  });
  finalGame.simTimeSec = 8 * 3600 + 21 * 60; // 08:21
  finalGame.trainsets[trainId].status = 'waiting_signal';
  finalGame.trainsets[trainId].delayMin = 12;

  const store = {
    game: finalGame,
    activePanel: null,
    selectedStationId: 'GMR',
  } as ReturnType<typeof useGameStore.getState>;
  vi.mocked(useGameStore).mockImplementation((select) => select(store));

  const markup = renderToStaticMarkup(<StationSideDrawer />);
  expect(markup.match(/<section /g)).toHaveLength(3);
  expect(markup).toContain('<h2>Jakarta Gambir</h2>');
  expect(markup).toContain('Stasiun Besar');
  expect(markup).toContain('Informasi Keberangkatan KA');
  expect(markup).toContain('08:21');
  expect(markup).toContain('PERON');
  // Jakarta Gambir is fixed at 4 tracks (no depot, max 4/4) -> shows no-depot note & remote Depo JNG!
  expect(markup).toContain('tanpa depo');
  expect(markup).toContain('DEPO PENYIMPANAN: DEPO JNG');
  expect(markup).toContain('Argo Parahyangan');
  expect(markup).toContain('Mataram');
  expect(markup).toContain('DELAY');
  expect(markup).toContain('+12m');
  expect(markup).toContain('BATAL');
  expect(markup).toContain('TEPAT');
  expect(markup).toContain('Lihat Stasiun');
  expect(markup).not.toContain('Lihat Stasiun 3D');
  expect(markup).toContain('Details');
  expect(markup).toContain('Koridor');

  // Expandable Besar hub (Bandung) shows +1 Peron upgrade button cleanly
  vi.mocked(useGameStore).mockImplementation((select) =>
    select({ ...store, selectedStationId: 'BD' })
  );
  const bdMarkup = renderToStaticMarkup(<StationSideDrawer />);
  expect(bdMarkup).toContain('+1 Peron');

  // Stations without a 3D model of their own do not offer the 3D view
  vi.mocked(useGameStore).mockImplementation((select) =>
    select({ ...store, selectedStationId: 'CN' })
  );
  const cnMarkup = renderToStaticMarkup(<StationSideDrawer />);
  expect(cnMarkup).toContain('Details');
  expect(cnMarkup).not.toContain('Lihat Stasiun');

  // Verify Full Station Schedule Modal (Details) renders all trains passing through the station
  const fullBoard = computeStationTimetable(finalGame, 'GMR');
  const modalMarkup = renderToStaticMarkup(
    <StationScheduleModal
      station={finalGame.stations['GMR']}
      clockDay={1}
      clockHHMM="08:21"
      events={fullBoard.scheduledEvents}
      onClose={() => {}}
      onSelectTrain={() => {}}
    />
  );
  expect(modalMarkup).toContain('Semua (6)');
  expect(modalMarkup).toContain('Berangkat (3)');
  expect(modalMarkup).toContain('Tiba (3)');
  expect(modalMarkup).toContain('KA 1');
  expect(modalMarkup).toContain('KA 2');
  expect(modalMarkup).toContain('AKHIR');
  expect(modalMarkup).toContain('Jalur');
});

it('opens RoutePanel directly on the Koridor (network) tab when routeInitialTab is network', () => {
  const { game } = makeBaseGame();
  const store = {
    game,
    activePanel: 'routes',
    routeInitialTab: 'network',
    routeDraftFromId: null,
    routeDraftIdleTrainId: null,
    clearRouteInitialTab: vi.fn(),
    clearRouteDraftFromId: vi.fn(),
  } as unknown as ReturnType<typeof useGameStore.getState>;
  vi.mocked(useGameStore).mockImplementation((select) => select(store));

  const markup = renderToStaticMarkup(<RoutePanel />);
  expect(markup).toMatch(/class="tab-btn active"[^>]*>Koridor<\/button>/);
  expect(markup).toContain('EKSPEDISI LINTAS JAWA');
});
