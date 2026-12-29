import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Route as RouteIcon } from 'lucide-react';
import { getTrainJourneyPlans, quoteTrainJourneyCompensation } from '../sim/engine';
import type { GameState, JourneyChangeKind, TrainPendingTransition, Trainset } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { PriceTag } from './PriceTag';

const options = [
  ['depot', 'Kembali ke Depo'],
  ['divert', 'Alihkan Arah atau Relasi'],
  ['blb', 'Berhenti Luar Biasa'],
] as const;

const consequences = {
  depot: 'Penugasan dilepas setelah tiba. Trainset diparkir di Depo.',
  divert: 'Dinas saat ini berakhir di stasiun transisi. Keberangkatan berikutnya mengikuti GAPEKA relasi tujuan.',
  blb: 'Dinas dihentikan di peron. Trainset menunggu penugasan baru.',
};

function planKey(plan: TrainPendingTransition) {
  return [plan.journeyChange, plan.targetStationId, plan.targetRouteId].join('/');
}

export function JourneyConfirmation({
  title, details, disabled, onClose, onConfirm,
}: {
  title: string;
  details: ReactNode[];
  disabled?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="game-card journey-confirmation"
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
    >
      <h3 id={titleId}>{title}</h3>
      {details.map((detail, i) => <p key={i}>{detail}</p>)}
      <div className="ops-action-row ops-actions-end">
        <button type="button" className="game-btn" autoFocus onClick={onClose}>Batal</button>
        <button type="button" className="game-btn primary" disabled={disabled} onClick={onConfirm}>Konfirmasi</button>
      </div>
    </dialog>
  );
}

export function TrainJourneyPlan({
  game,
  train,
  compact = false,
}: {
  game: GameState;
  train: Trainset;
  compact?: boolean;
}) {
  const changeJourney = useGameStore((store) => store.changeTrainJourney);
  const cancelTransition = useGameStore((store) => store.cancelPendingTransition);
  const rerouteAroundHazard = useGameStore((store) => store.rerouteTrainAroundHazard);
  const [confirmDetour, setConfirmDetour] = useState(false);
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState<JourneyChangeKind | null>(null);
  const [confirmation, setConfirmation] = useState<TrainPendingTransition | null>(null);
  const plans = open ? getTrainJourneyPlans(game, train) : [];
  const pending = train.pendingTransition?.journeyChange ? train.pendingTransition : null;
  const canDetour = Boolean(train.routeId && !train.pendingTransition && train.status === 'waiting_signal' &&
    train.signalHoldReason === 'hazard');

  return (
    <div className={compact ? 'journey-plan is-compact' : 'ops-inset journey-plan'}>
      <div className="ops-section-heading">
        <button
          type="button"
          className={compact ? 'game-btn tsd-journey-trigger' : 'game-btn primary'}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <RouteIcon size={compact ? 12 : 15} /> Ubah Rencana Perjalanan
        </button>
        {train.manualStopAtStation && (
          <span className="ops-chip" data-tone="warning" style={compact ? { alignSelf: 'center' } : undefined}>
            Dinas dihentikan (BLB)
          </span>
        )}
      </div>
      {pending && (
        <div className="ops-line">
          <div className="ops-summary">
            <strong>{pending.summary}</strong>
            <span>Menunggu {game.stations[pending.targetStationId]?.name ?? pending.targetStationId}</span>
          </div>
          <button type="button" className="game-btn" onClick={() => cancelTransition(train.id)}>Batalkan Rencana</button>
        </div>
      )}
      {open && !pending && (
        <>
          <div className="ops-action-row">
            {options.map(([kind, label]) => {
              const available = plans.filter((plan) => plan.journeyChange === kind);
              const canChoose = available.length > 0 || (kind === 'divert' && canDetour);
              return (
                <button type="button" key={kind} className="game-btn" disabled={!canChoose}
                  aria-expanded={kind === 'divert' ? selection === 'divert' : undefined}
                  onClick={() => {
                    if (kind === 'divert') setSelection(selection === kind ? null : kind);
                    else setConfirmation(available[0]);
                  }}>
                  {label}
                </button>
              );
            })}
          </div>
          {!plans.length && !canDetour && <p className="ops-meta">Pilihan tersedia untuk kereta yang sedang berdinas dan siap bergerak.</p>}
          {selection === 'divert' && (
            <div className="journey-diversions">
              {canDetour && <button type="button" className="game-btn" onClick={() => setConfirmDetour(true)}>Putar Lintasan Saat Ini</button>}
              {plans.filter((plan) => plan.journeyChange === 'divert').map((plan) => (
                <button type="button" className="game-btn" key={planKey(plan)} onClick={() => setConfirmation(plan)}>
                  {plan.summary} <span className="data-chip mono">{game.stations[plan.targetStationId]?.code ?? plan.targetStationId}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {confirmDetour && (
        <JourneyConfirmation
          title="Putar Lintasan Saat Ini"
          details={[
            'Lintasan relasi berubah untuk menghindari hambatan. Trainset lain di relasi ini ikut terdampak.',
            'Tambahan keterlambatan 35 mnt. Kompensasi mengikuti ambang keterlambatan.',
          ]}
          disabled={!canDetour}
          onClose={() => setConfirmDetour(false)}
          onConfirm={() => {
            rerouteAroundHazard(train.id);
            setConfirmDetour(false);
          }}
        />
      )}
      {confirmation?.journeyChange && (() => {
        const { journeyChange, targetStationId, targetRouteId } = confirmation;
        const available = plans.some((plan) => planKey(plan) === planKey(confirmation));
        const quote = quoteTrainJourneyCompensation(game, train, targetStationId, true);
        const stationName = game.stations[targetStationId]?.name ?? targetStationId;
        return (
          <JourneyConfirmation
            title={confirmation.summary}
            details={[
              `Stasiun transisi: ${stationName}`,
              consequences[journeyChange],
              <>Estimasi kompensasi {quote.totalPassengers} penumpang <PriceTag amount={quote.totalCost} exact total tone="cost" size="xs" /></>,
              ...(quote.totalPassengers ? [
                <><PriceTag amount={quote.ticketRefund} prefix="Refund" exact total tone="cost" size="xs" /> <PriceTag amount={quote.busCost} prefix="Bus pengganti" exact total tone="cost" size="xs" /></>,
              ] : []),
              ...(!available ? ['Posisi kereta sudah berubah. Pilih rencana sekali lagi.'] : []),
            ]}
            disabled={!available}
            onClose={() => setConfirmation(null)}
            onConfirm={() => {
              changeJourney(train.id, journeyChange, targetStationId, targetRouteId ?? undefined);
              setConfirmation(null);
              setOpen(false);
              setSelection(null);
            }}
          />
        );
      })()}
    </div>
  );
}
