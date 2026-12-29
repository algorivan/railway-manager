import { Crosshair, Info, TrainFront, X } from 'lucide-react';
import type { StationLiveTrainTrackState } from '../three3d/types';

/** Summary of the train picked in the 3D view, with the camera and detail actions */
export function Station3DTrainCard({
  train,
  trackLabel,
  isFollowed,
  onToggleFollow,
  onOpenDetail,
  onClose,
}: {
  train: StationLiveTrainTrackState;
  trackLabel: string;
  isFollowed: boolean;
  onToggleFollow: () => void;
  /** Missing for trains outside the player's fleet, such as the passing preview */
  onOpenDetail?: () => void;
  onClose: () => void;
}) {
  return (
    <section className="st3d-train-card" aria-label={`Kereta terpilih: ${train.name}`}>
      <div className="st3d-train-card-head">
        <TrainFront size={16} />
        <div className="st3d-train-card-title">
          <strong>{train.name}</strong>
          <span>{train.routeName}</span>
        </div>
        <button type="button" className="st3d-train-card-close" aria-label="Tutup kartu kereta" onClick={onClose}>
          <X size={15} />
        </button>
      </div>
      <div className="st3d-train-card-facts">
        <span className="mono">{trackLabel}</span>
        <span>{train.statusLabel}</span>
        {train.speedKmh > 0 && <span className="mono">{train.speedKmh} km/jam</span>}
        <span>{train.carriageSpecIds.length} kereta</span>
      </div>
      <div className="st3d-train-card-actions">
        <button
          type="button"
          className={`st3d-back-btn${isFollowed ? ' active' : ''}`}
          aria-pressed={isFollowed}
          onClick={onToggleFollow}
        >
          <Crosshair size={14} />
          <span>{isFollowed ? 'Berhenti ikuti' : 'Ikuti'}</span>
        </button>
        {onOpenDetail && (
          <button type="button" className="st3d-back-btn" onClick={onOpenDetail}>
            <Info size={14} />
            <span>Detail</span>
          </button>
        )}
      </div>
    </section>
  );
}
