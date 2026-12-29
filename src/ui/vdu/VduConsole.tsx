import {
  ArrowLeft,
  ArrowRight,
  GitBranch,
  Grid3x3,
  LayoutGrid,
  MousePointerClick,
  Settings2,
  Shield,
  Spline,
  TrafficCone,
  Trash2,
  Warehouse,
} from 'lucide-react';
import type { CustomEmplasemenTrackSpec } from '../../sim/mapOverrides';
import { isStationTrackRole } from '../../sim/stationTrackRoles';
import {
  type EmplasemenWeselDraft,
  useGameStore,
  type VduEditorSidePanel,
  type EmplasemenWeselKindOption,
} from '../../store/useGameStore';
import {
  VduPlatIslandIllus,
  VduPlatSideIllus,
  VduRoleDepotIllus,
  VduRoleFreightIllus,
  VduSignalIllus,
  VduTrackLenIllus,
  VduWeselScissorIllus,
  VduWeselTurnoutIllus,
} from '../TrackEditorIllustrations';
import {
  type VduUnifiedTool,
  SERVICE_META,
  TRACK_ROLE_META,
  TRACK_LENGTH_PRESETS,
  PLATFORM_LENGTH_PRESETS,
  PLATFORM_WIDTH_PRESETS,
  clamp,
} from './vduModel';
import type { PlacementOptions } from './usePlacementOptions';
import type { StationVduLayout } from './useStationVduLayout';

interface VduConsoleProps {
  layout: StationVduLayout;
  showGrid: boolean;
  weselDraft: EmplasemenWeselDraft | null;
  vduPanel: VduEditorSidePanel;
  vduTool: VduUnifiedTool;
  placement: PlacementOptions;
  selectVduTool: (next: VduUnifiedTool) => void;
}

