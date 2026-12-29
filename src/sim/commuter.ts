import type { GameState, TrackSegment } from './types';
import { getResearchState, isExpansionUnlocked } from './researchTree';
import {
  calculateTrackAccessCharge,
  FINANCIAL_CYCLE_DAYS as cycle,
  getStationCityPopulationProfile,
  isCommuterRoute,
  isElectricEmuTrain,
} from './economy';
import { getStationBoardingTrackCount, hasDepotAccess, isDoubleDoubleTrackSegment } from './facilities';

export const series = {
  'Tokyu 8500': { price: 2.2, lengths: [8, 10, 12], maintenance: 1.2, speed: 90, tcId: 'KRL_T8500_TC', mId: 'KRL_T8500_M' },
  '203': { price: 2.6, lengths: [8, 10], maintenance: 1.08, speed: 100, tcId: 'KRL_203_TC', mId: 'KRL_203_M' },
  '205': { price: 2.5, lengths: [8, 10, 12], maintenance: 1.15, speed: 100, tcId: 'KRL_205_TC', mId: 'KRL_205_M' },
  '6000': { price: 3.2, lengths: [8, 10], maintenance: 1.0, speed: 100, tcId: 'KRL_TM6000_TC', mId: 'KRL_TM6000_M' },
  '7000': { price: 3.1, lengths: [8, 10], maintenance: 1.02, speed: 100, tcId: 'KRL_TM7000_TC', mId: 'KRL_TM7000_M' },
  'KfW i9000': { price: 4.0, lengths: [4, 8, 12], maintenance: 0.94, speed: 100, tcId: 'KRL_I9000_TC', mId: 'KRL_I9000_M' },
  'EA203': { price: 4.6, lengths: [6, 8], maintenance: 0.9, speed: 120, tcId: 'KRL_EA203_TC', mId: 'KRL_EA203_M' },
  'CLI-125': { price: 5.4, lengths: [8, 10, 12], maintenance: 0.85, speed: 115, tcId: 'KRL_CLI_TC', mId: 'KRL_CLI_M' },
  'CLI-225': { price: 5.8, lengths: [8, 10, 12], maintenance: 0.82, speed: 120, tcId: 'KRL_CLI225_TC', mId: 'KRL_CLI225_M' },
  'Generasi Baru': { price: 5.5, lengths: [8, 12], maintenance: 0.85, speed: 120, tcId: 'KRL_CLI_TC', mId: 'KRL_CLI_M' },
};
export const isModernCommuterSeries = (s: Series) =>
  s === 'Generasi Baru' || s === 'CLI-125' || s === 'CLI-225';
export type Series = keyof typeof series;
export const cars = ['Tc', 'Mc', 'M', 'Mp', 'T', 'Tp'] as const;
export type Car = (typeof cars)[number];
export const presets = { Hemat: 120, Seimbang: 53, Padat: 30 };
export type Pattern = keyof typeof presets;
export type Draft = {
  from: string;
  to: string;
  via: string;
  depot: string;
  series: Series;
  cars: Car[];
  pattern: Pattern;
  manual: boolean;
  minutes: number[];
  units: number;
  autoService: boolean;
};
type Path = { stations: string[]; segments: string[]; km: number };
type Cohort = { to: string; count: number; fare: number; subsidy: number };
type Run = {
  index: number;
  dir: 1 | -1;
  at: number;
  start: number;
  scheduled: number;
  moving: boolean;
  onboard: Cohort[];
  hold?: string;
};
type Unit = { km: number; nextService: number; serviceUntil: number; run?: Run };
type Totals = {
  pax: number;
  trips: number;
  onTime: number;
  ticket: number;
  subsidy: number;
  power: number;
  tac: number;
  service: number;
  crew: number;
  capacity: number;
  load: number;
  waiting: number;
};
export type Line = Path & {
  serviceType: 'commuter';
  id: string;
  config: Draft;
  departures: number[];
  fleet: Unit[];
  next: number;
  today: Totals;
  last: Totals;
  total: Totals;
  paused: boolean;
};
type Project = {
  segments: string[];
  cost: number;
  days: number;
  stage: number;
  finish: number;
  km: number;
  substations: number;
};
export type CommuterState = {
  showElectric: boolean;
  lastEntry: Record<string, number>;
  inventory: Record<string, number>;
  guided: boolean;
  seen: boolean;
  depots: Record<string, number>;
  lines: Line[];
  national: boolean;
  projects: Project[];
  power: Record<string, number>;
  queues: Record<string, { time: number; groups: { since: number; count: number }[] }>;
  streak: number;
  profitable: number;
  days: Totals[];
  awards: number[];
  parallel: boolean;
};
const blank = (): Totals => ({
  pax: 0,
  trips: 0,
  onTime: 0,
  ticket: 0,
  subsidy: 0,
  power: 0,
  tac: 0,
  service: 0,
  crew: 0,
  capacity: 0,
  load: 0,
  waiting: 0,
});
export const net = (t: Totals) => t.ticket + t.subsidy - t.power - t.service - t.crew - t.tac;
export const initialCommuter = (): CommuterState => ({
  showElectric: false,
  lastEntry: {},
  inventory: {},
  guided: true,
  seen: false,
  depots: {},
  lines: [],
  national: false,
  projects: [],
  power: {},
  queues: {},
  streak: 0,
  profitable: 0,
  days: [],
  awards: [],
  parallel: false,
});
export const enabled = (g: GameState) => isExpansionUnlocked(g, 'commuter_electrification');
export const sandbox = (g: GameState) => g.company.gameMode === 'sandbox';
export const depotCapacity = [0, 4, 10, 20];
const billion = 1e9;
const day = 86400;
export const templates = [
  ['JAKK', 'MRI', 'GMR'],
  ['MRI', 'MRI', 'KPB'],
  ['YK', 'SLO', ''],
  ['JAKK', 'BOO', 'MRI'],
  ['THB', 'RK', ''],
];
export function formation(n: number): Car[] {
  const middle: Car[] =
    n === 12 ? ['T', 'Mp', 'M', 'T', 'T', 'T'] : n === 10 ? ['T', 'T', 'T', 'T'] : ['T', 'T'];
  return ['Tc', 'Mp', 'M', ...middle, 'Mp', 'M', 'Tc'];
}
export function initialDraft(): Draft {
  return {
    from: 'JAKK',
    to: 'MRI',
    via: 'GMR',
    depot: 'JAKK',
    series: '205',
    cars: formation(8),
    pattern: 'Seimbang',
    manual: false,
    minutes: [],
    units: 1,
    autoService: true,
  };
}
export function formationError(s: Series, list: Car[]) {
  if (!series[s].lengths.includes(list.length)) return 'Panjang rangkaian tidak tersedia untuk seri ini.';
  if (list.some((c, i) => !cars.includes(c) || c.endsWith('c') !== (i === 0 || i === list.length - 1)))
    return 'Pasang kabin hanya di kedua ujung. Kabin menghadap keluar secara otomatis.';
  const motors = list.filter((c) => c.startsWith('M')).length;
  if (motors < list.length * 0.4 || motors > list.length * 0.6 || motors % 2)
    return 'Gunakan pasangan penggerak sebanyak 40–60% dari panjang rangkaian.';
  if (list.filter((c) => c.endsWith('p')).length !== motors / 2)
    return 'Setiap dua motor membutuhkan satu pantograf.';
  for (let i = 0; i < list.length; i++) {
    if (!list[i].startsWith('M')) continue;
    if (!list[i + 1]?.startsWith('M')) return 'Kereta motor harus berpasangan.';
    if (!list.slice(Math.max(0, i - 1), i + 3).some((c) => c.endsWith('p')))
      return 'Pasang pantograf di dekat tiap pasangan penggerak.';
    i++;
  }
  return '';
}
export function tariff(km: number) {
  const extra = Math.max(0, Math.ceil((km - 25) / 10));
  return { fare: 3000 + 1000 * extra, subsidy: Math.min(8000, 3500 + 500 * extra) };
}
/** Stations whose tracks end at buffer stops, so a through train would have to reverse there. */
const STUB_TERMINUS_STATION_IDS: ReadonlySet<string> = new Set(['JAKK']);
const NO_STATIONS: ReadonlySet<string> = new Set();

