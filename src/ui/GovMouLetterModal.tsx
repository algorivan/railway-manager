import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { FileText, PenLine, X } from 'lucide-react';
import { sfx } from '../audio/sfx';
import { evaluateGovContractForUi } from '../sim/engine';
import { GOV_BREACH_COOLDOWN_DAYS } from '../sim/govContracts';
import { GOV_AGENCY_LETTERHEADS, getGovMouDaysLeft } from '../sim/govMou';
import type { GovContractSchemeId } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { PriceTag } from './PriceTag';
import { formatRupiahCompact, formatRupiahExact } from './format';
import { terbilang } from './terbilang';
import '../styles/mou-letter.css';

const SCHEMES: ReadonlyArray<{ id: GovContractSchemeId; name: string; note: string }> = [
  { id: 'high_cofund_strict', name: 'Skema A', note: 'dana patungan besar, syarat ketat' },
  { id: 'flexible_ops', name: 'Skema B', note: 'dana patungan lebih kecil, syarat longgar' },
];

/** Nominal lengkap yang tidak terpenggal di antara Rp dan angkanya */
const rp = (amount: number) => formatRupiahExact(amount).replace(' ', '\u00a0');

function hashText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Coretan tanda tangan yang selalu sama untuk nama yang sama */
function signaturePath(seedText: string): { d: string; width: number } {
  let seed = hashText(seedText) || 1;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const n = (value: number) => value.toFixed(1);
  // Huruf awal besar, lalu gelombang yang mengecil, ditutup garis bawah
  const capWidth = 20 + rnd() * 16;
  const capTop = 4 + rnd() * 12;
  let x = 10 + rnd() * 10;
  let y = 48 + rnd() * 8;
  let d = `M${n(x)} ${n(y)} C${n(x + 4)} ${n(capTop - 8)} ${n(x + capWidth)} ${n(capTop - 6)} ${n(
    x + capWidth * 0.7
  )} ${n(capTop + 20)} S${n(x - 8)} ${n(y + 14)} ${n(x + capWidth)} ${n(y - 4)}`;
  x += capWidth;
  y -= 4;
  const waves = 3 + Math.floor(rnd() * 5);
  for (let i = 0; i < waves; i++) {
    const width = 8 + rnd() * 11;
    const rise = rnd() > 0.72 ? 24 + rnd() * 16 : 6 + rnd() * 10;
    const nextY = 44 + rnd() * 9;
    d += ` C${n(x + width * 0.5)} ${n(y - rise)} ${n(x + width * (0.7 + rnd() * 0.6))} ${n(
      y - rise * 0.8
    )} ${n(x + width)} ${n(nextY)}`;
    x += width;
    y = nextY;
  }
  const tail = x + 14 + rnd() * 18;
  const lineY = 58 + rnd() * 8;
  d += ` S${n(tail)} ${n(y - 14 - rnd() * 14)} ${n(tail)} ${n(y)} S${n(x * 0.6)} ${n(lineY + 4)} ${n(
    14 + rnd() * 26
  )} ${n(lineY)}${rnd() > 0.5 ? ` L${n(tail - 6)} ${n(lineY - 3 - rnd() * 6)}` : ''}`;
  return { d, width: Math.max(150, Math.ceil(tail) + 6) };
}

function Signature({ name, fresh }: { name: string; fresh: boolean }) {
  const { d, width } = signaturePath(name);
  return (
    <svg
      className={`mou-signature ${fresh ? 'is-fresh' : ''}`}
      viewBox={`0 0 ${width} 76`}
      aria-hidden="true"
    >
      <path d={d} pathLength={1} />
    </svg>
  );
}

