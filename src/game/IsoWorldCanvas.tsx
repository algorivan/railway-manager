import { useEffect, useRef } from 'react';
import { Application, Container, Graphics, Sprite, Text, TextStyle, UPDATE_PRIORITY } from 'pixi.js';
import { sfx } from '../audio/sfx';
import { spatialAudio } from '../audio/spatialAmbient';
import {
  isDieselLocomotiveTrain,
  isLongDistanceOrFreightTrain,
  shouldPlayLocomotiveStationIdle,
} from '../audio/trainAudioRules';
import {
  computeNetworkSignalSnapshot,
  ensureBalaiYasaMap,
  evaluateSegmentUnlock,
  evaluateTrainMaintenance,
  formatMinutesHHMM,
  formatSimClock,
  formatTrainServiceLabel,
  getBalaiYasaGeoPosition,
  getCorridorBundleForSegment,
  getDepotGeoPosition,
  getRescueUnitConsist,
  getRouteStopStationIds,
  getStationPlatformCount,
  getTempoMultiplier,
  getUnitLengthMeters,
  rescueUnitToDisplayTrainset,
  stationHasMapDepot,
} from '../sim/engine';
import { getFreightTerminalGeoPosition } from '../sim/facilities';
import { getStationFreightTerminal } from '../sim/freight';
import { resolveEffectiveDprCap } from '../sim/gameSettings';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../sim/javaData';
import type { GameState, Trainset } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import {
  drawDetailedSegmentTrack,
  renderDynamicSignalingLayer,
  renderVisibleEmplasemens,
} from './emplasemenRenderer';
import { WORLD_HEIGHT, WORLD_WIDTH, geoToIso, isoToGeo } from './isoProjection';
import {
  DOUBLE_TRACK_LANE_OFFSET,
  EMPLASEMEN_DETAIL_MIN_ZOOM,
  EMPLASEMEN_FULL_DETAIL_ZOOM,
  MAP_MAX_ZOOM,
  MAP_MIN_ZOOM,
  emplasemenLocalToWorld,
  getAlignedSegmentPolyline,
  getCachedStationEmplasemen,
  getIntegratedBalaiYasaWorldCenter,
  getIntegratedDepotWorldCenter,
  getIntegratedFreightWorldCenter,
  isTrainOnElevatedDeck,
  resolveEmplasemenOverlayActive,
  sampleTrainUnitWithTrackSwitch,
  worldToEmplasemenLocal,
} from './stationEmplasemen2D';
import { captureAppError } from '../utils/telemetry';
import { isStationTrackRole } from '../sim/stationTrackRoles';
import { stationHasIntegratedBalaiYasa, stationHasIntegratedDepot } from './stationLayoutConfig';
import { resolveStationLabelVisibility, type StationLabelInput } from './stationLabelLayout';
import {
  findNearestDepotAutoConnectTarget,
  findNearestSegmentProjection,
  findNearestStation,
  hitTestEditorHandle,
  hitTestEmplasemenCanvasItem,
  projectPointOntoSegment,
  renderTrackEditorOverlay,
  resolveEmplasemenDeckContext,
  snapWorldToEmplasemenGrid,
} from './trackEditorOverlay';
import {
  resolveCitiesTrackPreview,
  resolveCitiesTrackStartAnchor,
} from './trackBuildGeometry';
import type {
  CustomEmplasemenPlatformSpec,
  CustomEmplasemenSignalSpec,
  CustomEmplasemenTrackSpec,
  CustomEmplasemenWeselSpec,
  CustomStationEmplasemenOverride,
} from '../sim/mapOverrides';
import { resolveTrainLabelPositions, type TrainLabelInput } from './trainLabelLayout';
import {
  COUPLER_GAP_WORLD_PX,
  getCarriageTexture,
  getLocomotiveTexture,
  getUnitSpriteDimensions,
  getUnitTint,
  preloadTrainSpriteTextures,
} from './trainSprites';
import { createCityNightLights } from './cityNightLights';
import { drawRiverBridge, getRiverCrossings } from './riverBridges';
import { buildJavaTerrainLayer } from './worldTextures';
import { getLineEnds, getPolylineForZoom } from './lineDetail';

interface SmokeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  radius: number;
}

interface PooledTrainVisual {
  loco: Sprite;
  secondaryLoco: Sprite | null;
  carriages: Sprite[];
  badge: Text;
  lastBadgeText: string;
  lastBadgeAlert: boolean;
  cachedBadgeLocalW: number;
  cachedBadgeLocalH: number;
  badgeOffsetX: number;
  badgeOffsetY: number;
  lastLocoSpecId: string;
  lastSecondaryLocoSpecId: string | null;
  lastCarriageSpecSig: string;
  isElevated: boolean;
}

interface PolyBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const polyBoundsCache = new WeakMap<ReadonlyArray<{ x: number; y: number }>, PolyBounds>();

function getPolylineBounds(pts: ReadonlyArray<{ x: number; y: number }>): PolyBounds {
  const cached = polyBoundsCache.get(pts);
  if (cached) return cached;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const b = { minX, maxX, minY, maxY };
  polyBoundsCache.set(pts, b);
  return b;
}

function sampleTrainAlongSpline(
  game: GameState,
  train: Trainset,
  offsetBehindWorld = 0,
  overrideProgress?: number,
  totalConsistWorldLen = 0,
  depoSlotIndex = 0,
  unitLenWorld = 0
): { x: number; y: number; angle: number; fitScale: number } {
  return sampleTrainUnitWithTrackSwitch(
    game,
    train,
    offsetBehindWorld,
    overrideProgress,
    totalConsistWorldLen,
    depoSlotIndex,
    unitLenWorld
  );
}

function hideTrainVisual(visual: PooledTrainVisual): void {
  visual.loco.visible = false;
  if (visual.secondaryLoco) visual.secondaryLoco.visible = false;
  visual.badge.visible = false;
  for (const carriage of visual.carriages) carriage.visible = false;
}

function distPointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function IsoWorldCanvas() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const fpsBadgeRef = useRef<HTMLDivElement | null>(null);
  const showFpsCounter = useGameStore((s) => s.settings?.showFpsCounter ?? false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let destroyed = false;
    const app = new Application();

    const camera = {
      x: 920,
      y: 520,
      scale: 1.05,
      targetX: 920,
      targetY: 520,
      targetScale: 1.05,
    };

    const smokeParticles: SmokeParticle[] = [];
    const activePointers = new Map<number, { x: number; y: number }>();
    let isDragging = false;
    let dragPointerId: number | null = null;
    let isPinching = false;
    let lastWheelMs = 0;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragMoved = false;
    let lastPinchDist = 0;
    let lastPinchMidX = 0;
    let lastPinchMidY = 0;

    const initialGame = useGameStore.getState().game;
    if (initialGame) {
      const hubStation =
        (initialGame.company.homeStationId && initialGame.stations[initialGame.company.homeStationId]) ||
        (initialGame.company.startingHub === 'west'
          ? initialGame.stations['PWK'] ?? initialGame.stations['GMR']
          : initialGame.stations['SDA'] ?? initialGame.stations['SGU']);
      if (hubStation) {
        const p = geoToIso(hubStation.lat, hubStation.lng);
        camera.x = camera.targetX = p.x;
        camera.y = camera.targetY = p.y;
      }
    }

    const init = async () => {
      const isMobileLike =
        typeof window !== 'undefined' &&
        (window.innerWidth <= 900 || (navigator.maxTouchPoints ?? 0) > 0);
      const initSettings = useGameStore.getState().settings;
      const initOpts = {
        resizeTo: host,
        backgroundColor: 0x9bd3f5,
        preference: 'webgl' as const,
        antialias: initSettings.graphicsQuality !== 'low' && !isMobileLike,
        powerPreference: 'high-performance' as const,
        resolution: resolveEffectiveDprCap(
          initSettings.resolutionCap,
          isMobileLike,
          window.devicePixelRatio || 1
        ),
        autoDensity: true,
      };
      try {
        await app.init(initOpts);
      } catch {
        // Fallback for low-end / software WebGL contexts that reject MSAA or high-performance hints
        await app.init({
          resizeTo: host,
          backgroundColor: 0x9bd3f5,
          preference: 'webgl',
          antialias: false,
          resolution: 1,
          autoDensity: true,
        });
      }

      if (destroyed) {
        app.destroy(true);
        return;
      }

      let texturesReadyVersion = 0;
      void preloadTrainSpriteTextures().then(() => {
        texturesReadyVersion += 1;
      });

      host.appendChild(app.canvas);
      app.canvas.style.touchAction = 'none';
      app.canvas.style.pointerEvents = 'auto';
      app.canvas.style.display = 'block';

      // Render groups: moving the camera changes one matrix on the GPU instead of every vertex on the CPU.
      // Layers that rarely change get their own group, so moving trains do not make them rebuild.
      const world = new Container({ isRenderGroup: true });
      const terrainHost = new Container({ isRenderGroup: true });
      let currentTheme = useGameStore.getState().mapTheme;
      terrainHost.addChild(buildJavaTerrainLayer(currentTheme));

      const cityLights = createCityNightLights();
      const bridgesLayer = new Graphics();
      const tracksLayer = new Graphics();
      const emplasemenLayer = new Graphics();
      const emplasemenLabelsLayer = new Container({ isRenderGroup: true });
      const signalDynamicLayer = new Graphics();
      const facilitiesLayer = new Graphics();
      const stationHighlightLayer = new Graphics();
      const stationsLayer = new Container({ isRenderGroup: true });
      const smokeLayer = new Graphics();
      const carriagesLayer = new Container();
      const locomotivesLayer = new Container();
      const upperDeckEmplasemenLayer = new Graphics();
      const upperCarriagesLayer = new Container();
      const upperLocomotivesLayer = new Container();
      const badgeLeadersLayer = new Graphics();
      const trainBadgesLayer = new Container();
      const labelsLayer = new Container({ isRenderGroup: true });
      const stationBubblesLayer = new Graphics();
      const stationBubbleLabelsLayer = new Container();
      const trackEditorLayer = new Graphics();
      const trackEditorLabelsLayer = new Container();
      const trackEditorLabelPool = new Map<string, Text>();
      const floatersLayer = new Container();
      const lightingOverlay = new Graphics();

      let editorHoverWorld: { x: number; y: number } | null = null;
      let editorDragMode:
        | null
        | { kind: 'waypoint'; segId: string; index: number }
        | { kind: 'throat_anchor'; segId: string; stationId: string; endpoint: 'from' | 'to' }
        | { kind: 'signal'; segId: string; signalId: string }
        | { kind: 'station'; stationId: string }
        | {
            kind: 'emplasemen_wesel_end';
            stationId: string;
            deck: 'ground' | 'upper';
            index: number;
            endKey: 'from' | 'to';
          }
        | {
            kind: 'emplasemen_platform';
            stationId: string;
            deck: 'ground' | 'upper';
            index: number;
          }
        | {
            kind: 'emplasemen_track';
            stationId: string;
            deck: 'ground' | 'upper';
            index: number;
          }
        | {
            kind: 'emplasemen_signal';
            stationId: string;
            deck: 'ground' | 'upper';
            index: number;
          } = null;
      let editorDragPointerId: number | null = null;

      // Helper to mutate either Ground Level or Upper Deck arrays cleanly (auto-seeding from resolved config)
      const mutateEmplasemenDeck = (
        stationId: string,
        deck: 'ground' | 'upper',
        mutator: (bucket: {
          tracks: CustomEmplasemenTrackSpec[];
          platforms: CustomEmplasemenPlatformSpec[];
          wesels: CustomEmplasemenWeselSpec[];
          signals: CustomEmplasemenSignalSpec[];
        }) => void,
        pushUndo = true
      ) => {
        const stStore = useGameStore.getState();
        if (!stStore.game) return;
        const ctx = resolveEmplasemenDeckContext(stStore.game, stationId, deck);
        if (!ctx) return;
        stStore.updateStationEmplasemenOverride(
          stationId,
          (prev: CustomStationEmplasemenOverride) => {
            const next: CustomStationEmplasemenOverride = { ...prev };
            if (deck === 'upper') {
              const u = { ...(next.upperDeck ?? {}) };
              const bucket = {
                tracks: (u.tracks ?? ctx.trackSpecs).map((t) => ({ ...t })),
                platforms: (u.platforms ?? ctx.platformSpecs).map((p) => ({
                  ...p,
                  servesTracks: [...p.servesTracks],
                })),
                wesels: (u.wesels ?? ctx.weselSpecs).map((w) => ({ ...w })),
                signals: (u.signals ?? ctx.customSignals).map((s) => ({ ...s })),
              };
              mutator(bucket);
              next.upperDeck = {
                ...u,
                tracks: bucket.tracks,
                platforms: bucket.platforms,
                wesels: bucket.wesels,
                signals: bucket.signals,
              };
            } else {
              const bucket = {
                tracks: (next.tracks ?? ctx.trackSpecs).map((t) => ({ ...t })),
                platforms: (next.platforms ?? ctx.platformSpecs).map((p) => ({
                  ...p,
                  servesTracks: [...p.servesTracks],
                })),
                wesels: (next.wesels ?? ctx.weselSpecs).map((w) => ({ ...w })),
                signals: (next.signals ?? ctx.customSignals).map((s) => ({ ...s })),
              };
              mutator(bucket);
              next.tracks = bucket.tracks;
              next.platforms = bucket.platforms;
              next.wesels = bucket.wesels;
              next.signals = bucket.signals;
            }
            return next;
          },
          pushUndo
        );
      };

      world.addChild(
        terrainHost,
        cityLights.container,
        bridgesLayer,
        tracksLayer,
        facilitiesLayer,
        emplasemenLayer,
        emplasemenLabelsLayer,
        signalDynamicLayer,
        stationHighlightLayer,
        stationsLayer,
        smokeLayer,
        carriagesLayer,
        locomotivesLayer,
        upperDeckEmplasemenLayer,
        upperCarriagesLayer,
        upperLocomotivesLayer,
        badgeLeadersLayer,
        trainBadgesLayer,
        labelsLayer,
        stationBubblesLayer,
        stationBubbleLabelsLayer,
        trackEditorLayer,
        trackEditorLabelsLayer,
        floatersLayer
      );
      app.stage.addChild(world, lightingOverlay);

      const stationBubbleHits: Array<{
        stationId: string;
        x: number;
        y: number;
        hw: number;
        hh: number;
      }> = [];
      const stationBubbleLabelPool = new Map<string, Text>();
      const stationBubbleStyle = new TextStyle({
        fontFamily: 'Outfit, sans-serif',
        fontSize: 10.5,
        fontWeight: '800',
        fill: 0xffffff,
      });

      const trainPool = new Map<string, PooledTrainVisual>();

      const screenToWorld = (sx: number, sy: number) => ({
        x: (sx - app.screen.width / 2) / camera.scale + camera.x,
        y: (sy - app.screen.height / 2) / camera.scale + camera.y,
      });

      const MIN_ZOOM = MAP_MIN_ZOOM;
      const MAX_ZOOM = MAP_MAX_ZOOM;

      let prevCameraMode = useGameStore.getState().cameraMode;
      let prevZoomNonce = useGameStore.getState().zoomCommand?.nonce ?? 0;
      let prevFocusNonce = useGameStore.getState().mapFocusCommand?.nonce ?? 0;

      const syncCameraModeSilently = (scale: number) => {
        const nextMode = scale < 0.72 ? 'strategic' : 'isometric';
        if (useGameStore.getState().cameraMode !== nextMode) {
          prevCameraMode = nextMode;
          useGameStore.setState({ cameraMode: nextMode });
        }
      };

      const clampTargetCamera = (x: number, y: number) => {
        camera.targetX = Math.max(120, Math.min(WORLD_WIDTH - 120, x));
        camera.targetY = Math.max(120, Math.min(WORLD_HEIGHT - 120, y));
      };

      const getPinchMetrics = () => {
        const pts = Array.from(activePointers.values());
        const p1 = pts[0];
        const p2 = pts[1];
        return {
          dist: Math.hypot(p2.x - p1.x, p2.y - p1.y),
          midX: (p1.x + p2.x) * 0.5,
          midY: (p1.y + p2.y) * 0.5,
        };
      };

      const resetPointerState = () => {
        activePointers.clear();
        isDragging = false;
        isPinching = false;
        dragPointerId = null;
        lastPinchDist = 0;
        editorDragMode = null;
        editorDragPointerId = null;
      };

      const onPointerDown = (e: PointerEvent) => {
        sfx.unlockAndPreload();
        const store = useGameStore.getState();
        if (e.button === 2 && store.trackEditor.active) return;

        // A mouse cannot multi-touch pinch; clear any stale pointer entries so pan can NEVER lock!
        if (e.pointerType === 'mouse') {
          activePointers.clear();
        }
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        try {
          app.canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore browsers that reject capture on synthetic events
        }

        // Track Editor interactive handle dragging (waypoints, '+' midpoints, ABS signals, move station)
        if (
          store.trackEditor.active &&
          e.button === 0 &&
          activePointers.size === 1 &&
          store.game &&
          !store.station3DId
        ) {
          const rect = app.canvas.getBoundingClientRect();
          const wp = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
          editorHoverWorld = wp;
          const hit = hitTestEditorHandle(store.game, store.trackEditor, wp.x, wp.y, camera.scale);
          if (hit?.kind === 'waypoint' && store.trackEditor.tool === 'reshape') {
            store.pushTrackEditorUndoSnapshot();
            store.setSelectedWaypointIndex(hit.index);
            editorDragMode = { kind: 'waypoint', segId: hit.segId, index: hit.index };
            editorDragPointerId = e.pointerId;
            return;
          }
          if (hit?.kind === 'throat_anchor' && store.trackEditor.tool === 'reshape') {
            store.pushTrackEditorUndoSnapshot();
            editorDragMode = {
              kind: 'throat_anchor',
              segId: hit.segId,
              stationId: hit.stationId,
              endpoint: hit.endpoint,
            };
            editorDragPointerId = e.pointerId;
            return;
          }
          if (hit?.kind === 'midpoint' && store.trackEditor.tool === 'reshape') {
            const seg = store.game.segments[hit.segId];
            if (seg) {
              const nextWps = [...seg.waypoints];
              nextWps.splice(hit.insertIndex, 0, [
                Number(hit.geo.lat.toFixed(5)),
                Number(hit.geo.lng.toFixed(5)),
              ]);
              store.updateSegmentOverride(
                hit.segId,
                { waypoints: nextWps, preserveWaypoints: true },
                true
              );
              store.setSelectedWaypointIndex(hit.insertIndex);
              editorDragMode = { kind: 'waypoint', segId: hit.segId, index: hit.insertIndex };
              editorDragPointerId = e.pointerId;
              return;
            }
          }
          if (
            hit?.kind === 'signal' &&
            (store.trackEditor.tool === 'signal' || store.trackEditor.tool === 'reshape')
          ) {
            store.pushTrackEditorUndoSnapshot();
            store.setSelectedEditorSignalId(hit.signalId);
            editorDragMode = { kind: 'signal', segId: hit.segId, signalId: hit.signalId };
            editorDragPointerId = e.pointerId;
            return;
          }
          if (hit?.kind === 'station' && store.trackEditor.tool === 'move_station') {
            store.pushTrackEditorUndoSnapshot();
            store.selectEditorStation(hit.stationId);
            editorDragMode = { kind: 'station', stationId: hit.stationId };
            editorDragPointerId = e.pointerId;
            return;
          }
          if (
            store.trackEditor.tool === 'emplasemen' &&
            store.trackEditor.emplasemenCanvasMode === 'select' &&
            store.trackEditor.selectedStationId
          ) {
            const empHit = hitTestEmplasemenCanvasItem(
              store.game,
              store.trackEditor,
              wp.x,
              wp.y,
              camera.scale
            );
            if (empHit?.kind === 'wesel_handle') {
              store.pushTrackEditorUndoSnapshot();
              editorDragMode = {
                kind: 'emplasemen_wesel_end',
                stationId: empHit.stationId,
                deck: empHit.deck,
                index: empHit.index,
                endKey: empHit.endKey,
              };
              editorDragPointerId = e.pointerId;
              return;
            }
            if (empHit?.kind === 'platform_handle') {
              store.pushTrackEditorUndoSnapshot();
              editorDragMode = {
                kind: 'emplasemen_platform',
                stationId: empHit.stationId,
                deck: empHit.deck,
                index: empHit.index,
              };
              editorDragPointerId = e.pointerId;
              return;
            }
            if (empHit?.kind === 'track_handle') {
              store.pushTrackEditorUndoSnapshot();
              editorDragMode = {
                kind: 'emplasemen_track',
                stationId: empHit.stationId,
                deck: empHit.deck,
                index: empHit.index,
              };
              editorDragPointerId = e.pointerId;
              return;
            }
            if (empHit?.kind === 'signal') {
              store.pushTrackEditorUndoSnapshot();
              store.setSelectedEmplasemenItem({
                kind: 'signal',
                deck: empHit.deck,
                index: empHit.index,
              });
              editorDragMode = {
                kind: 'emplasemen_signal',
                stationId: empHit.stationId,
                deck: empHit.deck,
                index: empHit.index,
              };
              editorDragPointerId = e.pointerId;
              return;
            }
          }
        }

        if (activePointers.size === 1) {
          isDragging = true;
          dragPointerId = e.pointerId;
          isPinching = false;
          dragMoved = false;
          dragStartX = e.clientX;
          dragStartY = e.clientY;
        } else if (activePointers.size >= 2) {
          // Immediately switch to multi-touch pinch-to-zoom — NEVER pan with individual fingers!
          isDragging = false;
          dragPointerId = null;
          isPinching = true;
          dragMoved = true;
          if (useGameStore.getState().followTrainId) {
            useGameStore.getState().setFollowTrainId(null);
          }
          const m = getPinchMetrics();
          lastPinchDist = m.dist;
          lastPinchMidX = m.midX;
          lastPinchMidY = m.midY;
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        const store = useGameStore.getState();
        if (store.trackEditor.active) {
          const rect = app.canvas.getBoundingClientRect();
          if (
            e.clientX >= rect.left &&
            e.clientX <= rect.right &&
            e.clientY >= rect.top &&
            e.clientY <= rect.bottom
          ) {
            editorHoverWorld = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
          }
        } else if (editorHoverWorld) {
          editorHoverWorld = null;
        }

        if (editorDragMode && e.pointerId === editorDragPointerId) {
          if (e.pointerType === 'mouse' && e.buttons === 0) {
            editorDragMode = null;
            editorDragPointerId = null;
            activePointers.clear();
            return;
          }
          const curGame = store.game;
          if (curGame) {
            const rect = app.canvas.getBoundingClientRect();
            const wp = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
            editorHoverWorld = wp;
            if (editorDragMode.kind === 'waypoint') {
              const dragIdx = editorDragMode.index;
              const seg = curGame.segments[editorDragMode.segId];
              if (seg && dragIdx >= 0 && dragIdx < seg.waypoints.length) {
                const geo = isoToGeo(wp.x, wp.y);
                const nextWps = seg.waypoints.map((pt, idx) =>
                  idx === dragIdx
                    ? ([Number(geo.lat.toFixed(5)), Number(geo.lng.toFixed(5))] as [number, number])
                    : pt
                );
                store.updateSegmentOverride(
                  editorDragMode.segId,
                  { waypoints: nextWps, preserveWaypoints: true },
                  false
                );
              }
            } else if (editorDragMode.kind === 'signal') {
              const seg = curGame.segments[editorDragMode.segId];
              if (seg && seg.customBlockSignals) {
                const proj = projectPointOntoSegment(curGame, seg, wp.x, wp.y);
                if (proj) {
                  const sigId = editorDragMode.signalId;
                  const nextSigs = seg.customBlockSignals.map((s) =>
                    s.id === sigId
                      ? { ...s, progress01: Number(proj.progress01.toFixed(3)) }
                      : s
                  );
                  store.updateSegmentOverride(
                    editorDragMode.segId,
                    { customBlockSignals: nextSigs },
                    false
                  );
                }
              }
            } else if (editorDragMode.kind === 'throat_anchor') {
              const { segId, stationId } = editorDragMode;
              const rootLayout = getCachedStationEmplasemen(curGame, stationId);
              if (rootLayout) {
                const rawAcross =
                  -(wp.x - rootLayout.center.x) * rootLayout.sinA +
                  (wp.y - rootLayout.center.y) * rootLayout.cosA;
                const maxW = Math.max(1.44, rootLayout.totalHalfWidth + 0.18);
                let snapped = Math.max(-maxW, Math.min(maxW, Math.round(rawAcross / 0.09) * 0.09));
                // Magnetic snap to nearby track lane or adjacent double-track pair midpoint!
                const candidates: number[] = [];
                for (let i = 0; i < rootLayout.lanes.length; i++) {
                  candidates.push(rootLayout.lanes[i].across);
                  if (i + 1 < rootLayout.lanes.length) {
                    candidates.push((rootLayout.lanes[i].across + rootLayout.lanes[i + 1].across) * 0.5);
                  }
                }
                for (const cand of candidates) {
                  if (Math.abs(rawAcross - cand) < 0.11) {
                    snapped = Number(cand.toFixed(3));
                    break;
                  }
                }
                store.updateStationEmplasemenOverride(
                  stationId,
                  (draft) => ({
                    ...draft,
                    throatAcrossBySegId: {
                      ...(draft.throatAcrossBySegId ?? {}),
                      [segId]: Number(snapped.toFixed(3)),
                    },
                  }),
                  false
                );
              }
            } else if (editorDragMode.kind === 'station') {
              const geo = isoToGeo(wp.x, wp.y);
              store.moveStationCoords(editorDragMode.stationId, geo.lat, geo.lng, false);
            } else if (editorDragMode.kind === 'emplasemen_wesel_end') {
              const { stationId, deck, index, endKey } = editorDragMode;
              const snap = snapWorldToEmplasemenGrid(
                curGame,
                stationId,
                deck,
                wp.x,
                wp.y,
                camera.scale
              );
              if (snap) {
                mutateEmplasemenDeck(
                  stationId,
                  deck,
                  (b) => {
                    const target = b.wesels[index];
                    if (!target) return;
                    if (endKey === 'from') {
                      target.fromSlot = snap.slot;
                      target.fromAlongRatio = snap.alongRatio;
                    } else {
                      target.toSlot = snap.slot;
                      target.toAlongRatio = snap.alongRatio;
                      if (typeof snap.trackNo === 'number') target.targetTrackNo = snap.trackNo;
                      if (snap.trackLabel) target.targetLabel = snap.trackLabel;
                    }
                    const avgRatio =
                      ((target.fromAlongRatio ?? (target.end === 'right' ? 0.8 : -0.8)) +
                        (target.toAlongRatio ?? (target.end === 'right' ? 0.6 : -0.6))) *
                      0.5;
                    target.end = avgRatio >= 0 ? 'right' : 'left';
                  },
                  false
                );
              }
            } else if (editorDragMode.kind === 'emplasemen_platform') {
              const { stationId, deck, index } = editorDragMode;
              const ctx = resolveEmplasemenDeckContext(curGame, stationId, deck);
              if (ctx) {
                const local = worldToEmplasemenLocal(ctx.frame, wp.x, wp.y);
                const pitch = Math.max(0.24, ctx.frame.lanePitch || 0.36);
                const snappedSlot = Number((Math.round((local.across / pitch) * 10) / 10).toFixed(2));
                const alongOff = Number(
                  Math.max(
                    -0.55,
                    Math.min(
                      0.55,
                      Math.round((local.along / Math.max(0.15, ctx.frame.platformHalfLen)) * 20) / 20
                    )
                  ).toFixed(2)
                );
                mutateEmplasemenDeck(
                  stationId,
                  deck,
                  (b) => {
                    const p = b.platforms[index];
                    if (!p) return;
                    p.slotCenter = snappedSlot;
                    p.alongOffset = alongOff;
                  },
                  false
                );
              }
            } else if (editorDragMode.kind === 'emplasemen_track') {
              const { stationId, deck, index } = editorDragMode;
              const ctx = resolveEmplasemenDeckContext(curGame, stationId, deck);
              if (ctx) {
                const local = worldToEmplasemenLocal(ctx.frame, wp.x, wp.y);
                const pitch = Math.max(0.24, ctx.frame.lanePitch || 0.36);
                const snappedSlot = Number((Math.round((local.across / pitch) * 4) / 4).toFixed(2));
                mutateEmplasemenDeck(
                  stationId,
                  deck,
                  (b) => {
                    const trk = b.tracks[index];
                    if (!trk) return;
                    const oldSlot = trk.slotIndex;
                    if (Math.abs(oldSlot - snappedSlot) < 0.01) return;
                    trk.slotIndex = snappedSlot;
                    // Keep attached wesels snapped cleanly to the moved track!
                    for (const w of b.wesels) {
                      if (Math.abs(w.fromSlot - oldSlot) < 0.04) w.fromSlot = snappedSlot;
                      if (Math.abs(w.toSlot - oldSlot) < 0.04) w.toSlot = snappedSlot;
                    }
                  },
                  false
                );
              }
            } else if (editorDragMode.kind === 'emplasemen_signal') {
              const { stationId, deck, index } = editorDragMode;
              const ctx = resolveEmplasemenDeckContext(curGame, stationId, deck);
              if (ctx) {
                const local = worldToEmplasemenLocal(ctx.frame, wp.x, wp.y);
                const pitch = Math.max(0.24, ctx.frame.lanePitch || 0.36);
                const alongRatio = Number(
                  Math.max(
                    -1.4,
                    Math.min(1.4, local.along / Math.max(0.15, ctx.frame.platformHalfLen))
                  ).toFixed(2)
                );
                const acrossSlot = Number((Math.round((local.across / pitch) * 10) / 10).toFixed(2));
                mutateEmplasemenDeck(
                  stationId,
                  deck,
                  (b) => {
                    const sig = b.signals[index];
                    if (!sig) return;
                    sig.alongRatio = alongRatio;
                    sig.acrossSlot = acrossSlot;
                    sig.end = alongRatio >= 0 ? 'right' : 'left';
                  },
                  false
                );
              }
            }
          }
          return;
        }

        if (e.pointerType === 'mouse' && e.buttons === 0 && activePointers.size > 0) {
          resetPointerState();
          return;
        }
        if (!activePointers.has(e.pointerId)) return;
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        // Two-finger pinch-to-zoom anchored cleanly on the midpoint between fingers
        if (activePointers.size >= 2) {
          isDragging = false;
          dragPointerId = null;
          isPinching = true;
          dragMoved = true;

          const { dist, midX, midY } = getPinchMetrics();
          if (lastPinchDist > 8 && dist > 8) {
            const ratio = Math.max(0.5, Math.min(2.0, dist / lastPinchDist));
            const oldScale = camera.targetScale;
            const newScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, oldScale * ratio));
            const rect = app.canvas.getBoundingClientRect();
            const prevSx = lastPinchMidX - rect.left;
            const prevSy = lastPinchMidY - rect.top;
            const curSx = midX - rect.left;
            const curSy = midY - rect.top;

            // Keep the world coordinate under the user's fingers anchored during pinch zoom
            const worldAtPrevMidX = (prevSx - app.screen.width / 2) / oldScale + camera.targetX;
            const worldAtPrevMidY = (prevSy - app.screen.height / 2) / oldScale + camera.targetY;
            camera.targetScale = newScale;
            clampTargetCamera(
              worldAtPrevMidX - (curSx - app.screen.width / 2) / newScale,
              worldAtPrevMidY - (curSy - app.screen.height / 2) / newScale
            );
            syncCameraModeSilently(newScale);
          }
          lastPinchDist = dist;
          lastPinchMidX = midX;
          lastPinchMidY = midY;
          return;
        }

        if (!isDragging || isPinching || e.pointerId !== dragPointerId) return;
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        if (Math.hypot(dx, dy) > 6) dragMoved = true;
        dragStartX = e.clientX;
        dragStartY = e.clientY;

        if (dragMoved && useGameStore.getState().followTrainId) {
          useGameStore.getState().setFollowTrainId(null);
        }

        clampTargetCamera(
          camera.targetX - dx / camera.scale,
          camera.targetY - dy / camera.scale
        );
      };

      const onContextMenu = (e: MouseEvent) => {
        const store = useGameStore.getState();
        if (!store.trackEditor.active || !store.game) return;
        e.preventDefault();
        if (store.trackEditor.draftBuild) {
          store.popDraftTrackWaypoint();
          return;
        }
        if (store.trackEditor.weselDraft) {
          store.setWeselDraft(null);
          sfx.click();
          return;
        }
        const rect = app.canvas.getBoundingClientRect();
        const wp = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
        // Right-click delete on Emplasemen items (Manggarai ramp, wesel, platform, track, custom signal)!
        if (store.trackEditor.tool === 'emplasemen' && store.trackEditor.selectedStationId) {
          const empHit = hitTestEmplasemenCanvasItem(
            store.game,
            store.trackEditor,
            wp.x,
            wp.y,
            camera.scale
          );
          if (empHit) {
            if (empHit.kind === 'ramp') {
              store.updateStationEmplasemenOverride(
                empHit.stationId,
                (prev) => ({
                  ...prev,
                  upperDeck: { ...(prev.upperDeck ?? {}), gambirGroundRamp: false },
                }),
                true
              );
              store.setSelectedEmplasemenItem(null);
              sfx.click();
              store.pushToast({
                title: 'Ramp GMR→LT.1 Dihapus',
                message: 'Ramp turun Manggarai dinonaktifkan (Ctrl+Z untuk batalkan).',
                tone: 'info',
              });
              return;
            }
            if (empHit.kind === 'wesel' || empHit.kind === 'wesel_handle') {
              mutateEmplasemenDeck(
                empHit.stationId,
                empHit.deck,
                (b) => {
                  b.wesels.splice(empHit.index, 1);
                },
                true
              );
              store.setSelectedEmplasemenItem(null);
              sfx.click();
              return;
            }
            if (empHit.kind === 'signal') {
              mutateEmplasemenDeck(
                empHit.stationId,
                empHit.deck,
                (b) => {
                  b.signals.splice(empHit.index, 1);
                },
                true
              );
              store.setSelectedEmplasemenItem(null);
              sfx.click();
              return;
            }
            if (empHit.kind === 'platform' || empHit.kind === 'platform_handle') {
              mutateEmplasemenDeck(
                empHit.stationId,
                empHit.deck,
                (b) => {
                  b.platforms.splice(empHit.index, 1);
                },
                true
              );
              store.setSelectedEmplasemenItem(null);
              sfx.click();
              return;
            }
            if (empHit.kind === 'track' || empHit.kind === 'track_handle') {
              mutateEmplasemenDeck(
                empHit.stationId,
                empHit.deck,
                (b) => {
                  if (b.tracks.length <= 1) return;
                  const removed = b.tracks[empHit.index];
                  b.tracks.splice(empHit.index, 1);
                  if (removed) {
                    b.wesels = b.wesels.filter(
                      (w) =>
                        Math.abs(w.fromSlot - removed.slotIndex) > 0.04 &&
                        Math.abs(w.toSlot - removed.slotIndex) > 0.04
                    );
                  }
                },
                true
              );
              store.setSelectedEmplasemenItem(null);
              sfx.click();
              return;
            }
          }
        }
        const hit = hitTestEditorHandle(store.game, store.trackEditor, wp.x, wp.y, camera.scale);
        if (hit?.kind === 'waypoint') {
          const seg = store.game.segments[hit.segId];
          if (seg) {
            const nextWps = seg.waypoints.filter((_, idx) => idx !== hit.index);
            store.updateSegmentOverride(
              hit.segId,
              { waypoints: nextWps, preserveWaypoints: true },
              true
            );
            store.setSelectedWaypointIndex(null);
            sfx.click();
          }
        } else if (hit?.kind === 'signal') {
          const seg = store.game.segments[hit.segId];
          if (seg && seg.customBlockSignals) {
            const nextSigs = seg.customBlockSignals.filter((s) => s.id !== hit.signalId);
            store.updateSegmentOverride(hit.segId, { customBlockSignals: nextSigs }, true);
            store.setSelectedEditorSignalId(null);
            sfx.click();
          }
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        if (editorDragMode && e.pointerId === editorDragPointerId) {
          editorDragMode = null;
          editorDragPointerId = null;
          activePointers.delete(e.pointerId);
          try {
            if (app.canvas.hasPointerCapture(e.pointerId)) {
              app.canvas.releasePointerCapture(e.pointerId);
            }
          } catch {
            // Ignore
          }
          return;
        }
        if (!activePointers.has(e.pointerId)) return;
        activePointers.delete(e.pointerId);
        try {
          if (app.canvas.hasPointerCapture(e.pointerId)) {
            app.canvas.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore
        }

        // Still 2+ fingers touching -> keep pinching seamlessly
        if (activePointers.size >= 2) {
          const m = getPinchMetrics();
          lastPinchDist = m.dist;
          lastPinchMidX = m.midX;
          lastPinchMidY = m.midY;
          return;
        }

        // Dropped from 2 fingers to 1 finger -> re-anchor single-finger pan WITHOUT jump or click
        if (activePointers.size === 1) {
          const [remId, remPos] = Array.from(activePointers.entries())[0];
          isPinching = false;
          isDragging = true;
          dragPointerId = remId;
          dragStartX = remPos.x;
          dragStartY = remPos.y;
          dragMoved = true;
          lastPinchDist = 0;
          return;
        }

        // All fingers lifted
        const wasDraggingOrPinching = dragMoved || isPinching || e.type === 'pointercancel';
        isDragging = false;
        isPinching = false;
        dragPointerId = null;
        lastPinchDist = 0;
        if (wasDraggingOrPinching) return;

        const rect = app.canvas.getBoundingClientRect();
        const wp = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
        const store = useGameStore.getState();
        const curGame = store.game;
        if (!curGame || store.station3DId) return;

        const invZoom = 1 / Math.max(0.35, camera.scale);

        // === TRACK EDITOR CLICK DISPATCH ===
        if (store.trackEditor.active) {
          const ed = store.trackEditor;
          if (ed.tool === 'reshape') {
            const stHit = findNearestStation(curGame, wp.x, wp.y, 15 * invZoom);
            if (stHit) {
              sfx.click();
              store.selectEditorStation(stHit.station.id);
              return;
            }
            const segHit = findNearestSegmentProjection(curGame, wp.x, wp.y, 16 * invZoom);
            if (segHit) {
              sfx.click();
              store.selectEditorSegment(segHit.seg.id);
              return;
            }
            store.selectEditorSegment(null);
            store.selectEditorStation(null);
            return;
          }

          if (ed.tool === 'build_track') {
            const bMode = ed.buildMode;
            const bSnap = ed.buildSnapping;

            // Cities: Skylines UPGRADE ("!") click: instantly upgrade segment to active buildDefaults
            if (bMode === 'upgrade') {
              const snapSeg = findNearestSegmentProjection(curGame, wp.x, wp.y, 18 * invZoom);
              if (snapSeg) {
                store.upgradeSegmentWithBuildDefaults(snapSeg.seg.id);
              }
              return;
            }

            // Cities: Skylines BULLDOZE click: delete segment or orphan junction endpoint
            if (bMode === 'bulldoze') {
              const snapSeg = findNearestSegmentProjection(curGame, wp.x, wp.y, 18 * invZoom);
              if (snapSeg) {
                store.deleteCustomSegment(snapSeg.seg.id);
                return;
              }
              const snapSt = findNearestStation(curGame, wp.x, wp.y, 16 * invZoom);
              if (snapSt && snapSt.station.isJunctionNode) {
                store.deleteCustomStation(snapSt.station.id);
              }
              return;
            }

            // Cities: Skylines STRAIGHT / 2-STEP CURVE / FREEFORM continuous click-chain builder
            if (!ed.draftBuild) {
              const anchor = resolveCitiesTrackStartAnchor(curGame, wp, bSnap, invZoom);
              if ((anchor.kind === 'endpoint' || anchor.kind === 'station') && anchor.stationId) {
                store.startDraftTrackFromStation(anchor.stationId, anchor.tangentIso);
              } else if (anchor.kind === 'segment' && anchor.segId && anchor.progress01 !== undefined) {
                store.startDraftTrackFromSegmentSplit(
                  anchor.segId,
                  anchor.progress01,
                  anchor.geo,
                  anchor.tangentIso
                );
              } else {
                store.startDraftTrackFromPoint(anchor.geo);
              }
              return;
            }

            const preview = resolveCitiesTrackPreview({
              state: curGame,
              draft: ed.draftBuild,
              hoverWorld: wp,
              mode: bMode,
              snapping: bSnap,
              invZoom,
            });
            if (!preview || preview.severity === 'too_short') return;

            // Curve Step 1 -> Lock pivot point P1
            if (preview.isPivotStep) {
              store.setDraftCurvePivot(preview.target.geo);
              return;
            }

            // Block impossible hairpin angles with friendly CS-style feedback
            if (preview.severity === 'too_sharp') {
              sfx.click();
              store.pushToast({
                title: 'Belokan Terlalu Tajam!',
                message: 'Perlebar radius lengkungan atau gunakan mode Lengkung (2) agar kereta bisa melintas halus.',
                tone: 'warning',
              });
              return;
            }

            if (
              (preview.target.kind === 'station' || preview.target.kind === 'endpoint') &&
              preview.target.station
            ) {
              store.commitDraftTrackToStation(
                preview.target.station.id,
                preview.commitWaypoints,
                preview.exitTangentIso
              );
            } else if (
              preview.target.kind === 'segment' &&
              preview.target.seg &&
              preview.target.progress01 !== undefined
            ) {
              store.commitDraftTrackToSegmentSplit(
                preview.target.seg.id,
                preview.target.progress01,
                preview.target.geo,
                preview.commitWaypoints,
                preview.exitTangentIso
              );
            } else {
              // End on open land -> creates seamless endpoint node & auto-chains from it!
              store.commitDraftTrackToPoint(
                preview.target.geo,
                preview.commitWaypoints,
                preview.exitTangentIso
              );
            }
            return;
          }

          if (ed.tool === 'split_junction') {
            const snapSeg = findNearestSegmentProjection(curGame, wp.x, wp.y, 16 * invZoom);
            if (snapSeg) {
              store.splitSegmentAtPoint(snapSeg.seg.id, snapSeg.progress01, snapSeg.geo, 'junction');
            }
            return;
          }

          if (ed.tool === 'add_station') {
            if (ed.addStationPreset.mode === 'depot') {
              const autoHit = ed.addStationPreset.depotAutoConnect
                ? findNearestDepotAutoConnectTarget(curGame, wp.x, wp.y, Math.max(24, 52 * invZoom))
                : null;
              store.addStandaloneDepot(
                isoToGeo(wp.x, wp.y),
                autoHit
                  ? autoHit.kind === 'station'
                    ? { kind: 'station', stationId: autoHit.stationId }
                    : {
                        kind: 'segment',
                        segId: autoHit.segId,
                        progress01: autoHit.progress01,
                        geo: autoHit.geo,
                      }
                  : null
              );
              return;
            }
            const snapSeg = findNearestSegmentProjection(curGame, wp.x, wp.y, 16 * invZoom);
            if (snapSeg) {
              store.splitSegmentAtPoint(snapSeg.seg.id, snapSeg.progress01, snapSeg.geo, 'station');
            } else {
              store.addStandaloneStation(isoToGeo(wp.x, wp.y));
            }
            return;
          }

          if (ed.tool === 'signal') {
            const selSeg = ed.selectedSegmentId ? curGame.segments[ed.selectedSegmentId] : null;
            let proj = selSeg ? projectPointOntoSegment(curGame, selSeg, wp.x, wp.y) : null;
            if (!proj || proj.dist > 22 * invZoom) {
              proj = findNearestSegmentProjection(curGame, wp.x, wp.y, 16 * invZoom);
            }
            if (proj) {
              const targetSeg = proj.seg;
              store.selectEditorSegment(targetSeg.id);
              const existing = targetSeg.customBlockSignals ?? [];
              const nextNum = existing.length + 1;
              const newSigId = `SIG_${targetSeg.id}_${Date.now() % 10000}`;
              const nextSigs = [
                ...existing,
                {
                  id: newSigId,
                  progress01: Number(proj.progress01.toFixed(3)),
                  label: `S${nextNum}`,
                },
              ];
              store.updateSegmentOverride(targetSeg.id, { customBlockSignals: nextSigs }, true);
              store.setSelectedEditorSignalId(newSigId);
              sfx.click();
            }
            return;
          }

          if (ed.tool === 'move_station') {
            const stHit = findNearestStation(curGame, wp.x, wp.y, 18 * invZoom);
            if (stHit) {
              sfx.click();
              store.selectEditorStation(stHit.station.id);
            }
            return;
          }

          if (ed.tool === 'emplasemen') {
            // Clicking any station in VDU Stasiun mode opens the Fullscreen Meja VDU directly (zero map/VDU overlap!)
            const stDirect = findNearestStation(curGame, wp.x, wp.y, 18 * invZoom);
            if (stDirect && !ed.vduOpen) {
              sfx.click();
              store.openStationVdu(stDirect.station.id);
              return;
            }
            const selId = ed.selectedStationId;
            if (selId && curGame.stations[selId]) {
              const ctx = resolveEmplasemenDeckContext(curGame, selId, ed.activeEmplasemenDeck);
              const mode = ed.emplasemenCanvasMode;

              if (ctx && mode === 'place_wesel') {
                const snap = snapWorldToEmplasemenGrid(
                  curGame,
                  selId,
                  ctx.deck,
                  wp.x,
                  wp.y,
                  camera.scale
                );
                if (snap) {
                  const draft =
                    ed.weselDraft &&
                    ed.weselDraft.stationId === selId &&
                    ed.weselDraft.deck === ctx.deck
                      ? ed.weselDraft
                      : null;
                  if (!draft) {
                    sfx.click();
                    store.setWeselDraft({
                      stationId: selId,
                      deck: ctx.deck,
                      fromSlot: snap.slot,
                      fromAlongRatio: snap.alongRatio,
                      fromLabel: snap.trackLabel ?? `Slot ${snap.slot.toFixed(1)}`,
                      fromWorld: snap.world,
                    });
                    return;
                  }
                  if (Math.abs(snap.slot - draft.fromSlot) <= 0.05) {
                    // Clicking same track cancels Point A cleanly
                    store.setWeselDraft(null);
                    sfx.click();
                    return;
                  }
                  const fromSpec = ctx.trackSpecs.find(
                    (t) => Math.abs(t.slotIndex - draft.fromSlot) < 0.06
                  );
                  const endDir: 'left' | 'right' =
                    (draft.fromAlongRatio + snap.alongRatio) * 0.5 >= 0 ? 'right' : 'left';
                  let createdIndex = 0;
                  mutateEmplasemenDeck(
                    selId,
                    ctx.deck,
                    (b) => {
                      const nextNo = b.wesels.length + 1;
                      if (ed.emplasemenWeselKind === 'scissor') {
                        b.wesels.push(
                          {
                            id: `WX${nextNo}A`,
                            end: endDir,
                            kind: 'scissor_upper',
                            fromSlot: draft.fromSlot,
                            toSlot: snap.slot,
                            fromAlongRatio: draft.fromAlongRatio,
                            toAlongRatio: snap.alongRatio,
                          },
                          {
                            id: `WX${nextNo}B`,
                            end: endDir,
                            kind: 'scissor_lower',
                            fromSlot: snap.slot,
                            toSlot: draft.fromSlot,
                            fromAlongRatio: draft.fromAlongRatio,
                            toAlongRatio: snap.alongRatio,
                          }
                        );
                        createdIndex = b.wesels.length - 2;
                      } else {
                        const inferredKind: CustomEmplasemenWeselSpec['kind'] =
                          ed.emplasemenWeselKind !== 'auto'
                            ? ed.emplasemenWeselKind
                            : snap.trackRole === 'depot_siding' || fromSpec?.role === 'depot_siding'
                              ? 'depot_lead'
                              : snap.trackRole === 'freight_siding' ||
                                  fromSpec?.role === 'freight_siding'
                                ? 'freight_lead'
                                : snap.trackRole === 'balai_yasa_siding' ||
                                    fromSpec?.role === 'balai_yasa_siding'
                                  ? 'balai_yasa_lead'
                                  : 'turnout';
                        b.wesels.push({
                          id: `W${nextNo}_${endDir === 'left' ? 'L' : 'R'}`,
                          end: endDir,
                          kind: inferredKind,
                          fromSlot: draft.fromSlot,
                          toSlot: snap.slot,
                          fromAlongRatio: draft.fromAlongRatio,
                          toAlongRatio: snap.alongRatio,
                          ...(typeof snap.trackNo === 'number'
                            ? { targetTrackNo: snap.trackNo }
                            : {}),
                          ...(snap.trackLabel ? { targetLabel: snap.trackLabel } : {}),
                        });
                        createdIndex = b.wesels.length - 1;
                      }
                    },
                    true
                  );
                  store.setWeselDraft(null);
                  store.setSelectedEmplasemenItem({
                    kind: 'wesel',
                    deck: ctx.deck,
                    index: createdIndex,
                  });
                  sfx.coin();
                  return;
                }
              }

              if (ctx && mode === 'place_track') {
                const snap = snapWorldToEmplasemenGrid(
                  curGame,
                  selId,
                  ctx.deck,
                  wp.x,
                  wp.y,
                  camera.scale,
                  { preferSlotGrid: true }
                );
                if (snap) {
                  const role = ed.emplasemenTrackRole;
                  let createdIdx = 0;
                  mutateEmplasemenDeck(
                    selId,
                    ctx.deck,
                    (b) => {
                      const isPass = isStationTrackRole(role);
                      const allMaxNo = Math.max(
                        ...ctx.cfg.tracks.map((t) => t.trackNo ?? 0),
                        ...(ctx.cfg.upperDeck?.tracks.map((t) => t.trackNo ?? 0) ?? [0]),
                        ...b.tracks.map((t) => t.trackNo ?? 0),
                        0
                      );
                      const nextNo = isPass ? allMaxNo + 1 : undefined;
                      const prefix =
                        role === 'depot_siding'
                          ? 'D'
                          : role === 'freight_siding'
                            ? 'K'
                            : role === 'dead_end'
                              ? 'B'
                              : ctx.deck === 'upper'
                                ? 'L'
                                : 'J';
                      const label =
                        ctx.deck === 'upper' && isPass
                          ? `L${b.tracks.length + 1}`
                          : isPass
                            ? String(nextNo)
                            : `${prefix}${b.tracks.filter((t) => t.role === role).length + 1}`;
                      // Find nearest existing track to attach an automatic connecting wesel!
                      let nearestSlot: number | undefined;
                      let nearestDist = Infinity;
                      for (const existing of b.tracks) {
                        const d = Math.abs(existing.slotIndex - snap.slot);
                        if (d > 0.1 && d < nearestDist) {
                          nearestDist = d;
                          nearestSlot = existing.slotIndex;
                        }
                      }
                      const connectsAt: 'both' | 'left' | 'right' =
                        role === 'dead_end' || role === 'depot_siding' ? snap.end : 'both';
                      b.tracks.push({
                        ...(nextNo !== undefined ? { trackNo: nextNo } : {}),
                        label,
                        role,
                        slotIndex: snap.slot,
                        connectsAt,
                        ...(nearestSlot !== undefined && role !== 'mainline'
                          ? { parentSlotIndex: nearestSlot }
                          : {}),
                      });
                      createdIdx = b.tracks.length - 1;
                      if (nearestSlot !== undefined && role !== 'mainline') {
                        const wKind: CustomEmplasemenWeselSpec['kind'] =
                          role === 'depot_siding'
                            ? 'depot_lead'
                            : role === 'freight_siding'
                              ? 'freight_lead'
                              : 'turnout';
                        if (connectsAt === 'left' || connectsAt === 'both') {
                          b.wesels.push({
                            id: `W${b.wesels.length + 1}_L`,
                            end: 'left',
                            kind: wKind,
                            fromSlot: nearestSlot,
                            toSlot: snap.slot,
                            ...(nextNo !== undefined ? { targetTrackNo: nextNo } : {}),
                            targetLabel: label,
                          });
                        }
                        if (connectsAt === 'right' || connectsAt === 'both') {
                          b.wesels.push({
                            id: `W${b.wesels.length + 1}_R`,
                            end: 'right',
                            kind: wKind,
                            fromSlot: nearestSlot,
                            toSlot: snap.slot,
                            ...(nextNo !== undefined ? { targetTrackNo: nextNo } : {}),
                            targetLabel: label,
                          });
                        }
                      }
                    },
                    true
                  );
                  store.setSelectedEmplasemenItem({
                    kind: 'track',
                    deck: ctx.deck,
                    index: createdIdx,
                  });
                  sfx.coin();
                  return;
                }
              }

              if (ctx && mode === 'place_platform') {
                const snap = snapWorldToEmplasemenGrid(
                  curGame,
                  selId,
                  ctx.deck,
                  wp.x,
                  wp.y,
                  camera.scale,
                  { preferSlotGrid: true }
                );
                if (snap) {
                  const kind = ed.emplasemenPlatformKind;
                  let createdIdx = 0;
                  mutateEmplasemenDeck(
                    selId,
                    ctx.deck,
                    (b) => {
                      const nearbyTracks = b.tracks
                        .filter(
                          (t) =>
                            typeof t.trackNo === 'number' &&
                            (t.role === 'mainline' || t.role === 'passing_loop') &&
                            Math.abs(t.slotIndex - snap.slot) <= 0.95
                        )
                        .sort((a, c) => Math.abs(a.slotIndex - snap.slot) - Math.abs(c.slotIndex - snap.slot))
                        .slice(0, kind === 'island' ? 2 : 1)
                        .map((t) => t.trackNo!)
                        .sort((a, c) => a - c);
                      b.platforms.push({
                        id: `P_CUSTOM_${Date.now() % 10000}`,
                        kind,
                        slotCenter: snap.slot,
                        widthFactor: kind === 'island' ? 0.54 : 0.42,
                        lengthFactor: 0.9,
                        alongOffset: 0,
                        servesTracks: nearbyTracks,
                      });
                      createdIdx = b.platforms.length - 1;
                    },
                    true
                  );
                  store.setSelectedEmplasemenItem({
                    kind: 'platform',
                    deck: ctx.deck,
                    index: createdIdx,
                  });
                  sfx.coin();
                  return;
                }
              }

              if (ctx && mode === 'place_signal') {
                const snap = snapWorldToEmplasemenGrid(
                  curGame,
                  selId,
                  ctx.deck,
                  wp.x,
                  wp.y,
                  camera.scale,
                  { includeEmptySlots: true }
                );
                if (snap) {
                  const kind = ed.emplasemenSignalKind;
                  let createdIdx = 0;
                  mutateEmplasemenDeck(
                    selId,
                    ctx.deck,
                    (b) => {
                      const prefix = kind === 'home' ? 'SM' : kind === 'shunt' ? 'SL' : 'SK';
                      const alongRatio = Number(
                        Math.max(
                          -1.4,
                          Math.min(1.4, snap.along / Math.max(0.15, ctx.frame.platformHalfLen))
                        ).toFixed(2)
                      );
                      b.signals.push({
                        id: `CSIG_${Date.now() % 10000}`,
                        label: `${prefix}-${b.signals.length + 1}`,
                        kind,
                        end: alongRatio >= 0 ? 'right' : 'left',
                        ...(typeof snap.trackNo === 'number' ? { trackNo: snap.trackNo } : {}),
                        alongRatio,
                        acrossSlot: snap.slot,
                        facingSign:
                          kind === 'home'
                            ? alongRatio >= 0
                              ? -1
                              : 1
                            : alongRatio >= 0
                              ? 1
                              : -1,
                      });
                      createdIdx = b.signals.length - 1;
                    },
                    true
                  );
                  store.setSelectedEmplasemenItem({
                    kind: 'signal',
                    deck: ctx.deck,
                    index: createdIdx,
                  });
                  sfx.coin();
                  return;
                }
              }

              if (mode === 'select') {
                const empHit = hitTestEmplasemenCanvasItem(
                  curGame,
                  ed,
                  wp.x,
                  wp.y,
                  camera.scale
                );
                if (empHit) {
                  sfx.click();
                  const normKind =
                    empHit.kind === 'wesel_handle'
                      ? 'wesel'
                      : empHit.kind === 'platform_handle'
                        ? 'platform'
                        : empHit.kind === 'track_handle'
                          ? 'track'
                          : empHit.kind;
                  store.setSelectedEmplasemenItem({
                    kind: normKind,
                    deck: empHit.deck,
                    index: empHit.index,
                  });
                  return;
                }
              }
            }

            // Clicking outside active emplasemen switches to another station (and gently zooms in if far out!)
            const stHit = findNearestStation(curGame, wp.x, wp.y, 18 * invZoom);
            if (stHit) {
              sfx.click();
              store.selectEditorStation(stHit.station.id);
              if (camera.scale < EMPLASEMEN_DETAIL_MIN_ZOOM) {
                store.focusMapLocation(stHit.station.lat, stHit.station.lng, 18);
              }
            } else if (ed.selectedEmplasemenItem) {
              store.setSelectedEmplasemenItem(null);
            }
            return;
          }
          return;
        }

        const unitPadWorld = 10 * invZoom; // generous ~10px screen padding around every locomotive & carriage
        const minUnitHitWorld = 14 * invZoom; // easy touch target even when zoomed far out
        let bestTrainId: string | null = null;
        let bestTrainDist = Infinity;

        const testOrientedSpriteHit = (sp: Sprite): number | null => {
          if (!sp.visible) return null;
          const dx = wp.x - sp.x;
          const dy = wp.y - sp.y;
          const cos = Math.cos(-sp.rotation);
          const sin = Math.sin(-sp.rotation);
          const lx = dx * cos - dy * sin;
          const ly = dx * sin + dy * cos;
          const halfW = Math.max(sp.width * 0.5 + unitPadWorld, minUnitHitWorld);
          const halfH = Math.max(sp.height * 0.5 + unitPadWorld, minUnitHitWorld);
          if (Math.abs(lx) <= halfW && Math.abs(ly) <= halfH) {
            return Math.hypot(dx, dy);
          }
          return null;
        };

        let bestBadgeTrainId: string | null = null;
        let bestBadgeDist = Infinity;

        for (const train of Object.values(curGame.trainsets)) {
          if (train.status === 'parked' || train.status === 'maintenance') continue;
          const visual = trainPool.get(train.id);
          if (!visual || !visual.badge.visible) continue;
          const bW = visual.cachedBadgeLocalW * invZoom;
          const bH = visual.cachedBadgeLocalH * invZoom;
          const bHalfW = Math.max(bW * 0.5 + 4 * invZoom, 18 * invZoom);
          const bHalfH = Math.max(bH * 0.5 + 1.5 * invZoom, 6 * invZoom);
          const bCenterY = visual.badge.y - bH * 0.5;
          if (
            Math.abs(wp.x - visual.badge.x) <= bHalfW &&
            Math.abs(wp.y - bCenterY) <= bHalfH
          ) {
            const bDist = Math.hypot(wp.x - visual.badge.x, wp.y - bCenterY);
            if (bDist < bestBadgeDist) {
              bestBadgeDist = bDist;
              bestBadgeTrainId = train.id;
            }
          }
        }

        for (const ru of Object.values(curGame.rescueUnits ?? {})) {
          const visual = trainPool.get(ru.id);
          if (!visual || !visual.badge.visible) continue;
          const bW = visual.cachedBadgeLocalW * invZoom;
          const bH = visual.cachedBadgeLocalH * invZoom;
          const bHalfW = Math.max(bW * 0.5 + 4 * invZoom, 18 * invZoom);
          const bHalfH = Math.max(bH * 0.5 + 1.5 * invZoom, 6 * invZoom);
          const bCenterY = visual.badge.y - bH * 0.5;
          if (
            Math.abs(wp.x - visual.badge.x) <= bHalfW &&
            Math.abs(wp.y - bCenterY) <= bHalfH
          ) {
            const bDist = Math.hypot(wp.x - visual.badge.x, wp.y - bCenterY);
            if (bDist < bestBadgeDist) {
              bestBadgeDist = bDist;
              bestBadgeTrainId = ru.id;
            }
          }
        }

        if (bestBadgeTrainId) {
          sfx.horn();
          store.setSelectedTrainId(bestBadgeTrainId);
          return;
        }

        for (const train of Object.values(curGame.trainsets)) {
          if (train.status === 'parked' || train.status === 'maintenance') continue;
          const visual = trainPool.get(train.id);
          if (!visual || !visual.loco.visible) continue;
          let trainHitDist: number | null = null;

          // Test full coupled consist length: locomotive + every visible carriage along the curved spline!
          const locoHit = testOrientedSpriteHit(visual.loco);
          if (locoHit !== null) trainHitDist = locoHit;

          for (let i = 0; i < train.carriageSpecIds.length && i < visual.carriages.length; i++) {
            const cSprite = visual.carriages[i];
            if (!cSprite.visible) continue;
            const cHit = testOrientedSpriteHit(cSprite);
            if (cHit !== null && (trainHitDist === null || cHit < trainHitDist)) {
              trainHitDist = cHit;
            }
          }
          if (visual.secondaryLoco && visual.secondaryLoco.visible) {
            const sHit = testOrientedSpriteHit(visual.secondaryLoco);
            if (sHit !== null && (trainHitDist === null || sHit < trainHitDist)) {
              trainHitDist = sHit;
            }
          }

          if (trainHitDist !== null && trainHitDist < bestTrainDist) {
            bestTrainDist = trainHitDist;
            bestTrainId = train.id;
          }
        }

        // Also hit-test Kereta Penolong (NR) multi-car consists on the map & in Depo sidings!
        for (const ru of Object.values(curGame.rescueUnits ?? {})) {
          const visual = trainPool.get(ru.id);
          if (!visual || !visual.loco.visible) continue;
          let ruHitDist: number | null = null;
          const locoHit = testOrientedSpriteHit(visual.loco);
          if (locoHit !== null) ruHitDist = locoHit;
          for (let i = 0; i < visual.carriages.length; i++) {
            const cSprite = visual.carriages[i];
            if (!cSprite.visible) continue;
            const cHit = testOrientedSpriteHit(cSprite);
            if (cHit !== null && (ruHitDist === null || cHit < ruHitDist)) {
              ruHitDist = cHit;
            }
          }
          if (ruHitDist !== null && ruHitDist < bestTrainDist) {
            bestTrainDist = ruHitDist;
            bestTrainId = ru.id;
          }
        }

        // 0. Click-on-map Station Waiting-Train Notification Bubble (opens clean waiting-train popover!)
        for (const bh of stationBubbleHits) {
          if (Math.abs(wp.x - bh.x) <= bh.hw * 1.15 && Math.abs(wp.y - bh.y) <= bh.hh * 1.25) {
            sfx.click();
            const isSame = store.stationBubbleStationId === bh.stationId;
            store.setStationBubbleStationId(isSame ? null : bh.stationId);
            return;
          }
        }

        if (bestTrainId) {
          sfx.horn();
          store.setSelectedTrainId(bestTrainId);
          return;
        }

        // Click-on-map Accident / Collision Casualty markers
        const facHitRadius = 18 / Math.max(0.3, camera.scale);
        for (const acc of curGame.accidentIncidents ?? []) {
          const isRecent = curGame.simTimeSec - acc.occurredAtSimSec < 24 * 3600;
          const hasActiveHz = Object.values(curGame.trackHazards ?? {}).some(
            (h) => !h.resolved && h.segmentIds.includes(acc.segmentId)
          );
          if (!hasActiveHz && acc.compensationPaid && !isRecent) continue;
          const seg = curGame.segments[acc.segmentId];
          if (!seg) continue;
          const poly = getAlignedSegmentPolyline(curGame, seg).points;
          if (poly.length < 2) continue;
          const midPt = poly[Math.floor(poly.length / 2)];
          if (Math.hypot(wp.x - midPt.x, wp.y - midPt.y) < facHitRadius) {
            sfx.click();
            if (curGame.trainsets[acc.trainsetId]?.status === 'breakdown') {
              store.setSelectedTrainId(acc.trainsetId);
            } else {
              store.openDepotHub('maintenance');
            }
            camera.targetX = midPt.x;
            camera.targetY = midPt.y;
            return;
          }
        }

        // Click-on-map Balai Yasa workshop markers (unified in-complex zone at 85%+ zoom, compact adjacent badge below!)
        const byMapClick = ensureBalaiYasaMap(curGame);
        const clickEmplasemenDetail = resolveEmplasemenOverlayActive(camera.scale, false);
        for (const by of Object.values(byMapClick)) {
          const hostSt = curGame.stations[by.stationId];
          let bp: { x: number; y: number } | null = null;
          if (clickEmplasemenDetail && hostSt && stationHasIntegratedBalaiYasa(hostSt.id)) {
            const hostLayout = getCachedStationEmplasemen(curGame, hostSt.id);
            if (hostLayout) bp = getIntegratedBalaiYasaWorldCenter(hostLayout);
          }
          if (!bp) {
            const byGeo = getBalaiYasaGeoPosition(by, curGame.stations);
            if (byGeo) bp = geoToIso(byGeo.lat, byGeo.lng);
          }
          if (!bp) continue;
          if (Math.hypot(wp.x - bp.x, wp.y - bp.y) < facHitRadius) {
            sfx.click();
            store.openDepotHub('balai_yasa', by.id);
            camera.targetX = bp.x;
            camera.targetY = bp.y;
            return;
          }
        }

        // Click-on-map Depo markers (unified in-complex zone at 85%+ zoom, compact adjacent badge below!)
        for (const st of Object.values(curGame.stations)) {
          if (!stationHasMapDepot(st) || !st.unlocked) continue;
          let dp: { x: number; y: number } | null = null;
          if (clickEmplasemenDetail && stationHasIntegratedDepot(st.id, st)) {
            const stLayout = getCachedStationEmplasemen(curGame, st.id);
            if (stLayout) dp = getIntegratedDepotWorldCenter(stLayout);
          }
          if (!dp) {
            const depGeo = getDepotGeoPosition(st);
            dp = geoToIso(depGeo.lat, depGeo.lng);
          }
          if (Math.hypot(wp.x - dp.x, wp.y - dp.y) < facHitRadius) {
            sfx.click();
            store.openDepotHub('depo', st.id);
            camera.targetX = dp.x;
            camera.targetY = dp.y;
            return;
          }
        }

        // Click-on-map Freight Terminal markers (unified in-complex K1..K3 yard at 85%+ zoom, amber yard badge below!)
        for (const st of Object.values(curGame.stations)) {
          if (!st.unlocked) continue;
          const ft = getStationFreightTerminal(curGame, st.id);
          if (ft.level < 1) continue;
          let fp: { x: number; y: number } | null = null;
          if (clickEmplasemenDetail) {
            const stLayout = getCachedStationEmplasemen(curGame, st.id);
            if (stLayout?.integratedFreight) {
              fp = getIntegratedFreightWorldCenter(stLayout);
            }
          }
          if (!fp) {
            const ftGeo = getFreightTerminalGeoPosition(st);
            fp = geoToIso(ftGeo.lat, ftGeo.lng);
          }
          if (Math.hypot(wp.x - fp.x, wp.y - fp.y) < facHitRadius) {
            sfx.click();
            store.setSelectedStationId(st.id);
            camera.targetX = fp.x;
            camera.targetY = fp.y;
            return;
          }
        }

        for (const st of Object.values(curGame.stations)) {
          const sp = geoToIso(st.lat, st.lng);
          if (Math.hypot(wp.x - sp.x, wp.y - sp.y) < 24 / Math.max(0.3, camera.scale)) {
            sfx.click();
            store.setSelectedStationId(st.id);
            camera.targetX = sp.x;
            camera.targetY = sp.y;
            return;
          }
        }

        // Click-on-map Corridor / Track Segment selection (supports unlocking locked corridors directly on map!)
        const segHitRadius = 22 / Math.max(0.35, camera.scale);
        let bestSegId: string | null = null;
        let bestSegScore = Infinity;
        for (const seg of Object.values(curGame.segments)) {
          const pts = getAlignedSegmentPolyline(curGame, seg).points;
          if (pts.length < 2) continue;
          const segBounds = getPolylineBounds(pts);
          if (
            wp.x < segBounds.minX - segHitRadius ||
            wp.x > segBounds.maxX + segHitRadius ||
            wp.y < segBounds.minY - segHitRadius ||
            wp.y > segBounds.maxY + segHitRadius
          ) {
            continue;
          }
          let minD = Infinity;
          for (let i = 0; i < pts.length - 1; i++) {
            const d = distPointToSegment(wp.x, wp.y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
            if (d < minD) minD = d;
          }
          if (minD <= segHitRadius) {
            // Slightly prefer locked corridors at junctions so players easily tap locked tracks to expand
            const weighted = minD * (seg.unlocked ? 1.0 : 0.84);
            if (weighted < bestSegScore) {
              bestSegScore = weighted;
              bestSegId = seg.id;
            }
          }
        }

        if (bestSegId) {
          sfx.click();
          store.setSelectedSegmentId(bestSegId);
          camera.targetX = wp.x;
          camera.targetY = wp.y;
          return;
        }

        if (store.selectedTrainId) store.setSelectedTrainId(null);
        if (store.selectedStationId) store.setSelectedStationId(null);
        if (store.stationBubbleStationId) store.setStationBubbleStationId(null);
        if (store.selectedSegmentId) store.setSelectedSegmentId(null);
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        lastWheelMs = performance.now();
        const zoomFactor = e.deltaY < 0 ? 1.18 : 0.85;
        const oldScale = camera.targetScale;
        const newScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, oldScale * zoomFactor));
        const rect = app.canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const worldAtCursorX = (sx - app.screen.width / 2) / oldScale + camera.targetX;
        const worldAtCursorY = (sy - app.screen.height / 2) / oldScale + camera.targetY;
        camera.targetScale = newScale;
        clampTargetCamera(
          worldAtCursorX - (sx - app.screen.width / 2) / newScale,
          worldAtCursorY - (sy - app.screen.height / 2) / newScale
        );
        syncCameraModeSilently(newScale);
      };

      // Prevent Safari/mobile browser native page pinch-zoom/scroll on multi-touch over map canvas
      const onTouchPreventDefault = (e: TouchEvent) => {
        if (e.touches.length >= 2) {
          e.preventDefault();
        }
      };
      // Always clear stale pointer state on Android/mobile WebView when all fingers leave the screen
      const onTouchEndReset = (e: TouchEvent) => {
        if (e.touches.length === 0 && activePointers.size > 0) {
          resetPointerState();
        }
      };

      app.canvas.addEventListener('pointerdown', onPointerDown);
      app.canvas.addEventListener('contextmenu', onContextMenu);
      app.canvas.addEventListener('lostpointercapture', onPointerUp);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
      window.addEventListener('blur', resetPointerState);
      app.canvas.addEventListener('wheel', onWheel, { passive: false });
      app.canvas.addEventListener('touchstart', onTouchPreventDefault, { passive: false });
      app.canvas.addEventListener('touchmove', onTouchPreventDefault, { passive: false });
      window.addEventListener('touchend', onTouchEndReset, { passive: true });
      window.addEventListener('touchcancel', onTouchEndReset, { passive: true });

      const unsubMode = useGameStore.subscribe((s) => {
        if (s.mapTheme !== currentTheme) {
          currentTheme = s.mapTheme;
          const oldChildren = terrainHost.removeChildren();
          oldChildren.forEach((c) => c.destroy({ children: true }));
          terrainHost.addChild(buildJavaTerrainLayer(currentTheme));
        }
        if (s.cameraMode !== prevCameraMode) {
          prevCameraMode = s.cameraMode;
          lastWheelMs = performance.now();
          if (s.cameraMode === 'strategic') {
            camera.targetScale = 0.44;
            camera.targetX = WORLD_WIDTH * 0.5;
            camera.targetY = WORLD_HEIGHT * 0.5;
          } else {
            camera.targetScale = Math.max(1.35, camera.targetScale);
          }
        }
        if (s.zoomCommand && s.zoomCommand.nonce !== prevZoomNonce) {
          prevZoomNonce = s.zoomCommand.nonce;
          lastWheelMs = performance.now();
          const factor = s.zoomCommand.dir === 1 ? 1.52 : 0.66;
          camera.targetScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, camera.targetScale * factor));
          const nextMode = camera.targetScale < 0.72 ? 'strategic' : 'isometric';
          if (s.cameraMode !== nextMode) {
            prevCameraMode = nextMode;
            useGameStore.setState({ cameraMode: nextMode });
          }
        }
        if (s.mapFocusCommand && s.mapFocusCommand.nonce !== prevFocusNonce) {
          prevFocusNonce = s.mapFocusCommand.nonce;
          lastWheelMs = performance.now();
          const targetPt = geoToIso(s.mapFocusCommand.lat, s.mapFocusCommand.lng);
          camera.targetX = targetPt.x;
          camera.targetY = targetPt.y;
          if (s.mapFocusCommand.scale) {
            camera.targetScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, s.mapFocusCommand.scale));
            const nextMode = camera.targetScale < 0.72 ? 'strategic' : 'isometric';
            if (s.cameraMode !== nextMode) {
              prevCameraMode = nextMode;
              useGameStore.setState({ cameraMode: nextMode });
            }
          }
        }
      });

      // Shared immutable TextStyles (created ONCE — never inside the 60fps loop!)
      const labelStyleMajorLight = new TextStyle({
        fontFamily: 'Outfit, sans-serif',
        fontSize: 11.5,
        fontWeight: '800',
        fill: 0x0f172a,
        stroke: { color: 0xffffff, width: 3.5 },
      });
      const labelStyleMinorLight = new TextStyle({
        fontFamily: 'Outfit, sans-serif',
        fontSize: 10,
        fontWeight: '700',
        fill: 0x334155,
        stroke: { color: 0xffffff, width: 3 },
      });
      const labelStyleMajorDark = new TextStyle({
        fontFamily: 'Outfit, sans-serif',
        fontSize: 11.5,
        fontWeight: '800',
        fill: 0xf1f5f9,
        stroke: { color: 0x0b1622, width: 3.5 },
      });
      const labelStyleMinorDark = new TextStyle({
        fontFamily: 'Outfit, sans-serif',
        fontSize: 10,
        fontWeight: '700',
        fill: 0x94a3b8,
        stroke: { color: 0x0b1622, width: 3 },
      });
      const badgeStyleNormal = new TextStyle({
        fontFamily: 'Outfit, sans-serif',
        fontSize: 9.5,
        fontWeight: '800',
        fill: 0xffffff,
        stroke: { color: 0x141619, width: 3 },
      });
      const badgeStyleAlert = new TextStyle({
        fontFamily: 'Outfit, sans-serif',
        fontSize: 9.5,
        fontWeight: '800',
        fill: 0xfef08a,
        stroke: { color: 0x991b1b, width: 3 },
      });
      const facilityStyleByUnlocked = new TextStyle({
        fontFamily: 'Outfit, sans-serif',
        fontSize: 8.5,
        fontWeight: '800',
        fill: 0xfff7ed,
        stroke: { color: 0xb45309, width: 3 },
      });
      const facilityStyleByLocked = new TextStyle({
        fontFamily: 'Outfit, sans-serif',
        fontSize: 8,
        fontWeight: '700',
        fill: 0xe2e8f0,
        stroke: { color: 0x334155, width: 2.8 },
      });
      const facilityStyleDepot = new TextStyle({
        fontFamily: 'Outfit, sans-serif',
        fontSize: 8,
        fontWeight: '800',
        fill: 0xe0f2fe,
        stroke: { color: 0x0f4c81, width: 2.8 },
      });
      const facilityStyleFreight = new TextStyle({
        fontFamily: 'Outfit, sans-serif',
        fontSize: 8,
        fontWeight: '800',
        fill: 0xfef3c7,
        stroke: { color: 0x92400e, width: 2.8 },
      });
      const floaterStyleIncome = new TextStyle({
        fontFamily: 'Outfit, sans-serif',
        fontSize: 14,
        fontWeight: '800',
        fill: 0x137347,
        stroke: { color: 0xffffff, width: 3.5 },
      });
      const floaterStyleAlert = new TextStyle({
        fontFamily: 'Outfit, sans-serif',
        fontSize: 14,
        fontWeight: '800',
        fill: 0xd9381e,
        stroke: { color: 0xffffff, width: 3.5 },
      });
      const emplasemenTrackStyleLight = new TextStyle({
        fontFamily: 'Outfit, sans-serif',
        fontSize: 10,
        fontWeight: '800',
        fill: 0x0f172a,
        stroke: { color: 0xf8fafc, width: 2.5 },
      });
      const emplasemenTrackStyleDark = new TextStyle({
        fontFamily: 'Outfit, sans-serif',
        fontSize: 10,
        fontWeight: '800',
        fill: 0xf8fafc,
        stroke: { color: 0x0f172a, width: 2.5 },
      });
      const emplasemenPeronStyleLight = new TextStyle({
        fontFamily: 'Outfit, sans-serif',
        fontSize: 9.5,
        fontWeight: '800',
        fill: 0x3f3a32,
      });
      const emplasemenPeronStyleDark = new TextStyle({
        fontFamily: 'Outfit, sans-serif',
        fontSize: 9.5,
        fontWeight: '800',
        fill: 0xe2e8f0,
      });

      // ======================================================================
      // PERSISTENT OBJECT POOLS & DIRTY KEYS (ZERO ALLOCATIONS / LEAKS AT 60FPS!)
      // ======================================================================
      const stationGraphicsMap = new Map<string, Graphics>();
      const stationLabelMap = new Map<string, Text>();
      const facilityLabelMap = new Map<string, Text>();
      const emplasemenLabelMap = new Map<string, Text>();
      const floaterPool = new Map<string, Text>();
      const stationIsoCache = new Map<string, { x: number; y: number }>();
      const getCachedStationIso = (st: { id: string; lat: number; lng: number }) => {
        let pt = stationIsoCache.get(st.id);
        if (!pt) {
          pt = geoToIso(st.lat, st.lng);
          stationIsoCache.set(st.id, pt);
        }
        return pt;
      };

      let lastTrackDirtyKey = '';
      let lastMapOverrideRev = -1;
      let lastEmplasemenDirtyKey = '';
      let lastStationGeomKey = '';
      let lastStationTransformKey = '';
      let lastFacilityDirtyKey = '';
      let lastHighlightDirtyKey = '';
      let lastLabelStyleKey = '';
      let lastStationLabelLayoutKey = '';
      let lastLightingKey = '';
      let isEmplasemenOverlayActive = false;
      let renderedEmplasemenIds = new Set<string>();
      let renderedEmplasemenSig = '';
      let appliedTextureVer = -1;
      let lastTrainBadgeGameRef: GameState | null = null;
      const trainBadgeMetaCache = new Map<string, { text: string; isAlert: boolean }>();

      // Cached per-GameState structural hashes (computed 1x per sim tick, NOT 60x/sec!)
      let lastStructGameRef: GameState | null = null;
      let cachedStruct = {
        unlockedSegCount: 0,
        unlockedSegHash: 0,
        doubleTrackHash: 0,
        electrifiedHash: 0,
        routeSig: '',
        activeRouteStationIds: new Set<string>(),
        platCountHash: 0,
        unlockedStCount: 0,
        unlockedStHash: 0,
        depotCountByStation: new Map<string, number>(),
        depotSig: '',
        byMapLive: {} as ReturnType<typeof ensureBalaiYasaMap>,
        byUnlockSig: '',
        freightSig: '',
        works: undefined as string[] | undefined,
        worksSig: 'off',
      };
      let lastFrontierKey = '';
      let cachedFrontierLockedSegIds = new Set<string>();
      let cachedCanUnlockNowSegIds = new Set<string>();

      // Frame-pacing & interaction throttle state (keeps drag/pinch/wheel zoom locked at 60 FPS!)
      let lastSignalRenderMs = 0;
      let lastSignalSnapshotRef: unknown = null;
      let lastSignalEmpActive = false;
      let lastInteractRefreshMs = 0;
      let badgeLeadersHasContent = false;
      let lastBubbleDirtyKey = '';
      let lastBadgeLayoutMs = 0;
      let lastBadgeLayoutCount = -1;
      let lastBadgeLayoutZoomBucket = -999;

      // Decoupled simulation tick accumulator (4Hz React store updates, 60fps smooth visual interpolation!)
      let simAccumRealSec = 0;
      let audioAccumRealSec = 0;
      let smokeCooldown = 0;
      let lastFrameMs = performance.now();

      // State-driven audio edge trackers (prevent redundant triggers per train & segment)
      const prevTrainStatus = new Map<string, Trainset['status']>();
      const crossingPlayedKey = new Map<string, string>();
      const arrivalPlayedKey = new Map<string, string>();
      const passThroughPlayedKey = new Map<string, string>();
      const departurePaPlayedKey = new Map<string, string>();
      const welcomePaPlayedKey = new Map<string, string>();
      const arrivalPaPlayedKey = new Map<string, string>();
      let lastSafetyPaMs = 0;
      let silencedByFullPanel = false;
      let appliedMaxFps = -1;
      let fpsFrameCount = 0;
      let fpsLastSampleMs = performance.now();

      // While a menu or the 3D view covers the map, its last frame stays on the canvas and nothing is drawn
      let drawingPaused = false;
      const setDrawingPaused = (paused: boolean) => {
        if (paused === drawingPaused) return;
        drawingPaused = paused;
        if (paused) app.ticker.remove(app.render, app);
        else app.ticker.add(app.render, app, UPDATE_PRIORITY.LOW);
      };
      // Resizing clears the canvas, which still shows around a small menu such as the settings
      app.renderer.on('resize', () => {
        if (drawingPaused) app.render();
      });

      let ticksSeen = 0;
      app.ticker.add(() => {
        // Pixi paints after the callbacks, so the second tick means one full frame is on screen
        if (ticksSeen < 2 && ++ticksSeen === 2) useGameStore.getState().setMapReady(true);
        try {
        const now = performance.now();
        const dtRealSec = Math.min(0.15, (now - lastFrameMs) / 1000);
        lastFrameMs = now;

        const preStore = useGameStore.getState();
        const liveSettings = preStore.settings;
        if (liveSettings && liveSettings.fpsLimit !== appliedMaxFps) {
          appliedMaxFps = liveSettings.fpsLimit;
          app.ticker.maxFPS = appliedMaxFps;
        }
        if (liveSettings?.showFpsCounter) {
          fpsFrameCount += 1;
          const fpsSpanMs = now - fpsLastSampleMs;
          if (fpsSpanMs >= 500) {
            const fpsVal = Math.round((fpsFrameCount * 1000) / fpsSpanMs);
            const msVal = (fpsSpanMs / Math.max(1, fpsFrameCount)).toFixed(1);
            if (fpsBadgeRef.current) {
              fpsBadgeRef.current.textContent = `${fpsVal} FPS · ${msVal} ms`;
            }
            fpsFrameCount = 0;
            fpsLastSampleMs = now;
          }
        }
        const mapHiddenByOverlay = Boolean(preStore.station3DId || preStore.activePanel !== null);

        // 1. Throttle Zustand/React state updates: 4Hz (250ms) on map, 2Hz (500ms) while full-page menu is open!
        simAccumRealSec += dtRealSec;
        const simTickInterval = mapHiddenByOverlay ? 0.5 : 0.25;
        if (simAccumRealSec >= simTickInterval) {
          useGameStore.getState().tickRealSeconds(simAccumRealSec);
          simAccumRealSec = 0;
        }

        const store = useGameStore.getState();
        const curGame = store.game;
        if (!curGame) return;

        // Pause 2D PixiJS world draw work whenever a full-page panel or 3D Station Diorama covers the screen!
        if (store.station3DId || store.activePanel !== null) {
          setDrawingPaused(true);
          // Silence 2D ambient when a full-page UI menu covers the screen (3D Station drives its own spatial audio)
          if (store.activePanel !== null && !store.station3DId && !silencedByFullPanel) {
            silencedByFullPanel = true;
            spatialAudio.silence();
          }
          return;
        }
        silencedByFullPanel = false;
        setDrawingPaused(false);

        // Apply live visual layer toggles from GameSettings (zero overhead when toggled!)
        const cfg = store.settings;
        if (cfg) {
          trainBadgesLayer.visible = cfg.showTrainBadges;
          badgeLeadersLayer.visible = cfg.showTrainBadges;
          signalDynamicLayer.visible = cfg.showRouteArrows;
          floatersLayer.visible = cfg.showFloatingEvents;
        }

        // Helper for smooth 60fps interpolated segment progress between 250ms sim ticks
        const tempoMult =
          getTempoMultiplier(curGame.company.tempoMode) * store.timeSpeedMultiplier;
        const getVisualProgress = (train: Trainset): number => {
          if (train.activeShuntRun) {
            const sh = train.activeShuntRun;
            if (typeof sh.speedKmh === 'number' && sh.speedKmh <= 0) {
              return sh.segmentProgress;
            }
            const shSeg = curGame.segments[sh.pathSegmentIds[sh.currentPathIndex]];
            const shDist = Math.max(0.4, shSeg?.distanceKm ?? 2.5);
            const extraKm = ((sh.speedKmh || 45) * (simAccumRealSec * tempoMult)) / 3600;
            return Math.min(1, sh.segmentProgress + extraKm / shDist);
          }
          if (train.status === 'waiting_signal' && typeof train.signalStopProgress === 'number') {
            return train.signalStopProgress;
          }
          if (train.status !== 'running' || !train.routeId) return train.segmentProgress;
          const r = curGame.routes[train.routeId];
          const seg = r ? curGame.segments[r.segmentIds[train.currentSegmentIndex]] : null;
          if (!seg) return train.segmentProgress;
          const approxSpeedKmh =
            typeof train.currentSpeedKmh === 'number' && train.currentSpeedKmh > 0
              ? train.currentSpeedKmh
              : Math.min(100, seg.maxSpeedKmh) * (seg.isDoubleTrack ? 1 : 0.86);
          const extraKm = (approxSpeedKmh * (simAccumRealSec * tempoMult)) / 3600;
          return Math.min(1, train.segmentProgress + extraKm / Math.max(1, seg.distanceKm));
        };

        // Smooth camera follow
        if (store.followTrainId && curGame.trainsets[store.followTrainId]) {
          const ft = curGame.trainsets[store.followTrainId];
          const tp = sampleTrainAlongSpline(curGame, ft, 0, getVisualProgress(ft));
          camera.targetX = tp.x;
          camera.targetY = tp.y;
        } else if (store.followTrainId && curGame.rescueUnits?.[store.followTrainId]) {
          const ru = curGame.rescueUnits[store.followTrainId];
          const ruDisplay = rescueUnitToDisplayTrainset(curGame, ru);
          const tp = sampleTrainAlongSpline(curGame, ruDisplay, 0, getVisualProgress(ruDisplay));
          camera.targetX = tp.x;
          camera.targetY = tp.y;
        }

        const lerp = 1 - Math.exp(-9 * dtRealSec);
        camera.x += (camera.targetX - camera.x) * lerp;
        camera.y += (camera.targetY - camera.y) * lerp;
        camera.scale += (camera.targetScale - camera.scale) * lerp;

        world.scale.set(camera.scale);
        world.position.set(
          app.screen.width / 2 - camera.x * camera.scale,
          app.screen.height / 2 - camera.y * camera.scale
        );

        const invScale = 1 / Math.max(0.25, camera.scale);
        const railWorldScale =
          camera.scale < 0.72
            ? Math.min(1.25, 0.72 / camera.scale)
            : camera.scale > 2.2
              ? Math.max(0.14, 2.2 / camera.scale)
              : 1.0;
        const isStrategic = camera.scale < 0.72;
        const { hour } = formatSimClock(curGame.simTimeSec);
        cityLights.update((curGame.simTimeSec / 3600) % 24, camera.scale, currentTheme);
        const isNight = hour >= 19 || hour < 5;
        const isSunset = (hour >= 17 && hour < 19) || (hour >= 5 && hour < 6);

        // 2. Refresh structural hashes ONLY when `curGame` reference changes (4Hz instead of 60Hz!)
        if (curGame !== lastStructGameRef) {
          lastStructGameRef = curGame;
          let unlockedSegHash = 0;
          let doubleTrackHash = 0;
          let electrifiedHash = 0;
          let unlockedSegCount = 0;
          let idxBit = 1;
          for (const seg of Object.values(curGame.segments)) {
            if (seg.unlocked) {
              unlockedSegCount++;
              unlockedSegHash = (unlockedSegHash * 31 + idxBit) | 0;
            }
            if (seg.isDoubleTrack) {
              doubleTrackHash = (doubleTrackHash * 31 + idxBit) | 0;
            }
            if (seg.isElectrified) {
              electrifiedHash = (electrifiedHash * 31 + idxBit) | 0;
            }
            idxBit++;
          }

          const activeRouteStationIds = new Set<string>();
          const routeParts: string[] = [];
          for (const r of Object.values(curGame.routes)) {
            routeParts.push(`${r.id}:${r.active ? 1 : 0}`);
            if (r.active) {
              for (const sid of r.stationIds) activeRouteStationIds.add(sid);
            }
          }
          const routeSig = routeParts.join(',');

          let platCountHash = 0;
          let unlockedStHash = 0;
          let unlockedStCount = 0;
          let stBit = 1;
          for (const st of Object.values(curGame.stations)) {
            if (st.unlocked) {
              unlockedStCount++;
              unlockedStHash = (unlockedStHash * 31 + stBit) | 0;
              platCountHash = (platCountHash * 31 + getStationPlatformCount(st)) | 0;
            }
            stBit++;
          }

          const depotCountByStation = new Map<string, number>();
          for (const t of Object.values(curGame.trainsets)) {
            if (t.stablingLocation === 'depot' || t.status === 'parked') {
              const physDepId = t.stablingDepotStationId ?? t.lastStationId;
              depotCountByStation.set(
                physDepId,
                (depotCountByStation.get(physDepId) ?? 0) + 1
              );
            }
          }
          const depotSig =
            depotCountByStation.size > 0
              ? Array.from(depotCountByStation.entries())
                  .map(([k, v]) => `${k}:${v}`)
                  .sort()
                  .join(',')
              : '';

          const byMapLive = ensureBalaiYasaMap(curGame);
          const byUnlockSig = Object.values(byMapLive)
            .map((b) => (b.unlocked ? '1' : '0'))
            .join('');

          const freightSig = Object.entries(curGame.freightTerminals ?? {})
            .filter(([, ft]) => ft.level >= 1)
            .map(([id, ft]) => `${id}:${ft.level}`)
            .sort()
            .join(',');

          const electric = curGame.commuter?.showElectric;
          const works = electric
            ? curGame.commuter?.projects.filter((p) => p.stage < 5).flatMap((p) => p.segments)
            : undefined;
          const worksSig = works ? works.join(',') : 'off';

          cachedStruct = {
            unlockedSegCount,
            unlockedSegHash,
            doubleTrackHash,
            electrifiedHash,
            routeSig,
            activeRouteStationIds,
            platCountHash,
            unlockedStCount,
            unlockedStHash,
            depotCountByStation,
            depotSig,
            byMapLive,
            byUnlockSig,
            freightSig,
            works,
            worksSig,
          };
        }

        const {
          unlockedSegCount,
          unlockedSegHash,
          doubleTrackHash,
          electrifiedHash,
          routeSig,
          activeRouteStationIds,
          platCountHash,
          unlockedStCount,
          unlockedStHash,
          depotCountByStation,
          depotSig,
          byMapLive,
          byUnlockSig,
          freightSig,
          works,
          worksSig,
        } = cachedStruct;
        const selectedSegId = store.selectedSegmentId;
        const isTrackFocused = selectedSegId !== null && store.focusTrackId === selectedSegId;
        const electric = curGame.commuter?.showElectric;
        const curOverrideRev = store.trackEditor.mapOverrideRev;
        const mapOverrideChanged = curOverrideRev !== lastMapOverrideRev;
        if (mapOverrideChanged) {
          lastMapOverrideRev = curOverrideRev;
          stationIsoCache.clear();
          lastTrackDirtyKey = '';
          lastEmplasemenDirtyKey = '';
          lastStationGeomKey = '';
          lastStationTransformKey = '';
          lastFacilityDirtyKey = '';
          lastHighlightDirtyKey = '';
          lastStationLabelLayoutKey = '';
        }
        const zoomDeltaRatio =
          Math.abs(camera.targetScale - camera.scale) / Math.max(0.1, camera.scale);
        const isActivelyZooming = now - lastWheelMs < 180 || zoomDeltaRatio > 0.012;
        const isActivelyInteracting = isDragging || isPinching || isActivelyZooming;
        const allowHeavyRebuild =
          mapOverrideChanged || !isActivelyInteracting || now - lastInteractRefreshMs >= 320;
        let heavyRebuiltThisFrame = false;

        // Viewport bounds shared across tracks culling, emplasemen culling, signaling, and trains
        const halfViewW = (app.screen.width * 0.5) * invScale;
        const halfViewH = (app.screen.height * 0.5) * invScale;
        const viewBounds = {
          minX: camera.x - halfViewW,
          maxX: camera.x + halfViewW,
          minY: camera.y - halfViewH,
          maxY: camera.y + halfViewH,
        };
        const empPadW = halfViewW * 0.45;
        const empPadH = halfViewH * 0.45;
        const empViewBounds = {
          minX: viewBounds.minX - empPadW,
          maxX: viewBounds.maxX + empPadW,
          minY: viewBounds.minY - empPadH,
          maxY: viewBounds.maxY + empPadH,
        };
        const cullTracksToView = camera.scale >= 1.35;
        const trackPadW = halfViewW * 0.85;
        const trackPadH = halfViewH * 0.85;
        const trackViewBounds = {
          minX: viewBounds.minX - trackPadW,
          maxX: viewBounds.maxX + trackPadW,
          minY: viewBounds.minY - trackPadH,
          maxY: viewBounds.maxY + trackPadH,
        };
        const trackPanBucketX = cullTracksToView
          ? Math.round(camera.x / Math.max(4.0, halfViewW * 0.65))
          : 0;
        const trackPanBucketY = cullTracksToView
          ? Math.round(camera.y / Math.max(4.0, halfViewH * 0.65))
          : 0;

        // Coarser logarithmic zoom buckets (~41% step) eliminate redundant redraws during zoom
        const zoomBucket = Math.round(Math.log2(Math.max(0.2, camera.scale)) * 2);
        // Anti-flicker hysteresis around 85% zoom threshold (85% enter / 82% exit)
        const prevEmplasemenActive = isEmplasemenOverlayActive;
        isEmplasemenOverlayActive = resolveEmplasemenOverlayActive(
          camera.scale,
          isEmplasemenOverlayActive
        );
        const isEmplasemenDetail = isEmplasemenOverlayActive;
        const emplasemenToggled = isEmplasemenDetail !== prevEmplasemenActive;
        const trackDirtyKey = `${worksSig}_${zoomBucket}_${isEmplasemenDetail ? 1 : 0}_${cullTracksToView ? 1 : 0}_${trackPanBucketX}_${trackPanBucketY}_${currentTheme}_${isStrategic ? 1 : 0}_${unlockedSegCount}_${unlockedSegHash}_${doubleTrackHash}_${electrifiedHash}_${routeSig}_${selectedSegId ?? ''}_${isTrackFocused ? 1 : 0}_${curOverrideRev}`;

        if (trackDirtyKey !== lastTrackDirtyKey && (allowHeavyRebuild || emplasemenToggled)) {
          lastTrackDirtyKey = trackDirtyKey;
          if (!mapOverrideChanged) heavyRebuiltThisFrame = true;
          if (isActivelyInteracting) lastInteractRefreshMs = now;
          tracksLayer.clear();
          bridgesLayer.clear();
          // 1/3 network stroke scale with crisp readable screen-pixel minimum floor
          const lockedDashW = Math.max(1.0 * invScale, 0.70 * railWorldScale);

          // Resolve frontier locked corridors ONLY when network unlock/cash/rep tier changes (NOT on zoom!)
          const frontierKey = `${unlockedSegCount}_${unlockedSegHash}_${Math.floor(curGame.cash / 50_000_000)}_${Math.floor(curGame.reputation)}_${curGame.company.gameMode ?? 'career'}`;
          if (frontierKey !== lastFrontierKey) {
            lastFrontierKey = frontierKey;
            const nextFrontier = new Set<string>();
            const nextCanUnlock = new Set<string>();
            const visitedLocked = new Set<string>();
            for (const seg of Object.values(curGame.segments)) {
              if (seg.unlocked || visitedLocked.has(seg.id)) continue;
              const bundle = getCorridorBundleForSegment(curGame, seg.id);
              if (!bundle) continue;
              for (const sid of bundle.segmentIds) visitedLocked.add(sid);
              const ev = evaluateSegmentUnlock(curGame, bundle.id);
              if (ev.isConnected) {
                for (const sid of bundle.segmentIds) {
                  nextFrontier.add(sid);
                  if (ev.canUnlock) nextCanUnlock.add(sid);
                }
              }
            }
            cachedFrontierLockedSegIds = nextFrontier;
            cachedCanUnlockNowSegIds = nextCanUnlock;
          }
          const frontierLockedSegIds = cachedFrontierLockedSegIds;
          const canUnlockNowSegIds = cachedCanUnlockNowSegIds;

          const segIntersectsTrackView = (pts: ReadonlyArray<{ x: number; y: number }>): boolean => {
            if (!cullTracksToView) return true;
            const b = getPolylineBounds(pts);
            return !(
              b.maxX < trackViewBounds.minX ||
              b.minX > trackViewBounds.maxX ||
              b.maxY < trackViewBounds.minY ||
              b.minY > trackViewBounds.maxY
            );
          };

          for (const seg of Object.values(curGame.segments)) {
            const poly = getAlignedSegmentPolyline(curGame, seg);
            const pts = poly.points;
            if (pts.length < 2) continue;
            if (!segIntersectsTrackView(pts)) continue;

            if (!seg.unlocked) {
              const isFrontier = frontierLockedSegIds.has(seg.id);
              const isReadyNow = canUnlockNowSegIds.has(seg.id);
              const color = seg.isInactive
                ? 0xd97706
                : isReadyNow
                  ? 0xec7d00
                  : isFrontier
                    ? 0x005a9c
                    : 0x64748b;
              const dashWidth = isReadyNow
                ? lockedDashW * 1.4
                : isFrontier
                  ? lockedDashW * 1.18
                  : lockedDashW;
              const dashAlpha = seg.isInactive
                ? 0.84
                : isReadyNow
                  ? 0.88
                  : isFrontier
                    ? 0.68
                    : 0.42;
              for (let i = 0; i < pts.length - 1; i += 2) {
                tracksLayer.moveTo(pts[i].x, pts[i].y).lineTo(pts[i + 1].x, pts[i + 1].y);
              }
              tracksLayer.stroke({
                color,
                width: dashWidth,
                alpha: dashAlpha,
                cap: getLineEnds(dashWidth, camera.scale).cap,
              });
              continue;
            }

            const bridgeTrackWidth = seg.isDoubleTrack
              ? Math.max(2.1 * invScale, 0.76, 1.48 * railWorldScale)
              : Math.max(1.3 * invScale, 0.42, 0.96 * railWorldScale);
            // Sub-pixel clutter at the Java-wide zoom, so bridges start with the regional view
            for (const crossing of isStrategic ? [] : getRiverCrossings(pts)) {
              drawRiverBridge(
                bridgesLayer,
                crossing,
                bridgeTrackWidth,
                invScale,
                currentTheme === 'dark'
              );
            }

            // Below 85% zoom: optional electrification overlay ribbon; at 85%+ zoom NO colored background behind rails!
            if (!isEmplasemenDetail && electric && (seg.isElectrified || works?.includes(seg.id))) {
              const ribbon = getPolylineForZoom(pts, camera.scale);
              tracksLayer.moveTo(ribbon[0].x, ribbon[0].y);
              for (let i = 1; i < ribbon.length; i++) tracksLayer.lineTo(ribbon[i].x, ribbon[i].y);
              tracksLayer.stroke({
                color: seg.isElectrified ? 0x13ba8c : 0xf28c24,
                width: Math.max(1.8 * invScale, railWorldScale * 2.2),
                alpha: 0.58,
              });
            }
            drawDetailedSegmentTrack(
              tracksLayer,
              curGame,
              seg.id,
              railWorldScale,
              camera.scale,
              currentTheme === 'dark',
              isEmplasemenDetail
            );

            // Crisp electric-cyan LAA 1500V DC overhead contact wire (aligned seamlessly with throat endpoints at 85%+!)
            if (seg.isElectrified) {
              const laaPts = getPolylineForZoom<{ x: number; y: number }>(
                isEmplasemenDetail ? poly.openPts : pts,
                camera.scale
              );
              const laaWidth = isEmplasemenDetail
                ? Math.max(0.025, 0.7 * invScale)
                : Math.max(0.75 * invScale, 0.52 * railWorldScale);
              if (laaPts.length >= 2) {
                tracksLayer.moveTo(laaPts[0].x, laaPts[0].y);
                for (let i = 1; i < laaPts.length; i++) tracksLayer.lineTo(laaPts[i].x, laaPts[i].y);
                tracksLayer.stroke({
                  color: currentTheme === 'dark' ? 0x38bdf8 : 0x0284c7,
                  width: laaWidth,
                  alpha: isStrategic ? 0.85 : isEmplasemenDetail ? 0.62 : 0.70,
                  ...getLineEnds(laaWidth, camera.scale),
                });
              }
            }
          }

          // Active route indicators:
          // - Below 85%: compact 1/3-width colored corridor tint
          // - At 85%+ zoom: ZERO colored background slab behind tracks — crisp sleek side indicator line aligned cleanly beside the rail!
          for (const route of Object.values(curGame.routes)) {
            if (!route.active) continue;
            const col = Number.parseInt(route.color.replace('#', ''), 16) || 0x184a8c;
            for (const segId of route.segmentIds) {
              const seg = curGame.segments[segId];
              if (!seg) continue;
              const poly = getAlignedSegmentPolyline(curGame, seg);
              if (!segIntersectsTrackView(poly.points)) continue;
              if (isEmplasemenDetail) {
                const aligned = getPolylineForZoom(poly.openPts, camera.scale);
                if (aligned.length < 2) continue;
                const sideOff = (seg.isDoubleTrack ? DOUBLE_TRACK_LANE_OFFSET : 0) + 0.14;
                tracksLayer.moveTo(aligned[0].x + aligned[0].nx * sideOff, aligned[0].y + aligned[0].ny * sideOff);
                for (let i = 1; i < aligned.length; i++) {
                  tracksLayer.lineTo(aligned[i].x + aligned[i].nx * sideOff, aligned[i].y + aligned[i].ny * sideOff);
                }
                const indicatorWidth = Math.max(0.032, 1.15 * invScale);
                tracksLayer.stroke({
                  color: col,
                  width: indicatorWidth,
                  alpha: 0.82,
                  ...getLineEnds(indicatorWidth, camera.scale),
                });
              } else {
                const pts = getPolylineForZoom(poly.points, camera.scale);
                if (pts.length < 2) continue;
                tracksLayer.moveTo(pts[0].x, pts[0].y);
                for (let i = 1; i < pts.length; i++) tracksLayer.lineTo(pts[i].x, pts[i].y);
                const tintWidth = Math.max(1.8 * invScale, 3.0 * railWorldScale);
                tracksLayer.stroke({
                  color: col,
                  width: tintWidth,
                  alpha: isStrategic ? 0.36 : 0.22,
                  ...getLineEnds(tintWidth, camera.scale),
                });
              }
            }
          }

          // Highlight the currently clicked / selected inter-city corridor bundle (compact & non-bloating!)
          if (selectedSegId && curGame.segments[selectedSegId]) {
            const bundle = getCorridorBundleForSegment(curGame, selectedSegId);
            const hlIds = bundle && !isTrackFocused ? bundle.segmentIds : [selectedSegId];
            const isLockedBundle = bundle ? !bundle.unlocked : !curGame.segments[selectedSegId].unlocked;
            const glowColor = isLockedBundle || isTrackFocused ? 0xec7d00 : 0x005a9c;
            const coreColor = isLockedBundle || isTrackFocused ? 0xfff7ed : 0xdbeafe;

            for (const sid of hlIds) {
              const seg = curGame.segments[sid];
              if (!seg) continue;
              const pts = getPolylineForZoom(getAlignedSegmentPolyline(curGame, seg).points, camera.scale);
              if (pts.length < 2) continue;
              tracksLayer.moveTo(pts[0].x, pts[0].y);
              for (let i = 1; i < pts.length; i++) tracksLayer.lineTo(pts[i].x, pts[i].y);
              tracksLayer.stroke({
                color: glowColor,
                width: isEmplasemenDetail ? Math.max(0.08, 2.2 * invScale) : Math.max(3.2 * invScale, 4.2 * railWorldScale) * (isTrackFocused ? 2 : 1),
                alpha: isEmplasemenDetail || isTrackFocused ? 0.65 : 0.44,
                cap: 'round',
                join: 'round',
              });

              if (!isEmplasemenDetail) {
                tracksLayer.moveTo(pts[0].x, pts[0].y);
                for (let i = 1; i < pts.length; i++) tracksLayer.lineTo(pts[i].x, pts[i].y);
                tracksLayer.stroke({
                  color: coreColor,
                  width: Math.max(1.1 * invScale, 1.3 * railWorldScale),
                  alpha: 0.92,
                  cap: 'round',
                  join: 'round',
                });
              }
            }
          }
        }

        // 2b. 85%+ Zoom PPKA Station Emplasemens (padded bounds, staggered so tracks+emplasemen never spike on the same frame!)
        const empZoomBucket = isEmplasemenDetail ? Math.round(Math.log2(Math.max(1, camera.scale)) * 2) : 0;
        const empPanBucketX = isEmplasemenDetail ? Math.round(camera.x / Math.max(2.0, halfViewW * 0.55)) : 0;
        const empPanBucketY = isEmplasemenDetail ? Math.round(camera.y / Math.max(2.0, halfViewH * 0.55)) : 0;
        const emplasemenDirtyKey = `${isEmplasemenDetail ? 1 : 0}_${empZoomBucket}_${empPanBucketX}_${empPanBucketY}_${store.selectedStationId ?? ''}_${store.trackEditor.selectedStationId ?? ''}_${routeSig}_${currentTheme}_${unlockedSegCount}_${doubleTrackHash}_${platCountHash}_${freightSig}_${curOverrideRev}`;
        if (
          emplasemenDirtyKey !== lastEmplasemenDirtyKey &&
          (!heavyRebuiltThisFrame || mapOverrideChanged) &&
          (allowHeavyRebuild || emplasemenToggled)
        ) {
          lastEmplasemenDirtyKey = emplasemenDirtyKey;
          if (!mapOverrideChanged) heavyRebuiltThisFrame = true;
          if (isActivelyInteracting) lastInteractRefreshMs = now;
          const isDark = currentTheme === 'dark';
          renderedEmplasemenIds = renderVisibleEmplasemens(
            emplasemenLayer,
            emplasemenLabelsLayer,
            emplasemenLabelMap,
            isDark ? emplasemenTrackStyleDark : emplasemenTrackStyleLight,
            isDark ? emplasemenPeronStyleDark : emplasemenPeronStyleLight,
            curGame,
            camera.scale,
            isDark,
            empViewBounds,
            isEmplasemenDetail,
            store.trackEditor.active ? store.trackEditor.selectedStationId : store.selectedStationId,
            activeRouteStationIds,
            upperDeckEmplasemenLayer
          );
          renderedEmplasemenSig = isEmplasemenDetail
            ? Array.from(renderedEmplasemenIds).sort().join(',')
            : '';
        }

        // Keep cartographic station layer crisp; per-station visibility hides ONLY stations whose 85%+ emplasemen rendered!
        stationsLayer.alpha = 1;

        // Live PPKA signaling snapshot (WeakMap-cached per GameState ref -> O(1) at 60fps!)
        // Throttle vector redraw of dynamic signaling layer to ~15Hz (or on snapshot/mode change) and skip while actively dragging/pinching/zooming!
        const signalSnapshot = computeNetworkSignalSnapshot(curGame);
        const signalDue =
          mapOverrideChanged ||
          signalSnapshot !== lastSignalSnapshotRef ||
          isEmplasemenDetail !== lastSignalEmpActive ||
          now - lastSignalRenderMs >= 66;
        if (signalDue && (!isActivelyInteracting || emplasemenToggled || mapOverrideChanged)) {
          lastSignalRenderMs = now;
          lastSignalSnapshotRef = signalSnapshot;
          lastSignalEmpActive = isEmplasemenDetail;
          renderDynamicSignalingLayer(
            signalDynamicLayer,
            curGame,
            signalSnapshot,
            camera.scale,
            now,
            viewBounds,
            isEmplasemenDetail,
            renderedEmplasemenIds
          );
        }

        // 3. Draw Pooled Stations ONCE per structural/night state (NEVER clear & re-tessellate 337 Graphics on zoom!)
        const stationGeomKey = `${unlockedStCount}_${unlockedStHash}_${isNight ? 1 : 0}_${curOverrideRev}`;
        const stationTransformKey = `${Math.round(invScale * 5)}_${isEmplasemenDetail ? 1 : 0}_${renderedEmplasemenSig}_${curOverrideRev}`;
        const labelStyleKey = `${currentTheme}_${isStrategic ? 1 : 0}_${isEmplasemenDetail ? 1 : 0}_${unlockedStCount}_${unlockedStHash}_${curOverrideRev}`;

        if (stationGeomKey !== lastStationGeomKey) {
          lastStationGeomKey = stationGeomKey;
          lastStationTransformKey = '';
          const strokeColor = isNight ? 0x0f172a : 0xffffff;
          for (const [stId, sg] of stationGraphicsMap.entries()) {
            if (!curGame.stations[stId]) {
              sg.clear();
              sg.visible = false;
            }
          }
          for (const st of Object.values(curGame.stations)) {
            if (st.isJunctionNode) {
              const oldSg = stationGraphicsMap.get(st.id);
              if (oldSg) {
                oldSg.clear();
                oldSg.visible = false;
              }
              continue;
            }
            const p = getCachedStationIso(st);
            let sg = stationGraphicsMap.get(st.id);
            if (!sg) {
              sg = new Graphics();
              sg.position.set(p.x, p.y);
              stationsLayer.addChild(sg);
              stationGraphicsMap.set(st.id, sg);
            } else {
              sg.clear();
              sg.position.set(p.x, p.y);
            }

            const isHeritageLocked = Boolean(st.isHeritageInactive && !st.unlocked);
            const isBig = st.stationClass === 'besar';
            const isMed = st.stationClass === 'menengah';
            const r = isBig ? 2.3 : isMed ? 1.75 : 1.35;
            const fillColor = !st.unlocked
              ? isHeritageLocked
                ? 0xd97706
                : 0x94a3b8
              : isBig
                ? 0xd9381e
                : isMed
                  ? 0x184a8c
                  : 0x137347;

            if (isBig) {
              sg.circle(0, 0, r + 0.85).fill({ color: strokeColor, alpha: 0.95 });
              sg.circle(0, 0, r).fill({ color: fillColor, alpha: st.unlocked ? 1 : 0.78 });
              sg.circle(0, 0, 0.85).fill({ color: 0xffffff, alpha: 0.95 });
            } else if (isMed) {
              sg.poly([0, -(r + 0.75), r + 0.75, 0, 0, r + 0.75, -(r + 0.75), 0]).fill({
                color: strokeColor,
                alpha: 0.95,
              });
              sg.poly([0, -r, r, 0, 0, r, -r, 0]).fill({
                color: fillColor,
                alpha: st.unlocked ? 1 : 0.72,
              });
            } else {
              sg.circle(0, 0, r + 0.6).fill({ color: strokeColor, alpha: 0.9 });
              sg.circle(0, 0, r).fill({ color: fillColor, alpha: st.unlocked ? 0.95 : 0.65 });
            }
          }
        }
        if (stationTransformKey !== lastStationTransformKey && !isActivelyZooming) {
          lastStationTransformKey = stationTransformKey;
          for (const [stId, sg] of stationGraphicsMap.entries()) {
            const st = curGame.stations[stId];
            const visible =
              Boolean(st && !st.isJunctionNode) &&
              !(isEmplasemenDetail && renderedEmplasemenIds.has(stId));
            sg.visible = visible;
            if (visible) sg.scale.set(invScale);
          }
        }

        // Draw Unified In-Complex Depo Badges + 6 Unified Balai Yasa Markers ONLY when dirty (not 60x/sec!)
        const showDepotBadges = camera.scale >= 0.85;
        const facilityDirtyKey = `${zoomBucket}_${isEmplasemenDetail ? 1 : 0}_${unlockedStCount}_${unlockedStHash}_${showDepotBadges ? 1 : 0}_${byUnlockSig}_${depotSig}_${freightSig}_${camera.scale >= 0.65 ? 1 : 0}_${store.selectedStationId ?? ''}_${curOverrideRev}`;

        if (
          facilityDirtyKey !== lastFacilityDirtyKey &&
          !heavyRebuiltThisFrame &&
          (allowHeavyRebuild || emplasemenToggled)
        ) {
          lastFacilityDirtyKey = facilityDirtyKey;
          heavyRebuiltThisFrame = true;
          facilitiesLayer.clear();
          const usedFacLabelKeys = new Set<string>();

          // 1. Unified In-Complex Depo Badges (ALL depot stations integrate Depo inside their station complex!)
          const facLineW = Math.max(0.8 * invScale, 0.72 * railWorldScale);
          for (const st of Object.values(curGame.stations)) {
            const stabledCount = depotCountByStation.get(st.id) ?? 0;
            const showDepot =
              st.unlocked &&
              stationHasMapDepot(st) &&
              (st.stationClass === 'besar' || showDepotBadges || stabledCount > 0);
            if (!showDepot) continue;

            const sp = getCachedStationIso(st);
            const isIntegrated = stationHasIntegratedDepot(st.id, st);

            if (isIntegrated) {
              // Unified station + Depo complex: compact badge below 85%, full D1..D4 yard inside emplasemen at 85%+!
              if (!isEmplasemenDetail && (showDepotBadges || stabledCount > 0)) {
                const key = `DEPOT_${st.id}`;
                usedFacLabelKeys.add(key);
                let lbl = facilityLabelMap.get(key);
                if (!lbl) {
                  lbl = new Text({ text: `DEPO ${st.code}`, style: facilityStyleDepot, resolution: 2 });
                  lbl.anchor.set(0.5, 0);
                  labelsLayer.addChild(lbl);
                  facilityLabelMap.set(key, lbl);
                }
                const nextTxt = stabledCount > 0 ? `DEPO ${st.code} · ${stabledCount}` : `DEPO ${st.code}`;
                if (lbl.text !== nextTxt) lbl.text = nextTxt;
                lbl.visible = true;
                lbl.position.set(sp.x, sp.y + 4.5 * invScale);
                lbl.scale.set(invScale);
              }
              continue;
            }

            const depGeo = getDepotGeoPosition(st);
            const dp = geoToIso(depGeo.lat, depGeo.lng);

            if (!isEmplasemenDetail) {
              const midX = sp.x + (dp.x - sp.x) * 0.55;
              const midY = sp.y + (dp.y - sp.y) * 0.25;
              facilitiesLayer
                .moveTo(sp.x, sp.y)
                .lineTo(midX, midY)
                .lineTo(dp.x, dp.y)
                .stroke({ color: 0xffffff, width: facLineW * 1.65, alpha: 0.72, cap: 'round', join: 'round' })
                .moveTo(sp.x, sp.y)
                .lineTo(midX, midY)
                .lineTo(dp.x, dp.y)
                .stroke({ color: 0x0284c7, width: facLineW, alpha: 0.92, cap: 'round', join: 'round' });

              const boxW = 4.2 * invScale;
              const boxH = 2.8 * invScale;
              facilitiesLayer
                .roundRect(dp.x - boxW * 0.5, dp.y - boxH * 0.5, boxW, boxH, 0.9 * invScale)
                .fill({ color: stabledCount > 0 ? 0x0064ad : 0x1e3a5f, alpha: 0.96 })
                .stroke({ color: 0xffffff, width: 0.85 * invScale, alpha: 0.95 });
            }

            if (showDepotBadges || stabledCount > 0) {
              const key = `DEPOT_${st.id}`;
              usedFacLabelKeys.add(key);
              let lbl = facilityLabelMap.get(key);
              if (!lbl) {
                lbl = new Text({ text: `DEPO ${st.code}`, style: facilityStyleDepot, resolution: 2 });
                lbl.anchor.set(0.5, 0);
                labelsLayer.addChild(lbl);
                facilityLabelMap.set(key, lbl);
              }
              const nextTxt = stabledCount > 0 ? `DEPO ${st.code} · ${stabledCount}` : `DEPO ${st.code}`;
              if (lbl.text !== nextTxt) lbl.text = nextTxt;
              lbl.visible = true;
              lbl.position.set(dp.x, dp.y + (isEmplasemenDetail ? 0.95 : 2.6 * invScale));
              lbl.scale.set(invScale);
            }
          }

          // 2. 6 Balai Yasa Unified Complex Markers (compact orange icon at <85%; full in-complex hall at >=85%!)
          for (const by of Object.values(byMapLive)) {
            const hostSt = curGame.stations[by.stationId];
            const byGeo = getBalaiYasaGeoPosition(by, curGame.stations);
            if (!hostSt || !byGeo) continue;
            const isIntegratedBy = stationHasIntegratedBalaiYasa(hostSt.id);
            if (isEmplasemenDetail && isIntegratedBy && hostSt.unlocked) {
              // At 85%+ zoom, `emplasemenRenderer` draws the complete in-complex Balai Yasa overhaul hall & BY1..BY3 sidings!
              continue;
            }
            const sp = getCachedStationIso(hostSt);
            const bp = geoToIso(byGeo.lat, byGeo.lng);

            // Compact short connector & orange hexagon right beside host station (for BY MRI: directly SOUTH of Manggarai!)
            const byStrokeW = facLineW * 1.05;
            facilitiesLayer
              .moveTo(sp.x, sp.y)
              .lineTo(bp.x, bp.y)
              .stroke({ color: 0xffffff, width: byStrokeW * 1.55, alpha: by.unlocked ? 0.72 : 0.40, cap: 'round' })
              .moveTo(sp.x, sp.y)
              .lineTo(bp.x, bp.y)
              .stroke({
                color: by.unlocked ? 0xf37021 : 0x64748b,
                width: byStrokeW,
                alpha: by.unlocked ? 0.95 : 0.65,
                cap: 'round',
              });

            const r = (by.unlocked ? 3.2 : 2.6) * invScale;
            facilitiesLayer
              .poly([
                bp.x, bp.y - r,
                bp.x + r * 0.92, bp.y - r * 0.45,
                bp.x + r * 0.92, bp.y + r * 0.45,
                bp.x, bp.y + r,
                bp.x - r * 0.92, bp.y + r * 0.45,
                bp.x - r * 0.92, bp.y - r * 0.45,
              ])
              .fill({ color: by.unlocked ? 0xf37021 : 0x475569, alpha: by.unlocked ? 0.98 : 0.85 })
              .stroke({ color: 0xffffff, width: 1.3 * invScale, alpha: 0.95 });

            const showByLbl = by.unlocked || camera.scale >= 0.65 || store.selectedStationId === hostSt.id;
            if (showByLbl) {
              const key = `BY_${by.id}`;
              usedFacLabelKeys.add(key);
              let lbl = facilityLabelMap.get(key);
              if (!lbl) {
                lbl = new Text({
                  text: by.unlocked ? by.code : `${by.code} (Kunci)`,
                  style: by.unlocked ? facilityStyleByUnlocked : facilityStyleByLocked,
                  resolution: 2,
                });
                lbl.anchor.set(0.5, 1);
                labelsLayer.addChild(lbl);
                facilityLabelMap.set(key, lbl);
              }
              const nextTxt = by.unlocked ? by.code : `${by.code} (Kunci)`;
              if (lbl.text !== nextTxt) lbl.text = nextTxt;
              const targetStyle = by.unlocked ? facilityStyleByUnlocked : facilityStyleByLocked;
              if (lbl.style !== targetStyle) lbl.style = targetStyle;
              lbl.visible = true;
              lbl.position.set(bp.x, bp.y - r - 2.0 * invScale);
              lbl.scale.set(invScale);
            }
          }

          // 3. Dedicated Freight Terminal Siding Spurs & Amber Yard Nodes (T1 / T2 / T3; integrated traversable K1..K3 tracks at >=85%!)
          for (const st of Object.values(curGame.stations)) {
            if (!st.unlocked) continue;
            const ft = getStationFreightTerminal(curGame, st.id);
            if (ft.level < 1) continue;
            if (isEmplasemenDetail) {
              const stLayout = getCachedStationEmplasemen(curGame, st.id);
              if (stLayout?.integratedFreight) {
                // At 85%+ zoom, `emplasemenRenderer` draws the complete traversable K1..K3 yard, loading apron & gantry cranes!
                continue;
              }
            }
            const sp = getCachedStationIso(st);
            const ftGeo = getFreightTerminalGeoPosition(st);
            const fp = geoToIso(ftGeo.lat, ftGeo.lng);
            const midX = sp.x + (fp.x - sp.x) * 0.52;
            const midY = sp.y + (fp.y - sp.y) * 0.28;

            facilitiesLayer
              .moveTo(sp.x, sp.y)
              .lineTo(midX, midY)
              .lineTo(fp.x, fp.y)
              .stroke({ color: 0xffffff, width: 3.4 * railWorldScale, alpha: 0.72, cap: 'round', join: 'round' })
              .moveTo(sp.x, sp.y)
              .lineTo(midX, midY)
              .lineTo(fp.x, fp.y)
              .stroke({ color: 0xd97706, width: 1.9 * railWorldScale, alpha: 0.94, cap: 'round', join: 'round' });

            const boxW = (6.6 + ft.level * 0.9) * invScale;
            const boxH = 4.8 * invScale;
            facilitiesLayer
              .roundRect(fp.x - boxW * 0.5, fp.y - boxH * 0.5, boxW, boxH, 1.2 * invScale)
              .fill({ color: ft.level >= 3 ? 0xb45309 : 0xd97706, alpha: 0.96 })
              .stroke({ color: 0xfef3c7, width: 1.2 * invScale, alpha: 0.95 });

            if (camera.scale >= 0.55 || store.selectedStationId === st.id) {
              const key = `FT_${st.id}`;
              usedFacLabelKeys.add(key);
              let lbl = facilityLabelMap.get(key);
              if (!lbl) {
                lbl = new Text({ text: `T${ft.level} ${st.code}`, style: facilityStyleFreight, resolution: 2 });
                lbl.anchor.set(0.5, 0);
                labelsLayer.addChild(lbl);
                facilityLabelMap.set(key, lbl);
              }
              const nextTxt = `T${ft.level} ${st.code}`;
              if (lbl.text !== nextTxt) lbl.text = nextTxt;
              lbl.visible = true;
              lbl.position.set(fp.x, fp.y + 3.6 * invScale);
              lbl.scale.set(invScale);
            }
          }

          // Hide unused facility labels cleanly (leave NR_ and ACC_ labels managed in sections 4b/4c)
          for (const [key, lbl] of facilityLabelMap.entries()) {
            if (!key.startsWith('NR_') && !key.startsWith('ACC_') && !usedFacLabelKeys.has(key)) {
              lbl.visible = false;
            }
          }
        }

        // Draw crisp compact selection indicator around clicked station (ring in network view, subtle frame at 85%+!)
        const highlightDirtyKey = `${store.selectedStationId ?? ''}_${isEmplasemenDetail ? 1 : 0}_${zoomBucket}`;
        if (highlightDirtyKey !== lastHighlightDirtyKey) {
          lastHighlightDirtyKey = highlightDirtyKey;
          stationHighlightLayer.clear();
          if (store.selectedStationId && curGame.stations[store.selectedStationId]) {
            const selSt = curGame.stations[store.selectedStationId];
            const sp = getCachedStationIso(selSt);
            if (isEmplasemenDetail) {
              const selLayout = getCachedStationEmplasemen(curGame, selSt.id);
              if (selLayout) {
                const padA = selLayout.outerThroatHalfLen + 0.14;
                const padW = selLayout.totalHalfWidth + 0.14;
                const c0 = emplasemenLocalToWorld(selLayout, -padA, -padW);
                const c1 = emplasemenLocalToWorld(selLayout, padA, -padW);
                const c2 = emplasemenLocalToWorld(selLayout, padA, padW);
                const c3 = emplasemenLocalToWorld(selLayout, -padA, padW);
                stationHighlightLayer
                  .poly([c0.x, c0.y, c1.x, c1.y, c2.x, c2.y, c3.x, c3.y])
                  .stroke({ color: 0xd9381e, width: 1.8 * invScale, alpha: 0.90 });
              }
            } else {
              stationHighlightLayer
                .circle(sp.x, sp.y, 7.5 * invScale)
                .stroke({ color: 0xd9381e, width: 2.0 * invScale, alpha: 0.95 })
                .circle(sp.x, sp.y, 10.5 * invScale)
                .stroke({ color: 0x184a8c, width: 1.2 * invScale, alpha: 0.55 });
            }
          }
        }

        // Update pooled station labels with separate priority-based screen-space collision resolution!
        // Prioritizes: selected station -> major hubs -> stations on active routes -> menengah -> kecil;
        // hides colliding low-priority labels when crowded and restores them automatically when zoom opens space!
        const styleChanged = labelStyleKey !== lastLabelStyleKey;
        const lblPanX = Math.round(camera.x / Math.max(4, halfViewW * 0.55));
        const lblPanY = Math.round(camera.y / Math.max(4, halfViewH * 0.55));
        const stationLabelLayoutKey = `${labelStyleKey}_${store.selectedStationId ?? ''}_${routeSig}_${zoomBucket}_${lblPanX}_${lblPanY}_${renderedEmplasemenSig}`;
        if (
          (styleChanged || stationLabelLayoutKey !== lastStationLabelLayoutKey) &&
          (!heavyRebuiltThisFrame || mapOverrideChanged) &&
          (allowHeavyRebuild || styleChanged || emplasemenToggled)
        ) {
          if (styleChanged) lastLabelStyleKey = labelStyleKey;
          lastStationLabelLayoutKey = stationLabelLayoutKey;
          if (!mapOverrideChanged) heavyRebuiltThisFrame = true;
          const isDarkMap = currentTheme === 'dark';

          const labelCandidates: StationLabelInput[] = [];
          const labelAnchorBySt = new Map<string, { x: number; y: number; text: string }>();

          for (const [stId, lbl] of stationLabelMap.entries()) {
            const stObj = curGame.stations[stId];
            if (!stObj || stObj.isJunctionNode) {
              lbl.visible = false;
            }
          }

          for (const st of Object.values(curGame.stations)) {
            if (st.isJunctionNode) continue;
            const p = getCachedStationIso(st);
            const labelOffsetPx = st.stationClass === 'besar' ? 4.8 : st.stationClass === 'menengah' ? 3.8 : 3.0;
            const ax = p.x + labelOffsetPx * 0.72 * invScale;
            const ay = p.y - labelOffsetPx * 0.85 * invScale;
            const txt =
              isStrategic && st.stationClass !== 'besar'
                ? st.code
                : `${st.name}${st.unlocked ? '' : ' (terkunci)'}`;
            labelAnchorBySt.set(st.id, { x: ax, y: ay, text: txt });
            labelCandidates.push({
              id: st.id,
              text: txt,
              stationClass: st.stationClass,
              isMajorHub: Boolean(st.isMajorHub),
              isSelected: store.selectedStationId === st.id,
              onActiveRoute: activeRouteStationIds.has(st.id),
              unlocked: st.unlocked,
              worldX: ax,
              worldY: ay,
            });
          }

          const visibleLabelIds = resolveStationLabelVisibility(labelCandidates, {
            cameraScale: camera.scale,
            cameraX: camera.x,
            cameraY: camera.y,
            screenWidth: app.screen.width,
            screenHeight: app.screen.height,
            emplasemenOverlayActive: isEmplasemenDetail,
            emplasemenRenderedIds: renderedEmplasemenIds,
          });

          for (const st of Object.values(curGame.stations)) {
            if (st.isJunctionNode) continue;
            const anchor = labelAnchorBySt.get(st.id)!;
            let label = stationLabelMap.get(st.id);
            if (!label) {
              label = new Text({
                text: anchor.text,
                style: st.stationClass === 'besar' ? labelStyleMajorLight : labelStyleMinorLight,
                resolution: 2,
              });
              label.anchor.set(0, 0.9);
              label.rotation = -0.52;
              labelsLayer.addChild(label);
              stationLabelMap.set(st.id, label);
            }

            const showLabel = visibleLabelIds.has(st.id);
            label.visible = showLabel;
            if (showLabel) {
              label.position.set(anchor.x, anchor.y);
              label.scale.set(invScale);
              if (label.text !== anchor.text) label.text = anchor.text;
              if (styleChanged) {
                label.style =
                  st.stationClass === 'besar'
                    ? isDarkMap
                      ? labelStyleMajorDark
                      : labelStyleMajorLight
                    : isDarkMap
                      ? labelStyleMinorDark
                      : labelStyleMinorLight;
                label.alpha = st.unlocked ? 1 : 0.72;
              }
            }
          }
        }

        // 4. Pooled Multi-Carriage Trains — Smaller & Strictly Proportional to Real-World Meter Length!
        smokeCooldown -= dtRealSec;
        const spawnSmoke = smokeCooldown <= 0;
        if (spawnSmoke) smokeCooldown = 0.28;

        const texturesReloaded = texturesReadyVersion !== appliedTextureVer;
        if (texturesReloaded) appliedTextureVer = texturesReadyVersion;

        const activeTrainIds = new Set<string>();
        const labelInputs: TrainLabelInput[] = [];
        const activeSelectedTrainId = store.selectedTrainId;
        const activeFollowTrainId = store.followTrainId;
        const depoSlotCounterByStation = new Map<string, number>();
        const waitingTrainsByStation = new Map<string, number>();

        for (const train of Object.values(curGame.trainsets)) {
          if ((train.status === 'parked' && !train.activeShuntRun) || train.status === 'maintenance') {
            const existing = trainPool.get(train.id);
            if (existing) hideTrainVisual(existing);
            continue;
          }

          // Trains currently stopped at a station waiting for departure/boarding/turnaround are grouped into
          // a clean per-station notification bubble so overlapping badges & sprites never clutter the map!
          const isWaitingAtStation =
            !train.activeShuntRun &&
            (train.status === 'waiting_schedule' ||
              train.status === 'turnaround' ||
              train.status === 'boarding');
          const bubbleStationId =
            train.stablingLocation === 'station_platform' &&
            train.stagingStationId &&
            curGame.stations[train.stagingStationId]
              ? train.stagingStationId
              : train.lastStationId;
          if (isWaitingAtStation && bubbleStationId) {
            waitingTrainsByStation.set(
              bubbleStationId,
              (waitingTrainsByStation.get(bubbleStationId) ?? 0) + 1
            );
          }

          const isSelectedOrFollowed =
            train.id === activeSelectedTrainId || train.id === activeFollowTrainId;

          // At network zoom (<85%), hide stacked stationary waiting consists on top of station dots (shown via station bubble!);
          // at 85%+ emplasemen zoom or when explicitly selected, render them cleanly on their assigned tracks/sidings!
          if (isWaitingAtStation && !isEmplasemenDetail && !isSelectedOrFollowed) {
            const existing = trainPool.get(train.id);
            if (existing) hideTrainVisual(existing);
            continue;
          }

          activeTrainIds.add(train.id);
          const trainOnUpperDeck = isEmplasemenDetail && isTrainOnElevatedDeck(curGame, train);
          const targetLocoHost = trainOnUpperDeck ? upperLocomotivesLayer : locomotivesLayer;
          const targetCarHost = trainOnUpperDeck ? upperCarriagesLayer : carriagesLayer;

          let visual = trainPool.get(train.id);
          if (!visual) {
            const locoSprite = new Sprite(getLocomotiveTexture(train.locoSpecId));
            locoSprite.anchor.set(0.5);
            targetLocoHost.addChild(locoSprite);

            const badge = new Text({ text: train.code, style: badgeStyleNormal, resolution: 2 });
            badge.anchor.set(0.5, 1);
            trainBadgesLayer.addChild(badge);

            visual = {
              loco: locoSprite,
              secondaryLoco: null,
              carriages: [],
              badge,
              lastBadgeText: train.code,
              lastBadgeAlert: false,
              cachedBadgeLocalW: badge.width,
              cachedBadgeLocalH: badge.height,
              badgeOffsetX: 0,
              badgeOffsetY: -6,
              lastLocoSpecId: train.locoSpecId,
              lastSecondaryLocoSpecId: null,
              lastCarriageSpecSig: '',
              isElevated: trainOnUpperDeck,
            };
            trainPool.set(train.id, visual);
          } else if (visual.isElevated !== trainOnUpperDeck) {
            // Smoothly reparent pooled sprites between Ground Layer (under viaduct) and Elevated Layer (over viaduct)!
            visual.isElevated = trainOnUpperDeck;
            targetLocoHost.addChild(visual.loco);
            if (visual.secondaryLoco) targetLocoHost.addChild(visual.secondaryLoco);
            for (const cs of visual.carriages) targetCarHost.addChild(cs);
          }

          const secLocoSpecId = train.secondaryLocoSpecId ?? null;
          if (secLocoSpecId && !visual.secondaryLoco) {
            const secSprite = new Sprite(getLocomotiveTexture(secLocoSpecId));
            secSprite.anchor.set(0.5);
            targetLocoHost.addChild(secSprite);
            visual.secondaryLoco = secSprite;
            visual.lastSecondaryLocoSpecId = secLocoSpecId;
          } else if (!secLocoSpecId && visual.secondaryLoco) {
            visual.secondaryLoco.visible = false;
          }

          // Grow carriage pool if needed (never reallocates once matched!)
          const totalCarriages = train.carriageSpecIds.length;
          while (visual.carriages.length < totalCarriages) {
            const specAt = train.carriageSpecIds[visual.carriages.length];
            const cs = new Sprite(getCarriageTexture(specAt));
            cs.anchor.set(0.5);
            targetCarHost.addChild(cs);
            visual.carriages.push(cs);
          }
          for (let i = totalCarriages; i < visual.carriages.length; i++) {
            visual.carriages[i].visible = false;
          }

          // Refresh textures once PNGs finish async load or if locomotive/wagon specs changed
          // A KRL trails its second cab car, turned around, as in the 3D consist
          const rearCabIndex = train.locoSpecId.startsWith('KRL_') ? totalCarriages - 1 : -1;
          const carriageSpecSig = `${rearCabIndex >= 0 ? train.locoSpecId : ''}|${train.carriageSpecIds.join(',')}`;
          if (texturesReloaded || visual.lastLocoSpecId !== train.locoSpecId) {
            visual.loco.texture = getLocomotiveTexture(train.locoSpecId);
            visual.lastLocoSpecId = train.locoSpecId;
          }
          if (
            visual.secondaryLoco &&
            secLocoSpecId &&
            (texturesReloaded || visual.lastSecondaryLocoSpecId !== secLocoSpecId)
          ) {
            visual.secondaryLoco.texture = getLocomotiveTexture(secLocoSpecId);
            visual.lastSecondaryLocoSpecId = secLocoSpecId;
          }
          if (texturesReloaded || visual.lastCarriageSpecSig !== carriageSpecSig) {
            for (let i = 0; i < totalCarriages; i++) {
              visual.carriages[i].texture =
                i === rearCabIndex
                  ? getLocomotiveTexture(train.locoSpecId)
                  : getCarriageTexture(train.carriageSpecIds[i]);
            }
            visual.lastCarriageSpecSig = carriageSpecSig;
          }

          const visualProg = getVisualProgress(train);

          // Assign distinct Depo / Balai Yasa stabling siding index (D1..D4 / BY1..BY3) so trains never stack
          let depoSlotIdx = 0;
          if (
            train.status !== 'running' &&
            (train.stablingLocation === 'depot' || train.stablingLocation === 'balai_yasa')
          ) {
            const physYardKey = `${train.stablingLocation}:${train.stablingDepotStationId ?? train.lastStationId}`;
            depoSlotIdx = depoSlotCounterByStation.get(physYardKey) ?? 0;
            depoSlotCounterByStation.set(physYardKey, depoSlotIdx + 1);
          }

          // Zoom-adaptive 1/3-proportioned miniature consist sizing:
          // Crisp & clickable at network zoom (<= 10x), smoothly refining to exact 1/3 rail gauge proportions
          // at 85%+ zoom so 8-12 car consists sit cleanly inside compact rails & PERONs without overhanging!
          const detailZoomT = Math.max(
            0,
            Math.min(1, (camera.scale - 10) / Math.max(1, EMPLASEMEN_FULL_DETAIL_ZOOM - 10))
          );
          const FIXED_TRAIN_LEN_SCALE = 0.095 * (1 - detailZoomT) + 0.022 * detailZoomT;
          const FIXED_TRAIN_WIDTH_SCALE = 0.16 * (1 - detailZoomT) + 0.038 * detailZoomT;
          const locoSpec = LOCO_CATALOG[train.locoSpecId] ?? LOCO_CATALOG.CC201;
          const locoDims = getUnitSpriteDimensions(locoSpec.lengthM, 'loco');
          const locoW = locoDims.w * FIXED_TRAIN_LEN_SCALE;
          const locoH = locoDims.h * FIXED_TRAIN_WIDTH_SCALE;
          const gapW = COUPLER_GAP_WORLD_PX * FIXED_TRAIN_LEN_SCALE;

          // Pre-compute exact consist length (including optional Traksi Ganda 2nd loco!) & per-carriage center offsets so the full train snakes carriage-by-carriage across wesel blades!
          const carLayouts: Array<{ specId: string; w: number; h: number; centerOffset: number }> = [];
          let totalConsistWorldLen = locoW;
          let secLocoLayout: { specId: string; w: number; h: number; centerOffset: number } | null = null;
          if (secLocoSpecId && LOCO_CATALOG[secLocoSpecId]) {
            const sSpec = LOCO_CATALOG[secLocoSpecId];
            const sDims = getUnitSpriteDimensions(sSpec.lengthM, 'loco');
            const sW = sDims.w * FIXED_TRAIN_LEN_SCALE;
            const sH = sDims.h * FIXED_TRAIN_WIDTH_SCALE;
            const sCenter = totalConsistWorldLen + gapW + sW * 0.5;
            totalConsistWorldLen += gapW + sW;
            secLocoLayout = { specId: secLocoSpecId, w: sW, h: sH, centerOffset: sCenter };
          }
          for (let i = 0; i < totalCarriages; i++) {
            const specId = train.carriageSpecIds[i];
            const cSpec = CARRIAGE_CATALOG[specId];
            const coachDims = getUnitSpriteDimensions(cSpec?.lengthM ?? 20, 'coach');
            const cW = coachDims.w * FIXED_TRAIN_LEN_SCALE;
            const cH = coachDims.h * FIXED_TRAIN_WIDTH_SCALE;
            const centerOffset = totalConsistWorldLen + gapW + cW * 0.5;
            totalConsistWorldLen += gapW + cW;
            carLayouts.push({ specId, w: cW, h: cH, centerOffset });
          }

          // Cheap first pass: a running train is on its current segment, so if that whole segment is out of view
          // the exact position is not worth working out
          const runningRoute =
            train.status === 'running' && !train.activeShuntRun && train.routeId
              ? curGame.routes[train.routeId]
              : undefined;
          const runningSeg = runningRoute
            ? curGame.segments[runningRoute.segmentIds[train.currentSegmentIndex]]
            : undefined;
          if (runningSeg) {
            const b = getPolylineBounds(getAlignedSegmentPolyline(curGame, runningSeg).points);
            const pad = Math.max(30, totalConsistWorldLen + 24 * invScale);
            if (
              b.maxX < viewBounds.minX - pad ||
              b.minX > viewBounds.maxX + pad ||
              b.maxY < viewBounds.minY - pad ||
              b.minY > viewBounds.maxY + pad
            ) {
              hideTrainVisual(visual);
              continue;
            }
          }

          const headSample = sampleTrainAlongSpline(
            curGame,
            train,
            locoW * 0.5,
            visualProg,
            totalConsistWorldLen,
            depoSlotIdx,
            locoW
          );
          const fitScale = headSample.fitScale;

          // Visual offset for Freight Terminal siding ONLY on legacy stations without integrated traversable K1..K3 tracks
          let posOffsetX = 0;
          let posOffsetY = 0;
          if (train.status !== 'running' && train.assignedFreightSidingSlot) {
            const hostSt = curGame.stations[train.lastStationId];
            if (hostSt) {
              const hostLayout = getCachedStationEmplasemen(curGame, hostSt.id);
              const hasIntegratedFreightTrack = Boolean(
                hostLayout?.lanes.some((l) => l.role === 'freight_siding')
              );
              if (!hasIntegratedFreightTrack) {
                const ftGeo = getFreightTerminalGeoPosition(hostSt);
                const fp = geoToIso(ftGeo.lat, ftGeo.lng);
                posOffsetX = fp.x - headSample.x;
                posOffsetY = fp.y - headSample.y;
              }
            }
          }

          // Off-screen consist culling: skip carriage spline sampling, tinting, smoke & badge work for trains far outside viewport!
          const trainCullPad = Math.max(30, totalConsistWorldLen * fitScale + 24 * invScale);
          const headVisX = headSample.x + posOffsetX;
          const headVisY = headSample.y + posOffsetY;
          if (
            headVisX < viewBounds.minX - trainCullPad ||
            headVisX > viewBounds.maxX + trainCullPad ||
            headVisY < viewBounds.minY - trainCullPad ||
            headVisY > viewBounds.maxY + trainCullPad
          ) {
            hideTrainVisual(visual);
            continue;
          }
          const renderDetailedCarriages = !isStrategic || isSelectedOrFollowed;
          if (renderDetailedCarriages) {
            for (let i = 0; i < totalCarriages; i++) {
              const layout = carLayouts[i];
              const cSample = sampleTrainAlongSpline(
                curGame,
                train,
                layout.centerOffset,
                visualProg,
                totalConsistWorldLen,
                depoSlotIdx,
                layout.w
              );
              const cSprite = visual.carriages[i];
              cSprite.visible = true;
              cSprite.width = layout.w * fitScale;
              cSprite.height = layout.h * fitScale;
              cSprite.tint = getUnitTint(layout.specId, train.livery, isNight);
              cSprite.position.set(cSample.x + posOffsetX, cSample.y + posOffsetY);
              cSprite.rotation = i === rearCabIndex ? cSample.angle + Math.PI : cSample.angle;
            }

            if (visual.secondaryLoco && secLocoLayout) {
              const sSample = sampleTrainAlongSpline(
                curGame,
                train,
                secLocoLayout.centerOffset,
                visualProg,
                totalConsistWorldLen,
                depoSlotIdx,
                secLocoLayout.w
              );
              visual.secondaryLoco.visible = true;
              visual.secondaryLoco.width = secLocoLayout.w * fitScale;
              visual.secondaryLoco.height = secLocoLayout.h * fitScale;
              visual.secondaryLoco.tint = getUnitTint(secLocoLayout.specId, train.livery, isNight);
              visual.secondaryLoco.position.set(sSample.x + posOffsetX, sSample.y + posOffsetY);
              visual.secondaryLoco.rotation = sSample.angle + Math.PI;
            }
          } else {
            // Strategic Java-wide zoom LOD: skip per-carriage spline sampling for distant sub-pixel coaches!
            for (let i = 0; i < visual.carriages.length; i++) {
              visual.carriages[i].visible = false;
            }
            if (visual.secondaryLoco) visual.secondaryLoco.visible = false;
          }

          visual.loco.visible = true;
          visual.loco.width = (renderDetailedCarriages ? locoW : Math.max(locoW * 1.45, 5.2)) * fitScale;
          visual.loco.height = (renderDetailedCarriages ? locoH : Math.max(locoH * 1.3, 2.4)) * fitScale;
          visual.loco.tint = getUnitTint(train.locoSpecId, train.livery, isNight);
          visual.loco.position.set(headSample.x + posOffsetX, headSample.y + posOffsetY);
          visual.loco.rotation = headSample.angle;

          if (
            spawnSmoke &&
            !isStrategic &&
            locoSpec.tractionType !== 'electric_emu' &&
            smokeParticles.length < 36 &&
            (train.status === 'running' || train.status === 'breakdown')
          ) {
            smokeParticles.push({
              x: headSample.x,
              y: headSample.y - 3.5 * FIXED_TRAIN_WIDTH_SCALE,
              vx: (-Math.cos(headSample.angle) * 7 + (Math.random() - 0.5) * 3) * FIXED_TRAIN_WIDTH_SCALE,
              vy: (-10 - Math.random() * 5) * FIXED_TRAIN_WIDTH_SCALE,
              alpha: train.status === 'breakdown' ? 0.78 : 0.34,
              radius: (train.status === 'breakdown' ? 3.8 : 2.2) * FIXED_TRAIN_WIDTH_SCALE,
            });
          }

          const showBadge = !isWaitingAtStation || isSelectedOrFollowed;
          visual.badge.visible = showBadge;
          if (showBadge) {
            if (curGame !== lastTrainBadgeGameRef) {
              trainBadgeMetaCache.clear();
              lastTrainBadgeGameRef = curGame;
            }
            let badgeMeta = trainBadgeMetaCache.get(train.id);
            if (!badgeMeta) {
              const serviceLabel = formatTrainServiceLabel(curGame, train);
              const maintEval = evaluateTrainMaintenance(train, curGame.simTimeSec);
              const isOverdueMaint =
                maintEval.isOverdue &&
                train.status !== 'breakdown' &&
                train.pendingTransition?.kind !== 'maintenance';
              const isAlert =
                train.status === 'breakdown' ||
                train.status === 'waiting_fuel' ||
                train.status === 'waiting_signal' ||
                isOverdueMaint;
              const locSuffix =
                train.status !== 'running'
                  ? train.stablingLocation === 'depot'
                    ? ' • DEPO'
                    : train.stagingStationId && train.stagingStationId !== train.lastStationId
                      ? ` • SIAP ${curGame.stations[train.stagingStationId]?.code ?? train.stagingStationId} J${train.assignedPlatformTrack ?? 1}`
                      : train.assignedPlatformTrack
                        ? ` • J${train.assignedPlatformTrack}`
                        : ''
                  : train.approachingPlatformTrack
                    ? ` → J${train.approachingPlatformTrack}`
                    : '';
              const qSuffix =
                train.signalQueuePosition && train.signalQueuePosition >= 1
                  ? ` #${train.signalQueuePosition}`
                  : '';
              const shuntToCode = train.activeShuntRun
                ? curGame.stations[train.activeShuntRun.toStationId]?.code ??
                  train.activeShuntRun.toStationId
                : null;
              const shuntSpeed = Math.round(
                typeof train.currentSpeedKmh === 'number' && train.currentSpeedKmh > 0
                  ? train.currentSpeedKmh
                  : train.activeShuntRun?.speedKmh ?? 45
              );
              const statusText =
                train.activeShuntRun && shuntToCode
                  ? train.activeShuntRun.kind === 'station_to_depot'
                    ? `${serviceLabel} • LANGSIR → DEPO ${shuntToCode} (${shuntSpeed} km/j)`
                    : `${serviceLabel} • LANGSIR → ${shuntToCode} (${shuntSpeed} km/j)`
                  : train.status === 'breakdown'
                  ? `${serviceLabel} • BLB`
                  : train.status === 'waiting_fuel'
                    ? `${serviceLabel} • BBM HABIS`
                    : isOverdueMaint
                      ? `${serviceLabel} • ${maintEval.summaryLabel}`
                      : train.status === 'waiting_signal'
                        ? train.signalHoldReason === 'overtake'
                          ? `${serviceLabel}${locSuffix} • » SUSUL${qSuffix}`
                          : train.signalHoldReason === 'platform_queue'
                            ? `${serviceLabel} • ANTRE PERON${qSuffix}`
                            : train.signalHoldReason === 'block_occupied' ||
                                train.signalHoldReason === 'headway'
                              ? `${serviceLabel}${locSuffix} • ANTRE BLOK${qSuffix}`
                              : `${serviceLabel}${locSuffix} • ⊗ SILANG${qSuffix}`
                        : train.status === 'waiting_schedule' && train.scheduledDepartureMin !== undefined
                          ? `${serviceLabel}${locSuffix} • ${formatMinutesHHMM(train.scheduledDepartureMin)}`
                          : `${serviceLabel}${locSuffix}`;
              badgeMeta = { text: statusText, isAlert };
              trainBadgeMetaCache.set(train.id, badgeMeta);
            }
            const { text: statusText, isAlert } = badgeMeta;
            let badgeMeasuredDirty = false;
            if (statusText !== visual.lastBadgeText) {
              visual.badge.text = statusText;
              visual.lastBadgeText = statusText;
              badgeMeasuredDirty = true;
            }
            if (isAlert !== visual.lastBadgeAlert) {
              visual.badge.style = isAlert ? badgeStyleAlert : badgeStyleNormal;
              visual.lastBadgeAlert = isAlert;
              badgeMeasuredDirty = true;
            }
            if (badgeMeasuredDirty) {
              visual.badge.scale.set(1);
              visual.cachedBadgeLocalW = visual.badge.width;
              visual.cachedBadgeLocalH = visual.badge.height;
            }
            visual.badge.scale.set(invScale);
            const priority =
              train.id === activeSelectedTrainId || train.id === activeFollowTrainId
                ? 0
                : isAlert
                  ? 1
                  : 2;
            labelInputs.push({
              id: train.id,
              anchorX: headSample.x,
              anchorY: headSample.y,
              width: visual.cachedBadgeLocalW * invScale,
              height: visual.cachedBadgeLocalH * invScale,
              priority,
            });
          }
        }

        // 4-NR. Render Kereta Penolong / Evakuasi (NR) units as full clickable multi-car consists
        // (locomotive + coupled rescue cars) both on mainline tracks AND stabled at their home Depo!
        const activeRescueHeads: Array<{ x: number; y: number; active: boolean; selected: boolean }> = [];
        const ruDetailZoomT = Math.max(
          0,
          Math.min(1, (camera.scale - 10) / Math.max(1, EMPLASEMEN_FULL_DETAIL_ZOOM - 10))
        );
        const RU_LEN_SCALE = 0.095 * (1 - ruDetailZoomT) + 0.022 * ruDetailZoomT;
        const RU_WIDTH_SCALE = 0.16 * (1 - ruDetailZoomT) + 0.038 * ruDetailZoomT;

        for (const ru of Object.values(curGame.rescueUnits ?? {})) {
          const ruDisplay = rescueUnitToDisplayTrainset(curGame, ru);
          const consist = getRescueUnitConsist(ru);
          const isSelectedOrFollowed =
            ru.id === activeSelectedTrainId || ru.id === activeFollowTrainId;

          activeTrainIds.add(ru.id);
          const ruOnUpperDeck = isEmplasemenDetail && isTrainOnElevatedDeck(curGame, ruDisplay);
          const targetLocoHost = ruOnUpperDeck ? upperLocomotivesLayer : locomotivesLayer;
          const targetCarHost = ruOnUpperDeck ? upperCarriagesLayer : carriagesLayer;

          let visual = trainPool.get(ru.id);
          if (!visual) {
            const locoSprite = new Sprite(getLocomotiveTexture(consist.locoSpecId));
            locoSprite.anchor.set(0.5);
            targetLocoHost.addChild(locoSprite);

            const badge = new Text({ text: ru.code, style: badgeStyleAlert, resolution: 2 });
            badge.anchor.set(0.5, 1);
            trainBadgesLayer.addChild(badge);

            visual = {
              loco: locoSprite,
              secondaryLoco: null,
              carriages: [],
              badge,
              lastBadgeText: ru.code,
              lastBadgeAlert: true,
              cachedBadgeLocalW: badge.width,
              cachedBadgeLocalH: badge.height,
              badgeOffsetX: 0,
              badgeOffsetY: -6,
              lastLocoSpecId: consist.locoSpecId,
              lastSecondaryLocoSpecId: null,
              lastCarriageSpecSig: '',
              isElevated: ruOnUpperDeck,
            };
            trainPool.set(ru.id, visual);
          } else if (visual.isElevated !== ruOnUpperDeck) {
            visual.isElevated = ruOnUpperDeck;
            targetLocoHost.addChild(visual.loco);
            for (const cs of visual.carriages) targetCarHost.addChild(cs);
          }
          if (visual.secondaryLoco) visual.secondaryLoco.visible = false;

          const totalCarriages = consist.carriageSpecIds.length;
          while (visual.carriages.length < totalCarriages) {
            const specAt = consist.carriageSpecIds[visual.carriages.length];
            const cs = new Sprite(getCarriageTexture(specAt));
            cs.anchor.set(0.5);
            targetCarHost.addChild(cs);
            visual.carriages.push(cs);
          }
          for (let i = totalCarriages; i < visual.carriages.length; i++) {
            visual.carriages[i].visible = false;
          }

          const carriageSpecSig = consist.carriageSpecIds.join(',');
          if (texturesReloaded || visual.lastLocoSpecId !== consist.locoSpecId) {
            visual.loco.texture = getLocomotiveTexture(consist.locoSpecId);
            visual.lastLocoSpecId = consist.locoSpecId;
          }
          if (texturesReloaded || visual.lastCarriageSpecSig !== carriageSpecSig) {
            for (let i = 0; i < totalCarriages; i++) {
              visual.carriages[i].texture = getCarriageTexture(consist.carriageSpecIds[i]);
            }
            visual.lastCarriageSpecSig = carriageSpecSig;
          }

          let depoSlotIdx = 0;
          if (ru.status === 'standby') {
            const physYardKey = `depot:${ru.homeDepotStationId}`;
            depoSlotIdx = depoSlotCounterByStation.get(physYardKey) ?? 0;
            depoSlotCounterByStation.set(physYardKey, depoSlotIdx + 1);
          }

          const locoSpec = LOCO_CATALOG[consist.locoSpecId] ?? LOCO_CATALOG.CC201;
          const locoDims = getUnitSpriteDimensions(locoSpec.lengthM, 'loco');
          const locoW = locoDims.w * RU_LEN_SCALE;
          const locoH = locoDims.h * RU_WIDTH_SCALE;
          const gapW = COUPLER_GAP_WORLD_PX * RU_LEN_SCALE;

          const carLayouts: Array<{ specId: string; w: number; h: number; centerOffset: number }> = [];
          let totalConsistWorldLen = locoW;
          for (let i = 0; i < totalCarriages; i++) {
            const specId = consist.carriageSpecIds[i];
            const coachDims = getUnitSpriteDimensions(getUnitLengthMeters(specId), 'coach');
            const cW = coachDims.w * RU_LEN_SCALE;
            const cH = coachDims.h * RU_WIDTH_SCALE;
            const centerOffset = totalConsistWorldLen + gapW + cW * 0.5;
            totalConsistWorldLen += gapW + cW;
            carLayouts.push({ specId, w: cW, h: cH, centerOffset });
          }

          const ruVisualProg =
            ruDisplay.activeShuntRun && ru.status !== 'recovering'
              ? getVisualProgress(ruDisplay)
              : ru.segmentProgress;
          const headSample = sampleTrainAlongSpline(
            curGame,
            ruDisplay,
            locoW * 0.5,
            ruVisualProg,
            totalConsistWorldLen,
            depoSlotIdx,
            locoW
          );

          // At network zoom (<85%), keep standby rescue trainsets at Depo clearly readable & clickable
          // rather than shrinking them into a sub-pixel emplasemen siding; at 85%+ zoom fit exact D1..D4 tracks!
          const useNetworkStandbyScale =
            ru.status === 'standby' && !isEmplasemenDetail && headSample.fitScale < 0.78;
          const fitScale = useNetworkStandbyScale ? Math.max(headSample.fitScale, 0.82) : headSample.fitScale;

          const trainCullPad = Math.max(30, totalConsistWorldLen * fitScale + 24 * invScale);
          if (
            headSample.x < viewBounds.minX - trainCullPad ||
            headSample.x > viewBounds.maxX + trainCullPad ||
            headSample.y < viewBounds.minY - trainCullPad ||
            headSample.y > viewBounds.maxY + trainCullPad
          ) {
            visual.loco.visible = false;
            visual.badge.visible = false;
            for (let i = 0; i < visual.carriages.length; i++) visual.carriages[i].visible = false;
            continue;
          }

          const renderDetailedCarriages = !isStrategic || isSelectedOrFollowed || ru.status !== 'standby';
          if (renderDetailedCarriages) {
            const cosA = Math.cos(headSample.angle);
            const sinA = Math.sin(headSample.angle);
            for (let i = 0; i < totalCarriages; i++) {
              const layout = carLayouts[i];
              const cSprite = visual.carriages[i];
              if (useNetworkStandbyScale) {
                const behind = (layout.centerOffset - locoW * 0.5) * fitScale;
                cSprite.position.set(headSample.x - cosA * behind, headSample.y - sinA * behind);
                cSprite.rotation = headSample.angle;
              } else {
                const cSample = sampleTrainAlongSpline(
                  curGame,
                  ruDisplay,
                  layout.centerOffset,
                  ruVisualProg,
                  totalConsistWorldLen,
                  depoSlotIdx,
                  layout.w
                );
                cSprite.position.set(cSample.x, cSample.y);
                cSprite.rotation = cSample.angle;
              }
              cSprite.visible = true;
              cSprite.width = layout.w * fitScale;
              cSprite.height = layout.h * fitScale;
              cSprite.tint = getUnitTint(layout.specId, consist.livery, isNight);
            }
          } else {
            for (let i = 0; i < visual.carriages.length; i++) visual.carriages[i].visible = false;
          }

          visual.loco.visible = true;
          visual.loco.width = (renderDetailedCarriages ? locoW : Math.max(locoW * 1.45, 5.2)) * fitScale;
          visual.loco.height = (renderDetailedCarriages ? locoH : Math.max(locoH * 1.3, 2.4)) * fitScale;
          visual.loco.tint = getUnitTint(consist.locoSpecId, consist.livery, isNight);
          visual.loco.position.set(headSample.x, headSample.y);
          visual.loco.rotation = headSample.angle;

          if (
            spawnSmoke &&
            !isStrategic &&
            smokeParticles.length < 36 &&
            (ru.status === 'en_route' || ru.status === 'returning')
          ) {
            smokeParticles.push({
              x: headSample.x,
              y: headSample.y - 3.5 * RU_WIDTH_SCALE,
              vx: (-Math.cos(headSample.angle) * 7 + (Math.random() - 0.5) * 3) * RU_WIDTH_SCALE,
              vy: (-10 - Math.random() * 5) * RU_WIDTH_SCALE,
              alpha: 0.36,
              radius: 2.2 * RU_WIDTH_SCALE,
            });
          }

          if (ru.status !== 'standby' || isSelectedOrFollowed) {
            activeRescueHeads.push({
              x: headSample.x,
              y: headSample.y,
              active: ru.status !== 'standby',
              selected: isSelectedOrFollowed,
            });
          }

          const homeCode = curGame.stations[ru.homeDepotStationId]?.code ?? ru.homeDepotStationId;
          const ruBadgeText =
            ru.status === 'en_route'
              ? `${ru.code} • PRIORITAS`
              : ru.status === 'recovering'
                ? `${ru.code} • EVAKUASI`
                : ru.status === 'returning'
                  ? `${ru.code} • KEMBALI ${homeCode}`
                  : `${ru.code} • DEPO ${homeCode}`;
          const ruIsAlert = ru.status !== 'standby';

          visual.badge.visible = true;
          let badgeMeasuredDirty = false;
          if (ruBadgeText !== visual.lastBadgeText) {
            visual.badge.text = ruBadgeText;
            visual.lastBadgeText = ruBadgeText;
            badgeMeasuredDirty = true;
          }
          if (ruIsAlert !== visual.lastBadgeAlert) {
            visual.badge.style = ruIsAlert ? badgeStyleAlert : badgeStyleNormal;
            visual.lastBadgeAlert = ruIsAlert;
            badgeMeasuredDirty = true;
          }
          if (badgeMeasuredDirty) {
            visual.badge.scale.set(1);
            visual.cachedBadgeLocalW = visual.badge.width;
            visual.cachedBadgeLocalH = visual.badge.height;
          }
          visual.badge.scale.set(invScale);
          labelInputs.push({
            id: ru.id,
            anchorX: headSample.x,
            anchorY: headSample.y,
            width: visual.cachedBadgeLocalW * invScale,
            height: visual.cachedBadgeLocalH * invScale,
            priority: isSelectedOrFollowed ? 0 : ruIsAlert ? 1 : 2,
          });
        }

        // Resolve overlapping train badges (~14Hz or on count/zoom change) while keeping every badge anchored at 60 FPS!
        const badgeLayoutIntervalMs = isActivelyInteracting ? 120 : 72;
        const shouldRunBadgeLayout =
          labelInputs.length !== lastBadgeLayoutCount ||
          zoomBucket !== lastBadgeLayoutZoomBucket ||
          now - lastBadgeLayoutMs >= badgeLayoutIntervalMs;

        if (shouldRunBadgeLayout) {
          lastBadgeLayoutMs = now;
          lastBadgeLayoutCount = labelInputs.length;
          lastBadgeLayoutZoomBucket = zoomBucket;
          if (badgeLeadersHasContent) {
            badgeLeadersLayer.clear();
            badgeLeadersHasContent = false;
          }
          if (labelInputs.length > 0) {
            const placements = resolveTrainLabelPositions(labelInputs, invScale);
            const leaderColor = isNight ? 0xe2e8f0 : 0x1e293b;
            for (const placed of placements) {
              const visual = trainPool.get(placed.id);
              if (!visual) continue;
              visual.badgeOffsetX = (placed.x - placed.anchorX) / invScale;
              visual.badgeOffsetY = (placed.y - placed.anchorY) / invScale;
              visual.badge.position.set(placed.x, placed.y);
              if (placed.displaced) {
                badgeLeadersLayer
                  .moveTo(placed.anchorX, placed.anchorY - 5 * invScale)
                  .lineTo(placed.x, placed.y)
                  .stroke({ width: 1.1 * invScale, color: leaderColor, alpha: 0.42 });
                badgeLeadersHasContent = true;
              }
            }
          }
        } else {
          for (let i = 0; i < labelInputs.length; i++) {
            const inp = labelInputs[i];
            const visual = trainPool.get(inp.id);
            if (!visual) continue;
            visual.badge.position.set(
              inp.anchorX + visual.badgeOffsetX * invScale,
              inp.anchorY + visual.badgeOffsetY * invScale
            );
          }
        }

        // 4a. Render clickable Station Waiting-Train Notification Bubbles (`N KA` pill per station) — dirty-checked!
        const activeOpenBubbleId = store.stationBubbleStationId;
        const bubbleScaleKey = Math.round(invScale * 8);
        const visibleBubbles: Array<{ stId: string; waitCount: number; sp: { x: number; y: number } }> = [];
        let bubbleSigParts = `${activeOpenBubbleId ?? ''}_${bubbleScaleKey}`;
        for (const [stId, waitCount] of waitingTrainsByStation.entries()) {
          if (waitCount <= 0) continue;
          const st = curGame.stations[stId];
          if (!st || !st.unlocked) continue;
          const sp = getCachedStationIso(st);
          const pad = 28 * invScale;
          if (
            sp.x < viewBounds.minX - pad ||
            sp.x > viewBounds.maxX + pad ||
            sp.y < viewBounds.minY - pad ||
            sp.y > viewBounds.maxY + pad
          ) {
            continue;
          }
          visibleBubbles.push({ stId, waitCount, sp });
          bubbleSigParts += `|${stId}:${waitCount}`;
        }
        if (bubbleSigParts !== lastBubbleDirtyKey) {
          lastBubbleDirtyKey = bubbleSigParts;
          stationBubblesLayer.clear();
          stationBubbleHits.length = 0;
          const activeBubbleIds = new Set<string>();
          for (const { stId, waitCount, sp } of visibleBubbles) {
            activeBubbleIds.add(stId);
            const bx = sp.x + 15 * invScale;
            const by = sp.y - 14 * invScale;
            const txt = `${waitCount} KA`;
            const pillW = (waitCount >= 10 ? 34 : 28) * invScale;
            const pillH = 17 * invScale;
            const isOpen = activeOpenBubbleId === stId;

            // Pointer tail + crisp high-contrast notification pill
            stationBubblesLayer
              .moveTo(sp.x + 4 * invScale, sp.y - 4 * invScale)
              .lineTo(bx - pillW * 0.25, by + pillH * 0.35)
              .stroke({ color: isOpen ? 0xf37021 : 0x0f3b78, width: 1.3 * invScale, alpha: 0.85 });
            stationBubblesLayer
              .roundRect(bx - pillW * 0.5, by - pillH * 0.5, pillW, pillH, 8.5 * invScale)
              .fill({ color: isOpen ? 0xf37021 : 0x184a8c, alpha: 0.96 })
              .stroke({
                color: isOpen ? 0xffffff : 0x93c5fd,
                width: (isOpen ? 1.8 : 1.1) * invScale,
                alpha: 0.96,
              });

            let bLbl = stationBubbleLabelPool.get(stId);
            if (!bLbl) {
              bLbl = new Text({ text: txt, style: stationBubbleStyle, resolution: 2 });
              bLbl.anchor.set(0.5, 0.5);
              stationBubbleLabelsLayer.addChild(bLbl);
              stationBubbleLabelPool.set(stId, bLbl);
            }
            if (bLbl.text !== txt) bLbl.text = txt;
            bLbl.visible = true;
            bLbl.position.set(bx, by);
            bLbl.scale.set(invScale);

            stationBubbleHits.push({
              stationId: stId,
              x: bx,
              y: by,
              hw: pillW * 0.5 + 4 * invScale,
              hh: pillH * 0.5 + 4 * invScale,
            });
          }
          for (const [stId, bLbl] of stationBubbleLabelPool.entries()) {
            if (!activeBubbleIds.has(stId)) bLbl.visible = false;
          }
        }

        // 4b. Pulsing amber strobe halo around active/selected Kereta Penolong (NR) consists
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 220);
        for (const rh of activeRescueHeads) {
          badgeLeadersLayer
            .circle(rh.x, rh.y, (rh.active ? 7 + pulse * 4 : 6 + pulse * 2.5) * invScale)
            .stroke({
              width: (rh.selected ? 2.0 : 1.5) * invScale,
              color: 0xf59e0b,
              alpha: rh.active ? 0.45 + pulse * 0.45 : 0.65,
            });
          badgeLeadersHasContent = true;
        }
        for (const [key, lbl] of facilityLabelMap.entries()) {
          if (key.startsWith('NR_')) {
            lbl.visible = false;
          }
        }

        // 4c. Render Collision / Derailment / Casualty Incident Markers on the Map!
        const activeAccLabelKeys = new Set<string>();
        const shownAccidentSegs = new Set<string>();
        for (const acc of curGame.accidentIncidents ?? []) {
          const isRecent = curGame.simTimeSec - acc.occurredAtSimSec < 24 * 3600;
          const hasActiveHz = Object.values(curGame.trackHazards ?? {}).some(
            (h) => !h.resolved && h.segmentIds.includes(acc.segmentId)
          );
          if (!hasActiveHz && acc.compensationPaid && !isRecent) continue;
          if (acc.totalCasualties <= 0 && !hasActiveHz) continue;
          const seg = curGame.segments[acc.segmentId];
          if (!seg) continue;
          const poly = getAlignedSegmentPolyline(curGame, seg).points;
          if (poly.length < 2) continue;
          const midPt = poly[Math.floor(poly.length / 2)];
          shownAccidentSegs.add(acc.segmentId);

          // Pulsing vermilion impact ring + collision X marker
          const rOuter = (10 + pulse * 5) * invScale;
          const rCore = 5.4 * invScale;
          badgeLeadersLayer
            .circle(midPt.x, midPt.y, rOuter)
            .fill({ color: 0xd9381e, alpha: 0.22 + pulse * 0.22 })
            .circle(midPt.x, midPt.y, rCore)
            .fill({ color: 0x991b1b, alpha: 0.96 })
            .stroke({ width: 1.6 * invScale, color: 0xfef08a, alpha: 0.98 })
            .moveTo(midPt.x - 2.6 * invScale, midPt.y - 2.6 * invScale)
            .lineTo(midPt.x + 2.6 * invScale, midPt.y + 2.6 * invScale)
            .moveTo(midPt.x + 2.6 * invScale, midPt.y - 2.6 * invScale)
            .lineTo(midPt.x - 2.6 * invScale, midPt.y + 2.6 * invScale)
            .stroke({ width: 1.6 * invScale, color: 0xffffff, alpha: 0.98 });
          badgeLeadersHasContent = true;

          const accKey = `ACC_${acc.id}`;
          activeAccLabelKeys.add(accKey);
          let accLbl = facilityLabelMap.get(accKey);
          if (!accLbl) {
            accLbl = new Text({ text: 'TABRAKAN KA', style: badgeStyleAlert, resolution: 2 });
            accLbl.anchor.set(0.5, 1);
            labelsLayer.addChild(accLbl);
            facilityLabelMap.set(accKey, accLbl);
          }
          const kindTxt =
            acc.kind === 'collision'
              ? 'TABRAKAN KA'
              : acc.kind === 'derailment'
                ? 'ANJLOKAN'
                : 'INSIDEN JPL';
          const accTxt =
            acc.totalCasualties > 0
              ? `${kindTxt} • ${acc.totalCasualties} KORBAN`
              : kindTxt;
          if (accLbl.text !== accTxt) accLbl.text = accTxt;
          accLbl.visible = true;
          accLbl.position.set(midPt.x, midPt.y - 9 * invScale);
          accLbl.scale.set(invScale);
        }
        // Also display active collision/derailment trackHazards that might not have an accident record yet
        for (const hz of Object.values(curGame.trackHazards ?? {})) {
          if (hz.resolved) continue;
          if (hz.kind !== 'collision' && hz.kind !== 'derailment') continue;
          const segId = hz.segmentIds[0];
          if (!segId || shownAccidentSegs.has(segId)) continue;
          const seg = curGame.segments[segId];
          if (!seg) continue;
          const poly = getAlignedSegmentPolyline(curGame, seg).points;
          if (poly.length < 2) continue;
          const midPt = poly[Math.floor(poly.length / 2)];
          badgeLeadersLayer
            .circle(midPt.x, midPt.y, (9 + pulse * 4) * invScale)
            .fill({ color: 0xd9381e, alpha: 0.25 + pulse * 0.2 })
            .circle(midPt.x, midPt.y, 4.8 * invScale)
            .fill({ color: 0xb91c1c, alpha: 0.96 })
            .stroke({ width: 1.5 * invScale, color: 0xffffff, alpha: 0.95 });
          badgeLeadersHasContent = true;
          const hzKey = `ACC_HZ_${hz.id}`;
          activeAccLabelKeys.add(hzKey);
          let hzLbl = facilityLabelMap.get(hzKey);
          if (!hzLbl) {
            hzLbl = new Text({ text: hz.title, style: badgeStyleAlert, resolution: 2 });
            hzLbl.anchor.set(0.5, 1);
            labelsLayer.addChild(hzLbl);
            facilityLabelMap.set(hzKey, hzLbl);
          }
          const hzTxt = hz.kind === 'collision' ? 'TABRAKAN KA' : 'ANJLOKAN';
          if (hzLbl.text !== hzTxt) hzLbl.text = hzTxt;
          hzLbl.visible = true;
          hzLbl.position.set(midPt.x, midPt.y - 8 * invScale);
          hzLbl.scale.set(invScale);
        }
        for (const [key, lbl] of facilityLabelMap.entries()) {
          if (key.startsWith('ACC_') && !activeAccLabelKeys.has(key)) {
            lbl.visible = false;
          }
        }

        // Cleanup pooled trains & rescue units that no longer exist (e.g., resetGame)
        for (const [tid, vis] of trainPool.entries()) {
          if (!curGame.trainsets[tid] && !curGame.rescueUnits?.[tid]) {
            vis.loco.destroy();
            vis.secondaryLoco?.destroy();
            vis.badge.destroy();
            vis.carriages.forEach((c) => c.destroy());
            trainPool.delete(tid);
          }
        }

        // 5. Smoke particles (capped <= 36 lightweight circles)
        if (smokeParticles.length > 0) {
          smokeLayer.clear();
          for (let i = smokeParticles.length - 1; i >= 0; i--) {
            const sp = smokeParticles[i];
            sp.x += sp.vx * dtRealSec;
            sp.y += sp.vy * dtRealSec;
            sp.radius += 4 * invScale * dtRealSec;
            sp.alpha -= 0.48 * dtRealSec;
            if (sp.alpha <= 0.02) {
              smokeParticles.splice(i, 1);
              continue;
            }
            smokeLayer.circle(sp.x, sp.y, sp.radius).fill({ color: 0x64748b, alpha: sp.alpha });
          }
        } else if (smokeLayer.bounds.width > 0) {
          smokeLayer.clear();
        }

        // 6. Pooled Floating "+Rp" Popups (properly destroyed on expiry — ZERO texture leak!)
        const nowMs = Date.now();
        const activeEvtIds = new Set<string>();
        for (const evt of store.floatingEvents) {
          const age = (nowMs - evt.createdAtMs) / 1000;
          if (age > 3.5) continue;
          activeEvtIds.add(evt.id);
          let ft = floaterPool.get(evt.id);
          if (!ft) {
            ft = new Text({
              text: evt.text,
              style: evt.kind === 'alert' ? floaterStyleAlert : floaterStyleIncome,
            });
            ft.anchor.set(0.5, 1);
            floatersLayer.addChild(ft);
            floaterPool.set(evt.id, ft);
          }
          const ep = geoToIso(evt.lat, evt.lng);
          ft.scale.set(invScale);
          ft.position.set(ep.x, ep.y - (20 + age * 18) * invScale);
          ft.alpha = Math.max(0, 1 - age / 3.5);
        }
        for (const [eid, ft] of floaterPool.entries()) {
          if (!activeEvtIds.has(eid)) {
            ft.destroy();
            floaterPool.delete(eid);
          }
        }

        // 7. Lighting overlay redrawn ONLY when theme/daylight/viewport size changes!
        const lightKey = `${currentTheme}_${isNight ? 1 : 0}_${isSunset ? 1 : 0}_${app.screen.width}_${app.screen.height}`;
        if (lightKey !== lastLightingKey) {
          lastLightingKey = lightKey;
          lightingOverlay.clear();
          if (currentTheme === 'light') {
            if (isNight) {
              lightingOverlay
                .rect(0, 0, app.screen.width, app.screen.height)
                .fill({ color: 0x0b1622, alpha: 0.36 });
            } else if (isSunset) {
              lightingOverlay
                .rect(0, 0, app.screen.width, app.screen.height)
                .fill({ color: 0xea580c, alpha: 0.09 });
            }
          }
        }

        // 8. Throttle Spatial Audio & State-Driven Full-Duration SFX checks to 10Hz (every 100ms)
        audioAccumRealSec += dtRealSec;
        if (audioAccumRealSec >= 0.1) {
          audioAccumRealSec = 0;
          const zoomAudioFactor = Math.max(0, Math.min(1, (camera.scale - 0.85) / 0.65));
          let runningProximity = 0;
          let speedNorm = 0;
          let brakingIntensity = 0;
          let idleProximity = 0;
          let stationProximity = 0;

          if (zoomAudioFactor > 0.05) {
            for (const tid of activeTrainIds) {
              const train = curGame.trainsets[tid];
              if (!train) continue;
              const prevStatus = prevTrainStatus.get(tid);
              prevTrainStatus.set(tid, train.status);

              const pos = sampleTrainAlongSpline(curGame, train, 0);
              const distWorld = Math.hypot(pos.x - camera.x, pos.y - camera.y);
              const prox = Math.max(0, 1 - distWorld / 380) * zoomAudioFactor;
              if (prox <= 0.02) continue;

              if (train.status === 'running') {
                const route = train.routeId ? curGame.routes[train.routeId] : null;
                const seg = route ? curGame.segments[route.segmentIds[train.currentSegmentIndex]] : null;
                const maxSegSpd = seg?.maxSpeedKmh ?? 100;
                const p = train.segmentProgress;

                // Determine whether upcoming station is a scheduled stop or LS (Langsung)
                const nextStationId = seg
                  ? seg.fromId === train.lastStationId
                    ? seg.toId
                    : seg.fromId
                  : '';
                const stopsAtNext =
                  !!route && !!nextStationId && getRouteStopStationIds(route).includes(nextStationId);

                // STATE A: Kereta baru berangkat dari stasiun (boarding/turnaround/waiting_schedule -> running)
                if (
                  (prevStatus === 'boarding' ||
                    prevStatus === 'turnaround' ||
                    prevStatus === 'waiting_schedule') &&
                  prox > 0.28
                ) {
                  sfx.playDepartureSemboyanSequence(false, {
                    isLocomotive: isDieselLocomotiveTrain(train.locoSpecId),
                    locoSpecId: train.locoSpecId,
                  });
                }

                // PA Context 2: Welcome Onboard saat kereta baru melaju keluar stasiun awal
                const isFirstSeg =
                  !!route &&
                  ((train.direction === 1 && train.currentSegmentIndex === 0) ||
                    (train.direction === -1 &&
                      train.currentSegmentIndex === route.segmentIds.length - 1));
                if (isFirstSeg && p >= 0.22 && p <= 0.42 && prox > 0.35) {
                  const welKey = `${train.routeId}_${train.direction}_${train.tripsCompleted}`;
                  if (welcomePaPlayedKey.get(tid) !== welKey) {
                    welcomePaPlayedKey.set(tid, welKey);
                    void sfx.playDynamicPaAnnouncement('welcome', null, {
                      volume: Math.min(1.0, Math.max(0.75, prox * 1.05)),
                      cooldownAfterEndSec: 18,
                    });
                  }
                }

                const accelCurve = p < 0.15 ? 0.25 + (p / 0.15) * 0.75 : 1.0;
                // Only decelerate/brake if stopping at the next station (LS trains cruise through!)
                const brakeCurve = stopsAtNext && p > 0.82 ? Math.max(0.15, (1 - p) / 0.18) : 1.0;
                const trainSpeedNorm = Math.min(1, (maxSegSpd / 120) * accelCurve * brakeCurve);
                const trainBraking = stopsAtNext && p > 0.82 ? (p - 0.82) / 0.18 : 0;

                if (prox > runningProximity) {
                  runningProximity = prox;
                  speedNorm = trainSpeedNorm;
                  brakingIntensity = trainBraking;
                }

                // STATE B: Kereta melintas zona perlintasan sebidang (JPL) -> Full Walkie-Talkie + Palang Pintu!
                const crossingZone = seg && seg.grade !== 'mountain' && p >= 0.44 && p <= 0.56;
                if (crossingZone && prox > 0.28) {
                  const crossKey = `${train.currentSegmentIndex}_${train.direction}`;
                  if (crossingPlayedKey.get(tid) !== crossKey) {
                    crossingPlayedKey.set(tid, crossKey);
                    sfx.playLevelCrossingBell(Math.min(0.6, prox * 0.65));
                  }
                }

                // PA Context 3: Arrival Announcement menjelang stasiun pemberhentian terjadwal (nama stasiun dinamis!)
                if (stopsAtNext && p >= 0.72 && prox > 0.28) {
                  const arrPaKey = `${train.currentSegmentIndex}_${train.direction}_${nextStationId}`;
                  if (arrivalPaPlayedKey.get(tid) !== arrPaKey) {
                    arrivalPaPlayedKey.set(tid, arrPaKey);
                    void sfx.playDynamicPaAnnouncement('arrival', nextStationId, {
                      volume: Math.min(1.0, Math.max(0.82, prox * 1.1)),
                      cooldownAfterEndSec: 14,
                    });
                  }
                }

                // STATE C: Kereta mendekati stasiun pemberhentian terjadwal (bukan LS!)
                // -> Full Bel Stasiun + Full Suara Kedatangan Kereta ElevenLabs (tanpa cut-off!)
                if (stopsAtNext && p >= 0.82 && prox > 0.28) {
                  const arrKey = `${train.currentSegmentIndex}_${train.direction}_${nextStationId}`;
                  if (arrivalPlayedKey.get(tid) !== arrKey) {
                    arrivalPlayedKey.set(tid, arrKey);
                    sfx.playStationArrivalBell(Math.min(0.76, prox * 0.85));
                    sfx.playTrainArrival(Math.min(0.62, prox * 0.72));
                  }
                }

                // STATE C2: KA Jarak Jauh / KA Barang Melintas Langsung (LS) di stasiun non-stop
                // -> Suara melintas langsung dengan fade-in dan fade-out jelas!
                if (
                  !stopsAtNext &&
                  nextStationId &&
                  isLongDistanceOrFreightTrain(train, route) &&
                  p >= 0.84 &&
                  prox > 0.24
                ) {
                  const passKey = `${train.currentSegmentIndex}_${train.direction}_${nextStationId}`;
                  if (passThroughPlayedKey.get(tid) !== passKey) {
                    passThroughPlayedKey.set(tid, passKey);
                    sfx.playTrainPassThrough(Math.min(0.68, prox * 0.80), {
                      fadeInSec: 1.8,
                      fadeOutSec: 2.4,
                    });
                  }
                }
              } else {
                const route = train.routeId ? curGame.routes[train.routeId] : null;
                // PA Context 1: Departure Boarding Announcement saat kereta boarding di stasiun (tujuan akhir dinamis!)
                if (train.status === 'boarding' && route && prox > 0.30) {
                  const terminusId =
                    train.direction === 1
                      ? route.stationIds[route.stationIds.length - 1]
                      : route.stationIds[0];
                  const depKey = `${train.routeId}_${train.direction}_${train.lastStationId}_${train.tripsCompleted}`;
                  if (departurePaPlayedKey.get(tid) !== depKey) {
                    departurePaPlayedKey.set(tid, depKey);
                    void sfx.playDynamicPaAnnouncement('departure', terminusId, {
                      volume: Math.min(1.0, Math.max(0.82, prox * 1.1)),
                      delaySec: 0.6,
                      cooldownAfterEndSec: 16,
                    });
                  }
                }

                // STATE D: Kereta baru masuk status boarding/turnaround di stasiun yang sedang di-zoom
                if (
                  prevStatus === 'running' &&
                  (train.status === 'boarding' || train.status === 'turnaround') &&
                  prox > 0.35
                ) {
                  sfx.playStationArrivalBell(Math.min(0.7, prox * 0.78));
                }
                // Hanya kereta api lokomotif diesel yang sedang berhenti di stasiun memutar suara idle lokomotif
                if (shouldPlayLocomotiveStationIdle(train) && prox > idleProximity) {
                  idleProximity = prox;
                }
              }
            }

            // Station crowd ambience bed + periodic bilingual Safety PA when zoomed near an active station
            for (const st of Object.values(curGame.stations)) {
              if (!st.unlocked) continue;
              const sp = getCachedStationIso(st);
              const distWorld = Math.hypot(sp.x - camera.x, sp.y - camera.y);
              const prox = Math.max(0, 1 - distWorld / 300) * zoomAudioFactor;
              if (prox > stationProximity) stationProximity = prox;
            }

            // PA Context 4: Himbauan Keselamatan (ID + EN) berkala saat pantau stasiun ramai / perjalanan
            if (
              (stationProximity > 0.55 || runningProximity > 0.55) &&
              !sfx.isPaAnnouncementPlaying() &&
              Date.now() - lastSafetyPaMs > 95_000
            ) {
              lastSafetyPaMs = Date.now();
              void sfx.playDynamicPaAnnouncement('safety', null, {
                volume: Math.min(0.95, Math.max(0.72, Math.max(stationProximity, runningProximity) * 1.0)),
                cooldownAfterEndSec: 35,
              });
            }
          }

          spatialAudio.update({
            runningProximity,
            speedNorm,
            brakingIntensity,
            idleProximity,
            stationProximity,
          });
        }

        // 7. Interactive SimCity Track Editor Overlay (zero cost when inactive!)
        if (store.trackEditor.active) {
          trackEditorLayer.visible = true;
          trackEditorLabelsLayer.visible = true;
          renderTrackEditorOverlay(
            trackEditorLayer,
            trackEditorLabelsLayer,
            trackEditorLabelPool,
            curGame,
            store.trackEditor,
            camera.scale,
            editorHoverWorld
          );
        } else if (trackEditorLayer.visible) {
          trackEditorLayer.visible = false;
          trackEditorLabelsLayer.visible = false;
          trackEditorLayer.clear();
          for (const lbl of trackEditorLabelPool.values()) lbl.visible = false;
        }
        } catch (tickErr) {
          // Never allow an uncaught frame error to kill PixiJS's RAF ticker loop!
          console.error('[IsoWorldCanvas tick]', tickErr);
        }
      });

      const onTabVisibility = () => {
        if (document.hidden) {
          resetPointerState();
          app.ticker.stop();
          spatialAudio.silence();
        } else {
          app.ticker.start();
        }
      };
      document.addEventListener('visibilitychange', onTabVisibility);

      return () => {
        unsubMode();
        document.removeEventListener('visibilitychange', onTabVisibility);
        app.canvas.removeEventListener('pointerdown', onPointerDown);
        app.canvas.removeEventListener('contextmenu', onContextMenu);
        app.canvas.removeEventListener('lostpointercapture', onPointerUp);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        window.removeEventListener('blur', resetPointerState);
        app.canvas.removeEventListener('wheel', onWheel);
        app.canvas.removeEventListener('touchstart', onTouchPreventDefault);
        app.canvas.removeEventListener('touchmove', onTouchPreventDefault);
        window.removeEventListener('touchend', onTouchEndReset);
        window.removeEventListener('touchcancel', onTouchEndReset);
        cityLights.destroy();
      };
    };

    let cleanupListeners: (() => void) | undefined;
    init()
      .then((fn) => {
        cleanupListeners = fn;
      })
      .catch((err) => {
        if (destroyed) return;
        captureAppError(err, 'IsoWorldCanvas.init');
        // Never leave the player stuck behind the loading screen
        useGameStore.getState().setMapReady(true);
      });

    return () => {
      destroyed = true;
      useGameStore.getState().setMapReady(false);
      spatialAudio.silence();
      cleanupListeners?.();
      try {
        app.destroy(true, { children: true });
      } catch {
        // Ignore
      }
    };
  }, []);

  return (
    <div className="iso-world-wrapper">
      <div ref={hostRef} className="iso-world-canvas" />
      {showFpsCounter && (
        <div
          ref={fpsBadgeRef}
          className="hud-fps-badge mono"
          aria-live="off"
        >
          60 FPS
        </div>
      )}
    </div>
  );
}
