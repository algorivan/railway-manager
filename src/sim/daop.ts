import type { GameState, Station } from './types';

/**
 * Data stasiun memakai beberapa nama untuk Daerah Operasi yang sama, misalnya "Barat I" dan
 * "Jakarta I". Yang dibandingkan hanya angka Romawinya.
 */
const ROMAN_DAOP: Readonly<Record<string, number>> = {
  I: 1,
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
  VII: 7,
  VIII: 8,
  IX: 9,
};

const DAOP_CITY: Readonly<Record<number, string>> = {
  1: 'Jakarta',
  2: 'Bandung',
  3: 'Cirebon',
  4: 'Semarang',
  5: 'Purwokerto',
  6: 'Yogyakarta',
  7: 'Madiun',
  8: 'Surabaya',
  9: 'Jember',
};

export const DAOP_COUNT = 9;

export function getDaopNumber(station: Pick<Station, 'daop'> | undefined): number | null {
  const roman = station?.daop?.trim().split(/\s+/).pop() ?? '';
  return ROMAN_DAOP[roman] ?? null;
}

export function getDaopLabel(daop: number): string {
  return `Daop ${daop} ${DAOP_CITY[daop] ?? ''}`.trim();
}

/** Daop yang sudah punya stasiun terbuka, urut dari barat */
export function getOpenDaops(state: Pick<GameState, 'stations'>): number[] {
  const open = new Set<number>();
  for (const station of Object.values(state.stations)) {
    if (!station.unlocked || station.isJunctionNode) continue;
    const daop = getDaopNumber(station);
    if (daop !== null) open.add(daop);
  }
  return [...open].sort((a, b) => a - b);
}
