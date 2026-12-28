import { describe, expect, it } from 'vitest';
import {
  acceptFreightContractAction,
  acceptPsoContractAction,
  applyOfflineCatchup,
  createNewGame,
  ensureGovCoopState,
  signGovCoopContractAction,
  tickSimulation,
} from './engine';
import { INITIAL_FREIGHT_CONTRACTS, ensureFreightContracts } from './freight';
import { getOpenGovMouLetters } from './govMou';
import {
  PSO_RETRY_COOLDOWN_DAYS,
  evaluatePsoConditions,
  getPsoBreachRepayRp,
  getPsoDurationDays,
} from './psoContracts';
import type { CompanyProfile, GameState } from './types';

const DAY = 86_400;
const FIRST = 'PSO_EKSPANSI_PERDANA';
const LOCAL = 'PSO_LOKAL_WALAHAR';
const CARGO = 'FC_CONT_TPK_GDB';

function newGame(gameMode: CompanyProfile['gameMode'] = 'career'): GameState {
  return {
    ...createNewGame({
      name: 'PT Rel Uji',
      code: 'RUJ',
      primaryColor: '#005a9c',
      accentColor: '#f37021',
      tempoMode: 'easy',
      startingHub: 'west',
      gameMode,
      createdAtRealMs: 1_700_000_000_000,
    }),
    tutorialStep: 'done',
  };
}

const dayOf = (s: GameState) => Math.floor(s.simTimeSec / DAY) + 1;
const nextDay = (s: GameState) => tickSimulation(s, DAY, Date.now(), false).state;
function advanceTo(s: GameState, day: number): GameState {
  while (dayOf(s) < day) s = nextDay(s);
  return s;
}

describe('Tenggat dan denda PSO', () => {
  it('menolak kontrak yang belum mungkin dimulai', () => {
    const game = newGame();
    const unmet = (id: string) =>
      evaluatePsoConditions(game, game.psoContracts[id])
        .items.filter((item) => !item.met)
        .map((item) => item.id);
    expect(unmet('PSO_MATARAM')).toEqual(['stations']);
    expect(unmet('CHARTER_BISNIS_JAWA')).toEqual(['rolling_stock']);
    expect(acceptPsoContractAction(game, 'PSO_MATARAM')).toBe(game);
    expect(acceptPsoContractAction(game, 'CHARTER_BISNIS_JAWA')).toBe(game);
    // Kontrak tutorial diterima sebelum sarananya diriset
    expect(unmet(FIRST)).toEqual([]);
    expect(unmet(LOCAL)).toEqual([]);
  });

  it('berlaku sampai akhir hari tenggat, lalu menagih uang muka ditambah 10%', () => {
    const base = newGame();
    const signed = acceptPsoContractAction(base, LOCAL);
    const { upfrontGrant, deadlineDay } = signed.psoContracts[LOCAL];
    expect(signed.cash).toBe(base.cash + upfrontGrant);
    expect(deadlineDay).toBe(1 + getPsoDurationDays({ id: LOCAL }));
    expect(signed.psoContracts[LOCAL].breachRepayRp).toBe(getPsoBreachRepayRp({ upfrontGrant }));
    expect(getPsoBreachRepayRp({ upfrontGrant })).toBe(upfrontGrant * 1.1);

    const lastDay = advanceTo(signed, deadlineDay!);
    expect(lastDay.psoContracts[LOCAL].active).toBe(true);
    expect(lastDay.newsLog.some((n) => n.title.startsWith('Tenggat dekat'))).toBe(true);

    const failed = nextDay(lastDay);
    expect(failed.psoContracts[LOCAL]).toMatchObject({ active: false, completed: false, completedTrips: 0 });
    // Pembanding: perusahaan yang sama tanpa kontrak ini
    const without = advanceTo(base, dayOf(failed));
    expect(Math.round(without.cash - failed.cash)).toBe(Math.round(upfrontGrant * 0.1));
    expect(failed.newsLog[0].title).toContain('Kontrak PSO gagal');
  });

  it('kontrak gagal bisa diambil lagi setelah jeda, bukan langsung', () => {
    const signed = acceptPsoContractAction(newGame(), LOCAL);
    const failed = advanceTo(signed, signed.psoContracts[LOCAL].deadlineDay! + 1);
    expect(acceptPsoContractAction(failed, LOCAL)).toBe(failed);

    const later = advanceTo(failed, dayOf(failed) + PSO_RETRY_COOLDOWN_DAYS);
    const again = acceptPsoContractAction(later, LOCAL);
    expect(again.psoContracts[LOCAL]).toMatchObject({
      active: true,
      completedTrips: 0,
      deadlineDay: dayOf(later) + getPsoDurationDays({ id: LOCAL }),
    });
    expect(again.psoContracts[LOCAL].failedAtDay).toBeUndefined();
  });

  it('tenggat baru berjalan setelah tutorial selesai', () => {
    const learning = acceptPsoContractAction({ ...newGame(), tutorialStep: 8 }, FIRST);
    const stillLearning = advanceTo({ ...learning, tutorialStep: 9 }, 30);
    expect(stillLearning.psoContracts[FIRST].active).toBe(true);
    expect(stillLearning.psoContracts[FIRST].deadlineDay! - dayOf(stillLearning)).toBe(
      getPsoDurationDays({ id: FIRST })
    );
  });

  it('kontrak berjalan dari simpanan lama tidak mendadak punya tenggat', () => {
    const game = newGame();
    const legacy: GameState = {
      ...game,
      psoContracts: { ...game.psoContracts, [LOCAL]: { ...game.psoContracts[LOCAL], active: true } },
    };
    const later = advanceTo(legacy, 25);
    expect(later.psoContracts[LOCAL].active).toBe(true);
    expect(later.newsLog.some((n) => n.title.includes('PSO gagal'))).toBe(false);
  });
});

