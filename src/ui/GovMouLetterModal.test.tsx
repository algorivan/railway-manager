import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createNewGame, ensureGovCoopState, evaluateGovContractForUi, signGovCoopContractAction, tickSimulation } from '../sim/engine';
import { INITIAL_GOV_COOP_CONTRACTS } from '../sim/govContracts';
import { GOV_AGENCY_LETTERHEADS, getOpenGovMouLetters } from '../sim/govMou';
import type { CompanyProfile, GameState } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { GovMouLetterModal } from './GovMouLetterModal';
import { formatRupiahExact } from './format';
import { terbilang } from './terbilang';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));
vi.mock('../audio/sfx', () => ({ sfx: { click: vi.fn() } }));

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

function render(game: GameState, contractId: string): string {
  const store = {
    game,
    mouLetterContractId: contractId,
    closeMouLetter: vi.fn(),
    signGovCoopContract: vi.fn(),
    openRouteBuilderFromStation: vi.fn(),
  };
  vi.mocked(useGameStore).mockImplementation(
    ((selector: (s: typeof store) => unknown) => selector(store)) as never
  );
  return renderToStaticMarkup(<GovMouLetterModal />).replaceAll('\u00a0', ' ');
}

describe('Naskah surat MoU', () => {
  let game: GameState;
  let id: string;

  beforeEach(() => {
    const ready: GameState = {
      ...createNewGame(COMPANY),
      tutorialStep: 'done',
      totalTripsCompleted: 40,
      otpPercent: 96,
      reputation: 90,
    };
    game = tickSimulation(ready, 86_400, Date.now(), false).state;
    id = getOpenGovMouLetters(game)[0].contractId;
  });

  it('memuat kop, nomor, hak, kewajiban, dan angka yang sama dengan kontraknya', () => {
    const html = render(game, id);
    const { contract, quote } = evaluateGovContractForUi(game, id, 'high_cofund_strict')!;
    expect(html).toContain(GOV_AGENCY_LETTERHEADS[contract.agency].institution);
    expect(html).toContain('Nota Kesepahaman');
    expect(html).toContain(ensureGovCoopState(game).letters[id].letterNo);
    expect(html).toContain('Hak PIHAK KEDUA');
    expect(html).toContain('Kewajiban PIHAK KEDUA');
    for (const amount of [
      quote.playerPaidUnlockRp,
      quote.coFundAmountRp,
      quote.subsidyPerTrip,
      quote.completionBonus,
      quote.maxEconomyFare,
      quote.clawbackAmountRp,
    ]) {
      expect(html).toContain(formatRupiahExact(amount));
    }
    expect(html).toContain('Tanda tangan di sini');
    expect(html).toContain('Dokumen fiktif untuk permainan');
  });

  it('mengunci tombol saat kas kurang atau surat hangus', () => {
    const poor = render({ ...game, cash: 0 }, id);
    expect(poor).toContain('Kas kurang');
    expect(poor).toMatch(/class="mou-sign-here" disabled=""/);

    const expiresAtDay = ensureGovCoopState(game).letters[id].expiresAtDay;
    const late = render({ ...game, simTimeSec: expiresAtDay * 86_400 + 60 }, id);
    expect(late).toContain('HANGUS');
    expect(late).toContain('Penawaran berakhir');
    expect(late).not.toContain('Tanda tangani');
  });

  it('naskah yang sudah diteken memakai ketentuan skema yang dipilih', () => {
    const quote = evaluateGovContractForUi(game, id, 'flexible_ops')!.quote;
    const html = render(signGovCoopContractAction(game, id, 'flexible_ops'), id);
    expect(html).toContain('Ditandatangani Hari 2');
    expect(html).toContain(formatRupiahExact(quote.playerPaidUnlockRp));
    expect(html).toContain('Buat relasi');
    expect(html).not.toContain('Tanda tangan di sini');
  });

  it('pasal sanksi menulis denda baru, dan denda lama untuk naskah yang diteken sebelum aturan berubah', () => {
    expect(render(game, id)).toContain('seluruh dana patungan ditambah denda 10%');

    const signed = signGovCoopContractAction(game, id, 'high_cofund_strict');
    const gov = ensureGovCoopState(signed);
    gov.contracts[id].clawbackPct = 55;
    const html = render({ ...signed, govCoop: gov }, id);
    expect(html).toContain('mengembalikan 55% dana patungan');
    expect(html).not.toContain('ditambah denda');
  });

  it('semua 14 MoU bisa ditulis sebagai surat', () => {
    for (const contract of INITIAL_GOV_COOP_CONTRACTS) {
      const gov = ensureGovCoopState(game);
      const letter = { ...gov.letters[id], contractId: contract.id };
      const html = render({ ...game, govCoop: { ...gov, letters: { [contract.id]: letter } } }, contract.id);
      expect(html, contract.id).toContain('Pasal 7');
      expect(html, contract.id).not.toMatch(/undefined|NaN/);
    }
  });

  it('mengeja nominal rupiah', () => {
    expect(terbilang(0)).toBe('nol');
    expect(terbilang(1_111)).toBe('seribu seratus sebelas');
    expect(terbilang(3_325_000_000)).toBe('tiga miliar tiga ratus dua puluh lima juta');
    expect(terbilang(21_015_000)).toBe('dua puluh satu juta lima belas ribu');
  });
});
