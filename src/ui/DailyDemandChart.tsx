import { useId, useState } from 'react';
import { DataChips } from './Chips';
import type { DemandHistoryPoint } from '../sim/demandHistory';

const number = new Intl.NumberFormat('id-ID');
const sourceLabels = {
  baseline: 'Model praoperasi',
  estimated: 'Estimasi ulang',
  saved: 'Model dari data harian',
  today: 'Estimasi hari ini',
};

export function DailyDemandChart({ history }: { history: DemandHistoryPoint[] }) {
  const titleId = useId();
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const active = history.find((point) => point.day === selectedDay) ?? history.at(-1);
  if (!active) return null;
  const max = Math.max(1, ...history.map((point) => point.total));
  const x = (index: number) => 300 * (index + 0.5) / history.length;
  const y = (value: number) => 56 - 49 * value / max;

  return (
    <section className="daily-demand-chart" aria-labelledby={titleId}>
      <div className="ops-section-heading">
        <h3 id={titleId}>Demand 7 Hari</h3>
        <strong className="mono">{number.format(active.total)} pax</strong>
      </div>
      <div className="daily-demand-plot">
        <svg viewBox="0 0 300 60" preserveAspectRatio="none" role="img" aria-label="Grafik garis Demand harian">
          <path className="daily-demand-grid" d="M0 7H300 M0 32H300 M0 56H300" />
          {history.slice(1).map((point, index) => {
            const previous = history[index];
            return (
              <line key={point.day} className="daily-demand-line" data-source={previous.source}
                x1={x(index)} y1={y(previous.total)} x2={x(index + 1)} y2={y(point.total)} />
            );
          })}
          {history.map((point, index) => (
            <circle key={point.day} className="daily-demand-point" data-source={point.source} data-active={active.day === point.day}
              cx={x(index)} cy={y(point.total)} r={active.day === point.day ? 4 : 2.7} />
          ))}
        </svg>
        <div className="daily-demand-days">
          {history.map((point) => (
            <button
              key={point.day}
              type="button"
              data-source={point.source}
              aria-pressed={active.day === point.day}
              aria-label={`Hari ${point.day}, ${number.format(point.total)} penumpang, ${sourceLabels[point.source]}`}
              title={`${number.format(point.total)} pax, ${sourceLabels[point.source]}`}
              onClick={() => setSelectedDay(point.day)}
              onPointerEnter={(event) => { if (event.pointerType === 'mouse') setSelectedDay(point.day); }}
            >
              <span className="mono">{point.day < 1 ? point.day : `H${point.day}`}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="daily-demand-caption" aria-live="polite">
        <span>{sourceLabels[active.source]}</span>
        <DataChips
          items={[
            `Eko ${number.format(active.economy)}`,
            `Eks ${number.format(active.executive)}`,
            `Lux ${number.format(active.luxury)}`,
          ]}
        />
      </div>
    </section>
  );
}
