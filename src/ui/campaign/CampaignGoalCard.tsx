import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import type { CampaignGoalId } from '../../sim/campaign';
import {
  getCampaignChapter,
  getCampaignGoal,
  getGoalHint,
  getGoalTrackId,
  getGuideStep,
  getMissionOfGoal,
  getRunningContracts,
} from '../../sim/campaignGoals';
import { getMarketPair } from '../../sim/classMarket';
import { getActiveHazards } from '../../sim/disruption';
import type { GameState } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import { SpeedControl } from './SpeedControl';

/** Tujuan yang selesai dengan menunggu kereta; kontrol kecepatannya langsung ada di kartu */
const WAITING_GOALS: ReadonlySet<CampaignGoalId> = new Set(['depart', 'first_trip', 'full_day']);

/** Tujuan bertahap; tanpa langkah tersisa berarti tinggal menunggu */
const STEPPED_GOALS: ReadonlySet<CampaignGoalId> = new Set(['region_trips', 'share_track', 'two_classes', 'fare_tuned']);

/** Tindakannya selesai, tetapi hasilnya baru terlihat setelah hari ditutup */
const hasSentHelp = (game: GameState): boolean =>
  getActiveHazards(game).every((h) => h.assignedRescueIds.length > 0 || Boolean(h.autoClearAtSimSec));

function isWaitingForTrains(game: GameState, goalId: CampaignGoalId): boolean {
  if (STEPPED_GOALS.has(goalId)) return getGuideStep(game) === null;
  if (goalId === 'two_markets') {
    const { economy, executive } = getMarketPair(game);
    return economy?.blocker === null && executive?.blocker === null;
  }
  if (goalId === 'drill') return hasSentHelp(game);
  if (goalId === 'keep_promise') return getRunningContracts(game).some((c) => !c.blocker);
  return WAITING_GOALS.has(goalId);
}

const ACTION_LABELS: Partial<Record<CampaignGoalId, string>> = {
  buy_corridor: 'Pilih koridor',
  pick_direction: 'Pilih arah',
  enter_region: 'Lihat koridor',
  metro_city: 'Lihat koridor',
  coast_link: 'Lihat koridor',
  find_bottleneck: 'Lihat jalur tersibuk',
  relieve_track: 'Lihat di peta',
  rush_hour: 'Lihat di peta',
  holiday_rush: 'Lihat di peta',
  holiday_forecast: 'Lihat ramalan',
  east_end: 'Lihat koridor',
};

/** Tujuan yang dikerjakan di peta, bukan di dalam panel */
const MAP_GOALS: ReadonlySet<CampaignGoalId> = new Set(['depart', 'open_detail', 'first_trip', 'full_day']);

/**
 * Kartu tujuan di layar utama. Selama sebuah panel terbuka, kartunya mengecil menjadi satu baris
 * di atas dock supaya langkah berikutnya tetap terbaca.
 */
export function CampaignGoalCard() {
  const view = useGameStore(
    useShallow((s) => {
      const game = s.game;
      const campaign = game?.campaign;
      if (!game || !campaign?.guideOn || !campaign.goalId || s.station3DId || s.mouLetterContractId) return null;
      const goal = getCampaignGoal(campaign.goalId);
      const mission = getMissionOfGoal(campaign.goalId);
      const progress = goal.getProgress?.(game) ?? null;
      return {
        goalId: goal.id,
        step: goal.step,
        stepCount: getCampaignChapter(mission.chapter)!.stepCount,
        chapter: mission.chapter,
        title: goal.getTitle(game),
        hint: getGoalHint(game),
        unguided: Boolean(goal.unguided) && getGoalTrackId(game) === null,
        waiting: isWaitingForTrains(game, goal.id),
        current: progress?.current ?? null,
        target: progress?.target ?? null,
        unit: progress?.unit ?? '',
      };
    })
  );
  const panelOpen = useGameStore((s) => s.activePanel !== null);
  const drawerOpen = useGameStore((s) => Boolean(s.selectedTrainId || s.selectedStationId || s.selectedSegmentId));
  const phoneOpen = useGameStore((s) => !s.dialogueMinimized);
  const sheetOpen = useGameStore((s) => s.campaignSheet !== null);
  const spotlightOn = useGameStore((s) => s.guideSpotlightGoal !== null);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const toggleGuideSpotlight = useGameStore((s) => s.toggleGuideSpotlight);
  const setGuideOn = useGameStore((s) => s.setGuideOn);
  const [folded, setFolded] = useState(false);

  // Panel memberi ruang di bawah isinya supaya baris tujuan tidak menutupi tombol terakhir
  const isStrip = panelOpen;
  const hasView = view !== null;
  useEffect(() => {
    if (!isStrip || !hasView) return;
    document.documentElement.classList.add('has-goal-strip');
    return () => document.documentElement.classList.remove('has-goal-strip');
  }, [isStrip, hasView]);

  if (!view || sheetOpen) return null;
  if (!panelOpen && (drawerOpen || phoneOpen)) return null;

  const isWaiting = view.waiting;
  const isMapGoal = MAP_GOALS.has(view.goalId) || isWaiting;
  const progressText =
    view.target !== null
      ? `${view.current!.toLocaleString('id-ID')} dari ${view.target.toLocaleString('id-ID')} ${view.unit}`
      : null;

  const action =
    isMapGoal && panelOpen ? (
      <button type="button" className="game-btn primary" onClick={() => setActivePanel(null)}>
        Ke peta
      </button>
    ) : view.unguided || isWaiting ? null : (
      <button type="button" className="game-btn primary" aria-pressed={spotlightOn} onClick={toggleGuideSpotlight}>
        {ACTION_LABELS[view.goalId] ?? 'Tunjukkan'}
      </button>
    );

  if (isStrip) {
    return (
      <aside className="goal-strip" aria-label="Tujuan saat ini">
        <span className="goal-step mono">
          {view.step} dari {view.stepCount}
        </span>
        <strong>{view.title}</strong>
        {action}
      </aside>
    );
  }

  return (
    <aside className={`goal-card ${folded ? 'is-folded' : ''}`} aria-label="Tujuan saat ini">
      <div className="goal-card-head">
        <span className="goal-step mono">
          Chapter {view.chapter} · {view.step} dari {view.stepCount}
        </span>
        <button
          type="button"
          className="campaign-icon-btn"
          aria-label={folded ? 'Buka kartu tujuan' : 'Kecilkan kartu tujuan'}
          aria-expanded={!folded}
          onClick={() => setFolded(!folded)}
        >
          {folded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>
      <strong className="goal-card-title" aria-live="polite">
        {view.title}
      </strong>
      {!folded && (
        <>
          {view.hint && <p className="goal-card-hint">{view.hint}</p>}
          {progressText && (
            <div className="goal-progress">
              <div className="goal-progress-track">
                <div style={{ width: `${Math.min(100, (view.current! / Math.max(1, view.target!)) * 100)}%` }} />
              </div>
              <span className="mono">{progressText}</span>
            </div>
          )}
          {isWaiting && <SpeedControl />}
          <div className="goal-card-actions">
            {action}
            <button type="button" className="goal-skip" onClick={() => setGuideOn(false)}>
              Lewati panduan
            </button>
          </div>
        </>
      )}
    </aside>
  );
}
