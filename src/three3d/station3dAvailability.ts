/** Stations with a 3D model of their own. Only these offer the 3D station view for now. */
const STATIONS_WITH_3D_VIEW: ReadonlySet<string> = new Set([
  'GMR', 'PSE', 'JAKK', 'TPK', 'MRI', 'BD', 'YK', 'SLO', 'SMT', 'SGU',
  'SBI', 'JNG', 'BOO', 'SI', 'CLP', 'TNG', 'BST', 'ML',
]);

export function hasStation3DView(stationId: string): boolean {
  return STATIONS_WITH_3D_VIEW.has(stationId);
}
