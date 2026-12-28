import { useMemo } from 'react';
import {
  Crosshair,
  GitBranch,
  Layers,
  Maximize2,
  RotateCcw,
  Shield,
  Spline,
  Trash2,
  Warehouse,
  Zap,
} from 'lucide-react';
import { getActiveMapOverrides } from '../sim/mapOverrides';
import { getStationPlatformCount, isDoubleTrackStation } from '../sim/engine';
import { getStationFreightTerminal } from '../sim/freight';
import { resolveStationLayoutConfig } from '../game/stationLayoutConfig';
import { isStationTrackRole } from '../sim/stationTrackRoles';
import { useGameStore } from '../store/useGameStore';
import {
  VduPlatIslandIllus,
  VduRoleDepotIllus,
  VduSignalIllus,
  VduWeselTurnoutIllus,
} from './TrackEditorIllustrations';

/**
 * Compact, non-wordy Station Summary & Full-Screen Meja VDU Launcher (`design.md` compliant).
 * All track, platform, wesel, signal, depot, and policy edits happen cleanly in `StationVduEditor`
 * with zero duplicated controls in the map sidebar.
 */
export function EmplasemenLayoutEditor({ stationId }: { stationId: string }) {
  const game = useGameStore((s) => s.game);
  const mapOverrideRev = useGameStore((s) => s.trackEditor.mapOverrideRev);
  const openStationVdu = useGameStore((s) => s.openStationVdu);
  const setEmplasemenCanvasMode = useGameStore((s) => s.setEmplasemenCanvasMode);
  const resetStationToDefault = useGameStore((s) => s.resetStationToDefault);
  const deleteCustomStation = useGameStore((s) => s.deleteCustomStation);
  const setTrackEditorTool = useGameStore((s) => s.setTrackEditorTool);
  const selectEditorSegment = useGameStore((s) => s.selectEditorSegment);
  const focusMapLocation = useGameStore((s) => s.focusMapLocation);

  const station = game?.stations[stationId];

  const incidentSegments = useMemo(() => {
    if (!game || !station) return [];
    return Object.values(game.segments).filter(
      (seg) => seg.fromId === station.id || seg.toId === station.id
    );
  }, [game, station, mapOverrideRev]);

  const resolvedLayout = useMemo(() => {
    if (!game || !station) return null;
    const dbl = isDoubleTrackStation(game, station.id);
    const pCount = getStationPlatformCount(station);
    const freightLevel = (getStationFreightTerminal(game, station.id)?.level ?? 0) as 0 | 1 | 2 | 3;
    return resolveStationLayoutConfig(station, dbl, pCount, freightLevel);
  }, [game, station, mapOverrideRev]);

  if (!game || !station || !resolvedLayout) return null;

  const overrides = getActiveMapOverrides();
  const layoutOvr = overrides.stationLayouts[station.id] ?? {};
  const hasUpperDeck = Boolean(resolvedLayout.upperDeck);
  const groundTrackCount = (layoutOvr.tracks ?? resolvedLayout.tracks).filter(
    (t) => isStationTrackRole(t.role)
  ).length;
  const upperTrackCount = resolvedLayout.upperDeck
    ? (layoutOvr.upperDeck?.tracks ?? resolvedLayout.upperDeck.tracks).filter(
        (t) => isStationTrackRole(t.role)
      ).length
    : 0;
  const totalPassengerTracks = groundTrackCount + upperTrackCount;
  const ruleCount = layoutOvr.trackRoutingRules?.length ?? 0;
  const weselCount = (layoutOvr.wesels ?? resolvedLayout.wesels).length;
  const depotCount = (layoutOvr.integratedDepot ?? resolvedLayout.integratedDepot)?.sidingLabels.length ?? 0;

  return (
    <div className="te-section-stack">
      {/* Compact Station Header with Rounded-Square Code Badge */}
      <div className="te-entity-header">
        <div className="te-entity-id-row">
          <span className="te-code-square mono">{station.code}</span>
          <div style={{ minWidth: 0 }}>
            <div className="te-entity-title">{station.name}</div>
            <div className="te-metric-row">
              <span className="te-metric-chip mono">{totalPassengerTracks} Jalur</span>
              {hasUpperDeck && (
                <span className="te-metric-chip is-orange">
                  <Layers size={10} /> 2 Lantai
                </span>
              )}
              <span className="te-metric-chip mono">{weselCount} Wesel</span>
              {station.hasDepot && depotCount > 0 && (
                <span className="te-metric-chip is-blue mono">Depo D1–D{depotCount}</span>
              )}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="te-icon-btn"
          title="Fokus Peta"
          onClick={() => focusMapLocation(station.lat, station.lng, 18)}
        >
          <Crosshair size={13} />
        </button>
      </div>

      {/* Primary Full-Screen Meja VDU CTA + Visual Quick-Launch Tiles */}
      <div className="te-card is-accent">
        <div className="te-card-head">
          <span className="te-card-title">
            <Maximize2 size={13} /> Meja VDU Stasiun
          </span>
          <span className="te-metric-chip is-blue">Layar Penuh</span>
        </div>
        <div className="te-card-body">
          <button
            type="button"
            className="te-btn-primary"
            onClick={() => {
              setEmplasemenCanvasMode('select');
              openStationVdu(station.id, 'none');
            }}
          >
            <Maximize2 size={13} /> Buka Meja VDU ({station.code})
          </button>

          <div className="te-vdu-launch-grid">
            <button
              type="button"
              className="te-illus-card"
              onClick={() => {
                setEmplasemenCanvasMode('place_track');
                openStationVdu(station.id, 'none');
              }}
            >
              <VduPlatIslandIllus size={30} />
              <span>Jalur &amp; Peron</span>
            </button>
            <button
              type="button"
              className="te-illus-card"
              onClick={() => {
                setEmplasemenCanvasMode('place_wesel');
                openStationVdu(station.id, 'none');
              }}
            >
              <VduWeselTurnoutIllus size={30} />
              <span>Wesel</span>
            </button>
            <button
              type="button"
              className="te-illus-card"
              onClick={() => {
                setEmplasemenCanvasMode('place_signal');
                openStationVdu(station.id, 'none');
              }}
            >
              <VduSignalIllus kind="starter" size={28} />
              <span>Sinyal</span>
            </button>
            <button
              type="button"
              className="te-illus-card"
              onClick={() => openStationVdu(station.id, 'depo')}
            >
              <VduRoleDepotIllus size={30} />
              <span>Depo</span>
            </button>
          </div>

          <div className="te-action-row">
            <button
              type="button"
              className="te-btn-ghost"
              onClick={() => openStationVdu(station.id, 'policy')}
            >
              <Shield size={12} /> Policy ({ruleCount})
            </button>
            <button
              type="button"
              className="te-btn-ghost"
              onClick={() => openStationVdu(station.id, 'station')}
            >
              <Warehouse size={12} /> Info Stasiun
            </button>
          </div>
        </div>
      </div>

      {/* Connected Corridor Segments (Quick-Jump to Reshape) */}
      {incidentSegments.length > 0 && (
        <div className="te-card">
          <div className="te-card-head">
            <span className="te-card-title">
              <Spline size={13} /> Segmen Terhubung
            </span>
            <span className="te-metric-chip mono">{incidentSegments.length}</span>
          </div>
          <div className="te-card-body">
            <div className="te-pill-wrap">
              {incidentSegments.map((seg) => {
                const otherId = seg.fromId === station.id ? seg.toId : seg.fromId;
                const other = game.stations[otherId];
                return (
                  <button
                    key={seg.id}
                    type="button"
                    className="te-track-pill"
                    onClick={() => {
                      setTrackEditorTool('reshape');
                      selectEditorSegment(seg.id);
                    }}
                  >
                    <GitBranch size={10} />
                    <span>{other?.code ?? otherId}</span>
                    <span>{seg.isDoubleTrack ? '2T' : '1T'}</span>
                    {seg.isElectrified && <Zap size={10} />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Compact Reset & Delete Row */}
      <div className="te-action-row">
        <button
          type="button"
          className="te-btn-ghost"
          onClick={() => resetStationToDefault(station.id)}
        >
          <RotateCcw size={12} /> Reset Stasiun
        </button>
        <button
          type="button"
          className="te-btn-danger"
          onClick={() => deleteCustomStation(station.id)}
        >
          <Trash2 size={12} /> Hapus
        </button>
      </div>
    </div>
  );
}
