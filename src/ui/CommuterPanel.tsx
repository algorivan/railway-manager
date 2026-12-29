import { useState, useMemo } from 'react';
import { ArrowLeft, TrainFront, Zap, CheckCircle2 } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import type { GameState } from '../sim/types';
import { hasDepotAccess } from '../sim/facilities';
import {
  canResearch,
  cars,
  command,
  depotCapacity,
  enabled,
  formation,
  formationError,
  initialCommuter,
  initialDraft,
  inspect,
  installment,
  isModernCommuterSeries,
  missions,
  modern,
  net,
  path,
  phases,
  presets,
  quote,
  sandbox,
  series,
  serviceMinutes,
  stats,
  supply,
  templates,
  upkeep,
  type Car,
  type Draft,
  type Line,
  type Pattern,
  type Series,
} from '../sim/commuter';
import { StatusMark } from './Chips';
import { formatRupiahCompact as rp, formatRupiahExact as exact } from './format';
import { PriceTag } from './PriceTag';
import { RealTrainUnitSvg } from './RealTrainUnitSvg';
import '../styles/commuter.css';

const steps = ['Lintas', 'Depo', 'Armada', 'Jadwal', 'Tinjau'];
const time = (m: number) =>
  [Math.floor(m / 60) % 24, m % 60].map((n) => String(n).padStart(2, '0')).join(':');
const count = (x: number) => x.toLocaleString('id-ID');
const percent = (x: number, y: number) => (y ? Math.round((x / y) * 100) + '%' : '—');
type Send = (a: Parameters<typeof command>[1]) => boolean;

function StationPicker({
  g,
  value,
  change,
  label,
  optional = false,
  depot = false,
}: {
  g: GameState;
  value: string;
  change: (s: string) => void;
  label: string;
  optional?: boolean;
  depot?: boolean;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => change(e.target.value)}>
        {optional && <option value="">Otomatis</option>}
        {!optional && !value && <option value="">Pilih stasiun</option>}
        {Object.values(g.stations)
          .filter((s) => !s.isJunctionNode && (s.unlocked || s.id === value) && (!depot || hasDepotAccess(g, s.id)))
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
              {!s.unlocked ? ' · Terkunci' : ''}
            </option>
          ))}
      </select>
    </label>
  );
}
function TrainArt({ seriesKey = '205' }: { seriesKey?: Series }) {
  const meta = series[seriesKey] ?? series['205'];
  return (
    <div
      className="kl-art"
      style={{
        display: 'flex',
        flexWrap: 'nowrap',
        alignItems: 'flex-end',
        justifyContent: 'flex-start',
        gap: 0,
        padding: '10px 8px 6px',
        background: 'linear-gradient(180deg, rgba(14,116,144,0.06) 0%, rgba(15,23,42,0.04) 100%)',
        borderRadius: 10,
        border: '1px solid var(--rule-soft)',
        overflowX: 'auto',
        overflowY: 'hidden',
        maxWidth: '100%',
        minWidth: 0,
      }}
    >
      <RealTrainUnitSvg kind="loco" specId={meta.tcId} livery="modern" view="side-left" compact hideBadge />
      <RealTrainUnitSvg kind="coach" specId={meta.mId} livery="modern" view="consist" compact hideBadge />
      <RealTrainUnitSvg kind="loco" specId={meta.tcId} livery="modern" view="consist" compact hideBadge />
    </div>
  );
}

