import { CheckCircle2, ClipboardCheck } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import { StatusMark } from '../Chips';
import type { GameState, PsoContract, Trainset } from '../../sim/types';
import type { FleetBuilderState } from './fleetPanelState';
import type { OrderComplianceResult } from '../../sim/economy';

interface ContractOrderChecklistProps {
  game: GameState;
  activeOrderContract: PsoContract;
  orderCheck: OrderComplianceResult;
  builder: FleetBuilderState;
  trains: Trainset[];
}

/** Syarat susunan dari kontrak pesanan yang aktif. */
export function ContractOrderChecklist({
  game,
  activeOrderContract,
  orderCheck,
  builder,
  trains,
}: ContractOrderChecklistProps) {
  const handleLoadOrderPreset = () => {
    if (!activeOrderContract?.consistOrder) return;
    sfx.click();
    builder.setBuilderMode('passenger');
    builder.setSecondaryLocoId(null);
    const ord = activeOrderContract.consistOrder;
    if (ord.allowedLocoIds?.[0]) builder.setLocoId(ord.allowedLocoIds[0]);
    const list: string[] = [];
    for (let i = 0; i < (ord.minEconomyCars ?? 0); i++) list.push('K3_STD');
    const executiveCar = game.tutorialStep === 9 ? 'K1_GEN1' : 'K1_EXEC';
    for (let i = 0; i < (ord.minExecutiveCars ?? 0); i++) list.push(executiveCar);
    for (let i = 0; i < (ord.minLuxuryCars ?? 0); i++) list.push('K1_LUXURY');
    if (ord.requireDiningCar) list.push('M1_DINING');
    if (ord.requirePowerCar) list.push('P_POWER');
    builder.setCarriages(list);
    builder.setCarriageConfigs([]);
    builder.setNewName(`Trainset ${String(trains.length + 1).padStart(2, '0')}`);
  };

  return (
    <div
      className="game-card highlight"
      style={{
        background: orderCheck.isCompliant ? 'var(--emerald-soft)' : 'var(--cobalt-soft)',
        borderColor: orderCheck.isCompliant ? 'var(--emerald)' : 'var(--cobalt)',
      }}
    >
      <div className="u-row u-between u-gap-6">
        <div className="u-row u-gap-6 u-fs-11-5 u-fw-800">
          <ClipboardCheck size={14} color={orderCheck.isCompliant ? 'var(--emerald)' : 'var(--cobalt)'} />
          <span>PESANAN KONTRAK: {activeOrderContract.title}</span>
        </div>
        <button type="button" className="game-btn u-p-4-8 u-fs-9-5" onClick={handleLoadOrderPreset}>
          Muat Preset
        </button>
      </div>

      <div className="u-flex u-wrap u-gap-5">
        {orderCheck.items.map((it) => (
          <span
            key={it.label}
            className="badge-tag"
            style={{
              background: it.met ? 'var(--emerald)' : 'var(--surface)',
              color: it.met ? '#fff' : 'var(--ink)',
              border: `1px solid ${it.met ? 'var(--emerald)' : 'var(--rule)'}`,
            }}
          >
            <StatusMark ok={it.met} size={10} /> {it.label}
          </span>
        ))}
      </div>

      {orderCheck.isCompliant && (
        <div className="u-row u-gap-5 u-fs-11 u-fw-800 u-c-emerald">
          <CheckCircle2 size={13} /> Sesuai kontrak
        </div>
      )}
    </div>
  );
}
