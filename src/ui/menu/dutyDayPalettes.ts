export type DioramaTheme = 'dusk' | 'morning' | 'night';
/** 'auto' follows the clock on the player's device */
export type DioramaThemeSetting = 'auto' | DioramaTheme;

export interface DutyPalette {
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  sun: string;
  sunGlow: readonly [number, number, number];
  cloud: string;
  farRidge: string;
  midRidge: string;
  nearHill: string;
  field: string;
  fieldDeep: string;
  foliage: string;
  house: string;
  lamp: string;
  ballast: string;
  ballastDeep: string;
  sleeper: string;
  rail: string;
  steel: string;
  platform: string;
  platformEdge: string;
  roof: string;
  ground: string;
  groundDeep: string;
  water: string;
  /** Laid over the train sprites so they sit in the scene light */
  trainTint: string;
  /** Same idea for the station and depot drawings, which are painted in daylight colours */
  buildingTint: string;
  /** Strength of headlights, lamps and signal halos (0..1) */
  glow: number;
  stars: number;
}

export const DUTY_PALETTES: Record<DioramaTheme, DutyPalette> = {
  morning: {
    skyTop: '#2f7fc1',
    skyMid: '#8cc4ea',
    skyHorizon: '#fdebc8',
    sun: '#fff6d8',
    sunGlow: [255, 240, 196],
    cloud: 'rgba(255, 255, 255, 0.72)',
    farRidge: '#8fb2cf',
    midRidge: '#5f93a8',
    nearHill: '#4c8a72',
    field: '#7fb069',
    fieldDeep: '#5c9257',
    foliage: '#2f6b4a',
    house: '#d98a55',
    lamp: 'rgba(255, 236, 190, 0.5)',
    ballast: '#8b8f98',
    ballastDeep: '#6c717c',
    sleeper: '#5a5f69',
    rail: '#f4f7fb',
    steel: '#6d8296',
    platform: '#d9d4c7',
    platformEdge: '#f2b233',
    roof: '#1f5c8f',
    ground: '#4d7a4a',
    groundDeep: '#2f5437',
    water: '#5fa3c9',
    trainTint: 'rgba(255, 244, 220, 0.03)',
    buildingTint: 'rgba(255, 236, 200, 0.05)',
    glow: 0.25,
    stars: 0,
  },
  dusk: {
    skyTop: '#13294f',
    skyMid: '#5b4a7a',
    skyHorizon: '#f7a35c',
    sun: '#ffe3ab',
    sunGlow: [255, 196, 120],
    cloud: 'rgba(255, 190, 150, 0.32)',
    farRidge: '#5a4a78',
    midRidge: '#3b3a66',
    nearHill: '#2a3557',
    field: '#33506a',
    fieldDeep: '#243c57',
    foliage: '#16283f',
    house: '#5a4258',
    lamp: 'rgba(255, 206, 122, 0.95)',
    ballast: '#4a4d5c',
    ballastDeep: '#353949',
    sleeper: '#2a2d3b',
    rail: '#ffd9ae',
    steel: '#46587a',
    platform: '#6d6a78',
    platformEdge: '#e0952c',
    roof: '#17406b',
    ground: '#1d3046',
    groundDeep: '#0f1c2e',
    water: '#6b5f86',
    trainTint: 'rgba(70, 34, 60, 0.1)',
    buildingTint: 'rgba(44, 24, 66, 0.4)',
    glow: 0.8,
    stars: 0.3,
  },
  night: {
    skyTop: '#050b19',
    skyMid: '#0e1d3a',
    skyHorizon: '#24406b',
    sun: '#e6eeff',
    sunGlow: [120, 160, 220],
    cloud: 'rgba(148, 170, 210, 0.14)',
    farRidge: '#152546',
    midRidge: '#101c37',
    nearHill: '#0d182d',
    field: '#13243a',
    fieldDeep: '#0d1a2c',
    foliage: '#081222',
    house: '#1c2740',
    lamp: 'rgba(255, 205, 110, 1)',
    ballast: '#2b3140',
    ballastDeep: '#1e2330',
    sleeper: '#171b26',
    rail: '#a9c4ea',
    steel: '#2c3d5a',
    platform: '#3a4152',
    platformEdge: '#c98a26',
    roof: '#102c4b',
    ground: '#0d1828',
    groundDeep: '#070d18',
    water: '#1a2f50',
    trainTint: 'rgba(8, 14, 40, 0.3)',
    buildingTint: 'rgba(6, 12, 34, 0.64)',
    glow: 1,
    stars: 0.9,
  },
};

/** Morning, dusk or night to match the player's own clock */
export function getDioramaThemeForHour(hour: number): DioramaTheme {
  if (hour >= 5 && hour < 15) return 'morning';
  if (hour >= 15 && hour < 19) return 'dusk';
  return 'night';
}

export function resolveDioramaTheme(
  setting: DioramaThemeSetting,
  hour: number = new Date().getHours()
): DioramaTheme {
  return setting === 'auto' ? getDioramaThemeForHour(hour) : setting;
}
