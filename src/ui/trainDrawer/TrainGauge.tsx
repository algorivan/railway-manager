export function TrainGauge({
  label,
  value,
  max,
  unit,
  warning,
}: {
  label: string;
  value: number;
  max: number;
  unit: string;
  warning?: boolean;
}) {
  const ratio = Math.min(1, Math.max(0, value / Math.max(1, max)));
  return (
    <div className="ops-inset tsd-gauge" data-warning={Boolean(warning)}>
      <span>{label}</span>
      <svg viewBox="0 0 88 50" aria-hidden="true">
        <path className="tsd-gauge-track" d="M 8 44 A 36 36 0 0 1 80 44" pathLength="100" />
        <path
          className="tsd-gauge-fill"
          d="M 8 44 A 36 36 0 0 1 80 44"
          pathLength="100"
          strokeDasharray={`${ratio * 100} 100`}
        />
      </svg>
      <strong className="mono">
        {value.toLocaleString('id-ID')} <small>{unit}</small>
      </strong>
    </div>
  );
}