// Use only active links. A shorter diesel shortcut must never mask a viable electric path.
// Supports both shortest non-looping point-to-point via routing AND circular round-trip loops (`from === to` with `via`, e.g. MRI -> MRI via KPB)!
export function path(g: GameState, from: string, to: string, via = '', electric = true): Path | undefined {
  if (!g.stations[from]?.unlocked || !g.stations[to]?.unlocked) return;
  const links: Record<string, TrackSegment[]> = {};
  for (const s of Object.values(g.segments)) {
    if (!s.unlocked || s.isInactive || (electric && !s.isElectrified)) continue;
    for (const id of [s.fromId, s.toId]) (links[id] ??= []).push(s);
  }
  const runShortest = (
    start: string,
    end: string,
    forbSegs?: ReadonlySet<string>,
    forbStations?: ReadonlySet<string>
  ): Path | undefined => {
    if (start === end) return;
    const queue: Path[] = [{ stations: [start], segments: [], km: 0 }];
    const seen = new Set<string>();
    while (queue.length) {
      queue.sort((a, b) => b.km - a.km);
      const p = queue.pop()!;
      const u = p.stations.at(-1)!;
      if (seen.has(u)) continue;
      if (u === end) return p;
      seen.add(u);
      for (const s of links[u] ?? []) {
        if (forbSegs?.has(s.id)) continue;
        const v = s.fromId === u ? s.toId : s.fromId;
        if (seen.has(v)) continue;
        if (v !== end && forbStations?.has(v)) continue;
        if (electric && !g.stations[v]?.unlocked) continue;
        queue.push({
          stations: [...p.stations, v],
          segments: [...p.segments, s.id],
          km: Number((p.km + s.distanceKm).toFixed(1)),
        });
      }
    }
  };

  // Circular Round-Trip Loop (`from === to`, requires `via !== from`, e.g. MRI -> MRI via KPB!)
  if (from === to) {
    if (!via || via === from || !g.stations[via]?.unlocked) return;
    // A loop runs around a dead-end terminus instead of reversing in it, unless no other way exists.
    for (const avoided of [STUB_TERMINUS_STATION_IDS, NO_STATIONS]) {
      const a = runShortest(from, via, undefined, avoided);
      if (!a || a.segments.length === 0) continue;
      const b = runShortest(
        via,
        from,
        new Set(a.segments),
        new Set([...a.stations.slice(1, -1), ...avoided])
      );
      if (b && b.segments.length > 0) {
        return {
          stations: a.stations.concat(b.stations.slice(1)),
          segments: a.segments.concat(b.segments),
          km: Number((a.km + b.km).toFixed(1)),
        };
      }
    }
    return;
  }

  if (via && via !== from && via !== to) {
    if (!g.stations[via]?.unlocked) return;
    const cands: Path[] = [];
    const a1 = runShortest(from, via, undefined, new Set([to]));
    const b1 = a1
      ? runShortest(via, to, new Set(a1.segments), new Set(a1.stations.slice(0, -1)))
      : undefined;
    if (a1 && b1) {
      cands.push({
        stations: a1.stations.concat(b1.stations.slice(1)),
        segments: a1.segments.concat(b1.segments),
        km: Number((a1.km + b1.km).toFixed(1)),
      });
    }
    const b2 = runShortest(via, to, undefined, new Set([from]));
    const a2 = b2
      ? runShortest(from, via, new Set(b2.segments), new Set(b2.stations.slice(1)))
      : undefined;
    if (a2 && b2) {
      cands.push({
        stations: a2.stations.concat(b2.stations.slice(1)),
        segments: a2.segments.concat(b2.segments),
        km: Number((a2.km + b2.km).toFixed(1)),
      });
    }
    if (cands.length === 0) return;
    cands.sort((x, y) => x.km - y.km);
    return cands[0];
  }

  return runShortest(from, to);
}
export const phases = ['Survei & desain', 'Gardu traksi', 'Pemasangan LAA', 'Persinyalan', 'Sertifikasi'];
export const installment = (p: Project) => Math.round(p.cost * [0.1, 0.25, 0.4, 0.15, 0.1][p.stage]);
export function quote(g: GameState, from: string, to: string, via = ''): Project | undefined {
  const p = path(g, from, to, via, false);
  if (!p) return;
  const links = p.segments.map((id) => g.segments[id]).filter((s) => !s.isElectrified);
  if (!links.length || links.some((s) => g.commuter?.projects.some((x) => x.segments.includes(s.id)))) return;
  const km = links.reduce((n, s) => n + s.distanceKm, 0);
  const high = links.reduce((n, s) => n + (s.grade === 'mountain' ? s.distanceKm : 0), 0);
  const stations = new Set(links.flatMap((s) => [s.fromId, s.toId]));
  const substations = Math.ceil(km / 20);
  const cost = Math.round(
    billion *
      (8 +
        stations.size * 2 +
        substations * 15 +
        links.reduce(
          (n, s) =>
            n + 2 * s.distanceKm * (1 + (s.isDoubleTrack ? 0.45 : 0) + (s.grade === 'mountain' ? 0.35 : 0)),
          0,
        )),
  );
  return {
    segments: links.map((s) => s.id),
    km,
    cost,
    days: Math.ceil(5 + 0.4 * km + 0.08 * high),
    stage: 0,
    finish: 0,
    substations,
  };
}
export function stats(c: CommuterState) {
  const t = blank();
  for (const l of c.lines) for (const k of Object.keys(t) as (keyof Totals)[]) t[k] += l.total[k];
  return t;
}
export function canResearch(g: GameState, c: CommuterState) {
  const t = stats(c);
  return (
    t.trips >= 250 &&
    t.pax >= 150000 &&
    c.streak >= 7 &&
    getResearchState(g).researchPoints >= 250 &&
    g.cash >= 25 * billion
  );
}
export function modern(g: GameState) {
  const t = stats(g.commuter ?? initialCommuter());
  return sandbox(g) || (t.trips >= 100 && t.pax >= 50000);
}
export function serviceMinutes(pattern: Pattern) {
  const minutes: number[] = [];
  for (let m = 270; m < 1380;) {
    minutes.push(m);
    const peak = (m >= 360 && m < 540) || (m >= 960 && m < 1140);
    m += peak ? (pattern === 'Seimbang' ? 48 : Math.floor(presets[pattern] * 0.66)) : presets[pattern];
  }
  return minutes;
}
const dwell = (g: GameState, id: string) =>
  g.stations[id].krlOnly
    ? 20
    : ({ besar: 90, menengah: 60, kecil: 45 })[g.stations[id].stationClass];
