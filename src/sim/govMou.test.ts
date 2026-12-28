import { describe, expect, it } from 'vitest';
import {
  applyOfflineCatchup,
  createNewGame,
  ensureGovCoopState,
  evaluateGovContractForUi,
  evaluateGovMouConditionsForUi,
  signGovCoopContractAction,
  tickSimulation,
} from './engine';
import { INITIAL_GOV_COOP_CONTRACTS } from './govContracts';
import {
  GOV_AGENCY_LETTERHEADS,
  GOV_MOU_MAX_OPEN_LETTERS,
  GOV_MOU_OFFER_RULES,
  GOV_MOU_REISSUE_COOLDOWN_DAYS,
  getOpenGovMouLetters,
} from './govMou';
import type { CompanyProfile, GameState } from './types';

const DAY = 86_400;
const COMPANY: CompanyProfile = {
  name: 'PT Rel Uji',
  code: 'RUJ',
  primaryColor: '#005a9c',
  accentColor: '#f37021',
  tempoMode: 'easy',
  startingHub: 'west',
  gameMode: 'career',
  createdAtRealMs: 1_700_000_000_000,
};

const dayOf = (s: GameState) => Math.floor(s.simTimeSec / DAY) + 1;
const letters = (s: GameState) => ensureGovCoopState(s).letters;
const nextDay = (s: GameState) => tickSimulation(s, DAY, Date.now(), false).state;

/** Perusahaan yang sudah lulus tutorial dan memenuhi semua syarat kinerja */
function qualifiedGame(): GameState {
  return {
    ...createNewGame(COMPANY),
    tutorialStep: 'done',
    totalTripsCompleted: 40,
    otpPercent: 96,
    reputation: 90,
    cash: 400_000_000_000,
  };
}

/** Maju sampai surat pertama terbit */
function gameWithLetter(): { game: GameState; id: string } {
  const game = nextDay(qualifiedGame());
  const open = getOpenGovMouLetters(game);
  expect(open).toHaveLength(1);
  return { game, id: open[0].contractId };
}

