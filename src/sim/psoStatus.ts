import { evaluateContractConsistOrder } from './economy';
import { getTrainAssignedRouteIds, requiresInitialGapeka } from './engine';
import type { GameState, PsoContract, Route } from './types';

export type PsoBlockerId = 'station' | 'route' | 'schedule' | 'train' | 'fare' | 'consist' | 'otp';

export interface PsoBlocker {
  id: PsoBlockerId;
  label: string;
  routeId?: string;
}

const rupiah = (value: number) => `Rp ${value.toLocaleString('id-ID')}`;

export function servesPsoEnds(route: Pick<Route, 'stationIds'>, contract: PsoContract): boolean {
  if (contract.anyRoute) return true;
  const from = route.stationIds[0];
  const to = route.stationIds[route.stationIds.length - 1];
  return (
    (from === contract.fromId && to === contract.toId) || (from === contract.toId && to === contract.fromId)
  );
}

/**
 * Alasan trip belum dihitung untuk sebuah PSO, dari yang harus dibereskan lebih dulu.
 * Kosong berarti trip berikutnya sudah dihitung. Syaratnya sama dengan yang dipakai engine.
 */
export function getPsoBlocker(state: GameState, contract: PsoContract): PsoBlocker | null {
  const name = (id: string) => state.stations[id]?.name ?? id;
  const locked = contract.anyRoute
    ? undefined
    : [contract.fromId, contract.toId].find((id) => !state.stations[id]?.unlocked);
  if (locked) return { id: 'station', label: `Stasiun ${name(locked)} belum terbuka` };
  const routes = Object.values(state.routes).filter(
    (r) => r.active && (r.serviceType ?? 'passenger') === 'passenger' && servesPsoEnds(r, contract)
  );
  if (routes.length === 0) {
    return {
      id: 'route',
      label: contract.anyRoute
        ? 'Belum ada relasi penumpang'
        : `Belum ada relasi ${name(contract.fromId)}–${name(contract.toId)}`,
    };
  }
  const trains = Object.values(state.trainsets);
  const found = routes.map((route): PsoBlocker | null => {
    const assigned = trains.filter((t) => getTrainAssignedRouteIds(t).includes(route.id));
    if (requiresInitialGapeka(route)) return { id: 'schedule', label: 'Jadwal relasinya belum disimpan', routeId: route.id };
    if (assigned.length === 0) return { id: 'train', label: 'Relasinya belum punya kereta', routeId: route.id };
    const order = contract.consistOrder;
    if (
      order &&
      !assigned.some((t) => evaluateContractConsistOrder(t.locoSpecId, t.carriageSpecIds, order).isCompliant)
    ) {
      return { id: 'consist', label: 'Rangkaiannya belum sesuai pesanan', routeId: route.id };
    }
    if (route.fares.economy > contract.maxEconomyFare) {
      return {
        id: 'fare',
        label: `Tarif ekonomi ${rupiah(route.fares.economy)}, batasnya ${rupiah(contract.maxEconomyFare)}`,
        routeId: route.id,
      };
    }
    return null;
  });
  if (found.some((blocker) => blocker === null)) {
    return state.otpPercent >= contract.minOtpPercent
      ? null
      : {
          id: 'otp',
          label: `OTP ${Math.round(state.otpPercent)}%, minimalnya ${contract.minOtpPercent}%`,
        };
  }
  const order: PsoBlockerId[] = ['fare', 'consist', 'train', 'schedule'];
  return found.sort((a, b) => order.indexOf(a!.id) - order.indexOf(b!.id))[0];
}
