import { CARRIAGE_CATALOG } from './javaData';
import type { Route, RouteFinanceDay, ServiceClass, Trainset } from './types';

/** Kelas kursi sebuah trainset. Rangkaian campuran masuk ke keduanya. */
type Consist = Pick<Trainset, 'carriageSpecIds'>;

export const hasEconomySeats = (train: Consist): boolean =>
  train.carriageSpecIds.some((id) => CARRIAGE_CATALOG[id]?.role === 'economy');

export const isExecutiveCar = (id: string): boolean => {
  const role = CARRIAGE_CATALOG[id]?.role;
  return role === 'executive' || role === 'luxury';
};

export const hasExecutiveSeats = (train: Consist): boolean => train.carriageSpecIds.some(isExecutiveCar);

/** Nomor hari permainan, mulai dari 1 */
export const getSimDay = (simTimeSec: number): number => Math.floor(simTimeSec / 86_400) + 1;

type ClassesToday = Route['todayClasses'];
const EMPTY_CLASS = { seatKm: 0, filledSeatKm: 0, trainIds: [] };

/** Menambah kursi-km satu petak ke catatan hari ini */
export function addClassLeg(
  classes: ClassesToday,
  seats: { economySeats: number; executiveSeats: number; luxurySeats: number },
  boarded: { economyBoarded: number; executiveBoarded: number; luxuryBoarded: number },
  distanceKm: number
): ClassesToday {
  const add = (cls: ServiceClass, seatCount: number, passengers: number): ClassesToday => {
    if (seatCount <= 0) return {};
    const today = classes?.[cls] ?? EMPTY_CLASS;
    return {
      [cls]: {
        ...today,
        seatKm: today.seatKm + seatCount * distanceKm,
        filledSeatKm: today.filledSeatKm + passengers * distanceKm,
      },
    };
  };
  return {
    ...classes,
    ...add('economy', seats.economySeats, boarded.economyBoarded),
    ...add('executive', seats.executiveSeats + seats.luxurySeats, boarded.executiveBoarded + boarded.luxuryBoarded),
  };
}

/** Mencatat trainset yang baru menuntaskan trip */
export function addClassTrip(classes: ClassesToday, train: Trainset): ClassesToday {
  const add = (cls: ServiceClass, hasSeats: boolean): ClassesToday => {
    const today = classes?.[cls] ?? EMPTY_CLASS;
    if (!hasSeats || today.trainIds.includes(train.id)) return {};
    return { [cls]: { ...today, trainIds: [...today.trainIds, train.id] } };
  };
  return {
    ...classes,
    ...add('economy', hasEconomySeats(train)),
    ...add('executive', hasExecutiveSeats(train)),
  };
}

/** Ringkasan per kelas untuk riwayat harian */
export function closeClassDay(classes: ClassesToday): RouteFinanceDay['classes'] {
  if (!classes) return undefined;
  return Object.fromEntries(
    Object.entries(classes).map(([cls, c]) => [
      cls,
      { trains: c.trainIds.length, loadPct: c.seatKm > 0 ? Math.round((c.filledSeatKm / c.seatKm) * 100) : 0 },
    ])
  );
}
