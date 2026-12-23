// True Web Mercator projection for Pulau Jawa
// Aligns real GPS station & waypoint coordinates pixel-for-pixel with crisp OpenStreetMap / CartoDB tiles!

export const WORLD_WIDTH = 3600;
export const WORLD_HEIGHT = 1650;

const MIN_LNG = 105.4;
const MAX_LNG = 114.95;
const MAX_LAT = -5.65; // North Java Sea

const PAD_X = 240;
const PAD_Y = 230;

export function lngToMercatorX(lng: number): number {
  return (lng + 180) / 360;
}

export function latToMercatorY(lat: number): number {
  const clamped = Math.max(-85.0511, Math.min(85.0511, lat));
  const rad = (clamped * Math.PI) / 180;
  return (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2;
}

const MX_ORIGIN = lngToMercatorX(MIN_LNG);
const MY_ORIGIN = latToMercatorY(MAX_LAT);

/** World-space pixels per 1.0 unit of normalized Web Mercator coordinate [0..1] */
export const WORLD_MERCATOR_SCALE =
  (WORLD_WIDTH - PAD_X * 2) / (lngToMercatorX(MAX_LNG) - MX_ORIGIN);

export interface IsoPoint {
  x: number;
  y: number;
}

/**
 * Projects Java GPS (lat, lng) into exact Web Mercator world coordinates.
 * Guarantees pixel-perfect alignment with OpenStreetMap / CartoDB raster tiles at all zoom levels (up to 8x+).
 */
export function geoToIso(lat: number, lng: number): IsoPoint {
  const mx = lngToMercatorX(lng);
  const my = latToMercatorY(lat);
  return {
    x: PAD_X + (mx - MX_ORIGIN) * WORLD_MERCATOR_SCALE,
    y: PAD_Y + (my - MY_ORIGIN) * WORLD_MERCATOR_SCALE,
  };
}

/** Inverse transform: world pixel -> normalized Web Mercator [0..1] */
export function worldToMercator(wx: number, wy: number): { mx: number; my: number } {
  return {
    mx: (wx - PAD_X) / WORLD_MERCATOR_SCALE + MX_ORIGIN,
    my: (wy - PAD_Y) / WORLD_MERCATOR_SCALE + MY_ORIGIN,
  };
}

/** Exact inverse of `geoToIso`: world pixel -> geographic GPS coordinates (lat, lng) */
export function isoToGeo(wx: number, wy: number): { lat: number; lng: number } {
  const { mx, my } = worldToMercator(wx, wy);
  const lng = mx * 360 - 180;
  const n = Math.PI - 2 * Math.PI * my;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return {
    lat: Number(lat.toFixed(5)),
    lng: Number(lng.toFixed(5)),
  };
}

/** Exact world rectangle for a standard slippy map tile (z, tx, ty) */
export function tileToWorldRect(
  z: number,
  tx: number,
  ty: number
): { x: number; y: number; size: number } {
  const n = Math.pow(2, z);
  const size = WORLD_MERCATOR_SCALE / n;
  return {
    x: PAD_X + (tx / n - MX_ORIGIN) * WORLD_MERCATOR_SCALE,
    y: PAD_Y + (ty / n - MY_ORIGIN) * WORLD_MERCATOR_SCALE,
    size,
  };
}

/**
 * Simplified authentic coastline polygon of Pulau Jawa (lat/lng pairs) — instant vector fallback underneath OSM tiles
 */
export const JAVA_ISLAND_POLYGON: Array<[number, number]> = [
  [-5.92, 105.92], // Merak / Banten NW
  [-6.02, 106.35],
  [-6.09, 106.84], // Jakarta Bay
  [-6.04, 107.18],
  [-6.26, 107.75], // Indramayu West
  [-6.28, 108.32], // Indramayu Cape
  [-6.72, 108.62], // Cirebon Coast
  [-6.83, 109.15], // Tegal
  [-6.87, 109.68], // Pekalongan
  [-6.92, 110.42], // Semarang
  [-6.62, 110.72], // Jepara / Muria Peninsula
  [-6.64, 111.15],
  [-6.78, 111.65], // Rembang / Tuban
  [-6.96, 112.48], // Gresik
  [-7.22, 112.82], // Surabaya Strait
  [-7.55, 112.92], // Pasuruan
  [-7.74, 113.52], // Probolinggo
  [-7.71, 114.22], // Situbondo
  [-7.92, 114.45], // Banyuwangi North
  [-8.48, 114.42], // Blambangan SE
  [-8.46, 113.65], // Jember South
  [-8.34, 112.68], // Malang South
  [-8.26, 111.62], // Tulungagung / Pacitan
  [-8.16, 110.65], // Gunungkidul
  [-7.92, 110.12], // Yogyakarta South
  [-7.76, 109.02], // Cilacap
  [-7.68, 108.42], // Pangandaran
  [-7.48, 107.45], // Garut / Cianjur South
  [-7.08, 106.45], // Pelabuhan Ratu
  [-6.82, 105.58], // Ujung Kulon
  [-6.35, 105.82], // Anyer
];

/** Iconic Java Volcanoes rendered as subtle landmarks in offline fallback */
export const JAVA_VOLCANOES: Array<{ name: string; lat: number; lng: number; scale: number }> = [
  { name: 'Gn. Salak', lat: -6.71, lng: 106.73, scale: 0.9 },
  { name: 'Gn. Tangkuban Perahu', lat: -6.76, lng: 107.61, scale: 1.05 },
  { name: 'Gn. Ciremai', lat: -6.89, lng: 108.4, scale: 1.15 },
  { name: 'Gn. Slamet', lat: -7.24, lng: 109.21, scale: 1.25 },
  { name: 'Gn. Merapi', lat: -7.54, lng: 110.44, scale: 1.2 },
  { name: 'Gn. Lawu', lat: -7.62, lng: 111.19, scale: 1.1 },
  { name: 'Gn. Arjuno', lat: -7.73, lng: 112.58, scale: 1.05 },
  { name: 'Gn. Semeru', lat: -8.11, lng: 112.92, scale: 1.35 },
  { name: 'Gn. Ijen', lat: -8.06, lng: 114.24, scale: 1.05 },
];