function Editor({
  g,
  send,
  editing,
  close,
}: {
  g: GameState;
  send: Send;
  editing?: Line;
  close: () => void;
}) {
  const [d, set] = useState<Draft>(
    () => editing?.config ?? { ...initialDraft(), manual: g.commuter?.guided === false },
  );
  const [step, go] = useState(editing ? 3 : 0);
  const change = (v: Partial<Draft>) => set((old) => ({ ...old, ...v }));
  const day = Math.floor(g.simTimeSec / 86400);
  const q = useMemo(
    () => inspect(g, d, editing?.id),
    [d, editing?.id, day, g.cash, g.segments, g.stations, g.commuter],
  );
  const timing = q.timing;
  const choose = (from: string, to: string, via: string) => {
    const depot = [from, to, ...Object.keys(g.commuter?.depots ?? {}), 'JAKK', 'YK'].find(
      (id) => hasDepotAccess(g, id) && (id === from || path(g, id, from)),
    );
    change({ from, to, via, depot: depot ?? '' });
  };
  const confirm = () => {
    if (send(editing ? { type: 'edit', id: editing.id, draft: d } : { type: 'launch', draft: d })) close();
  };
  return (
    <section
      className="kl-card"
      key={step}
      ref={(element) => {
        if (element && element.dataset.ready !== String(step)) {
          element.closest('.kl-scroll')?.scrollTo(0, 0);
          element.dataset.ready = String(step);
        }
      }}
    >
      <div className="kl-row">
        <b>
          {editing?.id ?? 'Layanan baru'} · {step + 1}/5
        </b>
        <button onClick={() => change({ manual: !d.manual })}>
          {d.manual ? 'Beralih ke terpandu' : 'Kelola manual'}
        </button>
      </div>
      <div className="kl-steps">
        {steps.map((t, i) => (
          <span key={t} aria-current={i === step ? 'step' : undefined}>
            {t}
          </span>
        ))}
      </div>
      {step === 0 && (
        <>
          <h2>Pilih wilayah operasi</h2>
          {templates.map(([a, b, v], i) => {
            const p = path(g, a, b, v);
            const isLoop = a === b;
            const viaName = v ? g.stations[v]?.name ?? v : '';
            const diffLabels = ['Mudah', 'Menengah', 'Mudah', 'Menengah', 'Menantang'];
            return (
              <button
                key={`${a}-${b}-${v}`}
                className="kl-option"
                aria-pressed={a === d.from && b === d.to && v === d.via}
                onClick={() => choose(a, b, v)}
              >
                <strong>
                  {isLoop
                    ? `${g.stations[a]?.name} ↻ ${g.stations[b]?.name} (Lingkar via ${viaName})`
                    : `${g.stations[a]?.name} → ${g.stations[b]?.name}${viaName ? ` (via ${viaName})` : ''}`}
                </strong>
                <small>
                  {p
                    ? p.km +
                      ' km · ' +
                      p.stations.length +
                      ' stasiun · ' +
                      (diffLabels[i] ?? 'Menengah')
                    : 'Buka rel, semua stasiun dan LAA terlebih dahulu'}
                </small>
              </button>
            );
          })}
          <details open={d.manual}>
            <summary>Susun lintas sendiri</summary>
            <div className="kl-grid">
              <StationPicker g={g} value={d.from} change={(v) => choose(v, d.to, d.via)} label="Dari" />
              <StationPicker g={g} value={d.to} change={(v) => choose(d.from, v, d.via)} label="Tujuan" />
              <StationPicker
                g={g}
                value={d.via}
                change={(v) => choose(d.from, d.to, v)}
                label="Melalui"
                optional
              />
            </div>
          </details>
          {q.p ? (
            <p className="kl-ok"><StatusMark ok /> LAA tersambung · {q.p.stations.join(' → ')}</p>
          ) : (
            <p className="kl-warn">Belum ada jalur listrik yang dapat dilalui.</p>
          )}
        </>
      )}
      {step === 1 && (
        <>
          <h2>Siapkan depo induk</h2>
          <p>Depo menyimpan dan merawat KRL. Pilih lokasi dengan akses listrik ke titik awal perjalanan.</p>
          <StationPicker g={g} value={d.depot} change={(v) => change({ depot: v })} label="Depo KRL" depot />
          <p>
            {g.commuter?.depots[d.depot]
              ? 'Menggunakan depo yang tersedia.'
              : Object.keys(g.commuter?.depots ?? {}).length
                ? <>Depo baru <PriceTag amount={12e9} size="xs" /></>
                : 'Depo pertama termasuk dalam riset · 4 rangkaian'}
          </p>
          {q.errors
            .filter((e) => e.includes('depo'))
            .map((e) => (
              <p className="kl-warn" key={e}>
                {e}
              </p>
            ))}
        </>
      )}
      {step === 2 && (
        <>
          <h2>Siapkan rangkaian</h2>
          {editing && (
            <p>
              Jeda keberangkatan dan tunggu rangkaian kembali sebelum menambah armada atau mengubah formasi.
            </p>
          )}
          <TrainArt seriesKey={d.series} />
          <div className="kl-grid">
            <label>
              Seri
              <select
                value={d.series}
                onChange={(e) => {
                  const nextSeries = e.target.value as Series;
                  const defaultLen = series[nextSeries].lengths.includes(8)
                    ? 8
                    : series[nextSeries].lengths[0];
                  change({ series: nextSeries, cars: formation(defaultLen) });
                }}
              >
                {(Object.keys(series) as Series[]).map((s) => (
                  <option key={s} disabled={isModernCommuterSeries(s) && !modern(g)}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Kereta per rangkaian
              <select value={d.cars.length} onChange={(e) => change({ cars: formation(+e.target.value) })}>
                {series[d.series].lengths.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <label>
              Jumlah rangkaian
              <select value={d.units} onChange={(e) => change({ units: +e.target.value })}>
                {Array.from({ length: 20 }, (_, i) => (
                  <option key={i}>{i + 1}</option>
                ))}
              </select>
            </label>
          </div>
          <p>
            {count(q.cap)} penumpang per rangkaian · {d.cars.length * 20} m · {series[d.series].speed} km/jam
          </p>
          <strong>Armada <PriceTag amount={q.purchase} /></strong>
          <details open={d.manual}>
            <summary>Susunan teknis</summary>
            <p>
              T = kereta penumpang, M = penggerak, c = kabin, p = pantograf pengambil listrik. Setiap
              rangkaian memakai satu seri.
            </p>
            <div className="kl-cars">
              {d.cars.map((c, i) => (
                <label key={i}>
                  {i + 1}
                  <select
                    aria-label={'Kereta ' + (i + 1)}
                    value={c}
                    onChange={(e) =>
                      change({ cars: d.cars.map((x, j) => (i === j ? (e.target.value as Car) : x)) })
                    }
                  >
                    {cars.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <button onClick={() => change({ cars: formation(d.cars.length) })}>
              Pulihkan formasi standar
            </button>
          </details>
          {q.errors
            .filter((e) => !e.includes('jadwal') && !e.includes('Jadwal'))
            .map((e) => (
              <p key={e} className="kl-warn">
                {e}
              </p>
            ))}
          {formationError(d.series, d.cars) && (
            <button onClick={() => change({ cars: formation(d.cars.length) })}>Perbaiki otomatis</button>
          )}
          {!formationError(d.series, d.cars) && <p className="kl-ok"><StatusMark ok /> Susunan valid</p>}
        </>
      )}
      {step === 3 && (
        <>
          <h2>Pilih pola layanan</h2>
          <div className="kl-row">
            {Object.keys(presets).map((x) => (
              <button
                key={x}
                aria-pressed={d.pattern === x && !d.minutes.length}
                onClick={() => change({ pattern: x as Pattern, minutes: [] })}
              >
                {x}
              </button>
            ))}
          </div>
          <p>
            Jam sibuk 06.00–09.00 dan 16.00–19.00. Jadwal otomatis menyesuaikan jumlah armada dan waktu balik.
          </p>
          {timing && (
            <>
              <strong>
                {timing.departures.length} PP/hari · {timing.round} menit per PP
              </strong>
              <p>
                Jarak minimum {timing.minimum} menit.{' '}
                {timing.skipped > 0 && timing.skipped + ' slot tidak muat.'}
              </p>
              <details open={d.manual || !!d.minutes.length}>
                <summary>Jam keberangkatan dari {d.from}</summary>
                <p>{timing.departures.map(time).join(' · ')}</p>
                {!d.minutes.length ? (
                  <button
                    onClick={() =>
                      change({
                        minutes: timing.departures.length ? timing.departures : serviceMinutes(d.pattern),
                      })
                    }
                  >
                    Atur jam satu per satu
                  </button>
                ) : (
                  <>
                    <div className="kl-times">
                      {d.minutes.map((m, i) => (
                        <div key={i}>
                          <input
                            type="time"
                            aria-label={'PP ' + (i + 1)}
                            value={time(m)}
                            onChange={(e) => {
                              const [h, min] = e.target.value.split(':').map(Number);
                              if (Number.isFinite(min))
                                change({ minutes: d.minutes.map((v, j) => (i === j ? h * 60 + min : v)) });
                            }}
                          />
                          <button
                            aria-label={'Hapus PP ' + (i + 1)}
                            onClick={() => change({ minutes: d.minutes.filter((_, j) => j !== i) })}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      onClick={() =>
                        change({
                          minutes: [...d.minutes, Math.min(1439, Math.max(...d.minutes) + timing.round)],
                        })
                      }
                    >
                      + PP
                    </button>
                    <button onClick={() => change({ minutes: timing.departures })}>Sesuaikan otomatis</button>
                  </>
                )}
              </details>
            </>
          )}
          <label>
            <input
              type="checkbox"
              checked={d.autoService}
              onChange={(e) => change({ autoService: e.target.checked })}
            />{' '}
            Jadwalkan servis otomatis
          </label>
          {q.errors.map((e) => (
            <p key={e} className="kl-warn">
              {e}
            </p>
          ))}
        </>
      )}
      {step === 4 && (
        <>
          <h2>
            {d.from} → {d.to}
          </h2>
          <p>
            {q.p?.km} km · {d.units} × KRL {d.series} · {d.cars.length} kereta · {timing?.departures.length}{' '}
            PP/hari
          </p>
          <div className="kl-grid">
            {[
              ['Investasi', <PriceTag amount={q.cost} total plain />],
              ['Kas tersisa', <PriceTag amount={g.cash - q.cost} total plain />],
              ['Biaya per hari', <PriceTag amount={q.dailyCost} total plain />],
              ['Laba layanan per hari', <PriceTag amount={q.profit} total plain />],
            ].map(([k, v]) => (
              <div key={String(k)}>
                <small>{k}</small>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <p>
            Estimasi {count(q.passengers)} penumpang per hari. Tarif ujung ke ujung {exact(q.fares.fare)} dan
            subsidi {exact(q.fares.subsidy)} per penumpang tiba.
          </p>
          {q.profit > 0 && q.cost > 0 && (
            <p>Estimasi balik modal {(q.cost / q.profit).toFixed(1)} hari simulasi.</p>
          )}
          <small>
            Estimasi satu hari tanpa gangguan atau antrean KA reguler. Biaya jaringan bersama dan utang
            dihitung terpisah.
          </small>
          {[...q.errors, ...q.warnings].map((e) => (
            <p className="kl-warn" key={e}>
              {e}
            </p>
          ))}
          {!q.errors.length && (
            <p className="kl-ok">
              <CheckCircle2 size={14} /> Listrik, formasi, peron, depo dan rotasi siap.
            </p>
          )}
        </>
      )}
      <div className="kl-row kl-actions">
        <button onClick={() => (step === (editing ? 2 : 0) ? close() : go(step - 1))}>
          {step === (editing ? 2 : 0) ? 'Batal' : editing && step === 3 ? 'Ubah armada' : 'Kembali'}
        </button>
        {step === 4 ? (
          <button className="kl-main" disabled={!!q.errors.length} onClick={confirm}>
            {editing ? 'Simpan perubahan' : 'Mulai Operasional KRL'}
          </button>
        ) : (
          <button className="kl-main" disabled={!q.p && step === 0} onClick={() => go(step + 1)}>
            Lanjut →
          </button>
        )}
      </div>
    </section>
  );
}

function Projects({ g, send }: { g: GameState; send: Send }) {
  const c = g.commuter ?? initialCommuter(),
    t = stats(c);
  const [from, a] = useState(''),
    [to, b] = useState(''),
    [via, v] = useState('');
  const p = quote(g, from, to, via);
  const national = c.national || sandbox(g);
  return (
    <>
      <section className="kl-card">
        <h2>
          <Zap size={18} /> Elektrifikasi nasional
        </h2>
        <button aria-pressed={c.showElectric} onClick={() => send({ type: 'layer' })}>
          {c.showElectric ? 'Sembunyikan' : 'Tampilkan'} LAA di peta
        </button>
        <p>Garis hijau menunjukkan LAA aktif. Garis jingga menandai proyek yang belum selesai.</p>
        {!national ? (
          <>
            <p>
              Selesaikan {count(t.trips)}/250 perjalanan, antar {count(t.pax)}/150.000 penumpang, dan
              pertahankan ketepatan waktu 85% selama {c.streak}/7 hari berturut-turut.
            </p>
            <button disabled={!canResearch(g, c)} onClick={() => send({ type: 'research' })}>
              Riset <PriceTag amount={25e9} size="xs" /> + 250 RP
            </button>
          </>
        ) : (
          <>
            <div className="kl-grid">
              <StationPicker g={g} value={from} change={a} label="Awal" />
              <StationPicker g={g} value={to} change={b} label="Akhir" />
              <StationPicker g={g} value={via} change={v} label="Melalui" optional />
            </div>
            {p ? (
              <>
                <p>
                  {p.km} km · {p.substations} gardu · {p.days} hari <PriceTag amount={p.cost} size="xs" />
                </p>
                <small>{p.segments.map((id) => g.segments[id].name).join(' · ')}</small>
                <ol>
                  {phases.map((name, i) => (
                    <li key={name}>
                      {name} <PriceTag amount={installment({ ...p, stage: i })} size="xs" />
                    </li>
                  ))}
                </ol>
                <button
                  className="kl-main"
                  disabled={
                    g.cash < installment(p) ||
                    c.projects.filter((x) => x.stage < 5).length >= (c.parallel || sandbox(g) ? 2 : 1)
                  }
                  onClick={() => send({ type: 'build', from, to, via })}
                >
                  Bayar survei <PriceTag amount={installment(p)} size="xs" />
                </button>
              </>
            ) : (
              <p>Pilih lintas aktif yang masih memerlukan LAA dan belum dikerjakan.</p>
            )}
            <p>Setiap tahap menunggu pembayaran Anda. Kecepatan dibatasi 40 km/jam selama pemasangan LAA.</p>
            {!c.parallel && (
              <details>
                <summary>Riset persinyalan dan proyek paralel</summary>
                <p>
                  3 relasi aktif dan 500.000 penumpang membuka 2 proyek bersamaan dan jarak minimum 5 menit di
                  jalur ganda.
                </p>
                <button onClick={() => send({ type: 'parallel' })}>
                  Riset <PriceTag amount={15e9} size="xs" /> {sandbox(g) ? '' : '+ 100 RP'}
                </button>
              </details>
            )}
          </>
        )}
      </section>
      {c.projects.map((x, i) => (
        <section key={i} className="kl-card">
          <h3>
            {g.segments[x.segments[0]].name} · {x.km} km
          </h3>
          <progress value={x.stage} max={5} />
          <p>
            {phases[x.stage] ?? 'Listrik aktif'}{' '}
            {x.finish > 0 && ' · ' + Math.ceil((x.finish - g.simTimeSec) / 3600) + ' jam tersisa'}
          </p>
          {x.stage < 5 && !x.finish && (
            <button disabled={g.cash < installment(x)} onClick={() => send({ type: 'pay', index: i })}>
              Bayar tahap berikut <PriceTag amount={installment(x)} size="xs" />
            </button>
          )}
        </section>
      ))}
    </>
  );
}

export function CommuterPanel() {
  const g = useGameStore((s) => s.game),
    panel = useGameStore((s) => s.setActivePanel),
    dispatch = useGameStore((s) => s.commuterAction);
  const [view, open] = useState<'home' | 'editor' | 'projects' | 'guide'>('home');
  const [editing, edit] = useState(''),
    [error, report] = useState('');
  if (!g) return null;
  const c = g.commuter ?? initialCommuter(),
    t = stats(c);
  const send: Send = (a) => {
    const ok = dispatch(a);
    report(ok ? '' : 'Belum bisa dilakukan. Periksa kas, syarat riset, dan ketersediaan fasilitas.');
    return ok;
  };
  const launch = (manual: boolean) => {
    if (send({ type: 'preferences', guided: !manual })) {
      edit('');
      open('editor');
    }
  };
  const active = c.lines.find((l) => l.id === editing);
  return (
    <div className="fullpage-workspace kl" role="region" aria-label="Commuter Line">
      <div className="fullpage-panel">
        <header className="panel-header">
          <div className="panel-title">
            <button className="fullpage-back-btn" onClick={() => panel(null)}>
              <ArrowLeft size={15} /> Peta
            </button>
            <TrainFront size={17} /> Commuter Line
          </div>
          <button className="panel-close" aria-label="Tutup KRL" onClick={() => panel(null)}>
            ×
          </button>
        </header>
        <nav className="panel-tabs">
          {(['home', 'projects', 'guide'] as const).map((key, i) => (
            <button
              key={key}
              className={'tab-btn ' + (key === view ? 'active' : '')}
              onClick={() => {
                report('');
                open(key);
              }}
            >
              {['Operasi', 'Proyek LAA', 'Panduan'][i]}
            </button>
          ))}
        </nav>
        <div className="kl-scroll">
          <main key={view}>
            {error && (
              <p role="alert" className="kl-warn">
                {error}
              </p>
            )}
            {view === 'guide' ? (
              <section className="kl-card">
                <h2>KRL dalam lima langkah</h2>
                <ol>
                  <li>
                    Pilih lintas berlistrik. Lintas Layang Jakarta Kota – Gambir – Manggarai atau Lingkar Manggarai via Kampung Bandan cocok untuk mulai.
                  </li>
                  <li>Pilih depo untuk menyimpan dan merawat armada.</li>
                  <li>
                    Gunakan seri 205 dengan 8 kereta. Setiap kereta menampung 48 orang duduk dan 112 berdiri.
                  </li>
                  <li>Gunakan jadwal Seimbang. Satu PP adalah perjalanan pergi dan pulang.</li>
                  <li>
                    Periksa biaya dan kas, lalu konfirmasi. Kembali sebelum konfirmasi tidak mengurangi kas.
                  </li>
                </ol>
                <h3>Misi Commuter Line</h3>
                <ol>
                  {missions.map(([title, rp], i) => (
                    <li key={title}>
                      <StatusMark ok={c.awards.includes(i)} />{' '}
                      {title} {rp > 0 ? ' · +' + rp + ' RP' : ''}
                    </li>
                  ))}
                </ol>
                <h3>Membaca laporan</h3>
                <p>
                  Keterisian membandingkan jumlah penumpang dengan kapasitas di setiap petak. Di atas 85%,
                  pertimbangkan lebih banyak perjalanan. Di bawah 35%, kurangi jadwal sepi.
                </p>
                <p>
                  Tarif tetap Rp3.000 hingga 25 km, lalu naik Rp1.000 tiap tambahan 10 km. Subsidi mulai
                  Rp3.500 dan naik Rp500 hingga Rp8.000. Pembukuan mencakup tujuh hari komersial per hari
                  simulasi.
                </p>
                <p>
                  LAA adalah kabel listrik di atas rel. Gardu memasok listrik untuk kereta yang berakselerasi.
                  Tambah kapasitas jika kereta sering melambat.
                </p>
                <p>
                  Seri Generasi Baru terbuka setelah 100 perjalanan dan 50.000 penumpang. Pantau syarat riset
                  nasional di Proyek LAA.
                </p>
                {enabled(g) && <button onClick={() => launch(false)}>Ulangi panduan operasi</button>}
              </section>
            ) : !enabled(g) ? (
              <section className="kl-card">
                <TrainArt />
                <h2>Era baru transportasi massal</h2>
                <p>
                  Selesaikan Stasiun Transit dan Engineering LAA, kemudian buka Commuter & LAA Tier 4 di R&D.
                </p>
                <button className="kl-main" onClick={() => panel('research')}>
                  Buka R&D
                </button>
              </section>
            ) : view === 'projects' ? (
              <Projects g={g} send={send} />
            ) : view === 'editor' ? (
              <Editor g={g} editing={active} send={send} close={() => open('home')} />
            ) : (
              <>
                <section className="kl-card kl-hero">
                  <small>COMMUTER LINE</small>
                  <h2>{c.lines.length ? 'Pusat operasi' : 'Selamat datang di Commuter Line!'}</h2>
                  {!c.lines.length && (
                    <>
                      <TrainArt />
                      <p>
                        Mulai dengan satu rangkaian. Kami akan membantu memilih jalur, menyiapkan depo, dan
                        menyusun jadwal perdana.
                      </p>
                    </>
                  )}
                  <div className="kl-row">
                    <button className="kl-main" onClick={() => launch(!c.guided)}>
                      {c.lines.length ? '+ Layanan baru' : c.guided ? 'Mulai KRL Pertama' : 'Mulai manual'}
                    </button>
                    <button onClick={() => launch(c.guided)}>
                      {c.guided ? 'Kelola manual' : 'Mode terpandu'}
                    </button>
                    {!c.lines.length && <button onClick={() => panel(null)}>Nanti</button>}
                  </div>
                </section>
                {c.lines.length > 0 && (
                  <section className="kl-card">
                    <h3>Jaringan · {count(t.trips)} perjalanan</h3>
                    <p>
                      {count(t.pax)} penumpang tiba · {percent(t.onTime, t.trips)} tepat waktu · biaya tetap
                      depo dan gardu <PriceTag amount={upkeep(c)} suffix="per hari" total size="xs" />
                    </p>
                    <p>
                      {t.trips < 1
                        ? 'Tunggu jadwal pertama. KRL berangkat otomatis.'
                        : t.trips < 10
                          ? 'Periksa keterisian setelah jam sibuk.'
                          : t.trips < 25
                            ? 'Coba sesuaikan jam sibuk di pengaturan jadwal.'
                            : 'Pantau kesiapan servis dan kapasitas depo.'}
                    </p>
                    <details>
                      <summary>Inventaris kereta lepas</summary>
                      <p>
                        Kereta yang dilepas digunakan kembali saat menyusun seri yang sama di depo ini. Jeda
                        keberangkatan sebelum mengganti formasi.
                      </p>
                      {Object.entries(c.inventory)
                        .filter(([, n]) => n > 0)
                        .map(([id, n]) => (
                          <p key={id}>
                            {id.split('/').join(' · ')} × {n}
                          </p>
                        ))}
                    </details>
                    {Object.entries(c.depots).map(([id, level]) => (
                      <div key={id} className="kl-row">
                        <b>
                          Depo {id} · {depotCapacity[level]} rangkaian
                        </b>
                        {level < 3 && (
                          <button
                            disabled={g.cash < (level === 1 ? 25 : 45) * 1e9}
                            onClick={() => send({ type: 'upgrade', depot: id })}
                          >
                            Tingkatkan · Rp{level === 1 ? 25 : 45} miliar
                          </button>
                        )}
                      </div>
                    ))}
                  </section>
                )}
                {c.lines.map((l) => {
                  const f = l.today,
                    d = l.config;
                  return (
                    <section className="kl-card" key={l.id}>
                      <small>
                        {l.id} · {l.km} km · {l.departures.length} PP
                      </small>
                      <h2>
                        {d.from} → {d.to}
                      </h2>
                      <p>
                        {l.paused ? 'Keberangkatan dijeda' : 'Berikutnya ' + time(Math.floor(l.next / 60))} ·{' '}
                        {l.fleet.length} × Seri {d.series}
                      </p>
                      <div className="kl-grid">
                        {[
                          ['Tiba hari ini', count(f.pax)],
                          ['Keterisian', percent(f.load, f.capacity)],
                          ['Tepat waktu', percent(f.onTime, f.trips)],
                          ['Laba berjalan', <PriceTag amount={net(f)} total plain />],
                          [
                            'Armada tersedia',
                            l.fleet.filter(
                              (u) => !!u.run || (u.serviceUntil <= g.simTimeSec && u.km < u.nextService),
                            ).length +
                              '/' +
                              l.fleet.length,
                          ],
                          [
                            'Suplai listrik',
                            l.fleet.some((u) => u.run?.hold === 'Daya gardu terbatas')
                              ? 'Terbatas'
                              : 'Normal',
                          ],
                        ].map(([a, b]) => (
                          <div key={String(a)}>
                            <small>{a}</small>
                            <strong>{b}</strong>
                          </div>
                        ))}
                      </div>
                      {l.fleet.some((u) => u.run?.hold === 'Daya gardu terbatas') && (
                        <p className="kl-warn">
                          Daya terbatas. Periksa gardu di Analisis lanjutan atau renggangkan jadwal.
                        </p>
                      )}
                      {f.capacity > 0 && f.load / f.capacity > 0.85 ? (
                        <p className="kl-warn">Kereta padat. Tambahkan keberangkatan saat jam sibuk.</p>
                      ) : l.last.trips > 0 && net(l.last) < 0 ? (
                        <p className="kl-warn">Kemarin rugi. Coba jadwal Hemat dan periksa proyeksinya.</p>
                      ) : null}
                      <div className="kl-row">
                        <button
                          onClick={() => {
                            edit(l.id);
                            open('editor');
                          }}
                        >
                          Atur jadwal
                        </button>
                        <button onClick={() => send({ type: 'pause', id: l.id })}>
                          {l.paused ? 'Lanjutkan' : 'Jeda keberangkatan'}
                        </button>
                      </div>
                      <details>
                        <summary>Armada dan perawatan</summary>
                        <p>Untuk mengubah formasi, jeda layanan lalu buka Atur jadwal → Ubah armada.</p>
                        <p>
                          {d.cars.join(' — ')} · {d.autoService ? 'Servis otomatis' : 'Servis manual'}
                        </p>
                        {l.fleet.map((u, i) => (
                          <p key={i}>
                            #{i + 1} · {count(u.km)} km ·{' '}
                            {u.run
                              ? (u.run.hold ??
                                l.stations[u.run.index] +
                                  (u.run.moving ? ' → ' + l.stations[u.run.index + u.run.dir] : ''))
                              : u.serviceUntil > g.simTimeSec
                                ? 'Persiapan atau servis'
                                : u.km >= u.nextService
                                  ? 'Perlu servis'
                                  : 'Siap'}{' '}
                            {u.km >= u.nextService && !u.run && (
                              <button onClick={() => send({ type: 'service', id: l.id, index: i })}>
                                Servis
                              </button>
                            )}
                          </p>
                        ))}
                      </details>
                      <details>
                        <summary>Analisis lanjutan</summary>
                        <p>
                          Tiket {rp(f.ticket)} · Subsidi {rp(f.subsidy)} · Listrik {rp(f.power)} · Akses rel{' '}
                          {rp(f.tac)} · Perawatan dan layanan stasiun {rp(f.service)}
                        </p>
                        <p>
                          Laba kemarin setelah kru {rp(net(l.last))}. Biaya infrastruktur dibukukan terpisah.
                        </p>
                        <p>
                          Servis berkala setiap 5.000 km. Biaya layanan per kereta mencakup persiapan
                          Rp680.000 per perjalanan satu arah dan Rp35.000 per petak per hari komersial.
                        </p>
                        <p>{l.departures.map(time).join(' · ')}</p>
                        {l.segments.map((id) => (
                          <div key={id} className="kl-row">
                            <span>
                              {g.segments[id].name} · daya {supply(g, c, id).load}/{supply(g, c, id).capacity}{' '}
                              KRL
                            </span>
                            <button
                              disabled={g.cash < 15e9}
                              onClick={() => send({ type: 'power', segment: id })}
                            >
                              +2 <PriceTag amount={15e9} size="xs" />
                            </button>
                          </div>
                        ))}
                      </details>
                    </section>
                  );
                })}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