describe('Surat MoU: syarat terbit, nomor, dan masa berlaku', () => {
  it('setiap MoU punya syarat terbit dan kop instansi', () => {
    for (const contract of INITIAL_GOV_COOP_CONTRACTS) {
      expect(GOV_MOU_OFFER_RULES[contract.id], contract.id).toBeDefined();
      expect(GOV_AGENCY_LETTERHEADS[contract.agency], contract.agency).toBeDefined();
    }
  });

  it('tidak bersurat selama tutorial atau saat kinerja belum cukup', () => {
    const base = qualifiedGame();
    expect(letters(nextDay({ ...base, tutorialStep: 3 }))).toEqual({});
    expect(letters(nextDay({ ...base, totalTripsCompleted: 0 }))).toEqual({});
    expect(letters(nextDay({ ...base, reputation: 20 }))).toEqual({});

    const check = evaluateGovMouConditionsForUi({ ...base, totalTripsCompleted: 0 }, 'GOV_JABAR_GARUT')!;
    expect(check.items.filter((item) => !item.met).map((item) => item.id)).toEqual(['trips']);
  });

  it('terbit satu per hari, paling banyak dua yang menunggu, dengan nomor unik', () => {
    let { game } = gameWithLetter();
    const first = getOpenGovMouLetters(game)[0];
    expect(first.letterNo).toMatch(/^001\/MoU\/[A-Z-]+\/RUJ\/H-002$/);
    expect(first.expiresAtDay).toBe(2 + GOV_MOU_OFFER_RULES[first.contractId].validDays);
    expect(game.newsLog.some((n) => n.title.startsWith('Surat MoU masuk'))).toBe(true);

    const seen = new Set<string>();
    for (let i = 0; i < 20; i++) {
      // Jaga kinerja tetap memenuhi syarat supaya yang diuji hanya aturan suratnya
      game = nextDay({ ...game, otpPercent: 96, reputation: 90, cash: 400_000_000_000 });
      const open = getOpenGovMouLetters(game);
      expect(open.length).toBeLessThanOrEqual(GOV_MOU_MAX_OPEN_LETTERS);
      for (const letter of Object.values(letters(game))) seen.add(letter.letterNo);
    }
    expect(seen.size).toBe(ensureGovCoopState(game).letterSeq);
    expect(seen.size).toBeGreaterThan(2);
  }, 30_000);

  it('masih bisa diteken di hari terakhir, hangus sesudahnya, lalu terbit lagi bernomor baru', () => {
    const { game, id } = gameWithLetter();
    const original = letters(game)[id];
    const lastDay = { ...game, simTimeSec: (original.expiresAtDay - 1) * DAY + 3_600 };
    expect(evaluateGovContractForUi(lastDay, id, 'flexible_ops')!.canSign).toBe(true);

    let s = nextDay({ ...lastDay, lastDailySettlementDay: original.expiresAtDay });
    expect(letters(s)[id].status).toBe('expired');
    expect(evaluateGovContractForUi(s, id, 'flexible_ops')!.canSign).toBe(false);
    expect(signGovCoopContractAction(s, id, 'flexible_ops')).toBe(s);
    expect(s.newsLog.some((n) => n.title.startsWith('Surat MoU hangus'))).toBe(true);

    const expiredDay = letters(s)[id].closedAtDay!;
    // Tuntaskan MoU lain supaya giliran terbitnya tidak didahului instansi lain
    const gov = ensureGovCoopState(s);
    for (const contract of Object.values(gov.contracts)) {
      if (contract.id !== id) contract.status = 'completed';
    }
    s = { ...s, govCoop: gov };
    while (letters(s)[id].status === 'expired' && dayOf(s) < expiredDay + 15) {
      s = nextDay({ ...s, otpPercent: 96, reputation: 90, cash: 400_000_000_000 });
    }
    expect(letters(s)[id].status).toBe('open');
    expect(letters(s)[id].issuedAtDay).toBe(expiredDay + GOV_MOU_REISSUE_COOLDOWN_DAYS);
    expect(letters(s)[id].letterNo).not.toBe(original.letterNo);
  }, 30_000);

  it('penandatanganan membuka koridor dan menyimpan naskahnya', () => {
    const { game, id } = gameWithLetter();
    const { quote, geometry } = evaluateGovContractForUi(game, id, 'high_cofund_strict')!;
    const signed = signGovCoopContractAction(game, id, 'high_cofund_strict');
    expect(signed.cash).toBe(game.cash - quote.playerPaidUnlockRp);
    expect(geometry.segmentIds.every((segId) => signed.segments[segId].unlocked)).toBe(true);
    expect(letters(signed)[id]).toMatchObject({
      status: 'signed',
      letterNo: letters(game)[id].letterNo,
      closedAtDay: dayOf(game),
    });
    expect(getOpenGovMouLetters(signed)).toHaveLength(0);
  });

  it('surat ditarik bila koridornya dibuka sendiri', () => {
    const { game, id } = gameWithLetter();
    const { geometry } = evaluateGovContractForUi(game, id, 'high_cofund_strict')!;
    const segments = { ...game.segments };
    for (const segId of geometry.segmentIds) segments[segId] = { ...segments[segId], unlocked: true };
    expect(letters(nextDay({ ...game, segments }))[id].status).toBe('withdrawn');
  });

  it('sisa hari tidak berkurang dan surat tidak terbit saat offline', () => {
    const { game, id } = gameWithLetter();
    const leftBefore = letters(game)[id].expiresAtDay - dayOf(game);
    const now = Date.now();
    const { state } = applyOfflineCatchup({ ...game, lastSavedRealMs: now - 48 * 3_600_000 }, now);
    expect(dayOf(state)).toBeGreaterThan(letters(game)[id].expiresAtDay);
    expect(letters(state)[id].status).toBe('open');
    expect(letters(state)[id].expiresAtDay - dayOf(state)).toBe(leftBefore);
    expect(Object.keys(letters(state))).toEqual([id]);
    expect(ensureGovCoopState(state).contractsPaused).toBeUndefined();
  }, 60_000);

  it('gagal selalu lebih mahal daripada membeli koridornya sendiri', () => {
    const game = qualifiedGame();
    for (const { id } of INITIAL_GOV_COOP_CONTRACTS) {
      for (const scheme of ['high_cofund_strict', 'flexible_ops'] as const) {
        const { quote } = evaluateGovContractForUi(game, id, scheme)!;
        expect(quote.clawbackAmountRp, id).toBe(Math.round(quote.coFundAmountRp * 1.1));
        expect(quote.playerPaidUnlockRp + quote.clawbackAmountRp, id).toBeGreaterThan(
          quote.fullCorridorCostRp
        );
      }
    }
  });

  it('simpanan lama: tawaran memakai denda baru, kontrak berjalan memakai denda saat diteken', () => {
    const { game, id } = gameWithLetter();
    const gov = ensureGovCoopState(game);
    for (const contract of Object.values(gov.contracts)) contract.clawbackPct = 55;
    const old = { ...game, govCoop: gov };
    expect(evaluateGovContractForUi(old, id, 'high_cofund_strict')!.quote.clawbackPct).toBe(110);

    const signed = signGovCoopContractAction(old, id, 'high_cofund_strict');
    expect(ensureGovCoopState(signed).contracts[id].clawbackPct).toBe(110);

    const running = ensureGovCoopState(signed);
    running.contracts[id].clawbackPct = 55;
    const { coFundAmountRp } = running.contracts[id];
    const breached = tickSimulation({ ...signed, govCoop: running }, 8 * DAY, Date.now(), false).state;
    expect(ensureGovCoopState(breached).contracts[id].status).toBe('breached');
    expect(ensureGovCoopState(breached).totalClawbackPaidRp).toBe(Math.round(coFundAmountRp * 0.55));
  });

  it('menerima simpanan lama yang belum punya data surat', () => {
    const old = qualifiedGame();
    const { letters: _letters, letterSeq: _seq, ...legacy } = ensureGovCoopState(old);
    const active = { ...legacy.contracts.GOV_JABAR_GARUT, status: 'active' as const, signedAtDay: 1, contractEndDay: 9 };
    const loaded = {
      ...old,
      govCoop: { ...legacy, contracts: { ...legacy.contracts, GOV_JABAR_GARUT: active } },
    } as unknown as GameState;
    const gov = ensureGovCoopState(loaded);
    expect(gov.letters).toEqual({});
    expect(gov.contracts.GOV_JABAR_GARUT.status).toBe('active');
    expect(Object.keys(letters(nextDay(loaded)))).toHaveLength(1);
  });
});
