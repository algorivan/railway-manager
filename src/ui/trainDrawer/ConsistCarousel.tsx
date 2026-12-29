import { memo, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { ArrowLeft, ArrowRight, Pause, Play, X } from 'lucide-react';
import { isElectricEmuTrain } from '../../sim/economy';
import { isFreightCarriageSpec } from '../../sim/freight';
import { CARRIAGE_CATALOG, LOCO_CATALOG, MAINTENANCE_RESCUE_CATALOG } from '../../sim/javaData';
import type { Trainset } from '../../sim/types';
import { RealTrainUnitSvg } from '../RealTrainUnitSvg';

export const ConsistCarousel = memo(
  function ConsistCarousel({
    train,
    editMode = false,
    onMoveCarriage,
    onRemoveCarriage,
  }: {
    train: Trainset;
    editMode?: boolean;
    onMoveCarriage?: (idx: number, delta: -1 | 1) => void;
    onRemoveCarriage?: (idx: number) => void;
  }) {
    const viewportRef = useRef<HTMLDivElement>(null);
    const consistRef = useRef<HTMLDivElement>(null);
    const [overflowPx, setOverflowPx] = useState(0);
    const [isPaused, setPaused] = useState(false);
    const isOverflowing = !editMode && overflowPx > 0;

    useLayoutEffect(() => {
      if (editMode) return;
      const viewport = viewportRef.current;
      const consist = consistRef.current;
      if (!viewport || !consist) return;

      const measure = () => setOverflowPx(Math.max(0, consist.offsetWidth - viewport.clientWidth));
      measure();

      const observer = new ResizeObserver(measure);
      observer.observe(viewport);
      observer.observe(consist);
      return () => observer.disconnect();
    }, [editMode, train.carriageSpecIds.length, train.locoSpecId, train.secondaryLocoSpecId]);

    if (editMode) {
      return (
        <div className="tsd-carousel is-editing" role="group" aria-label="Editor visual susunan rangkaian">
          <div className="tsd-carousel-edit-track">
            {train.carriageSpecIds.length === 0 ? (
              <div className="tsd-editor-empty">Belum ada gerbong.</div>
            ) : (
              train.carriageSpecIds.map((specId, idx) => {
                const spec = CARRIAGE_CATALOG[specId];
                const rescueSpec = MAINTENANCE_RESCUE_CATALOG[specId];
                const displayName = spec?.name ?? rescueSpec?.name ?? specId;
                const displayCode = spec?.code ?? rescueSpec?.code ?? specId;
                const trainmark = train.carriageConfigs?.[idx]?.trainmark;
                return (
                  <div key={`${specId}_${idx}`} className="tsd-visual-unit-card">
                    <div className="tsd-visual-unit-art">
                      <RealTrainUnitSvg
                        kind={rescueSpec ? 'special' : isFreightCarriageSpec(spec) ? 'wagon' : 'coach'}
                        specId={specId}
                        livery={train.livery}
                        trainmark={trainmark}
                        title={displayName}
                        view="side-card"
                        hideBadge
                      />
                    </div>
                    <div className="tsd-visual-unit-bar">
                      <span className="mono tsd-visual-unit-code" title={trainmark ?? displayCode}>
                        #{idx + 1} {trainmark ?? displayCode}
                      </span>
                      <div className="tsd-editor-car-actions">
                        <button
                          type="button"
                          className="tsd-mini-icon-btn"
                          aria-label={`Geser ${displayCode} ke belakang`}
                          title="Geser ke arah ekor"
                          disabled={idx === 0}
                          onClick={() => onMoveCarriage?.(idx, -1)}
                        >
                          <ArrowLeft size={10} />
                        </button>
                        <button
                          type="button"
                          className="tsd-mini-icon-btn"
                          aria-label={`Geser ${displayCode} ke depan`}
                          title="Geser mendekati lokomotif"
                          disabled={idx === train.carriageSpecIds.length - 1}
                          onClick={() => onMoveCarriage?.(idx, 1)}
                        >
                          <ArrowRight size={10} />
                        </button>
                        <button
                          type="button"
                          className="tsd-mini-icon-btn danger"
                          aria-label={`Lepas ${displayCode}`}
                          title="Lepas dari rangkaian"
                          onClick={() => onRemoveCarriage?.(idx)}
                        >
                          <X size={10} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            {train.secondaryLocoSpecId && (
              <div className="tsd-visual-unit-card is-loco">
                <div className="tsd-visual-unit-art">
                  <RealTrainUnitSvg
                    kind="loco"
                    specId={train.secondaryLocoSpecId}
                    livery={train.livery}
                    title={LOCO_CATALOG[train.secondaryLocoSpecId]?.name ?? train.secondaryLocoSpecId}
                    view="side-card"
                    hideBadge
                  />
                </div>
                <div className="tsd-visual-unit-bar">
                  <span className="mono tsd-visual-unit-code">
                    {LOCO_CATALOG[train.secondaryLocoSpecId]?.code ?? train.secondaryLocoSpecId}
                  </span>
                  <span className="tsd-visual-loco-pill">Loko 2</span>
                </div>
              </div>
            )}
            <div className="tsd-visual-unit-card is-loco">
              <div className="tsd-visual-unit-art">
                <RealTrainUnitSvg
                  kind="loco"
                  specId={train.locoSpecId}
                  livery={train.livery}
                  title={LOCO_CATALOG[train.locoSpecId]?.name ?? train.locoSpecId}
                  view="side-card"
                  hideBadge
                />
              </div>
              <div className="tsd-visual-unit-bar">
                <span className="mono tsd-visual-unit-code">
                  {LOCO_CATALOG[train.locoSpecId]?.code ?? train.locoSpecId}
                </span>
                <span className="tsd-visual-loco-pill">Loko</span>
              </div>
            </div>
          </div>
        </div>
      );
    }

    const isEmuCarousel = isElectricEmuTrain(train);
    const cars = (
      <>
        {train.carriageSpecIds.map((specId, idx) => {
          const isRearCab = isEmuCarousel && idx === 0;
          const rescueSpec = MAINTENANCE_RESCUE_CATALOG[specId];
          const unitKind = isRearCab
            ? 'loco'
            : rescueSpec
              ? 'special'
              : isFreightCarriageSpec(CARRIAGE_CATALOG[specId])
                ? 'wagon'
                : 'coach';
          return (
            <RealTrainUnitSvg
              key={idx}
              kind={unitKind}
              specId={isRearCab ? train.locoSpecId : specId}
              livery={train.livery}
              title={CARRIAGE_CATALOG[specId]?.name ?? rescueSpec?.name ?? specId}
              compact
              hideBadge
              view={isRearCab ? 'side-left' : 'consist'}
            />
          );
        })}
        {train.secondaryLocoSpecId && !isEmuCarousel && (
          <RealTrainUnitSvg
            kind="loco"
            specId={train.secondaryLocoSpecId}
            livery={train.livery}
            title={`Traksi Ganda · ${LOCO_CATALOG[train.secondaryLocoSpecId]?.name ?? train.secondaryLocoSpecId}`}
            compact
            hideBadge
            view="side-left"
          />
        )}
        <RealTrainUnitSvg
          kind="loco"
          specId={train.locoSpecId}
          livery={train.livery}
          title={LOCO_CATALOG[train.locoSpecId]?.name ?? train.locoSpecId}
          compact
          hideBadge
          view="consist"
        />
      </>
    );

    const isRunningMarquee = isOverflowing && !isPaused;

    return (
      <div className="tsd-carousel">
        <div
          className="tsd-carousel-viewport"
          ref={viewportRef}
          onPointerDown={() => {
            if (isOverflowing && !isPaused) setPaused(true);
          }}
          onWheel={(e) => {
            const vp = viewportRef.current;
            if (!vp || !isOverflowing) return;
            if (Math.abs(e.deltaX) > 0 || e.shiftKey) {
              if (!isPaused) setPaused(true);
              if (e.shiftKey && Math.abs(e.deltaY) > 0 && Math.abs(e.deltaX) === 0) {
                vp.scrollLeft += e.deltaY;
              }
            }
          }}
        >
          <div
            className={`tsd-carousel-track${isRunningMarquee ? ' running' : ''}${isPaused ? ' paused' : ''}`}
            style={
              {
                '--tsd-carousel-offset': `-${overflowPx}px`,
                animationDuration: `${Math.max(8, (train.carriageSpecIds.length + 1) * 2)}s`,
              } as CSSProperties
            }
          >
            <div className="tsd-carousel-consist" ref={consistRef}>
              {cars}
            </div>
            {isRunningMarquee && (
              <div className="tsd-carousel-consist copy" aria-hidden="true">
                {cars}
              </div>
            )}
          </div>
        </div>
        {isOverflowing && (
          <button
            className="game-btn tsd-carousel-toggle"
            type="button"
            aria-label={isPaused ? 'Putar rangkaian' : 'Jeda rangkaian'}
            onClick={() => setPaused(!isPaused)}
          >
            {isPaused ? <Play size={11} /> : <Pause size={11} />}
          </button>
        )}
      </div>
    );
  },
  (prev, next) => {
    if (prev.editMode || next.editMode) return false;
    return (
      prev.train.id === next.train.id &&
      prev.train.locoSpecId === next.train.locoSpecId &&
      prev.train.secondaryLocoSpecId === next.train.secondaryLocoSpecId &&
      prev.train.livery === next.train.livery &&
      prev.train.carriageSpecIds.length === next.train.carriageSpecIds.length &&
      prev.train.carriageSpecIds.every((id, i) => id === next.train.carriageSpecIds[i])
    );
  },
);
