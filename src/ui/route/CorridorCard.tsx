import { ChevronDown, ChevronUp, LockOpen, Sparkles, TrendingUp, Zap } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { isRouteFullyElectrified } from '../../sim/economy';
import {
  type CorridorBundle,
  getCorridorElectrificationQuote,
  getDoubleTrackUpgradeCost,
  type SegmentUnlockEvaluation,
} from '../../sim/engine';
import { useGameStore } from '../../store/useGameStore';
import { StatusMark } from '../Chips';
import { formatKm } from '../format';
import { PriceTag } from '../PriceTag';
import type { GameState } from '../../sim/types';
import type { CorridorFilterState } from './routePanelState';

interface CorridorCardProps {
  game: GameState;
  corridors: CorridorFilterState;
  corridor: CorridorBundle;
  evalU: SegmentUnlockEvaluation;
}

/** Satu koridor beserta syarat dan biaya pembukaannya. */
export function CorridorCard({ game, corridors, corridor, evalU }: CorridorCardProps) {
  const unlockSegment = useGameStore((s) => s.unlockSegment);
  const upgradeSegmentDoubleTrack = useGameStore((s) => s.upgradeSegmentDoubleTrack);
  const electrifyCorridor = useGameStore((s) => s.electrifyCorridor);
  const isExpanded = corridors.expandedCorridorId === corridor.id;
  const isKetapangCorr = corridor.toCityId === 'BWI' || corridor.fromCityId === 'BWI';
  const firstSingleSeg = corridor.unlocked
    ? corridor.segmentIds
        .map((sid) => game.segments[sid])
        .find((s) => s && !s.isDoubleTrack && s.doubleTrackCost > 0)
    : undefined;
  const fromCode = game.stations[corridor.fromCityId]?.code ?? corridor.fromCityId;
  const toCode = game.stations[corridor.toCityId]?.code ?? corridor.toCityId;

  return (
    <div
      className={`game-card ${evalU.canUnlock || isExpanded ? 'highlight' : ''}`}
      style={{ padding: isExpanded ? undefined : '8px 10px', gap: isExpanded ? 7 : 0 }}
    >
      <div
        className="u-row u-between u-gap-8 u-pointer"
        onClick={() => {
          sfx.click();
          corridors.setExpandedCorridorId(isExpanded ? null : corridor.id);
        }}
      >
        <div className="u-flex-1 u-min-w-0">
          <div className="u-row u-gap-5 u-wrap">
            <span className="u-fs-12-5 u-fw-800">{corridor.title}</span>
            <span className="mono u-fs-10 u-fw-700 u-c-cobalt">
              {fromCode}↔{toCode}
            </span>
            {!corridor.unlocked ? (
              <span
                className="badge-tag u-fs-8-5"
                style={{
                  background: corridor.isInactive
                    ? 'var(--amber-soft)'
                    : isKetapangCorr
                      ? 'var(--vermilion-soft)'
                      : 'var(--cobalt-soft)',
                  color: corridor.isInactive
                    ? 'var(--amber)'
                    : isKetapangCorr
                      ? 'var(--vermilion)'
                      : 'var(--cobalt)',
                  border: `1px solid ${
                    corridor.isInactive
                      ? 'var(--amber)'
                      : isKetapangCorr
                        ? 'var(--vermilion)'
                        : 'var(--cobalt)'
                  }`,
                  padding: '1px 5px',
                }}
              >
                {corridor.isInactive && <Sparkles size={9} />} {evalU.tierLabel}
              </span>
            ) : (
              <span
                className="badge-tag mono u-bg-emerald-soft u-c-emerald u-fs-8-5"
                style={{ border: '1px solid var(--emerald)', padding: '1px 5px' }}
              >
                {corridor.isDoubleTrackAll ? '2T AKTIF' : '1T AKTIF'}
              </span>
            )}
          </div>
          <div className="mono u-fs-9-5 u-c-muted u-mt-2">
            {formatKm(corridor.totalDistanceKm)} • {corridor.isDoubleTrackAll ? 'Jalur Ganda' : 'Jalur Tunggal'}
            {corridor.smallStationIds.length > 0 ? ` • +${corridor.smallStationIds.length} Stasiun` : ''}
            {!corridor.unlocked ? (
              <>
                {' '}
                • <PriceTag amount={corridor.totalUnlockCost} size="xs" />
              </>
            ) : (
              ''
            )}
          </div>
        </div>

        <div className="u-row u-gap-5 u-shrink-0">
          {!corridor.unlocked && evalU.canUnlock && (
            <button
              type="button"
              className="game-btn primary u-p-4-8 u-fs-10"
              onClick={(e) => {
                e.stopPropagation();
                sfx.click();
                unlockSegment(corridor.id);
              }}
            >
              <LockOpen size={11} /> Buka
            </button>
          )}
          <span className="u-iflex u-c-muted u-items-center">
            {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </span>
        </div>
      </div>

      {isExpanded && (
        <div className="u-col u-gap-6" style={{ borderTop: '1px solid var(--rule-soft)', paddingTop: 7 }}>
          <div className="mono u-fs-9-5 u-c-muted">
            {corridor.stationIds.map((sid) => game.stations[sid]?.name ?? sid).join(' → ')}
          </div>

          {!corridor.unlocked && evalU.items.length > 0 && (
            <div className="u-flex u-wrap u-gap-4">
              {evalU.items.map((item) => (
                <span
                  key={item.label}
                  className="badge-tag u-fs-9"
                  style={{
                    background: item.met ? 'var(--emerald-soft)' : 'var(--paper)',
                    color: item.met ? 'var(--emerald)' : 'var(--muted)',
                    border: `1px solid ${item.met ? 'var(--emerald)' : 'var(--rule-soft)'}`,
                  }}
                >
                  <StatusMark ok={item.met} size={10} /> {item.label}
                </span>
              ))}
            </div>
          )}

          {!corridor.unlocked ? (
            <button
              type="button"
              className={`game-btn ${evalU.canUnlock ? 'primary' : ''}`}
              disabled={!evalU.canUnlock}
              onClick={() => {
                sfx.click();
                unlockSegment(corridor.id);
              }}
            >
              <LockOpen size={13} />
              {!evalU.isConnected ? (
                'Belum Terhubung'
              ) : !evalU.reqsMet ? (
                'Syarat Belum Terpenuhi'
              ) : !evalU.hasCash ? (
                <>
                  Kas Kurang <PriceTag amount={corridor.totalUnlockCost} size="xs" />
                </>
              ) : (
                <>
                  {corridor.isInactive ? 'Reaktivasi' : 'Buka Koridor'}{' '}
                  <PriceTag amount={corridor.totalUnlockCost} size="xs" />
                </>
              )}
            </button>
          ) : (
            <div className="u-row u-wrap u-gap-6">
              {firstSingleSeg ? (
                <button
                  type="button"
                  className="game-btn success"
                  disabled={game.cash < getDoubleTrackUpgradeCost(game, firstSingleSeg)}
                  onClick={() => upgradeSegmentDoubleTrack(firstSingleSeg.id)}
                >
                  <TrendingUp size={13} /> Jalur Ganda {firstSingleSeg.fromId}–{firstSingleSeg.toId}{' '}
                  <PriceTag amount={getDoubleTrackUpgradeCost(game, firstSingleSeg)} size="xs" />
                </button>
              ) : (
                <span className="u-fs-10-5 u-c-emerald u-fw-800">
                  <StatusMark ok /> Jalur Ganda Aktif
                </span>
              )}
              {(() => {
                const laaAll = isRouteFullyElectrified(game, corridor.segmentIds);
                if (laaAll) {
                  return (
                    <span
                      className="badge-tag mono u-iflex u-c-sky-ink u-fs-9-5 u-p-2-7 u-items-center u-gap-3"
                      style={{ background: 'rgba(2, 132, 199, 0.14)' }}
                    >
                      <Zap size={10} /> LAA 1500V Aktif
                    </span>
                  );
                }
                const elecQ = getCorridorElectrificationQuote(game, corridor.segmentIds);
                return (
                  <button
                    type="button"
                    className="game-btn primary u-fs-10 u-p-4-8"
                    disabled={!elecQ.canElectrify}
                    title={elecQ.reason}
                    onClick={() => electrifyCorridor(elecQ.segmentIds)}
                  >
                    <Zap size={11} /> Pasang LAA {elecQ.count} petak{' '}
                    <PriceTag amount={elecQ.totalCost} size="xs" />
                  </button>
                );
              })()}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
