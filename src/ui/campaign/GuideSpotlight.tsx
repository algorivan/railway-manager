import { useEffect, useRef } from 'react';
import type { CampaignGoalId } from '../../sim/campaign';
import { getGuideStep } from '../../sim/campaignGoals';
import { useGameStore } from '../../store/useGameStore';

/**
 * Kontrol asli untuk tiap tujuan, dari yang paling dalam. Yang disorot adalah yang pertama
 * terlihat dan bisa ditekan, jadi sorotan maju sendiri begitu panelnya dibuka.
 */
const TARGETS: Partial<Record<CampaignGoalId, readonly string[]>> = {
  create_route: ['route-create', 'route-destination', 'route-new', 'dock-routes'],
  buy_trainset: ['fleet-buy', 'fleet-builder', 'dock-fleet'],
  assign_train: ['assign-approve', 'assign-route', 'assign-open', 'fleet-card', 'dock-fleet'],
  open_detail: ['train-row', 'train-list'],
  buy_fuel: ['fuel-buy', 'depot-maintenance', 'dock-depot'],
  add_trips: ['schedule-save', 'schedule-trips', 'schedule-tab', 'dock-routes'],
  second_train: ['assign-approve', 'assign-route', 'assign-open', 'fleet-card', 'fleet-buy', 'fleet-builder', 'dock-fleet'],
  schedule_two: ['schedule-save', 'schedule-trips', 'schedule-tab', 'dock-routes'],
  first_contract: ['contract-accept', 'contract-offers', 'contract-tab', 'dock-missions'],
  exec_research: ['research-unlock', 'research-component', 'research-node', 'dock-research'],
  fare_tuned: ['fare-slider', 'dock-routes'],
  second_base: ['rescue-buy', 'dock-depot'],
  rescue_reach: ['rescue-buy', 'dock-depot'],
  drill: ['rescue-send', 'dock-depot'],
  share_track: ['route-create', 'route-destination', 'route-new', 'dock-routes'],
  new_traction: ['research-unlock', 'research-component', 'research-node', 'dock-research'],
  retire_train: ['fleet-old', 'dock-fleet'],
  fleet_ready: ['maintenance-overdue', 'dock-depot'],
  extra_trains: ['schedule-save', 'schedule-trips', 'schedule-tab', 'dock-routes'],
  west_end: ['research-unlock', 'research-component', 'research-node', 'dock-research'],
  first_research: ['research-unlock', 'research-component', 'research-node', 'dock-research'],
};

function isUsable(el: HTMLElement): boolean {
  if (el instanceof HTMLButtonElement && el.disabled) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 && getComputedStyle(el).visibility !== 'hidden';
}

function findTarget(goalId: CampaignGoalId): HTMLElement | null {
  for (const name of TARGETS[goalId] ?? []) {
    for (const el of document.querySelectorAll<HTMLElement>(`[data-guide="${name}"]`)) {
      if (isUsable(el)) return el;
    }
  }
  return null;
}

export function GuideSpotlight() {
  // Satu tujuan bisa berisi beberapa langkah; sorotan mengikuti langkah yang sedang dibutuhkan
  const goalId = useGameStore((s) => (s.guideSpotlightGoal && s.game ? getGuideStep(s.game) : null));
  const ringRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!goalId) return;
    let frame = 0;
    let target: HTMLElement | null = null;
    let lastSearchMs = -Infinity;

    const follow = (nowMs: number) => {
      const ring = ringRef.current;
      // Mencari ulang cukup beberapa kali per detik; posisinya diikuti tiap bingkai
      if (nowMs - lastSearchMs > 200) {
        lastSearchMs = nowMs;
        const next = findTarget(goalId);
        if (next !== target) {
          target = next;
          target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
      }
      if (ring) {
        if (target?.isConnected) {
          const rect = target.getBoundingClientRect();
          ring.style.transform = `translate(${rect.left - 5}px, ${rect.top - 5}px)`;
          ring.style.width = `${rect.width + 10}px`;
          ring.style.height = `${rect.height + 10}px`;
          ring.style.opacity = '1';
        } else {
          ring.style.opacity = '0';
        }
      }
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [goalId]);

  return goalId ? <div ref={ringRef} className="guide-ring" aria-hidden="true" /> : null;
}