describe('Denda kargo', () => {
  it('gagal selalu merugi: uang muka kembali ditambah 25%', () => {
    for (const contract of INITIAL_FREIGHT_CONTRACTS) {
      expect(contract.breachPenaltyRp, contract.id).toBe(Math.round(contract.upfrontGrantRp * 1.25));
    }
    const base = newGame('sandbox');
    const signed = acceptFreightContractAction(base, CARGO);
    const contract = signed.freightContracts![CARGO];
    const failed = advanceTo(signed, contract.deadlineDay! + 1);
    expect(failed.freightContracts![CARGO].status).toBe('breached');
    const without = advanceTo(base, dayOf(failed));
    expect(Math.round(without.cash - failed.cash)).toBe(Math.round(contract.upfrontGrantRp * 0.25));
  });

  it('simpanan lama: tawaran memakai denda baru, kontrak berjalan memakai denda lama', () => {
    const game = newGame('sandbox');
    const old = { ...ensureFreightContracts(game)[CARGO], breachPenaltyRp: 900_000_000 };
    const read = (status: 'available' | 'active') =>
      ensureFreightContracts({ freightContracts: { [CARGO]: { ...old, status } } })[CARGO].breachPenaltyRp;
    expect(read('available')).toBe(1_500_000_000);
    expect(read('active')).toBe(900_000_000);
  });
});

describe('Saat permainan ditutup', () => {
  it('di tengah tutorial, tenggat PSO tidak digeser dua kali', () => {
    const learning = acceptPsoContractAction({ ...newGame(), tutorialStep: 8 }, FIRST);
    const now = Date.now();
    const { state } = applyOfflineCatchup({ ...learning, lastSavedRealMs: now - 24 * 3_600_000 }, now);
    expect(dayOf(state)).toBeGreaterThan(dayOf(learning));
    expect(state.psoContracts[FIRST].deadlineDay! - dayOf(state)).toBe(getPsoDurationDays({ id: FIRST }));
  }, 60_000);

  it('sisa hari PSO, kargo, dan MoU tidak berkurang', () => {
    let game: GameState = { ...newGame('sandbox'), totalTripsCompleted: 40, otpPercent: 96, reputation: 90 };
    // Kunci satu koridor MoU supaya ada surat yang bisa ditandatangani
    game = {
      ...game,
      segments: { ...game.segments, SEG_BD_GRT: { ...game.segments.SEG_BD_GRT, unlocked: false } },
      stations: { ...game.stations, GRT: { ...game.stations.GRT, unlocked: false } },
    };
    game = nextDay(game);
    const mouId = getOpenGovMouLetters(game)[0].contractId;
    game = signGovCoopContractAction(game, mouId, 'flexible_ops');
    game = acceptFreightContractAction(acceptPsoContractAction(game, LOCAL), CARGO);

    const left = (s: GameState) => {
      const mou = ensureGovCoopState(s).contracts[mouId];
      return {
        pso: s.psoContracts[LOCAL].deadlineDay! - dayOf(s),
        cargo: s.freightContracts![CARGO].deadlineDay! - dayOf(s),
        mouStart: mou.activationDeadlineDay! - dayOf(s),
        mouEnd: mou.contractEndDay! - dayOf(s),
      };
    };
    const now = Date.now();
    const { state } = applyOfflineCatchup({ ...game, lastSavedRealMs: now - 60 * 3_600_000 }, now);
    expect(dayOf(state)).toBeGreaterThan(game.psoContracts[LOCAL].deadlineDay!);
    expect(left(state)).toEqual(left(game));
    expect(state.psoContracts[LOCAL].active).toBe(true);
    expect(state.freightContracts![CARGO].status).toBe('active');
    expect(ensureGovCoopState(state).contracts[mouId].status).toBe('active');
  }, 60_000);
});
