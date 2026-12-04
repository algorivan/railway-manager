import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  assignTrainsetToRouteAction,
  buyTrainsetAction,
  createNewGame,
  createRouteAction,
  updateRouteScheduleAction,
} from '../sim/engine';
import { searchTravelinTickets } from '../sim/travelinSearch';
import type { CompanyProfile } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { TravelinApp } from './TravelinApp';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

const TEST_COMPANY: CompanyProfile = {
  name: 'PT Sepur Ekspres',
  code: 'SEP',
  primaryColor: '#005A9C',
  accentColor: '#EC7D00',
  tempoMode: 'realistic',
  startingHub: 'west',
  createdAtRealMs: 1_700_000_000_000,
};

function bindMockStore() {
  const storeObj = {
    openRouteBuilderFromStation: vi.fn(),
    openRoutePanelTab: vi.fn(),
    setSelectedTrainId: vi.fn(),
    setFollowTrainId: vi.fn(),
  };
  vi.mocked(useGameStore).mockImplementation(
    ((selector?: (s: Record<string, unknown>) => unknown) =>
      selector ? selector(storeObj) : storeObj) as never
  );
}

describe('Travelin! KAI Access Phone Booking App', () => {
  it('finds live GAPEKA schedules and exact class fares for end-to-end & intermediate station trips', () => {
    let state = createNewGame(TEST_COMPANY);
    state = buyTrainsetAction(state, {
      name: 'KA Argo Parahyangan 1',
      livery: 'stainless',
      locoSpecId: 'CC203',
      carriageSpecIds: ['K3_STD', 'K3_STD', 'K1_EXEC', 'M1_DINING', 'P_POWER'],
    });
    const trainId = Object.keys(state.trainsets)[0];

    state = createRouteAction(state, {
      name: 'Argo Parahyangan',
      fromId: 'GMR',
      toId: 'BD',
      fares: { economy: 120_000, executive: 220_000, luxury: 450_000 },
    });
    const routeId = Object.keys(state.routes)[0];
    state = updateRouteScheduleAction(state, routeId, {
      firstDepartureMin: 390, // 06:30
      returnDepartureMin: 600, // 10:00
      tripsPerDay: 2,
      headwayMin: 360,
      configured: true,
    });
    state = assignTrainsetToRouteAction(state, trainId, routeId);

    // 1. End-to-end GMR -> BD (2x outbound departures)
    const outbound = searchTravelinTickets(state, 'GMR', 'BD', 'all');
    expect(outbound).toHaveLength(2);
    expect(outbound[0].routeName).toBe('Argo Parahyangan');
    expect(outbound[0].departureHHMM).toBe('06:30');
    expect(outbound[0].status).toBe('available');
    expect(outbound[0].hasDining).toBe(true);
    expect(outbound[0].fareOptions.map((f) => f.shortCode)).toEqual(['EKO', 'EKS']);
    expect(outbound[0].lowestPrice).toBe(120_000);

    // 2. Return direction BD -> GMR
    const ret = searchTravelinTickets(state, 'BD', 'GMR', 'executive');
    expect(ret).toHaveLength(2);
    expect(ret[0].lowestPrice).toBe(220_000);

    // 3. Intermediate sub-trip (GMR -> PWK) served by the same route
    const subtrip = searchTravelinTickets(state, 'GMR', 'PWK', 'all');
    expect(subtrip).toHaveLength(2);
    expect(subtrip[0].distanceKm).toBeLessThan(outbound[0].distanceKm);
    expect(subtrip[0].lowestPrice).toBeLessThanOrEqual(120_000);
  });

  it('renders KAI Access Travelin! booking screen with live routes and ticket prices', () => {
    bindMockStore();
    let state = createNewGame(TEST_COMPANY);
    state = buyTrainsetAction(state, {
      name: 'KA Parahyangan 1',
      livery: 'modern',
      locoSpecId: 'CC201',
      carriageSpecIds: ['K3_STD', 'K1_EXEC', 'P_POWER'],
    });
    const trainId = Object.keys(state.trainsets)[0];
    state = createRouteAction(state, {
      name: 'Argo Parahyangan',
      fromId: 'GMR',
      toId: 'BD',
      fares: { economy: 115_000, executive: 210_000, luxury: 420_000 },
    });
    const routeId = Object.keys(state.routes)[0];
    state = assignTrainsetToRouteAction(state, trainId, routeId);

    const html = renderToStaticMarkup(
      <TravelinApp game={state} onBack={() => {}} onMinimize={() => {}} />
    );
    expect(html).toContain('Travelin!');
    expect(html).toContain('Argo Parahyangan');
    expect(html).toContain('TERSEDIA');
    expect(html).toContain('115.000');
    expect(html).toContain('GMR');
    expect(html).toContain('BD');
  });
});
