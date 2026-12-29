import { CheckCircle2, ChevronDown, Circle, CircleDot, Lock } from 'lucide-react';
import { CAMPAIGN_DIRECTIONS, CAMPAIGN_LAST_CHAPTER, canPickDirection, getActiveDirection, getDirectionUntil } from '../../sim/campaign';
import {
  CAMPAIGN_CHAPTERS,
  CAMPAIGN_MISSIONS,
  getCampaignGoal,
  getMissionRewardRp,
  getMissionStatus,
  type CampaignMissionDef,
} from '../../sim/campaignGoals';
import type { GameState } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import { PriceTag } from '../PriceTag';

function MissionRow({ game, mission }: { game: GameState; mission: CampaignMissionDef }) {
  const campaign = game.campaign!;
  const status = getMissionStatus(campaign, mission);
  const goalIndex = campaign.goalId ? mission.goalIds.indexOf(campaign.goalId) : -1;
  const rewardRp = getMissionRewardRp(campaign, mission);
  return (
    <li className={`campaign-mission is-${status}`}>
      <div className="campaign-mission-head">
        {status === 'done' ? (
          <CheckCircle2 size={18} aria-label="Tuntas" />
        ) : status === 'active' ? (
          <CircleDot size={18} aria-label="Sedang berjalan" />
        ) : (
          <Circle size={18} aria-label="Belum dimulai" />
        )}
        <strong>{mission.title}</strong>
        {rewardRp > 0 && <PriceTag amount={rewardRp} tone="profit" size="xs" prefix="+" />}
      </div>
      {status === 'active' && (
        <>
          <p>{mission.summary}</p>
          {mission.goalIds.length > 1 && (
            <ol>
              {mission.goalIds.map((id, i) => (
                <li key={id} className={i < goalIndex ? 'is-done' : i === goalIndex ? 'is-current' : ''}>
                  {getCampaignGoal(id).getTitle(game)}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </li>
  );
}

export function CampaignMissionTab({ game }: { game: GameState }) {
  const setGuideOn = useGameStore((s) => s.setGuideOn);
  const setCampaignSheet = useGameStore((s) => s.setCampaignSheet);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const openTrackList = useGameStore((s) => s.openTrackList);
  const openHolidayForecast = useGameStore((s) => s.openHolidayForecast);
  const campaign = game.campaign!;
  const direction = CAMPAIGN_DIRECTIONS.find((d) => d.id === getActiveDirection(game));

  return (
    <div className="campaign-tab">
      {direction && (
        <p className="campaign-direction">
          <strong>Arah: {direction.title}</strong>
          <span>
            {direction.bonus}
            {getDirectionUntil(campaign) <= CAMPAIGN_LAST_CHAPTER && ` sampai akhir Chapter ${getDirectionUntil(campaign)}`}
          </span>
        </p>
      )}

      {campaign.direction && canPickDirection(campaign) && (
        <button
          type="button"
          className="game-btn primary"
          onClick={() => {
            setActivePanel(null);
            setCampaignSheet('direction');
          }}
        >
          Pilih arah berikutnya
        </button>
      )}

      {!campaign.guideOn && campaign.goalId && (
        <button type="button" className="game-btn campaign-show-guide" onClick={() => setGuideOn(true)}>
          Tampilkan panduan di layar
        </button>
      )}

      {campaign.chapter >= 7 && (
        <div className="campaign-tools">
          <button type="button" className="game-btn" onClick={openTrackList}>
            Jalur tersibuk
          </button>
          {campaign.chapter >= 9 && (
            <button type="button" className="game-btn" onClick={openHolidayForecast}>
              Ramalan Lebaran
            </button>
          )}
        </div>
      )}

      {CAMPAIGN_CHAPTERS.map((chapter) => {
        const missions = CAMPAIGN_MISSIONS.filter((m) => m.chapter === chapter.chapter);
        const doneCount = missions.filter((m) => campaign.paidMissionIds.includes(m.id)).length;
        const isLocked = campaign.chapter < chapter.chapter;
        const isDone = !isLocked && doneCount === missions.length;
        if (isDone) {
          return (
            <details key={chapter.chapter} className="campaign-chapter is-done">
              <summary>
                <span>
                  <span className="campaign-chapter-no">Chapter {chapter.chapter}</span>
                  <strong>{chapter.title}</strong>
                </span>
                <span className="campaign-chapter-done">
                  Tuntas <ChevronDown size={16} aria-hidden="true" />
                </span>
              </summary>
              <ul>
                {missions.map((m) => (
                  <MissionRow key={m.id} game={game} mission={m} />
                ))}
              </ul>
            </details>
          );
        }
        return (
          <section key={chapter.chapter} className={`campaign-chapter ${isLocked ? 'is-locked' : ''}`}>
            <header>
              <div>
                <span className="campaign-chapter-no">Chapter {chapter.chapter}</span>
                <h3>{chapter.title}</h3>
              </div>
              {isLocked ? (
                <Lock size={16} aria-label="Terkunci" />
              ) : (
                <span className="mono">
                  {doneCount} dari {missions.length}
                </span>
              )}
            </header>
            <p>{chapter.problem}</p>
            {!isLocked && (
              <ul>
                {missions.map((m) => (
                  <MissionRow key={m.id} game={game} mission={m} />
                ))}
              </ul>
            )}
          </section>
        );
      })}

      {campaign.chapter > CAMPAIGN_LAST_CHAPTER && (
        <p className="campaign-next-note">Semua chapter tuntas. Selamat bermain bebas.</p>
      )}
    </div>
  );
}
