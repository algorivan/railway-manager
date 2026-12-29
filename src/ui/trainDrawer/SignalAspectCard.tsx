import { getSegmentBlockCount } from '../../sim/engine';
import type { GameState, Trainset } from '../../sim/types';

interface SignalAspectCardProps {
  game: GameState;
  train: Trainset;
}

/** Aspek sinyal dan petak blok di depan kereta. */
export function SignalAspectCard({ game, train }: SignalAspectCardProps) {
  const activeRt = game.routes[train.routeId!];
  const curSeg = game.segments[activeRt.segmentIds[train.currentSegmentIndex]];
  const blkCount = Math.max(1, curSeg ? getSegmentBlockCount(curSeg) : 1);
  const blkIdx = Math.min(blkCount, (train.currentBlockIndex ?? 0) + 1);
  const isDouble = Boolean(curSeg?.isDoubleTrack);
  const asp = train.status === 'waiting_signal' ? 'red' : (train.activeSignalAspect ?? 'green');
  const aspCode = asp === 'red' ? 'S7' : asp === 'yellow' ? 'S6' : 'S5';
  const aspColor = asp === 'red' ? '#dc2626' : asp === 'yellow' ? '#d97706' : '#16a34a';
  const aspLabel =
    asp === 'red' ? 'Sinyal Merah (S7)' : asp === 'yellow' ? 'Sinyal Kuning (S6)' : 'Sinyal Hijau (S5)';
  const blockW = 112 / blkCount;

  return (
    <div
      className="tsd-aspect-card"
      aria-label={`${aspLabel}, ${isDouble ? 'Jalur Ganda' : 'Jalur Tunggal'} blok ${blkIdx} dari ${blkCount}`}
    >
      <div className="tsd-aspect-signal" title={aspLabel}>
        <svg viewBox="0 0 18 34" width="16" height="30" aria-hidden="true">
          <rect x="2" y="1" width="14" height="32" rx="7" fill="#1e293b" />
          <circle
            cx="9"
            cy="8"
            r="3.2"
            fill={asp === 'red' ? '#ef4444' : '#475569'}
            opacity={asp === 'red' ? 1 : 0.4}
          />
          <circle
            cx="9"
            cy="17"
            r="3.2"
            fill={asp === 'yellow' ? '#f59e0b' : '#475569'}
            opacity={asp === 'yellow' ? 1 : 0.4}
          />
          <circle
            cx="9"
            cy="26"
            r="3.2"
            fill={asp === 'green' ? '#22c55e' : '#475569'}
            opacity={asp === 'green' ? 1 : 0.4}
          />
        </svg>
        <span
          className="tsd-aspect-code mono"
          style={{
            color: aspColor,
            borderColor: aspColor,
          }}
        >
          {aspCode}
        </span>
      </div>

      <div
        className="tsd-aspect-track"
        title={`${isDouble ? 'Jalur Ganda' : 'Jalur Tunggal'} · Blok ${blkIdx}/${blkCount}`}
      >
        <svg viewBox="0 0 120 26" width="100%" height="26" aria-hidden="true">
          {/* Sleepers */}
          {Array.from({ length: 15 }, (_, idx) => (
            <line
              key={idx}
              x1={6 + idx * 7.7}
              y1={isDouble ? 4 : 9}
              x2={6 + idx * 7.7}
              y2={isDouble ? 22 : 17}
              stroke="#cbd5e1"
              strokeWidth="1.5"
            />
          ))}
          {/* Track rails (Double = 2 parallel tracks, Single = 1 track) */}
          {isDouble ? (
            <>
              <line x1="4" y1="8" x2="116" y2="8" stroke="#64748b" strokeWidth="2.2" strokeLinecap="round" />
              <line
                x1="4"
                y1="18"
                x2="116"
                y2="18"
                stroke="#64748b"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </>
          ) : (
            <line x1="4" y1="13" x2="116" y2="13" stroke="#64748b" strokeWidth="2.6" strokeLinecap="round" />
          )}
          {/* Block section highlights */}
          {Array.from({ length: blkCount }, (_, i) => {
            const x = 4 + i * blockW;
            const isCur = i === blkIdx - 1;
            const railY = isDouble ? 18 : 13;
            return (
              <g key={i}>
                {i > 0 && (
                  <line x1={x} y1="3" x2={x} y2="23" stroke="#94a3b8" strokeWidth="1" strokeDasharray="2 2" />
                )}
                {isCur && (
                  <>
                    <line
                      x1={x + 2}
                      y1={railY}
                      x2={x + blockW - 2}
                      y2={railY}
                      stroke={aspColor}
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                    <polygon
                      points={`${x + blockW * 0.5 + 4},${railY} ${x + blockW * 0.5 - 3},${railY - 3.6} ${x + blockW * 0.5 - 3},${railY + 3.6}`}
                      fill="#ffffff"
                      stroke={aspColor}
                      strokeWidth="1"
                    />
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="tsd-aspect-badges mono">
        <span className="tsd-aspect-pill" title={isDouble ? 'Jalur Ganda' : 'Jalur Tunggal'}>
          {isDouble ? '2T' : '1T'}
        </span>
        <span className="tsd-aspect-pill" title={`Blok ${blkIdx} dari ${blkCount}`}>
          {blkIdx}/{blkCount}
        </span>
        {train.approachingPlatformTrack ? (
          <span className="tsd-aspect-pill is-track" title={`Masuk Jalur ${train.approachingPlatformTrack}`}>
            J{train.approachingPlatformTrack}
          </span>
        ) : null}
        {train.status === 'waiting_signal' && train.signalQueuePosition ? (
          <span className="tsd-aspect-pill is-queue" title={`Antrean #${train.signalQueuePosition}`}>
            #{train.signalQueuePosition}
          </span>
        ) : null}
      </div>
    </div>
  );
}
