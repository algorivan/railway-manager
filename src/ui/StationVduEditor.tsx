import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type {
  CustomEmplasemenPlatformSpec,
  CustomEmplasemenSignalSpec,
  CustomEmplasemenTrackSpec,
  CustomEmplasemenWeselSpec,
  CustomIntegratedDepotSpec,
  CustomStationEmplasemenOverride,
} from '../sim/mapOverrides';
import { useGameStore } from '../store/useGameStore';
import type { VduUnifiedTool, VduSnapPoint, VduDragState } from './vdu/vduModel';
import { usePlacementOptions } from './vdu/usePlacementOptions';
import { useStationVduLayout } from './vdu/useStationVduLayout';
import { VduTopbar } from './vdu/VduTopbar';
import { VduConsole } from './vdu/VduConsole';
import { VduCanvasStage } from './vdu/VduCanvasStage';
import { VduPolicyPanel } from './vdu/VduPolicyPanel';
import { VduDepotPanel } from './vdu/VduDepotPanel';
import { VduStationPanel } from './vdu/VduStationPanel';

export function StationVduEditor({ stationId }: { stationId: string }) {
  const game = useGameStore((s) => s.game);
  const ed = useGameStore((s) => s.trackEditor);
  const mapOverrideRev = ed.mapOverrideRev;
  const activeDeck = ed.activeEmplasemenDeck;
  const showGrid = ed.emplasemenShowGrid;
  const selectedItem = ed.selectedEmplasemenItem;
  const weselDraft = ed.weselDraft;
  const highlightRuleId = ed.highlightRuleId;
  const vduPanel = ed.vduPanel;
  const closeStationVdu = useGameStore((s) => s.closeStationVdu);
  const setVduPanel = useGameStore((s) => s.setVduPanel);
  const setEmplasemenCanvasMode = useGameStore((s) => s.setEmplasemenCanvasMode);
  const setWeselDraft = useGameStore((s) => s.setWeselDraft);
  const setSelectedEmplasemenItem = useGameStore((s) => s.setSelectedEmplasemenItem);
  const updateStationEmplasemenOverride = useGameStore((s) => s.updateStationEmplasemenOverride);

  const svgRef = useRef<SVGSVGElement | null>(null);

  // Single unified mutually-exclusive VDU tool (zero conflicting deleteMode vs canvasMode!)
  const [vduTool, setVduToolState] = useState<VduUnifiedTool>(ed.emplasemenCanvasMode);
  const placement = usePlacementOptions(ed);

  const [zoom, setZoom] = useState(1.0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hoverSnap, setHoverSnap] = useState<VduSnapPoint | null>(null);
  const [dragState, setDragState] = useState<VduDragState | null>(null);
  const [transferTargetId, setTransferTargetId] = useState('');
  const [stationPickerOpen, setStationPickerOpen] = useState(false);
  const [stationSearch, setStationSearch] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);

  const selectVduTool = useCallback(
    (next: VduUnifiedTool) => {
      setVduToolState(next);
      setWeselDraft(null);
      if (next !== 'select') setSelectedEmplasemenItem(null);
      if (next !== 'delete') {
        setEmplasemenCanvasMode(next);
      } else {
        setEmplasemenCanvasMode('select');
      }
    },
    [setWeselDraft, setSelectedEmplasemenItem, setEmplasemenCanvasMode],
  );

  useEffect(() => {
    setZoom(1.0);
    setPan({ x: 0, y: 0 });
    setHoverSnap(null);
    setDragState(null);
    setInfoOpen(false);
  }, [stationId, activeDeck]);
  const layout = useStationVduLayout(game, stationId, mapOverrideRev, activeDeck, highlightRuleId);
  const { station, resolvedLayout, layoutOvr, effectiveDeck, allPassengerTrackNos, slotBounds } = layout;

  const mutateLayout = useCallback(
    (
      fn: (draft: CustomStationEmplasemenOverride) => CustomStationEmplasemenOverride | null,
      seedFromResolved = false,
      pushUndo = true,
    ) => {
      if (!station || !resolvedLayout) return;
      updateStationEmplasemenOverride(
        station.id,
        (prev) => {
          const next: CustomStationEmplasemenOverride = { ...prev };
          if (seedFromResolved) {
            if (!next.tracks) next.tracks = resolvedLayout.tracks.map((t) => ({ ...t }));
            if (!next.platforms) {
              next.platforms = resolvedLayout.platforms.map((p) => ({
                ...p,
                servesTracks: [...p.servesTracks],
              }));
            }
            if (!next.wesels) next.wesels = resolvedLayout.wesels.map((w) => ({ ...w }));
          }
          return fn(next);
        },
        pushUndo,
      );
    },
    [station, resolvedLayout, updateStationEmplasemenOverride],
  );

  const mutateActiveDeck = useCallback(
    (
      mutator: (bucket: {
        tracks: CustomEmplasemenTrackSpec[];
        platforms: CustomEmplasemenPlatformSpec[];
        wesels: CustomEmplasemenWeselSpec[];
        signals: CustomEmplasemenSignalSpec[];
      }) => void,
      pushUndo = true,
    ) => {
      if (!station || !resolvedLayout) return;
      updateStationEmplasemenOverride(
        station.id,
        (prev) => {
          const next: CustomStationEmplasemenOverride = { ...prev };
          if (effectiveDeck === 'upper' && resolvedLayout.upperDeck) {
            const u = { ...(next.upperDeck ?? {}) };
            const bucket = {
              tracks: (u.tracks ?? resolvedLayout.upperDeck.tracks).map((t) => ({ ...t })),
              platforms: (u.platforms ?? resolvedLayout.upperDeck.platforms).map((p) => ({
                ...p,
                servesTracks: [...p.servesTracks],
              })),
              wesels: (u.wesels ?? resolvedLayout.upperDeck.wesels).map((w) => ({ ...w })),
              signals: (u.signals ?? []).map((s) => ({ ...s })),
            };
            mutator(bucket);
            next.upperDeck = { ...u, ...bucket };
          } else {
            const bucket = {
              tracks: (next.tracks ?? resolvedLayout.tracks).map((t) => ({ ...t })),
              platforms: (next.platforms ?? resolvedLayout.platforms).map((p) => ({
                ...p,
                servesTracks: [...p.servesTracks],
              })),
              wesels: (next.wesels ?? resolvedLayout.wesels).map((w) => ({ ...w })),
              signals: (next.signals ?? []).map((s) => ({ ...s })),
            };
            mutator(bucket);
            next.tracks = bucket.tracks;
            next.platforms = bucket.platforms;
            next.wesels = bucket.wesels;
            next.signals = bucket.signals;
          }
          return next;
        },
        pushUndo,
      );
    },
    [station, resolvedLayout, effectiveDeck, updateStationEmplasemenOverride],
  );

  const deleteSelectedItem = useCallback(() => {
    if (!selectedItem) return;
    if (selectedItem.kind === 'ramp') {
      mutateLayout((draft) => ({
        ...draft,
        upperDeck: { ...(draft.upperDeck ?? {}), gambirGroundRamp: false },
      }));
      setSelectedEmplasemenItem(null);
      return;
    }
    if (selectedItem.deck !== effectiveDeck) return;
    if (selectedItem.kind === 'wesel') {
      mutateActiveDeck((b) => {
        b.wesels.splice(selectedItem.index, 1);
      });
    } else if (selectedItem.kind === 'platform') {
      mutateActiveDeck((b) => {
        b.platforms.splice(selectedItem.index, 1);
      });
    } else if (selectedItem.kind === 'signal') {
      mutateActiveDeck((b) => {
        b.signals.splice(selectedItem.index, 1);
      });
    } else if (selectedItem.kind === 'track') {
      mutateActiveDeck((b) => {
        if (b.tracks.length <= 1) return;
        const rem = b.tracks[selectedItem.index];
        b.tracks.splice(selectedItem.index, 1);
        if (rem) {
          b.wesels = b.wesels.filter(
            (w) => Math.abs(w.fromSlot - rem.slotIndex) > 0.04 && Math.abs(w.toSlot - rem.slotIndex) > 0.04,
          );
        }
      });
    }
    setSelectedEmplasemenItem(null);
  }, [selectedItem, effectiveDeck, mutateLayout, mutateActiveDeck, setSelectedEmplasemenItem]);

  // Keyboard shortcuts inside VDU
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (infoOpen) {
          setInfoOpen(false);
        } else if (weselDraft) {
          setWeselDraft(null);
        } else if (vduTool !== 'select') {
          selectVduTool('select');
        } else if (selectedItem) {
          setSelectedEmplasemenItem(null);
        } else {
          closeStationVdu();
        }
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedItem) {
        e.preventDefault();
        e.stopPropagation();
        deleteSelectedItem();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    infoOpen,
    weselDraft,
    vduTool,
    selectedItem,
    setWeselDraft,
    selectVduTool,
    setSelectedEmplasemenItem,
    closeStationVdu,
    deleteSelectedItem,
  ]);

  if (!game || !station || !resolvedLayout) return null;

  const currentDepot: CustomIntegratedDepotSpec | null =
    layoutOvr.integratedDepot !== undefined
      ? layoutOvr.integratedDepot
      : resolvedLayout.integratedDepot
        ? {
            ...resolvedLayout.integratedDepot,
            sidingLabels: [...resolvedLayout.integratedDepot.sidingLabels],
          }
        : null;
  const depotSidingCount = currentDepot?.sidingLabels.length ?? 4;
  const isManggaraiRampActive = Boolean(resolvedLayout.upperDeck?.gambirGroundRamp);

  const gridSlots: number[] = [];
  for (let s = slotBounds.minSlot; s <= slotBounds.maxSlot; s += 0.5) {
    gridSlots.push(Number(s.toFixed(2)));
  }

  return (
    <div className="vdu-fullscreen" onContextMenu={(e) => e.preventDefault()}>
      {/* ROW 1: OCEAN BLUE TOPBAR + RELATIVE CORRIDOR STATION SEQUENCE */}
      <VduTopbar
        layout={layout}
        zoom={zoom}
        setZoom={setZoom}
        setPan={setPan}
        stationPickerOpen={stationPickerOpen}
        setStationPickerOpen={setStationPickerOpen}
        stationSearch={stationSearch}
        setStationSearch={setStationSearch}
        infoOpen={infoOpen}
        setInfoOpen={setInfoOpen}
        station={station}
      />

      {/* ROW 2: CLEAN CONSOLE STRIP WITH ILLUSTRATED CITIES: SKYLINES OPTION TILES */}
      <VduConsole
        layout={layout}
        showGrid={showGrid}
        weselDraft={weselDraft}
        vduPanel={vduPanel}
        vduTool={vduTool}
        placement={placement}
        selectVduTool={selectVduTool}
      />

      {/* WORKSPACE: HIGH-CONTRAST DARK VDU MONITOR + LIGHT DRAWER */}
      <div className="vdu-workspace">
        <VduCanvasStage
          layout={layout}
          showGrid={showGrid}
          selectedItem={selectedItem}
          weselDraft={weselDraft}
          svgRef={svgRef}
          vduTool={vduTool}
          placement={placement}
          hoverSnap={hoverSnap}
          setHoverSnap={setHoverSnap}
          dragState={dragState}
          setDragState={setDragState}
          station={station}
          resolvedLayout={resolvedLayout}
          mutateLayout={mutateLayout}
          mutateActiveDeck={mutateActiveDeck}
          deleteSelectedItem={deleteSelectedItem}
          currentDepot={currentDepot}
          depotSidingCount={depotSidingCount}
          isManggaraiRampActive={isManggaraiRampActive}
          gridSlots={gridSlots}
          zoom={zoom}
          setPan={setPan}
          pan={pan}
          setZoom={setZoom}
        />

        {/* COLLAPSIBLE LIGHT SLIDE-OVER DRAWER (POLICY, DEPO, INFO STASIUN) */}
        {vduPanel !== 'none' && (
          <aside className="vdu-side-drawer">
            <div className="vdu-drawer-head">
              <strong>
                {vduPanel === 'policy'
                  ? `Policy (${allPassengerTrackNos.length} Jalur)`
                  : vduPanel === 'depo'
                    ? 'Depo & Fasilitas'
                    : 'Info Stasiun'}
              </strong>
              <button type="button" className="vdu-opt-btn" onClick={() => setVduPanel('none')} title="Tutup">
                <X size={13} />
              </button>
            </div>

            <div className="vdu-drawer-body">
              {/* POLICY DRAWER */}
              {vduPanel === 'policy' && (
                <VduPolicyPanel
                  layout={layout}
                  highlightRuleId={highlightRuleId}
                  mutateLayout={mutateLayout}
                  station={station}
                />
              )}

              {/* DEPO & MULTI-LEVEL DRAWER (SINGLE CANONICAL HOME FOR DEPO & RAMP!) */}
              {vduPanel === 'depo' && (
                <VduDepotPanel
                  game={game}
                  layout={layout}
                  transferTargetId={transferTargetId}
                  setTransferTargetId={setTransferTargetId}
                  station={station}
                  resolvedLayout={resolvedLayout}
                  mutateLayout={mutateLayout}
                  currentDepot={currentDepot}
                  depotSidingCount={depotSidingCount}
                  isManggaraiRampActive={isManggaraiRampActive}
                />
              )}

              {/* STATION INFO DRAWER */}
              {vduPanel === 'station' && (
                <VduStationPanel game={game} layout={layout} station={station} mutateLayout={mutateLayout} />
              )}
            </div>
          </aside>
        )}
      </div>

      {/* COMPACT NON-WORDY METRIC FOOTER */}
      <footer className="vdu-bottombar">
        <div className="vdu-status-chips">
          <span className="vdu-foot-chip is-blue">
            {vduTool === 'select'
              ? 'PILIH'
              : vduTool === 'place_track'
                ? 'TAMBAH JALUR'
                : vduTool === 'place_platform'
                  ? 'TAMBAH PERON'
                  : vduTool === 'place_wesel'
                    ? 'PASANG WESEL'
                    : vduTool === 'place_signal'
                      ? 'PASANG SINYAL'
                      : 'HAPUS'}
          </span>
          {hoverSnap && (
            <span className="vdu-foot-chip mono">
              S {hoverSnap.slot.toFixed(1)} · X {hoverSnap.alongRatio.toFixed(2)}
            </span>
          )}
          {vduTool === 'delete' && (
            <span className="vdu-foot-chip is-red">
              <AlertTriangle size={11} /> KLIK ELEMEN UNTUK HAPUS
            </span>
          )}
        </div>
        <div className="vdu-status-chips mono">
          <span className="vdu-foot-chip">Ctrl+Z Undo</span>
          <span className="vdu-foot-chip">Del Hapus</span>
          <span className="vdu-foot-chip">Esc Tutup</span>
        </div>
      </footer>
    </div>
  );
}