function RoundStamp({ text, tone, fresh }: { text: string; tone: 'agency' | 'company'; fresh: boolean }) {
  const arcId = `mou-arc-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const label = text.toUpperCase();
  return (
    <svg
      className={`mou-stamp tone-${tone} ${fresh ? 'is-fresh' : ''}`}
      viewBox="0 0 120 120"
      aria-hidden="true"
    >
      <defs>
        <path id={arcId} d="M60 60 m-43 0 a43 43 0 1 1 86 0 a43 43 0 1 1 -86 0" />
      </defs>
      <circle cx="60" cy="60" r="56" strokeWidth="3" />
      <circle cx="60" cy="60" r="36" strokeWidth="1.5" />
      <text fontSize={label.length > 34 ? 9 : 10.5}>
        <textPath href={`#${arcId}`} textLength="262" lengthAdjust="spacing">
          {label} ★
        </textPath>
      </text>
      <path d="M42 74 L52 44 M78 74 L68 44 M46 63 H74 M49 54 H71 M44 70 H76" strokeWidth="3" />
    </svg>
  );
}

/** Lambang fiktif (perisai, rel, dan matahari), bukan lambang resmi instansi mana pun */
function LetterheadEmblem() {
  return (
    <svg className="mou-emblem" viewBox="0 0 64 74" aria-hidden="true">
      <path d="M32 3 L60 11 V36 C60 54 47 65 32 71 C17 65 4 54 4 36 V11 Z" fill="none" strokeWidth="3" />
      <circle cx="32" cy="24" r="7" />
      <path
        d="M32 10 V14 M20 15 L23 18 M44 15 L41 18 M22 60 L28 36 M42 60 L36 36 M25 52 H39 M27 44 H37"
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Article({ no, title, children }: { no: number; title: string; children: ReactNode }) {
  return (
    <section className="mou-article">
      <h3>
        Pasal {no}
        <span>{title}</span>
      </h3>
      {children}
    </section>
  );
}

const joinNames = (names: string[]) =>
  names.length <= 1
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')}${names.length > 2 ? ',' : ''} dan ${names[names.length - 1]}`;

export function GovMouLetterModal() {
  const contractId = useGameStore((s) => s.mouLetterContractId);
  if (!contractId) return null;
  return <GovMouLetterDialog key={contractId} contractId={contractId} />;
}

function GovMouLetterDialog({ contractId }: { contractId: string }) {
  const game = useGameStore((s) => s.game);
  const close = useGameStore((s) => s.closeMouLetter);
  const sign = useGameStore((s) => s.signGovCoopContract);
  const openRouteBuilder = useGameStore((s) => s.openRouteBuilderFromStation);
  const [scheme, setScheme] = useState<GovContractSchemeId>('high_cofund_strict');
  const [signedNow, setSignedNow] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const signBoxRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input');
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === dialogRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      previous?.focus?.();
    };
  }, [close]);

  useEffect(() => {
    if (signedNow) signBoxRef.current?.scrollIntoView({ block: 'center' });
  }, [signedNow]);

  if (!game) return null;
  const evaluation = evaluateGovContractForUi(game, contractId, scheme);
  const letter = game.govCoop?.letters?.[contractId];
  if (!evaluation || !letter) return null;

  const { contract, quote, geometry, canSign, reason } = evaluation;
  const currentDay = Math.floor(game.simTimeSec / 86_400) + 1;
  const daysLeft = getGovMouDaysLeft(letter, currentDay);
  const isSigned = letter.status === 'signed';
  const isOpen = letter.status === 'open' && currentDay <= letter.expiresAtDay;
  const isVoid = !isSigned && !isOpen;

  // Setelah ditandatangani, ketentuan sudah terkunci di kontrak dan tidak dihitung ulang
  const terms = isSigned ? contract : quote;
  const activeScheme = isSigned ? (contract.selectedScheme ?? scheme) : scheme;
  const corridorCost = isSigned
    ? contract.coFundAmountRp + contract.playerPaidUnlockRp
    : quote.fullCorridorCostRp;
  const refund = Math.round((terms.coFundAmountRp * terms.clawbackPct) / 100);
  const activationDay = isSigned
    ? (contract.activationDeadlineDay ?? currentDay)
    : currentDay + quote.activationGraceDays;

  const head = GOV_AGENCY_LETTERHEADS[contract.agency];
  const company = game.company.name;
  const stationName = (id: string) => game.stations[id]?.name ?? id;
  const fromName = stationName(contract.fromId);
  const toName = stationName(contract.toId);
  const corridorKm = Math.round(
    geometry.segmentIds.reduce((sum, id) => sum + (game.segments[id]?.distanceKm ?? 0), 0)
  );
  const subject = contract.title.replace(/^MoU\s+/i, '');
  const extraRequirements = [
    contract.requireExecutiveOrHigher ? 'kereta eksekutif atau yang lebih tinggi' : '',
    contract.requireDiningCar ? 'kereta makan' : '',
  ].filter(Boolean);
  const cashShort = Math.max(0, quote.playerPaidUnlockRp - game.cash);

  const handleSign = () => {
    if (!isOpen || !canSign) return;
    sign(contractId, scheme);
    if (useGameStore.getState().game?.govCoop?.letters?.[contractId]?.status === 'signed') {
      setSignedNow(true);
    }
  };

  const statusText = isSigned
    ? `Ditandatangani Hari ${letter.closedAtDay ?? currentDay}`
    : isVoid
      ? 'Tidak berlaku'
      : daysLeft === 0
        ? 'Berakhir hari ini'
        : `Sisa ${daysLeft} hari`;
  const statusTone = isSigned ? 'signed' : isVoid ? 'void' : daysLeft <= 1 ? 'urgent' : 'open';

  return (
    <div className="mou-overlay">
      <div
        ref={dialogRef}
        className="mou-window"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <header className="mou-toolbar">
          <FileText size={18} aria-hidden="true" />
          <strong className="mou-file-name">MoU {contract.agencyName}.docx</strong>
          <span className={`mou-status tone-${statusTone}`}>{statusText}</span>
          <button type="button" className="mou-close" aria-label="Tutup surat" onClick={close}>
            <X size={18} />
          </button>
        </header>

        <div className="mou-desk">
          <article className="mou-page" lang="id">
            {isVoid && (
              <div className="mou-watermark" aria-hidden="true">
                {letter.status === 'withdrawn' ? 'DITARIK' : 'HANGUS'}
              </div>
            )}

            <div className="mou-letterhead">
              <LetterheadEmblem />
              <div>
                <p className="mou-institution">{head.institution}</p>
                <p className="mou-unit">{head.unit}</p>
                <p className="mou-city">{head.city}</p>
              </div>
            </div>

            <div className="mou-title">
              <h2 id={titleId}>
                Nota Kesepahaman
                <em>(Memorandum of Understanding)</em>
              </h2>
              <p>
                antara
                <br />
                <strong>{head.institution}</strong>
                <br />
                dengan
                <br />
                <strong>{company}</strong>
              </p>
              <p>
                tentang
                <br />
                <strong>{subject}</strong>
              </p>
              <p className="mou-number">Nomor: {letter.letterNo}</p>
            </div>

            <p>
              Pada Hari ke-{letter.issuedAtDay} operasi, yang bertanda tangan di bawah ini:
            </p>
            <ol className="mou-parties">
              <li>
                <strong>{head.signatoryTitle}</strong>, bertindak untuk dan atas nama {head.institution},
                selanjutnya disebut <strong>PIHAK KESATU</strong>;
              </li>
              <li>
                <strong>Direktur Utama</strong>, bertindak untuk dan atas nama {company}, selanjutnya
                disebut <strong>PIHAK KEDUA</strong>.
              </li>
            </ol>
            <p>Kedua pihak sepakat bekerja sama dengan ketentuan sebagai berikut.</p>

            <Article no={1} title="Ruang Lingkup">
              <p>
                Kerja sama ini membuka koridor {fromName} – {toName} sepanjang {corridorKm} km yang
                melewati {geometry.stationIds.length} stasiun. Koridor dapat dipakai sejak naskah ini
                ditandatangani.
              </p>
            </Article>

            <Article no={2} title="Pembiayaan">
              <fieldset className="mou-schemes" disabled={!isOpen}>
                <legend>PIHAK KEDUA memilih salah satu skema berikut:</legend>
                {SCHEMES.map((option) => (
                  <label key={option.id} className={activeScheme === option.id ? 'is-picked' : ''}>
                    <input
                      type="radio"
                      name={`mou-scheme-${contractId}`}
                      checked={activeScheme === option.id}
                      onChange={() => {
                        sfx.click();
                        setScheme(option.id);
                      }}
                    />
                    <span className="mou-checkbox" aria-hidden="true" />
                    <span>
                      <strong>{option.name}</strong>, {option.note}
                    </span>
                  </label>
                ))}
              </fieldset>
              <table className="mou-table">
                <tbody>
                  <tr>
                    <th scope="row">Nilai akses koridor</th>
                    <td>{rp(corridorCost)}</td>
                  </tr>
                  <tr>
                    <th scope="row">Ditanggung PIHAK KESATU ({terms.coFundPct}%)</th>
                    <td>{rp(terms.coFundAmountRp)}</td>
                  </tr>
                  <tr className="is-total">
                    <th scope="row">Dibayar PIHAK KEDUA</th>
                    <td>{rp(terms.playerPaidUnlockRp)}</td>
                  </tr>
                </tbody>
              </table>
              <p className="mou-spelled">
                Terbilang: {terbilang(terms.playerPaidUnlockRp)} rupiah.
              </p>
            </Article>

            <Article no={3} title="Hak PIHAK KEDUA">
              <ol className="mou-clauses">
                <li>memakai koridor secara tetap, termasuk setelah perjanjian berakhir;</li>
                <li>
                  menerima subsidi <strong>{rp(terms.subsidyPerTrip)}</strong> untuk setiap
                  perjalanan yang memenuhi Pasal 4;
                </li>
                <li>
                  mendapat potongan biaya akses rel {terms.tacDiscountPct}% dan subsidi perawatan
                  prasarana {terms.upkeepSubsidyPct}% selama perjanjian;
                </li>
                <li>
                  mendapat promosi daerah yang menaikkan permintaan penumpang {terms.demandBoostPct}%
                  selama perjanjian;
                </li>
                <li>
                  menerima bonus <strong>{rp(terms.completionBonus)}</strong>,{' '}
                  {contract.rewardRep} poin reputasi, dan {contract.rewardRp} Poin Riset setelah target
                  tuntas.
                </li>
              </ol>
            </Article>

            <Article no={4} title="Kewajiban PIHAK KEDUA">
              <ol className="mou-clauses">
                <li>
                  menjalankan relasi yang melayani koridor {fromName} – {toName} dan singgah di{' '}
                  {joinNames(contract.requiredStopStationIds.map(stationName))}, paling lambat{' '}
                  <strong>Hari ke-{activationDay}</strong>;
                </li>
                <li>
                  menjadwalkan minimal{' '}
                  <strong>{terms.minTripsPerDay} kali pulang-pergi per hari</strong>;
                </li>
                <li>
                  menjual tiket ekonomi paling mahal{' '}
                  <strong>{rp(terms.maxEconomyFare)}</strong>;
                </li>
                <li>
                  menjaga ketepatan waktu (OTP) perusahaan minimal{' '}
                  <strong>{terms.minOtpPercent}%</strong>;
                </li>
                {extraRequirements.length > 0 && (
                  <li>menyertakan {joinNames(extraRequirements)} dalam rangkaian;</li>
                )}
                <li>
                  menuntaskan{' '}
                  <strong>
                    {terms.targetTrips} perjalanan satu arah dalam {terms.contractDurationDays} hari
                  </strong>{' '}
                  sejak naskah ditandatangani.
                </li>
              </ol>
            </Article>

            <Article no={5} title="Hak dan Kewajiban PIHAK KESATU">
              <ol className="mou-clauses">
                <li>wajib membayar dana patungan pada saat naskah ditandatangani;</li>
                <li>wajib mencairkan subsidi setiap kali perjalanan yang sah tuntas;</li>
                <li>berhak menarik kembali dana patungan beserta denda sesuai Pasal 6.</li>
              </ol>
            </Article>

            <Article no={6} title="Sanksi">
              <p>
                Bila relasi tidak berjalan sampai batas Pasal 4 huruf a, atau target perjalanan tidak
                tercapai, PIHAK KEDUA wajib:
              </p>
              <ol className="mou-clauses">
                <li>
                  {terms.clawbackPct > 100 ? (
                    <>
                      mengembalikan seluruh dana patungan ditambah denda {terms.clawbackPct - 100}%, dengan
                      jumlah <strong>{rp(refund)}</strong>;
                    </>
                  ) : (
                    <>
                      mengembalikan {terms.clawbackPct}% dana patungan sebesar <strong>{rp(refund)}</strong>;
                    </>
                  )}
                </li>
                <li>menerima pengurangan {terms.breachRepPenalty} poin reputasi;</li>
                <li>menunggu {GOV_BREACH_COOLDOWN_DAYS} hari sebelum menerima surat MoU baru.</li>
              </ol>
            </Article>

            <Article no={7} title="Masa Berlaku Penawaran">
              <p>
                Penawaran ini gugur bila tidak ditandatangani sampai akhir{' '}
                <strong>Hari ke-{letter.expiresAtDay}</strong>.
              </p>
            </Article>

            <p className="mou-place">
              {head.city}, Hari ke-{isSigned ? (letter.closedAtDay ?? currentDay) : letter.issuedAtDay}
            </p>
            <div className="mou-signatures">
              <div className="mou-sign-block">
                <p>PIHAK KESATU</p>
                <div className="mou-sign-box">
                  <RoundStamp text={`${head.unit} ${head.city}`} tone="agency" fresh={false} />
                  <Signature name={`${contract.agency}-${head.signatoryTitle}`} fresh={false} />
                </div>
                <p>
                  <strong>{head.signatoryTitle}</strong>
                  <br />
                  {head.institution}
                </p>
              </div>
              <div className="mou-sign-block">
                <p>PIHAK KEDUA</p>
                <div className="mou-sign-box" ref={signBoxRef}>
                  {isSigned ? (
                    <>
                      <RoundStamp text={company} tone="company" fresh={signedNow} />
                      <Signature name={company} fresh={signedNow} />
                    </>
                  ) : (
                    <button
                      type="button"
                      className="mou-sign-here"
                      disabled={!isOpen || !canSign}
                      onClick={handleSign}
                    >
                      <PenLine size={16} aria-hidden="true" />
                      {isVoid ? 'Penawaran berakhir' : 'Tanda tangan di sini'}
                    </button>
                  )}
                </div>
                <p>
                  <strong>Direktur Utama</strong>
                  <br />
                  {company}
                </p>
              </div>
            </div>

            <p className="mou-disclaimer">
              Dokumen fiktif untuk permainan. Tidak dikeluarkan oleh instansi yang disebut.
            </p>
          </article>
        </div>

        <footer className="mou-actions">
          {isSigned ? (
            <>
              <span className="mou-action-note">
                {contract.status === 'active' && !contract.routeActivated
                  ? `Jalankan relasinya paling lambat Hari ${contract.activationDeadlineDay}`
                  : `${contract.completedTrips} dari ${contract.targetTrips} trip`}
              </span>
              <button type="button" className="game-btn" onClick={close}>
                Tutup
              </button>
              {contract.status === 'active' && !contract.routeActivated && (
                <button
                  type="button"
                  className="game-btn primary"
                  onClick={() => {
                    close();
                    openRouteBuilder(contract.fromId);
                  }}
                >
                  Buat relasi
                </button>
              )}
            </>
          ) : (
            <>
              {isOpen && (
                <span className="mou-action-note">
                  {cashShort > 0 ? (
                    <span className="is-short">Kas kurang {formatRupiahCompact(cashShort)}</span>
                  ) : canSign ? (
                    <>
                      Bayar <PriceTag amount={quote.playerPaidUnlockRp} tone="price" size="xs" />
                    </>
                  ) : (
                    <span className="is-short">{reason}</span>
                  )}
                </span>
              )}
              <button type="button" className="game-btn" onClick={close}>
                {isOpen ? 'Nanti saja' : 'Tutup'}
              </button>
              {isOpen && (
                <button
                  type="button"
                  className="game-btn primary"
                  disabled={!canSign}
                  onClick={handleSign}
                >
                  <PenLine size={15} aria-hidden="true" />
                  Tanda tangani
                </button>
              )}
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