function travel(g: GameState, d: Draft, id: string) {
  const s = g.segments[id];
  const cap = Math.min(
    series[d.series].speed,
    s.maxSpeedKmh,
    s.curveSpeedLimitKmh ?? Infinity,
    ...(g.speedRestrictions ?? [])
      .filter((r) => (!r.segmentIds.length || r.segmentIds.includes(id)) && r.expiresAtSimSec > g.simTimeSec)
      .map((r) => r.maxSpeedKmh),
  );
  const fullMargin = isModernCommuterSeries(d.series) ? 30 : 45;
  const isShortKrlHop = s.distanceKm <= 2.2;
  const stopMargin = isShortKrlHop ? 10 : fullMargin;
  return Math.ceil((3600 * s.distanceKm) / Math.max(1, cap) + stopMargin);
}
export function schedule(g: GameState, d: Draft, p: Path) {
  const oneWay =
    p.segments.reduce((t, id) => t + travel(g, d, id), 0) +
    p.stations.slice(1, -1).reduce((t, id) => t + dwell(g, id), 0);
  const round = Math.ceil((oneWay * 2 + 960) / 60);
  const minimum = p.segments.some((id) => !g.segments[id].isDoubleTrack)
    ? 30
    : g.commuter?.parallel || sandbox(g)
      ? 5
      : 10;
  const slots = d.minutes.length ? [...d.minutes].sort((a, b) => a - b) : serviceMinutes(d.pattern);
  if (!d.minutes.length && d.pattern === 'Padat') {
    slots.length = 0;
    for (
      let m = 270;
      m < 1380;
      m += Math.max(
        minimum,
        Math.ceil(round / d.units),
        (m >= 360 && m < 540) || (m >= 960 && m < 1140) ? 20 : 30,
      )
    )
      slots.push(m);
  }
  const departures: number[] = [];
  const free = Array(Number.isInteger(d.units) && d.units >= 1 && d.units <= 20 ? d.units : 1).fill(
    0,
  ) as number[];
  for (const m of slots) {
    const i = free.findIndex((t) => t <= m);
    if (
      i < 0 ||
      !Number.isInteger(m) ||
      m < 0 ||
      m + round > 1440 ||
      m - (departures.at(-1) ?? -1440) < minimum ||
      departures.length >= 72
    )
      continue;
    departures.push(m);
    free[i] = m + round;
  }
  return { departures, round, minimum, oneWay, skipped: slots.length - departures.length };
}
export function costs(d: Draft, km: number) {
  const count = d.cars.length;
  const tons = d.cars.reduce((n, x) => n + (x.startsWith('M') ? 38 : 30), 0);
  const kwh = km * count * 2.5 * (isModernCommuterSeries(d.series) ? 0.8 : 1);
  return {
    power: Math.round(kwh * 1500 * cycle),
    tac: calculateTrackAccessCharge(km, tons) * cycle,
    service: Math.round(km * count * 2500 * series[d.series].maintenance * cycle),
  };
}
export const upkeep = (c: CommuterState) =>
  Object.values(c.depots).reduce((n, l) => n + l * 12e6, 0) +
  c.projects.filter((p) => p.stage === 5).reduce((n, p) => n + p.substations * 3e6, 0);
