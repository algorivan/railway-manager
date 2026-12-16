import { CheckCircle2, FileText, Lock, Truck, Wand2 } from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  FREIGHT_COMMODITY_CATALOG,
  FREIGHT_TERMINAL_LEVELS,
  calculateFreightTariffElasticity,
  getFreightMarketBenchmarkRate,
  getFreightTerminalUpgradeInfo,
  getStationFreightProfile,
  getStationFreightTerminal,
} from '../sim/freight';
import { isExpansionUnlocked, isIntermodalLv3Unlocked } from '../sim/researchTree';
import type { FreightCommodityId, GameState, Route } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { formatRupiahCompact } from './format';
import { FreightCommodityIcon, FreightTerminalIcon } from './FreightIcons';

const COMMODITY_ORDER: FreightCommodityId[] = [
  'container',
  'parcel',
  'cement_bag',
  'fuel_bbm',
  'coal',
  'steel',
];

function TerminalQuickCard({
  game,
  stationId,
  roleLabel,
}: {
  game: GameState;
  stationId: string;
  roleLabel: string;
}) {
  const buildOrUpgradeFreightTerminal = useGameStore((s) => s.buildOrUpgradeFreightTerminal);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const station = game.stations[stationId];
  if (!station) return null;
  const ft = getStationFreightTerminal(game, stationId);
  const cfg = FREIGHT_TERMINAL_LEVELS[ft.level];
  const nextLv = ft.level < 3 ? ((ft.level + 1) as 1 | 2 | 3) : null;
  const cost = getFreightTerminalUpgradeInfo(game, stationId).costRp;
  const needsLv3Rd = nextLv === 3 && !isIntermodalLv3Unlocked(game);

  return (
    <div
      style={{
        padding: '6px 8px',
        borderRadius: 7,
        background: ft.level >= 1 ? 'rgba(217,119,6,0.08)' : 'rgba(220,38,38,0.07)',
        border: `1px solid ${ft.level >= 1 ? '#d97706' : 'var(--vermilion)'}`,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 6,
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 10, fontWeight: 800, color: ft.level >= 1 ? '#b45309' : 'var(--vermilion)' }}>
          {roleLabel}: {station.code} ({ft.level >= 1 ? `Terminal Lv ${ft.level}` : 'Belum Ada Terminal'})
        </div>
        <div className="mono" style={{ fontSize: 8.8, color: 'var(--muted)' }}>
          {ft.level >= 1
            ? `${cfg.shortLabel} · ${cfg.slots} slot · maks ${cfg.sidingLengthM}m`
            : 'Wajib bangun Terminal Barang Lv 1 agar KA Barang bisa bongkar muat'}
        </div>
      </div>
      {nextLv &&
        (needsLv3Rd ? (
          <button
            type="button"
            className="game-btn"
            style={{ padding: '3px 7px', fontSize: 9, flexShrink: 0 }}
            onClick={() => {
              sfx.click();
              setActivePanel('research');
            }}
          >
            <Lock size={9} /> R&amp;D Lv 3
          </button>
        ) : (
          <button
            type="button"
            className={`game-btn ${ft.level === 0 ? 'primary' : ''}`}
            style={{ padding: '3px 7px', fontSize: 9, flexShrink: 0 }}
            disabled={game.cash < cost}
            onClick={() => {
              sfx.click();
              buildOrUpgradeFreightTerminal(stationId);
            }}
          >
            {ft.level === 0 ? 'Bangun Lv 1' : `Upgrade Lv ${nextLv}`} ({formatRupiahCompact(cost)})
          </button>
        ))}
    </div>
  );
}

