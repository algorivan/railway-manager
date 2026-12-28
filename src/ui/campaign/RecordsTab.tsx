import { useMemo } from 'react';
import { ArrowRight, CheckCircle2, Circle, Lock } from 'lucide-react';
import { doesRecordPayCash, isCampaignFeatureOpen } from '../../sim/campaign';
import { RECORD_RESEARCH_POINTS } from '../../sim/campaignGoals';
import { CAREER_MILESTONES, type MilestoneDefinition } from '../../sim/careerMissions';
import type { GameState } from '../../sim/types';
import { formatRupiahCompact } from '../format';

const NEXT_RECORD_COUNT = 5;

export function RecordsTab({
  game,
  onOpenTarget,
}: {
  game: GameState;
  onOpenTarget: (record: MilestoneDefinition) => void;
}) {
  const claimed = game.claimedMilestones;
  const { done, next } = useMemo(
    () => ({
      done: CAREER_MILESTONES.filter((m) => claimed[m.id]).reverse(),
      next: CAREER_MILESTONES.filter((m) => !claimed[m.id]).slice(0, NEXT_RECORD_COUNT),
    }),
    [claimed]
  );

  if (!isCampaignFeatureOpen(game, 'records')) {
    return (
      <p className="feature-locked">
        <Lock size={16} aria-hidden="true" /> Rekor terbuka di Chapter 2.
      </p>
    );
  }

  return (
    <div className="records-tab">
      <p className="records-summary">
        <strong className="mono">
          {done.length} dari {CAREER_MILESTONES.length}
        </strong>
        <span>Tercatat sendiri begitu syaratnya tercapai.</span>
      </p>

      {next.length > 0 && (
        <ul className="records-next">
          {next.map((m) => (
            <li key={m.id} className="record-card">
              <div className="record-card-head">
                <strong>{m.title}</strong>
                <span className="mono">
                  +{RECORD_RESEARCH_POINTS} RP
                  {doesRecordPayCash(game, m.chapter) && ` · ${formatRupiahCompact(m.rewardMoney)}`}
                </span>
              </div>
              <ul>
                {m.steps.map((step) => {
                  const met = step.isDone(game);
                  return (
                    <li key={step.id} className={met ? 'is-done' : ''}>
                      {met ? <CheckCircle2 size={14} aria-label="Tercapai" /> : <Circle size={14} aria-hidden="true" />}
                      {step.label}
                    </li>
                  );
                })}
              </ul>
              <button type="button" className="record-open" onClick={() => onOpenTarget(m)}>
                {m.actionTarget.label} <ArrowRight size={13} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {done.length > 0 && (
        <section className="records-done">
          <h3>Sudah tercatat</h3>
          <ul>
            {done.map((m) => (
              <li key={m.id}>
                <CheckCircle2 size={14} aria-hidden="true" /> {m.title}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