// Stock is stored by depot, electrical family and unit type. Reuse never pays cash.
export function assembly(c: CommuterState, d: Draft, previous?: Draft) {
  const inventory = { ...c.inventory };
  const key = (spec: Draft, x: Car) => [spec.depot, spec.series, x].join('/');
  const factor = { Tc: 1, Mc: 1.2, M: 1.05, Mp: 1.15, T: 0.8, Tp: 0.9 };
  if (previous)
    for (const x of previous.cars) {
      const id = key(previous, x);
      inventory[id] = (inventory[id] ?? 0) + previous.units;
    }
  let price = 0;
  for (const x of d.cars) {
    const id = key(d, x),
      have = Math.min(inventory[id] ?? 0, d.units);
    inventory[id] = (inventory[id] ?? 0) - have;
    price += Math.round((d.units - have) * factor[x] * series[d.series].price * billion);
  }
  return { inventory, price };
}
export function inspect(g: GameState, d: Draft, editing?: string) {
  const c = g.commuter ?? initialCommuter();
  const old = c.lines.find((x) => x.id === editing);
  const p = old ?? path(g, d.from, d.to, d.via);
  const errors: string[] = [],
    warnings: string[] = [];
  const level = c.depots[d.depot] ?? 0;
  const depotCost = level || !Object.keys(c.depots).length ? 0 : 12 * billion;
  const { price: purchase, inventory } = assembly(c, d, old?.config);
  const cost = purchase + depotCost;
  if (old) {
    const rebuild =
      d.series !== old.config.series ||
      d.cars.join() !== old.config.cars.join() ||
      d.units !== old.fleet.length;
    if (rebuild && (!old.paused || old.fleet.some((u) => u.run || u.serviceUntil > g.simTimeSec)))
      errors.push(
        'Jeda keberangkatan dan tunggu semua rangkaian selesai bertugas sebelum mengganti formasi.',
      );
    if (d.units < old.fleet.length)
      errors.push('Jumlah rangkaian tidak boleh dikurangi saat mengubah jadwal.');
  }
  const timing = p ? schedule(g, d, p) : undefined;
  if (!enabled(g)) errors.push('Selesaikan riset Commuter & LAA terlebih dahulu.');
  if (!p) errors.push('Lintas belum tersambung. Buka rel, stasiun dan LAA sepanjang rute.');
  if (
    !hasDepotAccess(g, d.depot) ||
    !g.stations[d.depot]?.unlocked ||
    (d.depot !== d.from && !path(g, d.depot, d.from))
  )
    errors.push('Pilih depo yang terhubung ke stasiun awal melalui LAA.');
  if (
    !Number.isInteger(d.units) ||
    d.units < 1 ||
    d.units +
      c.lines
        .filter((l) => l.id !== editing && l.config.depot === d.depot)
        .reduce((n, l) => n + l.fleet.length, 0) >
      depotCapacity[level || 1]
  )
    errors.push('Kapasitas depo tidak cukup. Kurangi armada atau tingkatkan depo.');
  const problem = formationError(d.series, d.cars);
  if (problem) errors.push(problem);
  if (isModernCommuterSeries(d.series) && !modern(g))
    errors.push('Seri Generasi Baru (CLI-125 / CLI-225) memerlukan 100 perjalanan dan 50.000 penumpang.');
  const short = p?.stations.find((id) => g.stations[id].platformLengthM < d.cars.length * 20);
  if (short)
    errors.push('Peron ' + g.stations[short].name + ' terlalu pendek. Pilih rangkaian lebih pendek.');
  if (!timing?.departures.length) errors.push('Belum ada jadwal PP yang dapat dijalankan.');
  if (timing?.skipped && d.minutes.length)
    errors.push('Jadwal bertabrakan, melebihi 72 PP, atau melewati tengah malam. Sesuaikan otomatis.');
  if (cost > 0 && cost > g.cash) errors.push('Kas belum cukup untuk investasi ini.');
  if (
    p &&
    c.lines.some((l) => l.id !== editing && !l.paused && l.segments.some((id) => p.segments.includes(id)))
  )
    warnings.push(
      'Berbagi permintaan dan slot dengan KRL lain. Periksa laba jaringan setelah menambah relasi.',
    );
  if (p && Object.values(g.routes).some((r) => r.active && r.segmentIds.some((s) => p.segments.includes(s))))
    warnings.push('Berbagi lintas dengan KA lain. Antrean sinyal dapat menambah waktu perjalanan.');
  const fares = tariff(p?.km ?? 0);
  const cap = d.cars.length * 160;
  let passengers = 0,
    dailyCost = 0,
    profit = 0;
  if (!errors.length && p && timing) {
    // Run a representative service day with the same dispatch, OD and accounting rules.
    const sample = initialCommuter();
    sample.depots = { ...c.depots, [d.depot]: level || 1 };
    sample.power = c.power;
    sample.parallel = c.parallel;
    sample.projects = c.projects.filter((p) => p.stage === 5);
    const midnight = Math.floor(g.simTimeSec / day) * day;
    for (const l of c.lines)
      if (l.id !== editing && !l.paused && l.segments.some((id) => p.segments.includes(id))) {
        sample.lines.push(makeLine(l, l.config, l.departures, midnight, l.id));
      }
    sample.lines.push(makeLine(p, d, timing.departures, midnight, 'preview'));
    const result = advanceCommuter(
      { ...g, trainsets: {}, rescueUnits: {}, trackHazards: {}, simTimeSec: midnight, commuter: sample },
      midnight + day,
    ).commuter!.lines.at(-1)!.last;
    passengers = result.pax;
    dailyCost = result.power + result.service + result.crew + result.tac + (level ? 0 : 12e6);
    profit = result.ticket + result.subsidy - dailyCost;
    if (profit < 0) warnings.push('Berisiko rugi. Kurangi frekuensi atau pilih lintas lebih ramai.');
    if (g.cash - cost < 3 * dailyCost) warnings.push('Kas tersisa kurang dari tiga hari biaya layanan ini.');
  }
  return {
    p,
    timing,
    errors,
    warnings,
    cost,
    inventory,
    purchase,
    profit,
    dailyCost,
    cap,
    fares,
    passengers,
  };
}

