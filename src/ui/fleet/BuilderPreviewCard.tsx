import { sfx } from '../../audio/sfx';
import { FREIGHT_COMMODITY_CATALOG, isFreightCarriageSpec } from '../../sim/freight';
import { CARRIAGE_CATALOG, LOCO_CATALOG } from '../../sim/javaData';
import { FreightCommodityIcon } from '../FreightIcons';
import { InfoGuideButton } from '../GuidebookPanel';
import { RealTrainUnitSvg } from '../RealTrainUnitSvg';
import type { ConsistMetrics, GameState, LocoSpec } from '../../sim/types';
import type { FleetBuilderState } from './fleetPanelState';

interface BuilderPreviewCardProps {
  game: GameState;
  builder: FleetBuilderState;
  livery: 'modern';
  loco: LocoSpec;
  activeSecondaryLocoId: string | null;
  maxBuilderLengthM: 540 | 300;
  metrics: ConsistMetrics;
}

/** Pratinjau susunan dan ukuran rangkaian yang dirakit. */
export function BuilderPreviewCard({
  game,
  builder,
  livery,
  loco,
  activeSecondaryLocoId,
  maxBuilderLengthM,
  metrics,
}: BuilderPreviewCardProps) {
  return (
    <div className="game-card highlight">
      <div className="u-row u-between u-gap-6 u-wrap">
        <div className="u-iflex u-items-center u-gap-6 u-fs-11 u-fw-800 u-c-muted">
          <span>
            {metrics.isElectricEmu
              ? `STAMFORMASI SF${1 + builder.carriages.length}`
              : builder.builderMode === 'freight'
                ? 'RANGKAIAN KA BARANG'
                : 'RANGKAIAN'}
          </span>
          {metrics.isElectricEmu && <InfoGuideButton topic="krl" />}
        </div>
        <div className="mono u-fs-10-5 u-fw-700">
          {metrics.isElectricEmu
            ? `${metrics.totalCommuterCapacity ?? metrics.totalSeats} Pax (${metrics.totalSeats} ddk + ${metrics.standingCapacity ?? 0} bdr) · ${metrics.totalLengthM}m`
            : builder.builderMode === 'freight' || metrics.serviceType === 'freight'
              ? `${metrics.cargoCapacityTons}t${metrics.cargoVolumeTeu > 0 ? ` · ${metrics.cargoVolumeTeu} TEU` : ''} · ${metrics.totalLengthM}m · ${metrics.maxSpeedKmh} km/j`
              : `${metrics.totalSeats} Kursi · ${metrics.totalLengthM}m`}
        </div>
      </div>

      {/* 1-Click KRL Stamformasi Presets (SF4, SF6, SF8, SF10, SF12) */}
      {metrics.isElectricEmu && (
        <div className="u-row u-gap-6 u-wrap">
          <span className="u-fs-10 u-fw-800 u-c-sky-ink">Preset SF:</span>
          {([4, 6, 8, 10, 12] as const).map((sf) => {
            const activeSf = 1 + builder.carriages.length === sf;
            const motorId = loco.pairedMotorCarId ?? 'KRL_205_M';
            return (
              <button
                key={sf}
                type="button"
                className={`game-btn ${activeSf ? 'primary' : ''} u-p-5-10 u-fs-10-5 u-fw-800`}
                style={{ minHeight: 30, touchAction: 'manipulation' }}
                onClick={() => {
                  sfx.click();
                  builder.setCarriages(Array(sf - 1).fill(motorId));
                  builder.setCarriageConfigs([]);
                }}
              >
                SF{sf}
              </button>
            );
          })}
        </div>
      )}

      <div className="consist-stage" style={{ gap: 0 }}>
        {builder.carriages.map((cid, idx) => {
          const c = CARRIAGE_CATALOG[cid];
          const isKrlRearCab = Boolean(metrics.isElectricEmu && idx === 0);
          return (
            <RealTrainUnitSvg
              key={`${cid}_${idx}`}
              kind={isKrlRearCab ? 'loco' : isFreightCarriageSpec(c) ? 'wagon' : 'coach'}
              specId={isKrlRearCab ? builder.locoId : cid}
              livery={livery}
              view={isKrlRearCab ? 'side-left' : 'consist'}
              title={`Klik untuk lepas ${c?.name ?? cid}`}
              onClick={() => {
                sfx.click();
                builder.setCarriages((prev) => prev.filter((_, i) => i !== idx));
                builder.setCarriageConfigs((prev) => prev.filter((_, i) => i !== idx));
              }}
            />
          );
        })}
        {activeSecondaryLocoId && (
          <RealTrainUnitSvg
            kind="loco"
            specId={activeSecondaryLocoId}
            livery={livery}
            view="side-left"
            accentColor={game.company.accentColor}
            title={`Traksi Ganda · ${LOCO_CATALOG[activeSecondaryLocoId]?.name ?? activeSecondaryLocoId}`}
          />
        )}
        <RealTrainUnitSvg
          kind="loco"
          specId={builder.locoId}
          livery={livery}
          view="consist"
          accentColor={game.company.accentColor}
          title={loco.name}
        />
      </div>

      {builder.builderMode === 'freight' || metrics.serviceType === 'freight' ? (
        <div className="u-grid u-cols-3 u-gap-8">
          <div>
            <div className="u-fs-10 u-c-muted u-fw-700">
              Beban Penuh ({metrics.grossLoadedWeightTons} dari {metrics.maxWeightTons}t)
            </div>
            <div className="meter-track">
              <div
                className="meter-fill"
                style={{
                  width: `${Math.min(100, (metrics.grossLoadedWeightTons / Math.max(1, metrics.maxWeightTons)) * 100)}%`,
                  background:
                    metrics.grossLoadedWeightTons > metrics.maxWeightTons
                      ? 'var(--vermilion)'
                      : 'var(--emerald)',
                }}
              />
            </div>
          </div>
          <div>
            <div className="u-fs-10 u-c-muted u-fw-700">
              Siding ({metrics.totalLengthM} dari {maxBuilderLengthM}m)
            </div>
            <div className="meter-track">
              <div
                className="meter-fill"
                style={{
                  width: `${Math.min(100, (metrics.totalLengthM / maxBuilderLengthM) * 100)}%`,
                  background: metrics.totalLengthM > maxBuilderLengthM ? 'var(--vermilion)' : '#b45309',
                }}
              />
            </div>
          </div>
          <div>
            <div className="u-fs-10 u-c-muted u-fw-700">
              Komoditas ({metrics.supportedCommodities.length})
            </div>
            <div className="u-flex u-gap-3 u-wrap u-mt-2">
              {metrics.supportedCommodities.slice(0, 4).map((cid) => (
                <span
                  className="u-iflex u-items-center"
                  key={cid}
                  title={FREIGHT_COMMODITY_CATALOG[cid]?.name}
                >
                  <FreightCommodityIcon commodityId={cid} size={13} />
                </span>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="u-grid u-cols-3 u-gap-8">
          <div>
            <div className="u-fs-10 u-c-muted u-fw-700">
              {metrics.isElectricEmu
                ? `Kapasitas (${metrics.totalCommuterCapacity ?? metrics.totalSeats} pax)`
                : `Beban (${metrics.totalWeightTons} dari ${metrics.maxWeightTons}t)`}
            </div>
            <div className="meter-track">
              <div
                className="meter-fill"
                style={{
                  width: metrics.isElectricEmu
                    ? '100%'
                    : `${Math.min(100, (metrics.totalWeightTons / Math.max(1, metrics.maxWeightTons)) * 100)}%`,
                  background:
                    !metrics.isElectricEmu && metrics.totalWeightTons > metrics.maxWeightTons
                      ? 'var(--vermilion)'
                      : 'var(--emerald)',
                }}
              />
            </div>
          </div>
          <div>
            <div className="u-fs-10 u-c-muted u-fw-700">Peron ({metrics.totalLengthM} dari 300m)</div>
            <div className="meter-track">
              <div
                className="meter-fill"
                style={{
                  width: `${Math.min(100, (metrics.totalLengthM / 300) * 100)}%`,
                  background: metrics.totalLengthM > 300 ? 'var(--vermilion)' : 'var(--cobalt)',
                }}
              />
            </div>
          </div>
          <div>
            <div className="u-fs-10 u-c-muted u-fw-600">
              {metrics.isElectricEmu
                ? 'LAA 1500V DC'
                : `Listrik (${metrics.netPowerKw >= 0 ? `+${metrics.netPowerKw}` : metrics.netPowerKw} kW)`}
            </div>
            <div className="meter-track">
              <div
                className="meter-fill"
                style={{
                  width: metrics.isElectricEmu ? '100%' : metrics.netPowerKw >= 0 ? '100%' : '25%',
                  background: metrics.isElectricEmu
                    ? '#0284c7'
                    : metrics.netPowerKw < 0
                      ? 'var(--vermilion)'
                      : 'var(--amber)',
                }}
              />
            </div>
          </div>
        </div>
      )}

      {metrics.warnings.length > 0 && (
        <div className="u-fs-11 u-c-vermilion u-fw-800">
          {metrics.warnings.map((w) => (
            <div key={w}>{w}</div>
          ))}
        </div>
      )}
    </div>
  );
}
