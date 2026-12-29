import { Tag, Wand2, Zap } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import {
  KRL_PSO_MAX_FARE,
  KRL_PSO_MIN_OTP,
  analyzeClassTariff,
  computeCommuterPsoSubsidyPerPax,
  estimateCorridorClassDemandPerTrip,
  evaluateCorridorFareMarket,
  getRecommendedCommuterFare,
  getRecommendedCommuterFares,
  isCommuterRoute,
} from '../../sim/economy';
import { getRouteYesterday, isClassOnRoute } from '../../sim/classMarket';
import type { Route, GameState } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import { formatRupiahExact } from '../format';
import { PriceTag } from '../PriceTag';
import type { Dispatch, SetStateAction } from 'react';
import type { ScheduleDraftState } from './routePanelState';

interface ClassFareEditorProps {
  game: GameState;
  schedule: ScheduleDraftState;
  setTab: Dispatch<SetStateAction<'routes' | 'timetable' | 'new' | 'network'>>;
  r: Route;
  moodColor: (m: string) => 'var(--emerald)' | 'var(--cobalt)' | 'var(--amber)' | 'var(--vermilion)';
}

/** Tarif tiap kelas dan tarif ideal. */
export function ClassFareEditor({ game, schedule, setTab, r, moodColor }: ClassFareEditorProps) {
  const updateRouteFares = useGameStore((s) => s.updateRouteFares);
  const applyMarketFaresToRoute = useGameStore((s) => s.applyMarketFaresToRoute);
  const originCode = game.stations[r.stationIds[0]]?.code ?? r.stationIds[0];
  const destCode =
    game.stations[r.stationIds[r.stationIds.length - 1]]?.code ?? r.stationIds[r.stationIds.length - 1];
  const yesterday = getRouteYesterday(game, r);
  const tripsPerDay = r.schedule?.tripsPerDay ?? 3;
  const classPool = estimateCorridorClassDemandPerTrip(game, r);
  const corridorMarket = evaluateCorridorFareMarket(game, {
    stationIds: r.stationIds,
    stopStationIds: r.stopStationIds,
    segmentIds: r.segmentIds,
    distanceKm: r.totalDistanceKm,
    routeId: r.id,
    routeFares: r.fares,
  });
  const eco = analyzeClassTariff(
    r.fares.economy,
    'economy',
    r.totalDistanceKm,
    game.fuel.marketPricePerLiter,
    game.reputation,
    game.otpPercent,
    72,
    tripsPerDay,
    corridorMarket,
  );
  const exec = analyzeClassTariff(
    r.fares.executive,
    'executive',
    r.totalDistanceKm,
    game.fuel.marketPricePerLiter,
    game.reputation,
    game.otpPercent,
    88,
    tripsPerDay,
    corridorMarket,
  );
  const lux = analyzeClassTariff(
    r.fares.luxury,
    'luxury',
    r.totalDistanceKm,
    game.fuel.marketPricePerLiter,
    game.reputation,
    game.otpPercent,
    96,
    tripsPerDay,
    corridorMarket,
  );
  const marketNeedsSync =
    Math.abs(eco.marketDeviationPct ?? 0) >= 8 ||
    Math.abs(exec.marketDeviationPct ?? 0) >= 8 ||
    Math.abs(lux.marketDeviationPct ?? 0) >= 8;

  return (
    <div
      className={game.tutorialStep === 4 || game.tutorialStep === 10 ? 'tutorial-red-box' : undefined}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        padding: game.tutorialStep === 4 || game.tutorialStep === 10 ? 6 : 0,
      }}
    >
      {(game.tutorialStep === 4 || game.tutorialStep === 10) && (
        <div className="u-row u-between u-gap-6">
          <span className="tutorial-red-tag">Atur Tarif & Okupansi Kelas</span>
          {game.tutorialStep === 4 && (
            <button
              type="button"
              className="game-btn primary u-p-2-7 u-fs-9-5"
              onClick={() => {
                sfx.click();
                schedule.setSchedRedStep(6);
                setTab('timetable');
              }}
            >
              ← Kembali ke Jadwal
            </button>
          )}
        </div>
      )}
      <div className="u-row u-between u-gap-8">
        <span className="u-iflex u-fs-10 u-fw-800 u-c-muted u-items-center u-gap-4">
          {isCommuterRoute(r) ? <Zap size={11} color="#0284c7" /> : <Tag size={11} />}
          {isCommuterRoute(r)
            ? `TARIF KOMUTER KRL (${originCode} ↔ ${destCode})`
            : `TARIF UTAMA (${originCode} ↔ ${destCode})`}
        </span>
        <button
          type="button"
          className={`game-btn${marketNeedsSync ? ' primary' : ''} u-p-3-8 u-fs-10`}
          title="Sesuaikan tarif dengan acuan pasar"
          onClick={() => {
            sfx.click();
            if (isCommuterRoute(r)) {
              updateRouteFares(r.id, getRecommendedCommuterFares(r.totalDistanceKm));
            } else {
              applyMarketFaresToRoute(r.id);
            }
          }}
        >
          <Wand2 size={11} /> {isCommuterRoute(r) ? 'Tarif Ideal KRL' : 'Tarif Pasar'}
        </button>
      </div>

      {isCommuterRoute(r) ? (
        (() => {
          const krlFare = Math.max(3_000, Math.min(25_000, r.fares.economy));
          const krlBenchmark = getRecommendedCommuterFare(r.totalDistanceKm);
          const psoPerPax = computeCommuterPsoSubsidyPerPax(krlFare, game.otpPercent);
          const psoActive = psoPerPax > 0;
          return (
            <div
              className="u-col u-p-10-12 u-bg-surface u-r-10 u-gap-8"
              style={{ border: '1px solid rgba(2, 132, 199, 0.35)' }}
            >
              <div className="u-row u-between u-gap-8">
                <strong className="u-iflex u-fs-11-5 u-items-center u-gap-5">
                  <Zap size={12} color="#0284c7" /> Tarif Tunggal KRL Commuter
                </strong>
                <PriceTag amount={krlFare} tone="price" size="xs" />
              </div>
              <input
                type="range"
                className="game-slider"
                min={3_000}
                max={25_000}
                step={500}
                value={krlFare}
                onChange={(e) => {
                  sfx.sliderTick();
                  const val = Number(e.target.value);
                  updateRouteFares(r.id, { economy: val, executive: val, luxury: val });
                }}
              />
              <div className="u-row u-between u-gap-8 u-wrap u-fs-10">
                <span className="mono u-c-muted">
                  Acuan pasar: <PriceTag amount={krlBenchmark} exact size="xs" />
                </span>
                <span
                  className="badge-tag mono u-fs-9-5"
                  title={`Syarat ≤ ${formatRupiahExact(KRL_PSO_MAX_FARE)} · OTP ≥ ${KRL_PSO_MIN_OTP}%`}
                  style={{
                    background: psoActive ? 'var(--emerald-soft)' : 'var(--surface-alt)',
                    color: psoActive ? 'var(--emerald)' : 'var(--muted)',
                    padding: '2.5px 9px',
                  }}
                >
                  {psoActive ? (
                    <>
                      PSO Aktif <PriceTag amount={psoPerPax} exact signed size="xs" />
                    </>
                  ) : (
                    'PSO Nonaktif'
                  )}
                </span>
              </div>
            </div>
          );
        })()
      ) : (
        <div className="card-grid">
          {(
            [
              [
                'economy',
                'Ekonomi',
                eco,
                classPool.perTripEconomy,
                15_000,
                Math.max(250_000, eco.idealFare * 2),
              ],
              [
                'executive',
                'Eksekutif',
                exec,
                classPool.perTripExecutive,
                45_000,
                Math.max(550_000, exec.idealFare * 2),
              ],
              [
                'luxury',
                'Luxury',
                lux,
                classPool.perTripLuxury,
                120_000,
                Math.max(1_200_000, lux.idealFare * 2),
              ],
            ] as const
          ).map(([key, label, analysis, poolPax, minF, maxF]) => {
            const actual = key === 'luxury' ? undefined : yesterday?.classes?.[key];
            return (
              <div
                className="u-p-10-12 u-r-16 u-bg-surface-alt"
                key={key}
                style={{ border: '1px solid transparent' }}
              >
                <div className="u-flex u-between u-fs-11-5">
                  <span>
                    <strong>{label}</strong>
                    {actual && ` · kemarin terisi ${actual.loadPct}%`}
                  </span>
                  <span className="mono u-c-cobalt u-fw-600">
                    <PriceTag amount={r.fares[key]} exact total size="xs" />
                  </span>
                </div>
                <input
                  type="range"
                  className="game-slider"
                  min={minF}
                  max={maxF}
                  step={5_000}
                  aria-label={`Tarif ${label}`}
                  data-guide={key !== 'luxury' && isClassOnRoute(game, r.id, key) ? 'fare-slider' : undefined}
                  value={r.fares[key]}
                  onChange={(e) => {
                    sfx.sliderTick();
                    updateRouteFares(r.id, {
                      ...r.fares,
                      [key]: Number(e.target.value),
                    });
                  }}
                />
                <div className="u-flex u-between u-fs-10">
                  <span className="u-fw-600" style={{ color: moodColor(analysis.mood) }}>
                    {analysis.moodLabel}
                  </span>
                  <span className="mono u-c-muted">
                    ~{Math.round(poolPax * analysis.loadFactor)} pax · {Math.round(analysis.loadFactor * 100)}
                    %
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