export type Command =
  | { type: 'layer' }
  | { type: 'preferences'; guided: boolean }
  | { type: 'launch'; draft: Draft }
  | { type: 'edit'; id: string; draft: Draft }
  | { type: 'pause'; id: string }
  | { type: 'service'; id: string; index: number }
  | { type: 'upgrade'; depot: string }
  | { type: 'research' | 'parallel' }
  | { type: 'build'; from: string; to: string; via: string }
  | { type: 'pay'; index: number }
  | { type: 'power'; segment: string };

function makeLine(p: Path, d: Draft, departures: number[], time: number, id: string): Line {
  return {
    serviceType: 'commuter',
    stations: p.stations,
    segments: p.segments,
    km: p.km,
    id,
    config: d,
    departures,
    fleet: Array.from({ length: d.units }, () => ({ km: 0, nextService: 5000, serviceUntil: 0 })),
    next: nextSlot(departures, time),
    today: blank(),
    last: blank(),
    total: blank(),
    paused: false,
  };
}
function nextSlot(minutes: number[], time: number) {
  if (!minutes || minutes.length === 0) return time + day;
  const midnight = Math.floor(time / day) * day;
  const next = minutes.find((m) => midnight + m * 60 >= time);
  const fallbackFirst = Number.isFinite(minutes[0]) ? minutes[0] : 0;
  return midnight + (next === undefined ? day + fallbackFirst * 60 : next * 60);
}
function service(c: CommuterState, l: Line, u: Unit, now: number) {
  const busy = c.lines
    .filter((r) => r.config.depot === l.config.depot)
    .flatMap((r) => r.fleet)
    .filter((t) => t.serviceUntil > now).length;
  if (u.run || u.serviceUntil > now || busy >= [0, 1, 3, 6][c.depots[l.config.depot]] || u.km < u.nextService)
    return false;
  u.serviceUntil = now + (u.nextService % 60000 === 0 ? day : u.nextService % 15000 === 0 ? 14400 : 3600);
  u.nextService += 5000;
  return true;
}
export function command(g: GameState, a: Command): GameState {
  if (!enabled(g)) return g;
  const c = structuredClone(g.commuter ?? initialCommuter());
  const research = getResearchState(g);
  let cost = 0,
    rp = 0;
  switch (a.type) {
    case 'layer':
      c.showElectric = !c.showElectric;
      break;
    case 'preferences':
      c.guided = a.guided;
      c.seen = true;
      break;
    case 'launch': {
      const d = structuredClone(a.draft);
      if (d.units < 1 || d.units > 20 || !Number.isInteger(d.units)) return g;
      const q = inspect(g, d);
      if (q.errors.length || !q.p || !q.timing) return g;
      cost = q.cost;
      c.inventory = q.inventory;
      c.depots[d.depot] ??= 1;
      const departures = q.timing.departures;
      c.lines.push(
        makeLine(q.p, d, departures, g.simTimeSec, 'KRL ' + String(c.lines.length + 1).padStart(2, '0')),
      );
      c.seen = true;
      break;
    }
    case 'pause':
    case 'edit':
    case 'service': {
      const l = c.lines.find((x) => x.id === a.id);
      if (!l) return g;
      if (a.type === 'pause') {
        l.paused = !l.paused;
        l.next = nextSlot(l.departures, g.simTimeSec);
      } else if (a.type === 'service') {
        const unit = l.fleet[a.index];
        if (!unit || !service(c, l, unit, g.simTimeSec)) return g;
      } else {
        const d = structuredClone(a.draft);
        if (
          d.from !== l.config.from ||
          d.to !== l.config.to ||
          d.via !== l.config.via ||
          d.depot !== l.config.depot
        )
          return g;
        const q = inspect(g, d, l.id);
        if (q.errors.length || !q.timing || !q.p || q.p.segments.join() !== l.segments.join()) return g;
        cost = q.cost;
        c.inventory = q.inventory;
        while (l.fleet.length < d.units) l.fleet.push({ km: 0, nextService: 5000, serviceUntil: 0 });
        l.config = d;
        l.departures = q.timing.departures;
        l.next = nextSlot(l.departures, g.simTimeSec + 1);
      }
      break;
    }
    case 'upgrade': {
      const level = c.depots[a.depot];
      if (!level || level >= 3) return g;
      cost = (level === 1 ? 25 : 45) * billion;
      c.depots[a.depot]++;
      break;
    }
    case 'research':
      if (c.national || !canResearch(g, c)) return g;
      cost = 25 * billion;
      rp = 250;
      c.national = true;
      break;
    case 'parallel':
      if (
        c.parallel ||
        (!sandbox(g) && (!c.national || c.lines.filter((l) => !l.paused).length < 3 || stats(c).pax < 500000))
      )
        return g;
      cost = 15 * billion;
      rp = sandbox(g) ? 0 : 100;
      c.parallel = true;
      break;
    case 'power':
      if (!g.segments[a.segment]?.isElectrified || !g.segments[a.segment].unlocked) return g;
      cost = 15 * billion;
      {
        const { key, capacity } = supply(g, c, a.segment);
        c.power[key] = capacity + 2;
      }
      break;
    case 'pay':
    case 'build': {
      if (!c.national && !sandbox(g)) return g;
      const p = a.type === 'pay' ? c.projects[a.index] : quote(g, a.from, a.to, a.via);
      if (!p || p.finish || p.stage >= 5) return g;
      if (a.type === 'build') {
        if (c.projects.filter((x) => x.stage < 5).length >= (c.parallel || sandbox(g) ? 2 : 1)) return g;
        c.projects.push(p);
      }
      cost = installment(p);
      p.finish = g.simTimeSec + Math.round((day * p.days * [3, 5, 10, 4, 3][p.stage]) / 25);
      break;
    }
  }
  if ((cost > 0 && g.cash < cost) || rp > research.researchPoints) return g;
  return milestones(
    {
      ...g,
      commuter: c,
      cash: g.cash - cost,
      ...(rp ? { research: { ...research, researchPoints: research.researchPoints - rp } } : {}),
    },
    c,
    g.simTimeSec,
  );
}