/** Alat pasang dan pilihannya. */
export function VduConsole({
  layout,
  showGrid,
  weselDraft,
  vduPanel,
  vduTool,
  placement,
  selectVduTool,
}: VduConsoleProps) {
  const { activeDeckSignals, activeTracks, activePlatforms, activeWesels, activeSignals, activeRules } =
    layout;
  const ed = useGameStore((s) => s.trackEditor);
  const setVduPanel = useGameStore((s) => s.setVduPanel);
  const setEmplasemenShowGrid = useGameStore((s) => s.setEmplasemenShowGrid);
  const setEmplasemenToolOption = useGameStore((s) => s.setEmplasemenToolOption);
  // Auto-sync connectsAt when switching track role to dead-end / depot / mainline
  const chooseNewTrackRole = (role: CustomEmplasemenTrackSpec['role']) => {
    placement.setNewTrackRole(role);
    if (role !== 'balai_yasa_siding') {
      setEmplasemenToolOption({ emplasemenTrackRole: role });
    }
    if (isStationTrackRole(role) || role === 'freight_siding') {
      placement.setNewTrackConnectsAt('both');
    } else {
      placement.setNewTrackConnectsAt('right');
    }
  };

  return (
    <div className="vdu-console-strip">
      {/* MODULE 1: MUTUALLY EXCLUSIVE TOOLS */}
      <div className="vdu-module">
        <div className="vdu-module-title">ALAT VDU</div>
        <div className="vdu-module-row">
          {(
            [
              ['select', 'Pilih', MousePointerClick],
              ['place_track', 'Jalur', Spline],
              ['place_platform', 'Peron', LayoutGrid],
              ['place_wesel', 'Wesel', GitBranch],
              ['place_signal', 'Sinyal', TrafficCone],
              ['delete', 'Hapus', Trash2],
            ] as Array<[VduUnifiedTool, string, typeof Spline]>
          ).map(([tId, lbl, Icon]) => (
            <button
              key={tId}
              type="button"
              className={`vdu-tool-tile ${vduTool === tId ? (tId === 'delete' ? 'is-danger' : 'is-active') : ''}`}
              onClick={() => selectVduTool(tId)}
            >
              <Icon size={14} />
              <span>{lbl}</span>
            </button>
          ))}
        </div>
      </div>

      {/* MODULE 2: STRICTLY CONTEXTUAL TOOL OPTIONS (ZERO OVERLAP!) */}
      <div className="vdu-module is-grow">
        <div className="vdu-module-title">
          {vduTool === 'place_track'
            ? 'OPSI TAMBAH JALUR'
            : vduTool === 'place_platform'
              ? 'OPSI TAMBAH PERON'
              : vduTool === 'place_wesel'
                ? 'OPSI PASANG WESEL'
                : vduTool === 'place_signal'
                  ? 'OPSI PASANG SINYAL'
                  : 'TAMPILAN & TELEMETRI'}
        </div>
        <div className="vdu-module-row">
          {vduTool === 'place_track' && (
            <>
              <div className="vdu-opt-cluster">
                {TRACK_ROLE_META.map((rm) => (
                  <button
                    key={rm.id}
                    type="button"
                    className={`vdu-illus-btn ${placement.newTrackRole === rm.id ? 'is-active' : ''}`}
                    onClick={() => chooseNewTrackRole(rm.id)}
                  >
                    {rm.renderIllus()}
                    <span>{rm.short}</span>
                  </button>
                ))}
              </div>

              {placement.newTrackRole !== 'mainline' && (
                <>
                  <div className="vdu-opt-cluster">
                    {TRACK_LENGTH_PRESETS.map((lp) => (
                      <button
                        key={lp.factor}
                        type="button"
                        className={`vdu-illus-btn is-compact ${Math.abs(placement.newTrackLenFactor - lp.factor) < 0.04 ? 'is-orange' : ''}`}
                        onClick={() => placement.setNewTrackLenFactor(lp.factor)}
                      >
                        <VduTrackLenIllus factor={lp.factor} />
                        <span className="mono">{lp.label}</span>
                      </button>
                    ))}
                    <div className="vdu-mini-stepper">
                      <button
                        type="button"
                        onClick={() =>
                          placement.setNewTrackLenFactor((v) => Number(clamp(v - 0.1, 0.35, 1.45).toFixed(2)))
                        }
                      >
                        −
                      </button>
                      <span className="mono">{Math.round(placement.newTrackLenFactor * 100)}%</span>
                      <button
                        type="button"
                        onClick={() =>
                          placement.setNewTrackLenFactor((v) => Number(clamp(v + 0.1, 0.35, 1.45).toFixed(2)))
                        }
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div className="vdu-opt-cluster">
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
                        className={`vdu-opt-btn ${placement.newTrackConnectsAt === ce ? 'is-active' : ''}`}
                        onClick={() => placement.setNewTrackConnectsAt(ce)}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </>
              )}

              <div className="vdu-opt-cluster">
                {SERVICE_META.map((svc) => {
                  const on = placement.newTrackServices.includes(svc.id);
                  return (
                    <button
                      key={svc.id}
                      type="button"
                      className={`vdu-opt-btn ${on ? 'is-green' : ''}`}
                      onClick={() =>
                        placement.setNewTrackServices((prev) =>
                          on ? prev.filter((x) => x !== svc.id) : [...prev, svc.id],
                        )
                      }
                    >
                      {svc.short}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {vduTool === 'place_platform' && (
            <>
              <div className="vdu-opt-cluster">
                <button
                  type="button"
                  className={`vdu-illus-btn ${ed.emplasemenPlatformKind === 'island' ? 'is-active' : ''}`}
                  onClick={() => setEmplasemenToolOption({ emplasemenPlatformKind: 'island' })}
                >
                  <VduPlatIslandIllus size={28} />
                  <span>Pulau</span>
                </button>
                <button
                  type="button"
                  className={`vdu-illus-btn ${ed.emplasemenPlatformKind === 'side' ? 'is-active' : ''}`}
                  onClick={() => setEmplasemenToolOption({ emplasemenPlatformKind: 'side' })}
                >
                  <VduPlatSideIllus size={28} />
                  <span>Sisi</span>
                </button>
              </div>
              <div className="vdu-opt-cluster">
                {PLATFORM_LENGTH_PRESETS.map((lp) => (
                  <button
                    key={lp.factor}
                    type="button"
                    className={`vdu-opt-btn ${Math.abs(placement.newPlatLenFactor - lp.factor) < 0.04 ? 'is-orange' : ''}`}
                    onClick={() => placement.setNewPlatLenFactor(lp.factor)}
                  >
                    P {lp.label}
                  </button>
                ))}
              </div>
              <div className="vdu-opt-cluster">
                {PLATFORM_WIDTH_PRESETS.map((wp) => (
                  <button
                    key={wp.factor}
                    type="button"
                    className={`vdu-opt-btn ${Math.abs(placement.newPlatWidthFactor - wp.factor) < 0.04 ? 'is-active' : ''}`}
                    onClick={() => placement.setNewPlatWidthFactor(wp.factor)}
                  >
                    {wp.label}
                  </button>
                ))}
              </div>
            </>
          )}

          {vduTool === 'place_wesel' && (
            <>
              <div className="vdu-opt-cluster">
                {(
                  [
                    ['auto', 'Otomatis', <VduWeselTurnoutIllus key="a" size={26} />],
                    ['turnout', 'Belok', <VduWeselTurnoutIllus key="t" size={26} />],
                    ['scissor', 'Inggris', <VduWeselScissorIllus key="s" size={26} />],
                    ['depot_lead', 'Depo', <VduRoleDepotIllus key="d" size={26} />],
                    ['freight_lead', 'Kargo', <VduRoleFreightIllus key="f" size={26} />],
                  ] as Array<[EmplasemenWeselKindOption, string, React.ReactNode]>
                ).map(([wk, lbl, illus]) => (
                  <button
                    key={wk}
                    type="button"
                    className={`vdu-illus-btn ${ed.emplasemenWeselKind === wk ? 'is-active' : ''}`}
                    onClick={() => setEmplasemenToolOption({ emplasemenWeselKind: wk })}
                  >
                    {illus}
                    <span>{lbl}</span>
                  </button>
                ))}
              </div>
              <span className={`vdu-step-badge ${weselDraft ? 'is-step2' : ''}`}>
                {weselDraft ? `Titik A: ${weselDraft.fromLabel} → Pilih B` : 'Langkah 1: Pilih Titik A'}
              </span>
            </>
          )}

          {vduTool === 'place_signal' && (
            <>
              <div className="vdu-opt-cluster">
                {(
                  [
                    ['starter', 'SK Keluar'],
                    ['home', 'SM Masuk'],
                    ['shunt', 'SL Langsir'],
                  ] as const
                ).map(([sk, lbl]) => (
                  <button
                    key={sk}
                    type="button"
                    className={`vdu-illus-btn ${ed.emplasemenSignalKind === sk ? 'is-active' : ''}`}
                    onClick={() => setEmplasemenToolOption({ emplasemenSignalKind: sk })}
                  >
                    <VduSignalIllus kind={sk} size={26} />
                    <span>{lbl}</span>
                  </button>
                ))}
              </div>
              <div className="vdu-opt-cluster">
                <button
                  type="button"
                  className={`vdu-opt-btn ${placement.newSignalFacing === -1 ? 'is-orange' : ''}`}
                  onClick={() => placement.setNewSignalFacing(-1)}
                >
                  <ArrowLeft size={12} /> Kiri
                </button>
                <button
                  type="button"
                  className={`vdu-opt-btn ${placement.newSignalFacing === 1 ? 'is-orange' : ''}`}
                  onClick={() => placement.setNewSignalFacing(1)}
                >
                  Kanan <ArrowRight size={12} />
                </button>
              </div>
            </>
          )}

          {(vduTool === 'select' || vduTool === 'delete') && (
            <>
              <button
                type="button"
                className={`vdu-opt-btn ${showGrid ? 'is-active' : ''}`}
                onClick={() => setEmplasemenShowGrid(!showGrid)}
              >
                <Grid3x3 size={12} /> Grid Snap
              </button>
              <div className="vdu-metrics-strip">
                <span className="vdu-metric-box">
                  <b className="mono">{activeTracks.length}</b>
                  <small>Jalur</small>
                </span>
                <span className="vdu-metric-box">
                  <b className="mono">{activePlatforms.length}</b>
                  <small>Peron</small>
                </span>
                <span className="vdu-metric-box">
                  <b className="mono">{activeWesels.length}</b>
                  <small>Wesel</small>
                </span>
                <span className="vdu-metric-box">
                  <b className="mono">{activeDeckSignals.length + activeSignals.length}</b>
                  <small>Sinyal</small>
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* MODULE 3: SIDE DRAWERS (POLICY, DEPO, INFO STASIUN) */}
      <div className="vdu-module">
        <div className="vdu-module-title">PANEL STASIUN</div>
        <div className="vdu-module-row">
          <button
            type="button"
            className={`vdu-opt-btn ${vduPanel === 'policy' ? 'is-orange' : ''}`}
            onClick={() => setVduPanel('policy')}
          >
            <Shield size={12} /> Policy
            <span className="vdu-count-pill mono">{activeRules.length}</span>
          </button>
          <button
            type="button"
            className={`vdu-opt-btn ${vduPanel === 'depo' ? 'is-orange' : ''}`}
            onClick={() => setVduPanel('depo')}
          >
            <Warehouse size={12} /> Depo
          </button>
          <button
            type="button"
            className={`vdu-opt-btn ${vduPanel === 'station' ? 'is-orange' : ''}`}
            onClick={() => setVduPanel('station')}
          >
            <Settings2 size={12} /> Stasiun
          </button>
        </div>
      </div>
    </div>
  );
}
