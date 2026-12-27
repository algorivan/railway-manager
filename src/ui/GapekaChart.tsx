import {
  formatMinutesHHMM,
  formatMinutesWithDay,
  formatTrainServiceLabel,
  getRouteStopStationIds,
  type GapekaAnalysis,
} from '../sim/engine';
import type { GameState, Route } from '../sim/types';

interface CyclicPiece {
  t1: number; // 0..1440
  y1: number;
  t2: number; // 0..1440
  y2: number;
  isNextDay: boolean;
}

/**
 * Splits a GAPEKA stringline segment across 24:00 (1440 min) boundaries
 * so overnight trains wrap seamlessly from right edge (24:00) to left edge (00:00 H+1)!
 */
function splitCyclicSegment(tStart: number, yStart: number, tEnd: number, yEnd: number): CyclicPiece[] {
  const pieces: CyclicPiece[] = [];
  if (tEnd <= tStart) return pieces;

  let curT = tStart;
  let curY = yStart;
  const totalDt = tEnd - tStart;
  const totalDy = yEnd - yStart;

  // Guard against degenerate >3-day loops
  for (let guard = 0; guard < 4 && curT < tEnd; guard++) {
    const dayIdx = Math.floor(curT / 1440);
    const nextMidnight = (dayIdx + 1) * 1440;
    const segEndT = Math.min(tEnd, nextMidnight);
    const frac = (segEndT - tStart) / totalDt;
    const segEndY = yStart + totalDy * frac;

    const localT1 = curT - dayIdx * 1440;
    const localT2 = segEndT - dayIdx * 1440; // may be 1440 exactly
    pieces.push({
      t1: localT1,
      y1: curY,
      t2: localT2,
      y2: segEndY,
      isNextDay: dayIdx > 0,
    });

    curT = segEndT;
    curY = segEndY;
  }
  return pieces;
}

interface GapekaChartProps {
  game: GameState;
  route: Route;
  analysis: GapekaAnalysis;
  stopStationIds?: string[];
}

/**
 * Authentic Indonesian Railway GAPEKA (Grafik Perjalanan Kereta Api) Time-Distance Stringline Diagram
 * - X axis: 00:00 – 24:00 WIB (with Morning & Evening Peak Hour demand bands)
 * - Y axis: Corridor stations spaced proportionally by cumulative distance (km)
 * - Highlights scheduled Stop Stations (solid line + dot) vs Pass-Through / LS stations (dashed muted)
 */