export function block(c: CommuterState | undefined, s: TrackSegment, from: string) {
  for (const l of c?.lines ?? [])
    for (const u of l.fleet) {
      const r = u.run;
      if (
        r?.moving &&
        l.segments[Math.min(r.index, r.index + r.dir)] === s.id &&
        (!s.isDoubleTrack || from === l.stations[r.index])
      )
        return l.id;
    }
}
export function construction(c: CommuterState | undefined, id: string) {
  return c?.projects.some((p) => p.stage === 2 && p.finish > 0 && p.segments.includes(id));
}
function post(g: GameState, l: Line, delta: Partial<Totals>) {
  for (const k of Object.keys(delta) as (keyof Totals)[]) {
    l.today[k] += delta[k]!;
    l.total[k] += delta[k]!;
  }
  const f = g.finance;
  const income = (delta.ticket ?? 0) + (delta.subsidy ?? 0);
  f.todayTicketRevenue += delta.ticket ?? 0;
  f.todayGovSubsidyRevenue = (f.todayGovSubsidyRevenue ?? 0) + (delta.subsidy ?? 0);
  f.lifetimeRevenue += income;
  f.lifetimePassengers += delta.pax ?? 0;
  f.todayTrackAccessCost += delta.tac ?? 0;
  f.todayMaintenanceCost += delta.service ?? 0;
  f.todayElectricityCost = (f.todayElectricityCost ?? 0) + (delta.power ?? 0);
  f.todayStaffCost += delta.crew ?? 0;
  g.cash += income - (delta.power ?? 0) - (delta.tac ?? 0) - (delta.service ?? 0) - (delta.crew ?? 0);
}
function board(g: GameState, c: CommuterState, l: Line, r: Run, time: number) {
  const from = l.stations[r.index],
    station = g.stations[from];
  const hour = (time % day) / 3600;
  const weekend = Math.floor(time / day) % 7 >= 5;
  const am = hour >= 6 && hour < 9,
    pm = hour >= 16 && hour < 19;
  const factor = weekend ? 0.85 : am || pm ? 1.65 : hour < 5 || hour > 21 ? 0.4 : 0.85;
  const dests = l.stations
    .slice()
    .map((id, i) => ({ id, i }))
    .filter((x) => (x.i - r.index) * r.dir > 0 && x.id !== from);
  const cap = l.config.cars.length * 160;
  let room = cap - r.onboard.reduce((n, o) => n + o.count, 0);
  const destinations = new Set<string>();
  for (const line of c.lines)
    if ((line === l || !line.paused) && line.stations.includes(from))
      for (const id of line.stations) if (id !== from) destinations.add(id);
  const requests = dests.map(({ id, i }) => {
    const key = from + '>' + id;
    const q = c.queues[key] ?? { time: time - 2700, groups: [] };
    const elapsed = Math.min(3600, Math.max(0, time - q.time));
    const pull = g.stations[id].dailyDemand;
    const direction =
      !weekend && ((am && pull > station.dailyDemand) || (pm && pull < station.dailyDemand)) ? 1.3 : 1;
    // Shared OD demand is independent of which overlapping route arrives first.
    const competition = Object.values(g.routes).some(
      (route) =>
        route.active &&
        route.serviceType !== 'freight' &&
        (route.stopStationIds ?? route.stationIds).includes(from) &&
        (route.stopStationIds ?? route.stationIds).includes(id),
    );
    // City population-driven KRL catchment scaling + subtle zero-mean daily commuter variation (preserves 25-40% KRL margins!)
    const origPop = getStationCityPopulationProfile(station);
    const destPop = getStationCityPopulationProfile(g.stations[id]);
    const avgKrlPop = (origPop.krlDemandMult + destPop.krlDemandMult) * 0.5;
    const popCommuterMult = Math.min(0.955, Math.max(0.945, 0.942 + (avgKrlPop - 1.35) * 0.008));
    // Stasiun Gambir (GMR) is an intercity-primary hub (KRL commuters mainly board at adjacent JUA/GDD)
    const intercityHubKrlMult = from === 'GMR' || id === 'GMR' ? 0.72 : 1;
    const dayIdx = Math.floor(time / day);
    // Gentle zero-mean daily fluctuation (±3.5%, neutral on Day 0 audit preview) so daily KRL ridership varies organically day-to-day
    const dailyOrganicMult = 1 + 0.035 * Math.sin(dayIdx * 1.91);
    const rate =
      (station.dailyDemand *
        0.85 *
        popCommuterMult *
        intercityHubKrlMult *
        dailyOrganicMult *
        factor *
        direction *
        (competition ? 0.85 : 1)) /
      (18 * Math.max(2, destinations.size));
    const retained = q.groups.filter((batch) => batch.since > time - 3600);
    const fresh = Math.floor((rate * elapsed) / 3600);
    if (fresh > 0) retained.push({ since: time, count: fresh });
    const demand = retained.reduce((n, batch) => n + batch.count, 0);
    return { id, i, key, demand, retained };
  });
  const sum = requests.reduce((n, x) => n + x.demand, 0);
  const fraction = Math.min(1, room / Math.max(1, sum));
  for (const { id, i, key, demand, retained } of requests) {
    const count = Math.floor(fraction * demand);
    let taken = count;
    for (const batch of retained) {
      const n = Math.min(taken, batch.count);
      taken -= n;
      batch.count -= n;
    }
    c.queues[key] = { time, groups: retained.filter((x) => x.count > 0) };
    if (!count) continue;
    room -= count;
    const km = l.segments
      .slice(Math.min(i, r.index), Math.max(i, r.index))
      .reduce((n, s) => n + g.segments[s].distanceKm, 0);
    r.onboard.push({ to: id, count, ...tariff(km) });
  }
  post(g, l, { capacity: cap, load: cap - room, waiting: Math.max(0, sum - Math.floor(fraction * sum)) });
}
function blocked(g: GameState, c: CommuterState, s: TrackSegment, from: string, to: string, u: Unit) {
  if (!s.unlocked || !s.isElectrified || s.isInactive) return 'LAA tidak tersedia';
  if (Object.values(g.trackHazards ?? {}).some((h) => !h.resolved && h.segmentIds.includes(s.id)))
    return 'Gangguan lintas';
  if (
    Object.values(g.rescueUnits ?? {}).some(
      (x) =>
        x.status === 'en_route' &&
        x.pathSegmentIds.slice(x.currentPathIndex, x.currentPathIndex + 2).includes(s.id),
    )
  )
    return 'Kereta penolong';
  if (block(c, s, from)) return 'Menunggu petak KRL';
  let occupied = 0;
  const isDdt = isDoubleDoubleTrackSegment(s);
  for (const t of Object.values(g.trainsets)) {
    const route = t.routeId && g.routes[t.routeId];
    const isIntercity = route ? !isCommuterRoute(route) && !isElectricEmuTrain(t) : !isElectricEmuTrain(t);
    if (
      t.stablingLocation === 'station_platform' &&
      t.lastStationId === to &&
      !(isDdt && isIntercity)
    ) {
      occupied++;
    }
    if (!route) continue;
    // On Jatinegara-Bekasi Double-Double Track (DDT), KRL runs on its dedicated South double track
    // completely independent of KA Jarak Jauh on the North double track!
    if (isDdt && isIntercity) continue;
    const tSegId = route.segmentIds[t.currentSegmentIndex];
    const tFrom = route.stationIds[t.currentSegmentIndex + (t.direction === 1 ? 0 : 1)];
    const tTo = route.stationIds[t.currentSegmentIndex + (t.direction === 1 ? 1 : 0)];
    if (
      ['running', 'breakdown'].includes(t.status) &&
      tSegId === s.id &&
      (!s.isDoubleTrack || tFrom === from)
    )
      return 'Menunggu ' + t.code;

    // Intercity KA Jarak Jauh ALWAYS takes priority over KRL Commuter on shared tracks!
    if (isIntercity) {
      // Intercity ready at `from` waiting/boarding to enter this exact segment `s.id`
      if (
        (t.status === 'waiting_signal' || (t.status === 'boarding' && t.timerSimSec <= 90)) &&
        t.lastStationId === from &&
        tSegId === s.id &&
        tFrom === from
      ) {
        return 'Prioritas KA Jarak Jauh ' + t.code;
      }
      // Intercity approaching `from` (>= 30% along previous segment) and continuing onto `s.id`
      if (t.status === 'running' && tTo === from && t.segmentProgress >= 0.3) {
        const nextIdx = t.currentSegmentIndex + t.direction;
        const nextSegId = route.segmentIds[nextIdx];
        const nextFrom = route.stationIds[nextIdx + (t.direction === 1 ? 0 : 1)];
        if (nextSegId === s.id && (!s.isDoubleTrack || nextFrom === from)) {
          return 'Prioritas KA Jarak Jauh ' + t.code;
        }
      }
    }
  }
  for (const l of c.lines)
    for (const v of l.fleet) {
      const r = v.run;
      if (r && v !== u && l.stations[r.index + (r.moving ? r.dir : 0)] === to) occupied++;
    }
  if (occupied >= getStationBoardingTrackCount(g.stations[to])) return 'Menunggu peron';
}

