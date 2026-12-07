import {
  classifyStationArchetype,
  getContextualTimeDemand,
  getReputationDemandMultiplier,
  getStationDailyDemandByClass,
} from './economy';
import type { GameState, Station } from './types';

const DAY_SEC = 86_400;

export function getCorridorDemandWeight(station: Station, isEndpoint: boolean): number {
  if (isEndpoint) return 0.22;
  if (station.stationClass === 'besar') return 0.14;
  return station.stationClass === 'menengah' ? 0.12 : 0.1;
}

export interface DemandHistoryPoint {
  day: number;
  economy: number;
  executive: number;
  luxury: number;
  total: number;
  source: 'baseline' | 'estimated' | 'saved' | 'today';
}

export function getDailyDemandHistory(
  game: Pick<GameState, 'simTimeSec' | 'reputation' | 'finance' | 'stations'>,
  stationIds: string[],
  scope: 'station' | 'corridor',
): DemandHistoryPoint[] {
  const today = Math.floor(game.simTimeSec / DAY_SEC) + 1;
  const closingReputations = new Map(game.finance.dailyHistory?.map((snapshot) => [snapshot.day, snapshot.demandReputation]));
  const stations = Array.from(new Set(stationIds)).flatMap((id) => {
    const station = game.stations[id];
    if (!station) return [];
    const isEndpoint = id === stationIds[0] || id === stationIds.at(-1);
    return [{
      base: getStationDailyDemandByClass(station),
      archetype: classifyStationArchetype(station),
      weight: scope === 'corridor' ? getCorridorDemandWeight(station, isEndpoint) : 1,
    }];
  });

  return Array.from({ length: 7 }, (_, index) => {
    const day = today - 6 + index;
    const savedReputation = closingReputations.get(day);
    const reputation = savedReputation ?? game.reputation;
    const weekday = ((day - 1) % 7 + 7) % 7;
    const dayCurve = new Map<string, number>();
    const repEco = getReputationDemandMultiplier(reputation, 'economy');
    const repExec = getReputationDemandMultiplier(reputation, 'executive');
    const repLux = getReputationDemandMultiplier(reputation, 'luxury');
    let economy = 0;
    let executive = 0;
    let luxury = 0;

    for (const { base, archetype, weight } of stations) {
      let dailyMultiplier = dayCurve.get(archetype);
      if (dailyMultiplier === undefined) {
        let hourlyTotal = 0;
        for (let hour = 0; hour < 24; hour++) {
          const context = getContextualTimeDemand(weekday * DAY_SEC + hour * 3600, archetype);
          hourlyTotal += context.timeMultiplier * context.dayOfWeekMultiplier;
        }
        dailyMultiplier = hourlyTotal / 24;
        dayCurve.set(archetype, dailyMultiplier);
      }
      economy += Math.round(base.economy * weight * dailyMultiplier * repEco);
      executive += Math.round(base.executive * weight * dailyMultiplier * repExec);
      luxury += Math.round(base.luxury * weight * dailyMultiplier * repLux);
    }

    const source = day === today ? 'today' : day < 1 ? 'baseline' : savedReputation === undefined ? 'estimated' : 'saved';
    return { day, economy, executive, luxury, total: economy + executive + luxury, source };
  });
}
