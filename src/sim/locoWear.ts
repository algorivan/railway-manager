import {
  createInitialTrainMaintenance,
  ensureTrainMaintenanceState,
  evaluateTrainMaintenance,
  getMaintenanceTierSpec,
} from './maintenance';
import type { DepotInventory, LocoWear, MaintenanceKind, Trainset } from './types';

/**
 * Condition and maintenance history belong to the locomotive. They are stored with it in the
 * depot, so taking a train apart and rebuilding it is not a free overhaul.
 */

export function getTrainLocoWear(train: Trainset, simTimeSec: number): LocoWear | null {
  const maintenance = ensureTrainMaintenanceState(train, simTimeSec);
  const isUnused =
    train.condition >= 100 &&
    (train.totalKm ?? 0) <= 0 &&
    maintenance.periodicCycleStep === 0 &&
    maintenance.periodicEffectiveKm <= 0 &&
    maintenance.paEffectiveKm <= 0;
  if (isUnused) return null;
  return {
    condition: train.condition,
    activeDutyHours: train.activeDutyHours ?? 0,
    maintenance: {
      ...maintenance,
      activeServiceKind: null,
      activeServiceFacility: null,
      activeBalaiYasaName: null,
    },
  };
}

/** Trainset fields for a locomotive taken from the depot (null = factory fresh) */
export function applyLocoWear(
  wear: LocoWear | null,
  simTimeSec: number
): Pick<Trainset, 'condition' | 'activeDutyHours' | 'wearAlertLevel' | 'maintenance'> {
  return {
    condition: wear?.condition ?? 100,
    activeDutyHours: wear?.activeDutyHours ?? 0,
    wearAlertLevel: 'none',
    maintenance: wear ? { ...wear.maintenance } : createInitialTrainMaintenance(simTimeSec),
  };
}

export function pickWorseLocoWear(a: LocoWear | null, b: LocoWear | null): LocoWear | null {
  if (!a || !b) return a ?? b;
  return a.condition <= b.condition ? a : b;
}

/** Puts one locomotive in the given inventory (mutates it) */
export function storeLocoInInventory(
  inv: DepotInventory,
  locoSpecId: string,
  wear: LocoWear | null
): void {
  inv.locomotives[locoSpecId] = (inv.locomotives[locoSpecId] ?? 0) + 1;
  if (wear) {
    inv.locoWear = {
      ...(inv.locoWear ?? {}),
      [locoSpecId]: [...(inv.locoWear?.[locoSpecId] ?? []), wear],
    };
  }
}

/**
 * Takes one locomotive out of the given inventory (mutates it). Fresh units go first, then the
 * used unit in the best condition. Returns its wear, or null when the unit is fresh.
 */
export function takeLocoFromInventory(inv: DepotInventory, locoSpecId: string): LocoWear | null {
  const qty = inv.locomotives[locoSpecId] ?? 0;
  if (qty <= 0) return null;
  const used = [...(inv.locoWear?.[locoSpecId] ?? [])].sort((a, b) => b.condition - a.condition);
  const taken = used.length >= qty ? (used.shift() ?? null) : null;

  if (qty > 1) inv.locomotives[locoSpecId] = qty - 1;
  else delete inv.locomotives[locoSpecId];

  if (inv.locoWear) {
    const nextWear = { ...inv.locoWear };
    if (used.length > 0) nextWear[locoSpecId] = used;
    else delete nextWear[locoSpecId];
    if (Object.keys(nextWear).length > 0) inv.locoWear = nextWear;
    else delete inv.locoWear;
  }
  return taken;
}

/**
 * Price and duration of a service that makes a used locomotive as good as new: the share of the
 * periodic check and of the PA overhaul that its wear has used up.
 */
export function quoteFullLocoService(
  loco: Pick<Trainset, 'locoSpecId'> & Partial<Trainset>,
  simTimeSec: number
): { kind: MaintenanceKind; shortLabel: string; costRp: number; durationSec: number } {
  const evaluation = evaluateTrainMaintenance(loco as Trainset, simTimeSec);
  const spec = getMaintenanceTierSpec(
    evaluation.recommendedKind ?? evaluation.periodic.kind,
    loco.locoSpecId
  );
  const periodicSpec = getMaintenanceTierSpec(evaluation.periodic.kind, loco.locoSpecId);
  const paSpec = getMaintenanceTierSpec('PA', loco.locoSpecId);
  return {
    kind: spec.kind,
    shortLabel: spec.shortLabel,
    costRp: Math.round(
      Math.min(1, evaluation.periodic.ratio) * periodicSpec.costRp +
        Math.min(1, evaluation.pa.ratio) * paSpec.costRp
    ),
    durationSec: Math.max(6 * 3600, spec.durationSec),
  };
}
