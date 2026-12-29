import { ArrowRightLeft, Layers, Move, Warehouse, Waypoints } from 'lucide-react';
import type { CustomIntegratedDepotSpec, CustomStationEmplasemenOverride } from '../../sim/mapOverrides';
import { useGameStore } from '../../store/useGameStore';
import type { Dispatch, SetStateAction } from 'react';
import type { StationLayoutConfig } from '../../game/stationLayoutConfig';
import type { GameState, Station } from '../../sim/types';
import type { StationVduLayout } from './useStationVduLayout';

interface VduDepotPanelProps {
  game: GameState;
  layout: StationVduLayout;
  transferTargetId: string;
  setTransferTargetId: Dispatch<SetStateAction<string>>;
  station: Station;
  resolvedLayout: StationLayoutConfig;
  mutateLayout: (
    fn: (draft: CustomStationEmplasemenOverride) => CustomStationEmplasemenOverride | null,
    seedFromResolved?: boolean,
    pushUndo?: boolean,
  ) => void;
  currentDepot: CustomIntegratedDepotSpec | null;
  depotSidingCount: number;
  isManggaraiRampActive: boolean;
}

/** Depo terpadu dan ramp antardek. */
export function VduDepotPanel({
  game,
  layout,
  transferTargetId,
  setTransferTargetId,
  station,
  resolvedLayout,
  mutateLayout,
  currentDepot,
  depotSidingCount,
  isManggaraiRampActive,
}: VduDepotPanelProps) {
  const { incidentSegments, allStationsSorted, hasUpperDeck } = layout;
  const closeStationVdu = useGameStore((s) => s.closeStationVdu);
  const syncDepotLayoutAndLeadTrack = useGameStore((s) => s.syncDepotLayoutAndLeadTrack);
  const transferDepotToStation = useGameStore((s) => s.transferDepotToStation);
  const detachDepotToStandaloneAction = useGameStore((s) => s.detachDepotToStandaloneAction);
  const startDepotLeadTrackFrom = useGameStore((s) => s.startDepotLeadTrackFrom);
  const depotMainlineIsDouble = resolvedLayout.mainlineCount >= 2;

  return (
    <div className="te-tab-body">
      {hasUpperDeck && resolvedLayout.upperDeck && (
        <div className="te-card is-accent">
          <div className="te-card-head">
            <span className="te-card-title">
              <Layers size={13} /> Stasiun Bertingkat
            </span>
          </div>
          <div className="te-card-body">
            {resolvedLayout.variant === 'manggarai_multilevel' && (
              <div className="te-compact-row">
                <span className="u-fs-11 u-fw-700">Ramp GMR→LT.1</span>
                <button
                  type="button"
                  className={`${isManggaraiRampActive ? 'te-btn-danger' : 'te-btn-primary'} u-p-4-9 u-fs-10-5`}
                  style={{ flex: 'none' }}
                  onClick={() =>
                    mutateLayout((draft) => ({
                      ...draft,
                      upperDeck: {
                        ...(draft.upperDeck ?? {}),
                        gambirGroundRamp: !isManggaraiRampActive,
                      },
                    }))
                  }
                >
                  {isManggaraiRampActive ? 'Nonaktifkan' : 'Aktifkan'}
                </button>
              </div>
            )}
            {incidentSegments.map((seg) => {
              const otherId = seg.fromId === station.id ? seg.toId : seg.fromId;
              const otherCode = game.stations[otherId]?.code ?? otherId;
              const upperSegIds = resolvedLayout.upperDeck?.segmentIds ?? [];
              const isOnUpper = upperSegIds.includes(seg.id);
              return (
                <div key={seg.id} className="te-compact-row">
                  <span className="te-badge-code">{otherCode}</span>
                  <div className="te-btn-group">
                    <button
                      type="button"
                      className={`te-chip ${!isOnUpper ? 'active' : ''}`}
                      onClick={() =>
                        mutateLayout((draft) => ({
                          ...draft,
                          upperDeck: {
                            ...(draft.upperDeck ?? {}),
                            segmentIds: upperSegIds.filter((x) => x !== seg.id),
                          },
                        }))
                      }
                    >
                      Lt. 1
                    </button>
                    <button
                      type="button"
                      className={`te-chip ${isOnUpper ? 'active' : ''}`}
                      onClick={() =>
                        mutateLayout((draft) => ({
                          ...draft,
                          upperDeck: {
                            ...(draft.upperDeck ?? {}),
                            segmentIds: Array.from(new Set([...upperSegIds, seg.id])),
                          },
                        }))
                      }
                    >
                      Lt. 2
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="te-card">
        <div className="te-card-head">
          <span className="te-card-title">
            <Warehouse size={13} /> {station.isDepotOnly ? 'Depo Mandiri' : 'Fasilitas Depo'}
          </span>
          <label className="te-switch">
            <input
              type="checkbox"
              checked={Boolean(station.hasDepot)}
              onChange={(e) =>
                syncDepotLayoutAndLeadTrack(station.id, {
                  disableDepot: !e.target.checked,
                })
              }
            />
            <span>{station.hasDepot ? 'Aktif' : 'Nonaktif'}</span>
          </label>
        </div>
        {station.hasDepot && (
          <div className="te-card-body">
            {station.isDepotOnly && (
              <div className="te-field">
                <span>Jalur Akses Depo</span>
                <div className="te-seg-control u-cols-2">
                  <button
                    type="button"
                    className={!depotMainlineIsDouble ? 'active' : ''}
                    onClick={() =>
                      syncDepotLayoutAndLeadTrack(station.id, {
                        depotMainlineMode: 'single',
                        syncConnectedSegments: true,
                      })
                    }
                  >
                    Single (L1)
                  </button>
                  <button
                    type="button"
                    className={depotMainlineIsDouble ? 'active' : ''}
                    onClick={() =>
                      syncDepotLayoutAndLeadTrack(station.id, {
                        depotMainlineMode: 'double',
                        syncConnectedSegments: true,
                      })
                    }
                  >
                    Double (L1–L2)
                  </button>
                </div>
              </div>
            )}

            <div className="te-field">
              <span>Jumlah Jalur Depo</span>
              <div className="te-stepper">
                <button
                  type="button"
                  disabled={depotSidingCount <= 1}
                  onClick={() => {
                    const nextCnt = Math.max(1, depotSidingCount - 1);
                    syncDepotLayoutAndLeadTrack(station.id, {
                      depotPatch: {
                        sidingLabels: Array.from({ length: nextCnt }, (_, i) => `D${i + 1}`),
                      },
                    });
                  }}
                >
                  −
                </button>
                <span className="mono">D1–D{depotSidingCount}</span>
                <button
                  type="button"
                  disabled={depotSidingCount >= 8}
                  onClick={() => {
                    const nextCnt = Math.min(8, depotSidingCount + 1);
                    syncDepotLayoutAndLeadTrack(station.id, {
                      depotPatch: {
                        sidingLabels: Array.from({ length: nextCnt }, (_, i) => `D${i + 1}`),
                      },
                    });
                  }}
                >
                  +
                </button>
              </div>
            </div>

            <div className="te-field">
              <span>Sisi Depo</span>
              <div className="te-seg-control u-cols-2">
                <button
                  type="button"
                  className={(currentDepot?.side ?? 'bottom') === 'top' ? 'active' : ''}
                  onClick={() =>
                    syncDepotLayoutAndLeadTrack(station.id, {
                      depotPatch: { side: 'top' },
                    })
                  }
                >
                  Utara
                </button>
                <button
                  type="button"
                  className={(currentDepot?.side ?? 'bottom') === 'bottom' ? 'active' : ''}
                  onClick={() =>
                    syncDepotLayoutAndLeadTrack(station.id, {
                      depotPatch: { side: 'bottom' },
                    })
                  }
                >
                  Selatan
                </button>
              </div>
            </div>

            <div className="te-field">
              <span>Sambungan Wesel Depo</span>
              <div className="te-seg-control">
                {(
                  [
                    ['left', 'Kiri'],
                    ['both', 'Tembus'],
                    ['right', 'Kanan'],
                  ] as const
                ).map(([ce, lbl]) => (
                  <button
                    key={ce}
                    type="button"
                    className={(currentDepot?.connectEnd ?? 'right') === ce ? 'active' : ''}
                    onClick={() =>
                      syncDepotLayoutAndLeadTrack(station.id, {
                        depotPatch: { connectEnd: ce },
                      })
                    }
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="te-check-row">
              <label>
                <input
                  type="checkbox"
                  checked={currentDepot?.hasShed ?? true}
                  onChange={(e) =>
                    syncDepotLayoutAndLeadTrack(station.id, {
                      depotPatch: { hasShed: e.target.checked },
                    })
                  }
                />
                <span>Hanggar Depo</span>
              </label>
            </div>

            <div className="te-action-row">
              <button
                type="button"
                className="te-btn-primary"
                onClick={() => {
                  closeStationVdu();
                  startDepotLeadTrackFrom(station.id);
                }}
              >
                <Waypoints size={12} /> Bangun Jalur Depo
              </button>
            </div>

            {!station.isDepotOnly && (
              <button
                type="button"
                className="te-btn-ghost"
                onClick={() => detachDepotToStandaloneAction(station.id)}
              >
                <Move size={12} /> Pisah Depo Mandiri
              </button>
            )}

            <div className="te-item-card">
              <div className="te-mini-heading">
                <ArrowRightLeft size={11} /> Pindahkan Depo
              </div>
              <div className="te-action-row">
                <select
                  className="u-flex-1 u-min-w-0"
                  value={transferTargetId}
                  onChange={(e) => setTransferTargetId(e.target.value)}
                >
                  <option value="">Pilih Stasiun Tujuan</option>
                  {allStationsSorted
                    .filter((s) => s.id !== station.id && s.unlocked)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} · {s.name}
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  className="te-mini-btn"
                  disabled={!transferTargetId}
                  onClick={() => {
                    if (!transferTargetId) return;
                    transferDepotToStation(station.id, transferTargetId);
                    setTransferTargetId('');
                  }}
                >
                  Pindah
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