export function FreightRouteBuilderSection({
  game,
  fromId,
  toId,
  distanceKm,
  commodityId,
  onChangeCommodity,
  ratePerTonKm,
  onChangeRatePerTonKm,
  linkedContractId,
  onChangeLinkedContractId,
}: {
  game: GameState;
  fromId: string;
  toId: string;
  distanceKm: number;
  commodityId: FreightCommodityId;
  onChangeCommodity: (id: FreightCommodityId) => void;
  ratePerTonKm: number;
  onChangeRatePerTonKm: (rate: number) => void;
  linkedContractId: string;
  onChangeLinkedContractId: (id: string) => void;
}) {
  const fromSt = game.stations[fromId];
  const toSt = game.stations[toId];
  const comm = FREIGHT_COMMODITY_CATALOG[commodityId];
  const benchmark = getFreightMarketBenchmarkRate(commodityId, Math.max(20, distanceKm));
  const elasticity = calculateFreightTariffElasticity(ratePerTonKm, benchmark);
  const fromProf = fromSt ? getStationFreightProfile(fromSt) : null;
  const toProf = toSt ? getStationFreightProfile(toSt) : null;
  const dirSupply =
    Math.min(
      fromProf?.dailyTonsByCommodity[commodityId] ?? 120,
      toProf?.dailyTonsByCommodity[commodityId] ?? 120
    ) * 2;
  const activeContracts = Object.values(game.freightContracts ?? {}).filter(
    (c) => c.status === 'active' && c.commodityId === commodityId
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div>
        <label style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
          KOMODITAS KARGO
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
          {COMMODITY_ORDER.map((cid) => {
            const spec = FREIGHT_COMMODITY_CATALOG[cid];
            const active = commodityId === cid;
            return (
              <button
                key={cid}
                type="button"
                className={`game-btn ${active ? 'primary' : ''}`}
                style={{
                  justifyContent: 'flex-start',
                  padding: '5px 7px',
                  fontSize: 10,
                  gap: 5,
                }}
                onClick={() => {
                  sfx.click();
                  onChangeCommodity(cid);
                  const nextBench = getFreightMarketBenchmarkRate(
                    cid,
                    Math.max(20, distanceKm)
                  );
                  onChangeRatePerTonKm(nextBench);
                }}
              >
                <FreightCommodityIcon commodityId={cid} size={14} />
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {spec.shortName}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mono" style={{ fontSize: 9.2, color: 'var(--muted)', marginTop: 3 }}>
          {comm.name} · Gerbong: {comm.compatibleWagonIds.join(' / ')}
        </div>
      </div>

      {/* Origin & Destination Freight Terminal Quick Builder */}
      <div style={{ display: 'grid', gap: 5 }}>
        <TerminalQuickCard game={game} stationId={fromId} roleLabel="Asal" />
        <TerminalQuickCard game={game} stationId={toId} roleLabel="Tujuan" />
      </div>

      {/* Freight Tariff per ton-km + Trucking Competition Elasticity */}
      <div className="ops-inset" style={{ display: 'grid', gap: 5 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)' }}>
            TARIF ANGKUTAN (Rp / ton-km)
          </span>
          <button
            type="button"
            className="game-btn"
            style={{ padding: '2px 6px', fontSize: 9.2 }}
            onClick={() => {
              sfx.click();
              onChangeRatePerTonKm(benchmark);
            }}
          >
            <Wand2 size={10} /> Pasar Rp {benchmark.toLocaleString('id-ID')}
          </button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            type="number"
            className="game-input mono"
            style={{ width: 120, padding: '4px 7px', fontSize: 11.5 }}
            min={150}
            max={4500}
            step={25}
            value={ratePerTonKm}
            onChange={(e) => onChangeRatePerTonKm(Math.max(150, Math.round(Number(e.target.value) || benchmark)))}
          />
          <div className="mono" style={{ fontSize: 9.5, color: elasticity >= 0.9 ? 'var(--emerald)' : elasticity >= 0.65 ? 'var(--amber)' : 'var(--vermilion)' }}>
            <Truck size={11} style={{ verticalAlign: 'middle', marginRight: 3 }} />
            Daya Saing Truk: <strong>{Math.round(elasticity * 100)}%</strong> · Est. {dirSupply} ton/hr
          </div>
        </div>
      </div>

      {/* Optional Link to Active B2B Freight Contract */}
      {activeContracts.length > 0 && (
        <div>
          <label style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)', display: 'block', marginBottom: 3 }}>
            TAUTKAN KONTRAK B2B (OPSIONAL)
          </label>
          <select
            className="game-input"
            style={{ fontSize: 10.5, padding: '5px 8px' }}
            value={linkedContractId}
            onChange={(e) => onChangeLinkedContractId(e.target.value)}
          >
            <option value="">Otomatis (Pasar Harian + Kontrak Cocok)</option>
            {activeContracts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title} ({Math.round(c.deliveredTons)}/{c.targetTons}t)
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}

export function FreightRouteDetailCard({
  game,
  route,
}: {
  game: GameState;
  route: Route;
}) {
  const updateRouteFreightTariff = useGameStore((s) => s.updateRouteFreightTariff);
  const commodityId: FreightCommodityId = route.commodityId ?? 'container';
  const comm = FREIGHT_COMMODITY_CATALOG[commodityId];
  const originId = route.stationIds[0];
  const destId = route.stationIds[route.stationIds.length - 1];
  const benchmark = getFreightMarketBenchmarkRate(
    commodityId,
    Math.max(20, route.totalDistanceKm)
  );
  const currentRate = route.freightTariffPerTonKm ?? benchmark;
  const elasticity = calculateFreightTariffElasticity(currentRate, benchmark);

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div
        style={{
          padding: '7px 9px',
          borderRadius: 8,
          background: 'rgba(217,119,6,0.09)',
          border: '1.5px solid #d97706',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <FreightCommodityIcon commodityId={commodityId} size={18} />
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 800, color: '#b45309' }}>
              KA BARANG · {comm.name}
            </div>
            <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
              Gerbong cocok: {comm.compatibleWagonIds.join(', ')} · Terkirim hari ini:{' '}
              <strong>{Math.round(route.todayCargoTons ?? 0).toLocaleString('id-ID')}t</strong> (Total:{' '}
              {Math.round(route.totalCargoTons ?? 0).toLocaleString('id-ID')}t)
            </div>
          </div>
        </div>
        <span className="badge-tag mono" style={{ background: '#b45309', color: '#fff', fontSize: 9 }}>
          Rp {currentRate.toLocaleString('id-ID')}/ton-km
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        <TerminalQuickCard game={game} stationId={originId} roleLabel="Asal" />
        <TerminalQuickCard game={game} stationId={destId} roleLabel="Tujuan" />
      </div>

      <div className="ops-inset" style={{ display: 'grid', gap: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--muted)' }}>
            ATUR TARIF KARGO (Rp / ton-km)
          </span>
          <button
            type="button"
            className="game-btn"
            style={{ padding: '2px 7px', fontSize: 9.5 }}
            onClick={() => {
              sfx.click();
              updateRouteFreightTariff(route.id, benchmark);
            }}
          >
            <Wand2 size={10} /> Tarif Pasar (Rp {benchmark.toLocaleString('id-ID')})
          </button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <input
            type="number"
            className="game-input mono"
            style={{ width: 130, padding: '4px 7px', fontSize: 11.5 }}
            min={150}
            max={4500}
            step={25}
            value={currentRate}
            onChange={(e) => {
              const val = Math.round(Number(e.target.value));
              if (Number.isFinite(val) && val >= 150) {
                updateRouteFreightTariff(route.id, val);
              }
            }}
          />
          <span
            className="mono"
            style={{
              fontSize: 9.8,
              fontWeight: 700,
              color:
                elasticity >= 0.9
                  ? 'var(--emerald)'
                  : elasticity >= 0.65
                    ? 'var(--amber)'
                    : 'var(--vermilion)',
            }}
          >
            Daya Saing vs Truk: {Math.round(elasticity * 100)}%
          </span>
        </div>
      </div>
    </div>
  );
}

export function FreightContractsBoard({ game }: { game: GameState }) {
  const acceptFreightContract = useGameStore((s) => s.acceptFreightContract);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const freightUnlocked = isExpansionUnlocked(game, 'freight');
  const contracts = Object.values(game.freightContracts ?? {});
  const activeContracts = contracts.filter((c) => c.status === 'active');
  const availableContracts = contracts.filter((c) => c.status === 'available');
  const completedContracts = contracts.filter((c) => c.status === 'completed');

  if (!freightUnlocked) {
    return (
      <div className="game-card" style={{ gap: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <FreightTerminalIcon size={15} /> Kontrak Kargo B2B / BUMN
          </strong>
          <button
            type="button"
            className="game-btn primary"
            style={{ padding: '4px 8px', fontSize: 10 }}
            onClick={() => {
              sfx.click();
              setActivePanel('research');
            }}
          >
            <Lock size={10} /> Buka di R&amp;D
          </button>
        </div>
        <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>
          Selesaikan riset <strong>Divisi Logistik &amp; KA Barang</strong> di panel R&amp;D untuk menerima kontrak kargo industri Jawa.
        </div>
      </div>
    );
  }

  return (
    <div className="game-card" style={{ gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
        <strong style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5, color: '#b45309' }}>
          <FileText size={13} /> KONTRAK KARGO B2B / BUMN
        </strong>
        <span className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
          Aktif {activeContracts.length} · Selesai {completedContracts.length}
        </span>
      </div>

      {activeContracts.map((c) => {
        const pct = Math.min(100, Math.round((c.deliveredTons / Math.max(1, c.targetTons)) * 100));
        const daysLeft = c.deadlineDay ? Math.max(0, c.deadlineDay - game.lastDailySettlementDay) : c.durationDays;
        return (
          <div
            key={c.id}
            style={{
              padding: '7px 9px',
              borderRadius: 8,
              background: 'rgba(217,119,6,0.08)',
              border: '1.5px solid #d97706',
              display: 'grid',
              gap: 4,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5, fontWeight: 800 }}>
                <FreightCommodityIcon commodityId={c.commodityId} size={14} />
                {c.title}
              </span>
              <span className="mono" style={{ fontSize: 9.2, fontWeight: 800, color: '#b45309' }}>
                Sisa {daysLeft} hr
              </span>
            </div>
            <div className="mono" style={{ fontSize: 9.2, color: 'var(--muted)' }}>
              {c.partnerName} · {c.fromId} → {c.toId} · Bonus tarif +{c.rateBonusPct}%
            </div>
            <div className="meter-track" style={{ height: 6 }}>
              <div className="meter-fill" style={{ width: `${pct}%`, background: '#d97706' }} />
            </div>
            <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.2 }}>
              <strong>
                {Math.round(c.deliveredTons).toLocaleString('id-ID')} / {c.targetTons.toLocaleString('id-ID')} ton ({pct}%)
              </strong>
              <span style={{ color: 'var(--emerald)' }}>Bonus +{formatRupiahCompact(c.completionBonusRp)}</span>
            </div>
          </div>
        );
      })}

      <div style={{ display: 'grid', gap: 6 }}>
        {availableContracts.slice(0, 4).map((c) => {
          const originReady = Boolean(game.stations[c.fromId]?.unlocked);
          const destReady = Boolean(game.stations[c.toId]?.unlocked);
          const corridorUnlocked = originReady && destReady;
          return (
            <div
              key={c.id}
              style={{
                padding: '7px 9px',
                borderRadius: 8,
                background: 'var(--paper)',
                border: '1px solid var(--rule-soft)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <div style={{ minWidth: 0, display: 'grid', gap: 2 }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5, fontWeight: 800 }}>
                  <FreightCommodityIcon commodityId={c.commodityId} size={14} />
                  <span>{c.title}</span>
                </div>
                <div className="mono" style={{ fontSize: 9, color: 'var(--muted)' }}>
                  {c.partnerName} · {c.fromId} → {c.toId} · Target {c.targetTons.toLocaleString('id-ID')}t ({c.durationDays} hr)
                </div>
                <div className="mono" style={{ fontSize: 9, color: 'var(--emerald)' }}>
                  DP +{formatRupiahCompact(c.upfrontGrantRp)} · Bonus +{formatRupiahCompact(c.completionBonusRp)} · Penalti -{formatRupiahCompact(c.breachPenaltyRp)}
                </div>
              </div>
              <button
                type="button"
                className="game-btn primary"
                style={{ padding: '4px 9px', fontSize: 9.5, flexShrink: 0 }}
                disabled={!corridorUnlocked}
                title={corridorUnlocked ? 'Terima kontrak kargo ini' : `Buka koridor ${c.fromId} & ${c.toId} terlebih dahulu`}
                onClick={() => {
                  sfx.click();
                  acceptFreightContract(c.id);
                }}
              >
                {corridorUnlocked ? 'Terima Kontrak' : 'Koridor Terkunci'}
              </button>
            </div>
          );
        })}
      </div>

      {completedContracts.length > 0 && (
        <div className="mono" style={{ fontSize: 9.5, color: 'var(--emerald)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <CheckCircle2 size={12} /> {completedContracts.length} kontrak kargo telah tuntas!
        </div>
      )}
    </div>
  );
}