// New supply areas are grouped into 20 km sections. Existing substations
// serve their local junction. Upgrades apply to all tracks sharing a feeder.
function feeder(g: GameState, c: CommuterState, id: string) {
  const p = c.projects.find((x) => x.stage === 5 && x.segments.includes(id));
  if (!p) return g.segments[id]?.fromId ?? id;
  let km = 0;
  for (const segment of p.segments) {
    if (segment === id) break;
    km += g.segments[segment]?.distanceKm ?? 0;
  }
  return p.segments[0] + '-' + Math.floor(km / 20);
}
export function supply(g: GameState, c: CommuterState, id: string) {
  const key = feeder(g, c, id);
  let load = 0;
  for (const line of c.lines)
    for (const unit of line.fleet) {
      const run = unit.run;
      if (run?.moving && feeder(g, c, line.segments[Math.min(run.index, run.index + run.dir)]) === key)
        load += line.config.cars.length / 8;
    }
  return { key, load, capacity: c.power[key] ?? 2 };
}
function move(g: GameState, c: CommuterState, l: Line, u: Unit, time: number) {
  const r = u.run!,
    from = l.stations[r.index],
    to = l.stations[r.index + r.dir];
  const s = g.segments[l.segments[Math.min(r.index, r.index + r.dir)]];
  if (!s || !from || !to) {
    u.run = undefined;
    return;
  }
  if (!r.moving) {
    r.hold = blocked(g, c, s, from, to, u);
    const key = s.id + '>' + from;
    const interval = (s.isDoubleTrack ? (c.parallel || sandbox(g) ? 5 : 10) : 30) * 60;
    const earliest = (c.lastEntry[key] ?? -day) + interval;
    if (time < earliest) {
      r.hold = 'Jarak waktu antarkereta';
      r.at = Math.max(time + 1, earliest);
      return;
    }
    if (r.hold) {
      r.at = time + 30;
      return;
    }
    c.lastEntry[key] = time;
    board(g, c, l, r, time);
    const { load, capacity } = supply(g, c, s.id);
    const ratio = Math.max(1, (load + l.config.cars.length / 8) / Math.max(0.1, capacity));
    r.start = time;
    r.moving = true;
    const legSec = Math.ceil(travel(g, l.config, s.id) * ratio);
    r.at = time + Math.max(1, Number.isFinite(legSec) ? legSec : 60);
    if (ratio > 1) r.hold = 'Daya gardu terbatas';
    const expense = costs(l.config, s.distanceKm);
    const loading = r.onboard.reduce((n, o) => n + o.count, 0) / (l.config.cars.length * 160);
    expense.power = Math.round(
      expense.power *
        (0.9 + 0.15 * loading + (s.grade === 'mountain' ? 0.3 : 0) + Math.min(0.1, (u.km % 5000) / 50000)),
    );
    // Allocate one terminal preparation charge across the leg, plus a smaller
    // handling charge per stop. Splitting a line cannot avoid terminal costs.
    expense.service += Math.round(l.config.cars.length * (35000 + 680000 / Math.max(1, l.segments.length)) * cycle);
    post(g, l, expense);
    return;
  }
  u.km += s.distanceKm;
  r.index += r.dir;
  r.moving = false;
  r.hold = undefined;
  for (const o of r.onboard)
    if (o.to === to)
      post(g, l, { pax: o.count, ticket: o.count * o.fare * cycle, subsidy: o.count * o.subsidy * cycle });
  r.onboard = r.onboard.filter((o) => o.to !== to);
  if (r.index === 0 || r.index === l.segments.length) {
    const one = schedule(g, l.config, l).oneWay;
    post(g, l, { trips: 1, onTime: time <= r.scheduled + one + 300 ? 1 : 0 });
    g.totalTripsCompleted++;
    if (r.index === 0) {
      u.run = undefined;
      u.serviceUntil = time + 480;
    } else {
      r.dir = -1;
      r.at = time + 480;
      r.scheduled = r.at;
    }
  } else {
    const stopSec =
      dwell(g, to) +
      (r.onboard.reduce((n, x) => n + x.count, 0) > l.config.cars.length * 136 ? 20 : 0);
    r.at = time + Math.max(1, Number.isFinite(stopSec) ? stopSec : 30);
  }
}

