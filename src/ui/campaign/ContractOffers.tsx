import { sfx } from '../../audio/sfx';
import { applyDirectionToPsoSubsidy, isCampaignFeatureOpen } from '../../sim/campaign';
import { getOpenOffers } from '../../sim/contractBoard';
import { evaluatePsoConditions, getPsoBreachRepayRp, getPsoDurationDays } from '../../sim/psoContracts';
import { getPsoBlocker, type PsoBlocker } from '../../sim/psoStatus';
import type { FreightContract, GameState, PsoContract } from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import { formatRupiahCompact, formatRupiahExact } from '../format';

const daysLeftText = (days: number): string => (days <= 0 ? 'Berakhir hari ini' : `Sisa ${days} hari`);

function DaysPill({ days }: { days: number }) {
  return <span className={`mou-status tone-${days <= 1 ? 'urgent' : 'open'}`}>{daysLeftText(days)}</span>;
}

function Money({ rows }: { rows: Array<[label: string, amount: number]> }) {
  return (
    <dl className="contract-money">
      {rows.map(([label, amount]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd className="mono">+{formatRupiahCompact(amount)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Progress({ current, target, unit }: { current: number; target: number; unit: string }) {
  return (
    <div className="contract-progress">
      <div className="meter-track">
        <div className="meter-fill" style={{ width: `${Math.min(100, (current / Math.max(1, target)) * 100)}%` }} />
      </div>
      <span className="mono">
        {Math.round(current).toLocaleString('id-ID')} dari {target.toLocaleString('id-ID')} {unit}
      </span>
    </div>
  );
}

/** Tombol yang membereskan penyebab trip belum dihitung */
function BlockerAction({ contract, blocker }: { contract: PsoContract; blocker: PsoBlocker }) {
  const game = useGameStore((s) => s.game)!;
  const updateRouteFares = useGameStore((s) => s.updateRouteFares);
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const openRouteBuilderForPair = useGameStore((s) => s.openRouteBuilderForPair);
  const openRoutePanelTab = useGameStore((s) => s.openRoutePanelTab);
  const focusMapForCorridorUnlock = useGameStore((s) => s.focusMapForCorridorUnlock);
  const route = blocker.routeId ? game.routes[blocker.routeId] : undefined;

  switch (blocker.id) {
    case 'fare':
      return route ? (
        <button
          type="button"
          className="game-btn primary"
          onClick={() => {
            sfx.click();
            updateRouteFares(route.id, { ...route.fares, economy: contract.maxEconomyFare });
          }}
        >
          Turunkan tarif ke {formatRupiahExact(contract.maxEconomyFare)}
        </button>
      ) : null;
    case 'route':
      return (
        <button
          type="button"
          className="game-btn primary"
          onClick={() => openRouteBuilderForPair(contract.fromId, contract.toId)}
        >
          Buat relasi
        </button>
      );
    case 'schedule':
      return (
        <button type="button" className="game-btn primary" onClick={() => openRoutePanelTab('timetable')}>
          Simpan jadwal
        </button>
      );
    case 'train':
      return (
        <button type="button" className="game-btn primary" onClick={() => setActivePanel('fleet')}>
          Tugaskan trainset
        </button>
      );
    case 'station':
      return (
        <button
          type="button"
          className="game-btn"
          onClick={() => {
            const locked = [contract.fromId, contract.toId].find((id) => !game.stations[id]?.unlocked);
            focusMapForCorridorUnlock(locked);
          }}
        >
          Lihat di peta
        </button>
      );
    default:
      return null;
  }
}

function PsoCard({ game, contract, day }: { game: GameState; contract: PsoContract; day: number }) {
  const acceptPsoContract = useGameStore((s) => s.acceptPsoContract);
  const { canAccept } = evaluatePsoConditions(game, contract);
  const blocker = getPsoBlocker(game, contract);
  const endDay = contract.active ? contract.deadlineDay : contract.offer?.expiresAtDay;
  return (
    <article className={`game-card contract-card ${contract.active ? 'highlight' : ''}`}>
      <header>
        <strong>{contract.title}</strong>
        {endDay !== undefined && <DaysPill days={endDay - day} />}
      </header>
      <p className="contract-terms">
        {contract.active ? '' : `${contract.targetTrips} trip dalam ${getPsoDurationDays(contract)} hari. `}
        Tarif ekonomi maksimal {formatRupiahExact(contract.maxEconomyFare)}, OTP minimal {contract.minOtpPercent}%.
      </p>
      {contract.active && (
        <Progress current={contract.completedTrips} target={contract.targetTrips} unit="trip" />
      )}
      <Money
        rows={[
          ...(contract.active ? [] : [['Uang muka', contract.upfrontGrant] as [string, number]]),
          ['Tiap trip', applyDirectionToPsoSubsidy(game, contract.subsidyPerTrip)],
          ['Saat tuntas', contract.completionBonus],
        ]}
      />
      {blocker && (
        <p className={`contract-blocker ${contract.active ? 'is-active' : ''}`}>
          {contract.active ? 'Trip belum dihitung. ' : 'Perlu disiapkan: '}
          {contract.active ? blocker.label : blocker.label.charAt(0).toLowerCase() + blocker.label.slice(1)}.
        </p>
      )}
      <span className="pso-fail-cost">
        Bila gagal, bayar {formatRupiahCompact(contract.breachRepayRp ?? getPsoBreachRepayRp(contract))}
      </span>
      <div className="contract-actions">
        {contract.active || !canAccept ? (
          blocker && <BlockerAction contract={contract} blocker={blocker} />
        ) : (
          <button
            type="button"
            className="game-btn success"
            data-guide="contract-accept"
            onClick={() => acceptPsoContract(contract.id)}
          >
            Terima kontrak
          </button>
        )}
      </div>
    </article>
  );
}

function FreightCard({ game, contract, day }: { game: GameState; contract: FreightContract; day: number }) {
  const acceptFreightContract = useGameStore((s) => s.acceptFreightContract);
  const openRouteBuilderForPair = useGameStore((s) => s.openRouteBuilderForPair);
  const isActive = contract.status === 'active';
  const endDay = isActive ? contract.deadlineDay : contract.offer?.expiresAtDay;
  const hasRoute = Object.values(game.routes).some((r) => r.freightContractId === contract.id);
  return (
    <article className={`game-card contract-card ${isActive ? 'highlight' : ''}`}>
      <header>
        <strong>{contract.title}</strong>
        {endDay !== undefined && <DaysPill days={endDay - day} />}
      </header>
      <p className="contract-terms">
        {isActive ? '' : `${contract.targetTons.toLocaleString('id-ID')} ton dalam ${contract.durationDays} hari. `}
        Tarif angkut naik {contract.rateBonusPct}%, OTP minimal {contract.minOtpPercent}%.
      </p>
      {isActive && <Progress current={contract.deliveredTons} target={contract.targetTons} unit="ton" />}
      <Money
        rows={[
          ...(isActive ? [] : [['Uang muka', contract.upfrontGrantRp] as [string, number]]),
          ['Saat tuntas', contract.completionBonusRp],
        ]}
      />
      {!hasRoute && (
        <p className={`contract-blocker ${isActive ? 'is-active' : ''}`}>
          {isActive ? 'Belum ada relasi barang untuk kontrak ini.' : 'Perlu disiapkan: relasi dan trainset barang.'}
        </p>
      )}
      <span className="pso-fail-cost">Bila gagal, bayar {formatRupiahCompact(contract.breachPenaltyRp)}</span>
      <div className="contract-actions">
        {!isActive ? (
          <button
            type="button"
            className="game-btn success"
            data-guide="contract-accept"
            onClick={() => acceptFreightContract(contract.id)}
          >
            Terima kontrak
          </button>
        ) : (
          !hasRoute && (
            <button
              type="button"
              className="game-btn primary"
              onClick={() => openRouteBuilderForPair(contract.fromId, contract.toId, contract.id)}
            >
              Buat relasi barang
            </button>
          )
        )}
      </div>
    </article>
  );
}

/** Kontrak yang dibuat dari jaringan pemain: yang berjalan dulu, lalu yang menunggu jawaban */
export function ContractOffers({ game }: { game: GameState }) {
  const day = Math.floor(game.simTimeSec / 86_400) + 1;
  const running = [
    ...Object.values(game.psoContracts).filter((c) => c.offer && c.active),
    ...Object.values(game.freightContracts ?? {}).filter((c) => c.offer && c.status === 'active'),
  ];
  const cards = [...running, ...getOpenOffers(game)];
  if (cards.length === 0) {
    return isCampaignFeatureOpen(game, 'contracts') ? (
      <p className="contract-empty">Belum ada tawaran. Yang baru datang saat pergantian hari.</p>
    ) : null;
  }
  return (
    <div className="contract-list">
      {cards.map((c) =>
        'targetTons' in c ? (
          <FreightCard key={c.id} game={game} contract={c} day={day} />
        ) : (
          <PsoCard key={c.id} game={game} contract={c} day={day} />
        )
      )}
    </div>
  );
}
