import { CheckCircle2, FileText, Lock, Truck, Wand2 } from 'lucide-react';
import { sfx } from '../audio/sfx';
import {
  FREIGHT_COMMODITY_CATALOG,
  FREIGHT_TERMINAL_LEVELS,
  calculateFreightTariffElasticity,
  ensureFreightContracts,
  getFreightMarketBenchmarkRate,
  getFreightTerminalUpgradeInfo,
  getStationFreightProfile,
  getStationFreightTerminal,
} from '../sim/freight';
import { isExpansionUnlocked, isIntermodalLv3Unlocked } from '../sim/researchTree';
import type { FreightCommodityId, GameState, Route } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { PriceTag } from './PriceTag';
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
      className="u-row u-p-6-8 u-between u-gap-6"
      style={{ borderRadius: 7, background: ft.level >= 1 ? 'rgba(217,119,6,0.08)' : 'rgba(220,38,38,0.07)', border: `1px solid ${ft.level >= 1 ? '#d97706' : 'var(--vermilion)'}` }}
    >
      <div className="u-min-w-0">
        <div className="u-fs-10 u-fw-800" style={{ color: ft.level >= 1 ? '#b45309' : 'var(--vermilion)' }}>
          {roleLabel}: {station.code} ({ft.level >= 1 ? `Terminal Lv ${ft.level}` : 'Belum Ada Terminal'})
        </div>
        <div className="mono u-fs-9 u-c-muted">
          {ft.level >= 1 ? `${cfg.slots} slot` : 'Perlu Terminal Lv 1'}
        </div>
      </div>
      {nextLv &&
        (needsLv3Rd ? (
          <button
            type="button"
            className="game-btn u-p-3-7 u-fs-9 u-shrink-0"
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
            className={`game-btn ${ft.level === 0 ? 'primary' : ''} u-p-3-7 u-fs-9 u-shrink-0`}
            disabled={game.cash < cost}
            onClick={() => {
              sfx.click();
              buildOrUpgradeFreightTerminal(stationId);
            }}
          >
            {ft.level === 0 ? 'Bangun Lv 1' : `Upgrade Lv ${nextLv}`} <PriceTag amount={cost} size="xs" />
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
    <div className="u-col u-gap-8">
      <div>
        <label className="u-block u-fs-10 u-fw-800 u-c-muted u-mb-4">
          KOMODITAS KARGO
        </label>
        <div className="u-grid u-cols-3 u-gap-5">
          {COMMODITY_ORDER.map((cid) => {
            const spec = FREIGHT_COMMODITY_CATALOG[cid];
            const active = commodityId === cid;
            return (
              <button
                key={cid}
                type="button"
                className={`game-btn ${active ? 'primary' : ''} u-p-5-7 u-fs-10 u-gap-5`}
                style={{ justifyContent: 'flex-start' }}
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
                <span className="u-truncate">
                  {spec.shortName}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Origin & Destination Freight Terminal Quick Builder */}
      <div className="u-grid u-gap-5">
        <TerminalQuickCard game={game} stationId={fromId} roleLabel="Asal" />
        <TerminalQuickCard game={game} stationId={toId} roleLabel="Tujuan" />
      </div>

      {/* Freight Tariff per ton-km + Trucking Competition Elasticity */}
      <div className="ops-inset u-grid u-gap-5">
        <div className="u-row u-between u-gap-6">
          <span className="u-fs-10 u-fw-800 u-c-muted">
            TARIF ANGKUTAN (Rp / ton-km)
          </span>
          <button
            type="button"
            className="game-btn u-p-2-6 u-fs-9-2"
            onClick={() => {
              sfx.click();
              onChangeRatePerTonKm(benchmark);
            }}
          >
            <Wand2 size={10} /> Pasar Rp {benchmark.toLocaleString('id-ID')}
          </button>
        </div>
        <div className="u-row u-gap-8">
          <input
            type="number"
            className="game-input mono u-p-4-7 u-fs-11-5"
            style={{ width: 120 }}
            min={150}
            max={4500}
            step={25}
            value={ratePerTonKm}
            onChange={(e) => onChangeRatePerTonKm(Math.max(150, Math.round(Number(e.target.value) || benchmark)))}
          />
          <div
            className="mono u-fs-9-5"
            style={{ color: elasticity >= 0.9 ? 'var(--emerald)' : elasticity >= 0.65 ? 'var(--amber)' : 'var(--vermilion)' }}
          >
            <Truck size={11} style={{ verticalAlign: 'middle', marginRight: 3 }} />
            Daya Saing Truk: <strong>{Math.round(elasticity * 100)}%</strong> · Est. {dirSupply} ton/hr
          </div>
        </div>
      </div>

      {/* Optional Link to Active B2B Freight Contract */}
      {activeContracts.length > 0 && (
        <div>
          <label className="u-block u-fs-10 u-fw-800 u-c-muted u-mb-3">
            TAUTKAN KONTRAK B2B (OPSIONAL)
          </label>
          <select
            className="game-input u-fs-10-5 u-p-5-8"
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
    <div className="u-grid u-gap-8">
      <div
        className="u-row u-p-7-9 u-r-8 u-between u-gap-8 u-wrap"
        style={{ background: 'rgba(217,119,6,0.09)', border: '1.5px solid #d97706' }}
      >
        <div className="u-row u-gap-7">
          <FreightCommodityIcon commodityId={commodityId} size={18} />
          <div>
            <div className="u-fs-11-5 u-fw-700 u-c-amber-ink">
              KA BARANG · {comm.name}
            </div>
            <div className="mono u-fs-10 u-c-muted">
              Hari ini <strong>{Math.round(route.todayCargoTons ?? 0).toLocaleString('id-ID')}t</strong>
            </div>
          </div>
        </div>
        <span className="badge-tag mono u-bg-amber-ink u-c-white u-fs-9">
          Rp {currentRate.toLocaleString('id-ID')}/ton-km
        </span>
      </div>

      <div className="u-grid u-cols-2 u-gap-6">
        <TerminalQuickCard game={game} stationId={originId} roleLabel="Asal" />
        <TerminalQuickCard game={game} stationId={destId} roleLabel="Tujuan" />
      </div>

      <div className="ops-inset u-grid u-gap-6">
        <div className="u-row u-between u-gap-6">
          <span className="u-fs-10 u-fw-800 u-c-muted">
            ATUR TARIF KARGO (Rp / ton-km)
          </span>
          <button
            type="button"
            className="game-btn u-p-2-7 u-fs-9-5"
            onClick={() => {
              sfx.click();
              updateRouteFreightTariff(route.id, benchmark);
            }}
          >
            <Wand2 size={10} /> Tarif Pasar (Rp {benchmark.toLocaleString('id-ID')})
          </button>
        </div>
        <div className="u-row u-gap-8 u-wrap">
          <input
            type="number"
            className="game-input mono u-p-4-7 u-fs-11-5"
            style={{ width: 130 }}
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
            className="mono u-fw-700"
            style={{
              fontSize: 9.8,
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
  const contracts = Object.values(ensureFreightContracts(game));
  const activeContracts = contracts.filter((c) => c.status === 'active');
  const availableContracts = contracts.filter((c) => c.status === 'available');
  const completedContracts = contracts.filter((c) => c.status === 'completed');

  if (!freightUnlocked) {
    return (
      <div className="game-card u-gap-6">
        <div className="u-row u-between">
          <strong className="u-iflex u-fs-11-5 u-items-center u-gap-5">
            <FreightTerminalIcon size={15} /> Kontrak Kargo B2B / BUMN
          </strong>
          <button
            type="button"
            className="game-btn primary u-p-4-8 u-fs-10"
            onClick={() => {
              sfx.click();
              setActivePanel('research');
            }}
          >
            <Lock size={10} /> Buka di R&amp;D
          </button>
        </div>
        <div className="u-fs-10-5 u-c-muted">
          Selesaikan riset <strong>Divisi Logistik &amp; KA Barang</strong> di panel R&amp;D untuk menerima kontrak kargo industri Jawa.
        </div>
      </div>
    );
  }

  return (
    <div className="game-card u-gap-8">
      <div className="u-row u-between u-gap-6">
        <strong className="u-iflex u-fs-11-5 u-items-center u-gap-5 u-c-amber-ink">
          <FileText size={13} /> KONTRAK KARGO B2B / BUMN
        </strong>
        <span className="mono u-fs-9-5 u-c-muted">
          Aktif {activeContracts.length} · Selesai {completedContracts.length}
        </span>
      </div>

      {activeContracts.map((c) => {
        const pct = Math.min(100, Math.round((c.deliveredTons / Math.max(1, c.targetTons)) * 100));
        const daysLeft = c.deadlineDay ? Math.max(0, c.deadlineDay - game.lastDailySettlementDay) : c.durationDays;
        return (
          <div
            className="u-grid u-p-7-9 u-r-8 u-gap-4"
            key={c.id}
            style={{ background: 'rgba(217,119,6,0.08)', border: '1.5px solid #d97706' }}
          >
            <div className="u-row u-between u-gap-6">
              <span className="u-iflex u-items-center u-gap-5 u-fs-10-5 u-fw-800">
                <FreightCommodityIcon commodityId={c.commodityId} size={14} />
                {c.title}
              </span>
              <span className="mono u-fs-9-2 u-fw-800 u-c-amber-ink">
                Sisa {daysLeft} hari
              </span>
            </div>
            <div className="mono u-fs-9-2 u-c-muted">
              {c.partnerName} · {c.fromId} → {c.toId} · Bonus tarif +{c.rateBonusPct}%
            </div>
            <div className="meter-track" style={{ height: 6 }}>
              <div className="meter-fill u-bg-amber-strong" style={{ width: `${pct}%` }} />
            </div>
            <div className="mono u-flex u-between u-fs-9-2">
              <strong>
                {Math.round(c.deliveredTons).toLocaleString('id-ID')} dari {c.targetTons.toLocaleString('id-ID')} ton ({pct}%)
              </strong>
              <span>
                <PriceTag amount={c.completionBonusRp} prefix="Bonus" tone="profit" signed size="xs" />
                {' · '}
                <PriceTag amount={c.breachPenaltyRp} prefix="Bila gagal, bayar" tone="cost" size="xs" />
              </span>
            </div>
          </div>
        );
      })}

      <div className="u-grid u-gap-6">
        {availableContracts.slice(0, 4).map((c) => {
          const originReady = Boolean(game.stations[c.fromId]?.unlocked);
          const destReady = Boolean(game.stations[c.toId]?.unlocked);
          const corridorUnlocked = originReady && destReady;
          return (
            <div
              className="u-row u-p-7-9 u-r-8 u-bg-paper u-between u-gap-8"
              key={c.id}
              style={{ border: '1px solid var(--rule-soft)' }}
            >
              <div className="u-grid u-min-w-0 u-gap-2">
                <div className="u-iflex u-items-center u-gap-5 u-fs-10-5 u-fw-800">
                  <FreightCommodityIcon commodityId={c.commodityId} size={14} />
                  <span>{c.title}</span>
                </div>
                <div className="mono u-fs-9 u-c-muted">
                  {c.partnerName} · {c.fromId} → {c.toId} · Target {c.targetTons.toLocaleString('id-ID')}t ({c.durationDays} hr)
                </div>
                <div className="mono u-fs-9">
                  <PriceTag amount={c.upfrontGrantRp} prefix="DP" tone="profit" signed size="xs" />{' '}
                  <PriceTag amount={c.completionBonusRp} prefix="Bonus" tone="profit" signed size="xs" />{' '}
                  <PriceTag amount={c.breachPenaltyRp} prefix="Bila gagal, bayar" tone="cost" size="xs" />
                </div>
              </div>
              <button
                type="button"
                className="game-btn primary u-p-4-9 u-fs-9-5 u-shrink-0"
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
        <div className="mono u-iflex u-fs-9-5 u-c-emerald u-items-center u-gap-4">
          <CheckCircle2 size={12} /> {completedContracts.length} kontrak kargo telah tuntas!
        </div>
      )}
    </div>
  );
}