function closeDay(g: GameState, c: CommuterState, time: number) {
  const t = blank();
  for (const l of c.lines) {
    post(g, l, { crew: l.fleet.length * cycle * 780000 });
    for (const k of Object.keys(t) as (keyof Totals)[]) t[k] += l.today[k];
    l.last = l.today;
    l.today = blank();
  }
  c.days = [...c.days, t].slice(-90);
  c.streak = t.trips && t.onTime / t.trips >= 0.85 ? c.streak + 1 : 0;
  c.profitable = net(t) > upkeep(c) ? c.profitable + 1 : 0;
  for (const [key, q] of Object.entries(c.queues)) if (time - q.time >= 3600) delete c.queues[key];
}
export const missions = [
  ['Pilih depo induk', 0],
  ['Siapkan formasi pertama', 10],
  ['Terbitkan relasi pertama', 0],
  ['Selesaikan perjalanan PP', 10],
  ['Antar 5.000 penumpang', 15],
  ['Tepat waktu 90% selama 3 hari', 20],
  ['Laba layanan selama 5 hari', 0],
  ['Sertifikasi proyek LAA pertama', 0],
] as const;
function milestones(g: GameState, c: CommuterState, time: number) {
  if (c.awards.length === missions.length) return g;
  const t = stats(c);
  const checks = [
    Object.keys(c.depots).length,
    c.lines.length,
    c.lines.length,
    c.lines.some((l) => l.total.trips >= 2),
    t.pax >= 5000,
    c.days.length >= 3 && c.days.slice(-3).every((x) => x.trips > 0 && x.onTime >= 0.9 * x.trips),
    c.profitable >= 5,
    c.projects.some((p) => p.stage === 5),
  ];
  const done = missions.filter((_, i) => {
    if (!checks[i] || c.awards.includes(i)) return false;
    c.awards.push(i);
    return true;
  });
  if (!done.length) return g;
  const research = getResearchState(g);
  const gain = done.reduce((n, x) => n + x[1], 0);
  const news = {
    id: 'krl_' + time + '_' + c.awards.length,
    simTimeSec: time,
    title: 'Misi Commuter Line · +' + gain + ' RP',
    detail: done.map((x) => x[0]).join(' · '),
    severity: 'good' as const,
  };
  return {
    ...g,
    newsLog: [news, ...g.newsLog].slice(0, 35),
    research: {
      ...research,
      researchPoints: research.researchPoints + gain,
      lifetimeResearchPoints: research.lifetimeResearchPoints + gain,
    },
  };
}
// Process chronological events only. The same departure or arrival cannot be
// processed again after saving between stops, including during offline catch-up.
export function advanceCommuter(state: GameState, end: number): GameState {
  const current = state.commuter;
  if (!current || (!current.lines.length && !current.projects.length)) return state;
  const midnight = (Math.floor(state.simTimeSec / day) + 1) * day;
  if (
    end < midnight &&
    !current.projects.some((p) => p.finish && p.finish <= end) &&
    !current.lines.some((l) => (!l.paused && l.next <= end) || l.fleet.some((u) => u.run && u.run.at <= end))
  )
    return state;
  const c = structuredClone(current);
  const g = { ...state, commuter: c, finance: { ...state.finance } };
  for (const p of c.projects) {
    if (!p.finish || p.finish > end) continue;
    p.finish = 0;
    p.stage++;
    if (p.stage === 5) {
      g.segments = { ...g.segments };
      for (const id of p.segments)
        g.segments[id] = { ...g.segments[id], isElectrified: true, electrificationCost: 0 };
    }
  }
  let boundary = midnight;
  let eventGuard = 0;
  const maxEvents = 50_000;
  while (eventGuard++ < maxEvents) {
    let time = boundary,
      action = () => {
        closeDay(g, c, boundary);
        boundary += day;
      };
    for (const l of c.lines) {
      if (!l.paused && Number.isFinite(l.next) && l.next < time) {
        time = l.next;
        action = () => {
          l.next = Math.max(time + 1, nextSlot(l.departures, time + 1));
          for (const u of l.fleet) if (l.config.autoService && u.km >= u.nextService) service(c, l, u, time);
          const u = l.fleet.find((x) => !x.run && x.serviceUntil <= time && x.km < x.nextService);
          if (u)
            u.run = { index: 0, dir: 1, at: time, start: time, scheduled: time, moving: false, onboard: [] };
        };
      }
      for (const u of l.fleet)
        if (u.run && Number.isFinite(u.run.at) && u.run.at < time) {
          time = u.run.at;
          action = () => move(g, c, l, u, time);
        }
    }
    if (time > end) break;
    action();
    if (time === end && time % day === 0) break;
  }
  return milestones(g, c, end);
}