export function GapekaChart({ game, route, analysis, stopStationIds }: GapekaChartProps) {
  const W = 440;
  const H = 216;
  const padL = 46;
  const padR = 12;
  const padT = 22;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xOf = (min: number) => padL + (Math.max(0, Math.min(1440, min)) / 1440) * plotW;
  const stopSet = new Set(getRouteStopStationIds(route, stopStationIds));

  // Compute cumulative distance fraction for each station on the route
  const stationPoints: Array<{ id: string; code: string; frac: number; y: number; isStop: boolean }> = [];
  let accKm = 0;
  const totalKm = Math.max(1, route.totalDistanceKm);
  route.stationIds.forEach((sid, idx) => {
    const frac = idx === 0 ? 0 : idx === route.stationIds.length - 1 ? 1 : accKm / totalKm;
    const st = game.stations[sid];
    stationPoints.push({
      id: sid,
      code: st?.code ?? sid,
      frac,
      y: padT + frac * plotH,
      isStop: idx === 0 || idx === route.stationIds.length - 1 || stopSet.has(sid),
    });
    if (idx < route.segmentIds.length) {
      accKm += game.segments[route.segmentIds[idx]]?.distanceKm ?? 20;
    }
  });

  const yOrigin = padT;
  const yTerminus = padT + plotH;

  // Current simulation time-of-day vertical line
  const simMinOfDay = Math.floor(((game.simTimeSec % 86400) + 86400) % 86400 / 60);
  const nowX = xOf(simMinOfDay);

  const hourTicks = [0, 3, 6, 9, 12, 15, 18, 21, 24];

  const turnStroke = analysis.hasTurnaroundViolation
    ? '#ec7d00'
    : analysis.turnaroundMin < 25
      ? '#b45309'
      : '#137347';

  return (
    <div className="gapeka-svg-frame">
      <div className="gapeka-header-bar">
        <span style={{ fontWeight: 800, letterSpacing: 0.4 }}>
          GAPEKA · JARAK × WAKTU
        </span>
        <span className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
          WIB {formatMinutesHHMM(simMinOfDay)}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        style={{ display: 'block', background: '#ffffff' }}
        role="img"
        aria-label={`Diagram GAPEKA ${route.name}`}
      >
        {/* Off-peak Dini Hari zone (00:00 - 04:00) */}
        <rect
          x={xOf(0)}
          y={padT}
          width={xOf(240) - xOf(0)}
          height={plotH}
          fill="#e2e8f0"
          opacity={0.45}
        />

        {/* Morning Peak Zone (06:00 - 09:00, 1.40x demand) */}
        <rect
          x={xOf(360)}
          y={padT}
          width={xOf(540) - xOf(360)}
          height={plotH}
          fill="#fde68a"
          opacity={0.48}
        />
        <text
          x={(xOf(360) + xOf(540)) / 2}
          y={13}
          textAnchor="middle"
          fontSize="7.5"
          fontWeight="800"
          fill="#92400e"
          fontFamily="Outfit, DM Sans, sans-serif"
        >
          PUNCAK PAGI 1.4×
        </text>

        {/* Evening Peak Zone (15:00 - 19:00, 1.35x demand) */}
        <rect
          x={xOf(900)}
          y={padT}
          width={xOf(1140) - xOf(900)}
          height={plotH}
          fill="#fed7aa"
          opacity={0.45}
        />
        <text
          x={(xOf(900) + xOf(1140)) / 2}
          y={13}
          textAnchor="middle"
          fontSize="7.5"
          fontWeight="800"
          fill="#9a3412"
          fontFamily="Outfit, DM Sans, sans-serif"
        >
          PUNCAK SORE 1.35×
        </text>

        {/* Single-Track (1T) horizontal corridor shading so players visually spot crossing bottlenecks! */}
        {analysis.trackIntervals
          .filter((ti) => !ti.isDoubleTrack)
          .map((ti) => {
            const y1 = padT + ti.startFrac * plotH;
            const y2 = padT + ti.endFrac * plotH;
            return (
              <g key={`st_${ti.segmentId}`}>
                <rect
                  x={padL}
                  y={y1}
                  width={plotW}
                  height={Math.max(2, y2 - y1)}
                  fill="#fef3c7"
                  opacity={0.42}
                />
                <rect x={padL} y={y1} width={3} height={Math.max(2, y2 - y1)} fill="#d97706" />
              </g>
            );
          })}

        {/* Vertical hour gridlines */}
        {hourTicks.map((hr) => {
          const x = xOf(hr * 60);
          return (
            <g key={hr}>
              <line
                x1={x}
                y1={padT}
                x2={x}
                y2={padT + plotH}
                stroke={hr % 6 === 0 ? '#94a3b8' : '#e2e8f0'}
                strokeWidth={hr % 6 === 0 ? 0.9 : 0.6}
                strokeDasharray={hr % 6 === 0 ? undefined : '2,2'}
              />
              <text
                x={x}
                y={H - 6}
                textAnchor="middle"
                fontSize="8.5"
                fontWeight="700"
                fill="#475569"
                fontFamily="Outfit, DM Sans, sans-serif"
              >
                {String(hr).padStart(2, '0')}
              </text>
            </g>
          );
        })}

        {/* Horizontal station lines & station codes (solid = stop, dashed muted = pass-through LS) */}
        {stationPoints.map((sp, idx) => {
          const isEndpoint = idx === 0 || idx === stationPoints.length - 1;
          return (
            <g key={sp.id}>
              <line
                x1={padL}
                y1={sp.y}
                x2={W - padR}
                y2={sp.y}
                stroke={isEndpoint ? '#141619' : sp.isStop ? '#94a3b8' : '#e2e8f0'}
                strokeWidth={isEndpoint ? 1.2 : sp.isStop ? 0.8 : 0.6}
                strokeDasharray={sp.isStop ? undefined : '3,3'}
              />
              <text
                x={padL - 5}
                y={sp.y + 3}
                textAnchor="end"
                fontSize={isEndpoint ? '8.5' : sp.isStop ? '7.8' : '6.8'}
                fontWeight={isEndpoint ? '800' : sp.isStop ? '700' : '500'}
                fill={isEndpoint ? '#141619' : sp.isStop ? '#005a9c' : '#94a3b8'}
                fontFamily="Outfit, DM Sans, sans-serif"
              >
                {sp.isStop ? sp.code : `${sp.code}·`}
              </text>
            </g>
          );
        })}

        {/* Outer border of plot */}
        <rect
          x={padL}
          y={padT}
          width={plotW}
          height={plotH}
          fill="none"
          stroke="#141619"
          strokeWidth={1.2}
        />

        {/* GAPEKA Stringlines for each PP Trip (with seamless 24:00 -> 00:00 H+1 cyclic wrap!) */}
        {analysis.blocks.map((b) => {
          const outPieces = splitCyclicSegment(b.outboundStartMin, yOrigin, b.outboundEndMin, yTerminus);
          const turnPieces = splitCyclicSegment(b.outboundEndMin, yTerminus, b.returnStartMin, yTerminus);
          const retPieces = splitCyclicSegment(b.returnStartMin, yTerminus, b.returnEndMin, yOrigin);
          const outStartMod = ((b.outboundStartMin % 1440) + 1440) % 1440;
          const retStartMod = ((b.returnStartMin % 1440) + 1440) % 1440;
          const mainOut = outPieces[0];
          const tagX = mainOut ? (xOf(mainOut.t1) + xOf(mainOut.t2)) / 2 : xOf(outStartMod);
          const tagY = mainOut ? (mainOut.y1 + mainOut.y2) / 2 : (yOrigin + yTerminus) / 2;

          return (
            <g key={b.tripNo}>
              {/* Outbound diagonal line (Ganjil / Berangkat) */}
              {outPieces.map((p, idx) => (
                <g key={`out_${idx}`}>
                  <line
                    x1={xOf(p.t1)}
                    y1={p.y1}
                    x2={xOf(p.t2)}
                    y2={p.y2}
                    stroke="#005a9c"
                    strokeWidth={2.2}
                    strokeDasharray={p.isNextDay ? '5,2' : undefined}
                  >
                    <title>
                      KA #{b.tripNo} Berangkat: {formatMinutesWithDay(b.outboundStartMin)} →{' '}
                      {formatMinutesWithDay(b.outboundEndMin)}
                    </title>
                  </line>
                  {p.isNextDay && p.t1 === 0 && (
                    <g>
                      <rect x={padL + 2} y={Math.max(padT + 2, p.y1 - 6)} width={16} height={10} fill="#005a9c" rx={1.5} />
                      <text
                        x={padL + 10}
                        y={Math.max(padT + 9.5, p.y1 + 1.5)}
                        textAnchor="middle"
                        fontSize="6.5"
                        fontWeight="800"
                        fill="#ffffff"
                        fontFamily="Outfit, DM Sans, sans-serif"
                      >
                        +1
                      </text>
                    </g>
                  )}
                </g>
              ))}
              <circle cx={xOf(outStartMod)} cy={yOrigin} r={2.8} fill="#005a9c" />

              {/* Terminus Turnaround / Jeda Langsir horizontal bar */}
              {turnPieces.map((p, idx) => (
                <line
                  key={`turn_${idx}`}
                  x1={xOf(p.t1)}
                  y1={p.y1}
                  x2={xOf(p.t2)}
                  y2={p.y2}
                  stroke={turnStroke}
                  strokeWidth={3.2}
                  strokeDasharray={analysis.hasTurnaroundViolation ? '3,2' : undefined}
                >
                  <title>Jeda Langsir Terminus: {b.turnaroundMin} menit</title>
                </line>
              ))}

              {/* Return diagonal line (Genap / Kembali) */}
              {retPieces.map((p, idx) => (
                <g key={`ret_${idx}`}>
                  <line
                    x1={xOf(p.t1)}
                    y1={p.y1}
                    x2={xOf(p.t2)}
                    y2={p.y2}
                    stroke="#ec7d00"
                    strokeWidth={2.2}
                    strokeDasharray={p.isNextDay ? '5,2' : undefined}
                  >
                    <title>
                      KA #{b.tripNo} Kembali: {formatMinutesWithDay(b.returnStartMin)} →{' '}
                      {formatMinutesWithDay(b.returnEndMin)}
                    </title>
                  </line>
                  {p.isNextDay && p.t1 === 0 && (
                    <g>
                      <rect x={padL + 2} y={Math.min(yTerminus - 12, Math.max(padT + 2, p.y1 - 6))} width={16} height={10} fill="#ec7d00" rx={1.5} />
                      <text
                        x={padL + 10}
                        y={Math.min(yTerminus - 4.5, Math.max(padT + 9.5, p.y1 + 1.5))}
                        textAnchor="middle"
                        fontSize="6.5"
                        fontWeight="800"
                        fill="#ffffff"
                        fontFamily="Outfit, DM Sans, sans-serif"
                      >
                        +1
                      </text>
                    </g>
                  )}
                </g>
              ))}
              <circle cx={xOf(retStartMod)} cy={yTerminus} r={2.5} fill="#ec7d00" />

              {/* Compact Trip Number Tag near midpoint of outbound leg */}
              <rect
                x={Math.min(W - padR - 19, Math.max(padL + 1, tagX - 9))}
                y={tagY - 7}
                width={18}
                height={12}
                fill="#005a9c"
                rx={1}
              />
              <text
                x={Math.min(W - padR - 10, Math.max(padL + 10, tagX))}
                y={tagY + 2}
                textAnchor="middle"
                fontSize="7.5"
                fontWeight="800"
                fill="#ffffff"
                fontFamily="Outfit, DM Sans, sans-serif"
              >
                #{b.tripNo}
              </text>
            </g>
          );
        })}

        {/* Crossing / Persilangan markers (wrapped cyclically onto 00:00–24:00) */}
        {analysis.crossings.map((c, idx) => {
          const cx = xOf(((c.timeMin % 1440) + 1440) % 1440);
          const cy = padT + c.distanceFraction * plotH;
          return (
            <g key={`${c.outboundTripNo}_${c.returnTripNo}_${idx}`}>
              <circle
                cx={cx}
                cy={cy}
                r={c.isSingleTrack ? 5.2 : 3.4}
                fill={c.isSingleTrack ? '#fef3c7' : '#ffffff'}
                stroke={c.isSingleTrack ? '#ec7d00' : '#005a9c'}
                strokeWidth={1.6}
              >
                <title>
                  {c.isSingleTrack ? 'Persilangan Jalur Tunggal' : 'Berpapasan Jalur Ganda'} (KA #
                  {c.outboundTripNo} × {c.otherRouteName ? `${c.otherRouteName} #${c.returnTripNo}` : `KA #${c.returnTripNo}`}) pukul {formatMinutesWithDay(c.timeMin)}
                </title>
              </circle>
              {c.isSingleTrack && (
                <text
                  x={cx}
                  y={cy + 2.8}
                  textAnchor="middle"
                  fontSize="7.5"
                  fontWeight="900"
                  fill="#ec7d00"
                >
                  ×
                </text>
              )}
            </g>
          );
        })}

        {/* Overtake / Penyusulan markers (≫) */}
        {analysis.overtakes.map((ov, idx) => {
          const ox = xOf(((ov.timeMin % 1440) + 1440) % 1440);
          const oy = padT + ov.distanceFraction * plotH;
          return (
            <g key={`ov_${ov.segmentId}_${idx}`}>
              <polygon
                points={`${ox},${oy - 5.5} ${ox + 5.5},${oy} ${ox},${oy + 5.5} ${ox - 5.5},${oy}`}
                fill="#ecfdf5"
                stroke="#0f766e"
                strokeWidth={1.5}
              >
                <title>
                  Penyusulan ({ov.fastRouteName} menyusul {ov.slowRouteName}) pukul{' '}
                  {formatMinutesWithDay(ov.timeMin)} — KA lambat menepi di peron samping stasiun
                </title>
              </polygon>
              <text
                x={ox}
                y={oy + 2.4}
                textAnchor="middle"
                fontSize="6.5"
                fontWeight="900"
                fill="#0f766e"
              >
                »
              </text>
            </g>
          );
        })}

        {/* Live current simulation time indicator */}
        <line
          x1={nowX}
          y1={padT}
          x2={nowX}
          y2={padT + plotH}
          stroke="#137347"
          strokeWidth={1.2}
          strokeDasharray="3,2"
        />
        <rect x={Math.min(W - padR - 22, Math.max(padL, nowX - 11))} y={padT + 2} width={22} height={10} fill="#137347" />
        <text
          x={Math.min(W - padR - 11, Math.max(padL + 11, nowX))}
          y={padT + 9.5}
          textAnchor="middle"
          fontSize="6.5"
          fontWeight="800"
          fill="#ffffff"
          fontFamily="Outfit, DM Sans, sans-serif"
        >
          NOW
        </text>

        {/* Live active trains plotted directly along the NOW vertical timeline! */}
        {Object.values(game.trainsets)
          .filter(
            (t) =>
              t.routeId === route.id &&
              t.status !== 'parked' &&
              t.status !== 'maintenance'
          )
          .map((t) => {
            let kmBefore = 0;
            for (let i = 0; i < t.currentSegmentIndex && i < route.segmentIds.length; i++) {
              kmBefore += game.segments[route.segmentIds[i]]?.distanceKm ?? 20;
            }
            const curSegKm = game.segments[route.segmentIds[t.currentSegmentIndex]]?.distanceKm ?? 20;
            const segFrac =
              t.direction === 1
                ? Math.max(0, Math.min(1, t.segmentProgress))
                : 1 - Math.max(0, Math.min(1, t.segmentProgress));
            const curKm = kmBefore + curSegKm * segFrac;
            const liveY = padT + Math.max(0, Math.min(1, curKm / totalKm)) * plotH;
            const dotFill =
              t.status === 'breakdown' || t.status === 'waiting_fuel'
                ? '#ec7d00'
                : t.status === 'waiting_signal'
                  ? '#d97706'
                  : '#137347';
            const labelX = nowX > W - padR - 46 ? nowX - 6 : nowX + 6;
            const labelAnchor = nowX > W - padR - 46 ? 'end' : 'start';
            return (
              <g key={`live_${t.id}`}>
                <circle
                  cx={nowX}
                  cy={liveY}
                  r={4.2}
                  fill={dotFill}
                  stroke="#ffffff"
                  strokeWidth={1.3}
                >
                  <title>
                    {t.name} ({t.code}) • Status: {t.status} • Posisi: {Math.round(curKm)}/{totalKm} km
                  </title>
                </circle>
                <text
                  x={labelX}
                  y={liveY + 2.5}
                  textAnchor={labelAnchor}
                  fontSize="6.5"
                  fontWeight="800"
                  fill={dotFill}
                  fontFamily="Outfit, DM Sans, sans-serif"
                >
                  {formatTrainServiceLabel(game, t)}
                </text>
              </g>
            );
          })}
      </svg>

      <div className="gapeka-legend-bar">
        <span>
          <i style={{ background: '#005a9c' }} /> Berangkat (Ganjil)
        </span>
        <span>
          <i style={{ background: turnStroke }} /> Langsir ({analysis.turnaroundMin}m)
        </span>
        <span>
          <i style={{ background: '#ec7d00' }} /> Kembali (Genap)
        </span>
        {analysis.hasOvernightService && (
          <span style={{ color: 'var(--cobalt)', fontWeight: 800 }}>
            ⇢ Lintas Hari (+1)
          </span>
        )}
        {analysis.singleTrackSegments > 0 && (
          <span style={{ color: '#b45309', fontWeight: 700 }}>
            <i style={{ background: '#f59e0b', height: 6 }} /> Jalur Tunggal ({analysis.singleTrackSegments})
          </span>
        )}
        {analysis.singleTrackCrossings > 0 && (
          <span style={{ color: 'var(--vermilion)', fontWeight: 800 }}>
            ⊗ {analysis.singleTrackCrossings} Persilangan
          </span>
        )}
        {analysis.overtakes.length > 0 && (
          <span style={{ color: '#0f766e', fontWeight: 800 }}>
            » {analysis.overtakes.length} Susul
          </span>
        )}
      </div>
    </div>
  );
}
