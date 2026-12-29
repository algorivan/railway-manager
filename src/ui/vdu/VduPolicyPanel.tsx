import { ArrowDown, ArrowUp, Eye, Plus, Shield, Trash2 } from 'lucide-react';
import { ALL_TRAIN_SERVICE_CATEGORIES, type CustomStationEmplasemenOverride } from '../../sim/mapOverrides';
import type {
  Station,
  StationAccessPolicy,
  StationTrackRoutingRule,
  TrainServiceCategory,
} from '../../sim/types';
import { useGameStore } from '../../store/useGameStore';
import { SERVICE_META } from './vduModel';
import type { StationVduLayout } from './useStationVduLayout';

interface VduPolicyPanelProps {
  layout: StationVduLayout;
  highlightRuleId: string | null;
  mutateLayout: (
    fn: (draft: CustomStationEmplasemenOverride) => CustomStationEmplasemenOverride | null,
    seedFromResolved?: boolean,
    pushUndo?: boolean,
  ) => void;
  station: Station;
}

/** Kebijakan layanan stasiun dan aturan jalur. */
export function VduPolicyPanel({ layout, highlightRuleId, mutateLayout, station }: VduPolicyPanelProps) {
  const {
    incidentSegments,
    adjacentStations,
    activeRules,
    allPassengerTrackNos,
    hasUpperDeck,
    groundPassengerTrackNos,
    upperPassengerTrackNos,
  } = layout;
  const setHighlightRuleId = useGameStore((s) => s.setHighlightRuleId);
  const updateStationOverride = useGameStore((s) => s.updateStationOverride);
  // Layer 2 & 3 Policy helpers
  const effectivePolicy: StationAccessPolicy = station.stationPolicy ?? {
    allowedPassThrough: [...ALL_TRAIN_SERVICE_CATEGORIES],
    allowedStopping:
      station.isJunctionNode || station.isDepotOnly
        ? []
        : station.krlOnly
          ? ['commuter']
          : [...ALL_TRAIN_SERVICE_CATEGORIES],
  };
  const setStationPolicy = (nextPol: StationAccessPolicy | null) => {
    updateStationOverride(station.id, { stationPolicy: nextPol }, true);
  };
  const toggleStationService = (
    field: 'allowedPassThrough' | 'allowedStopping',
    cat: TrainServiceCategory,
  ) => {
    const passSet = new Set(effectivePolicy.allowedPassThrough);
    const stopSet = new Set(effectivePolicy.allowedStopping);
    if (field === 'allowedPassThrough') {
      if (passSet.has(cat)) {
        passSet.delete(cat);
        stopSet.delete(cat);
      } else {
        passSet.add(cat);
      }
    } else {
      if (stopSet.has(cat)) {
        stopSet.delete(cat);
      } else {
        passSet.add(cat);
        stopSet.add(cat);
      }
    }
    setStationPolicy({
      allowedPassThrough: ALL_TRAIN_SERVICE_CATEGORIES.filter((c) => passSet.has(c)),
      allowedStopping: ALL_TRAIN_SERVICE_CATEGORIES.filter((c) => stopSet.has(c)),
    });
  };
  const addNewRoutingRule = () => {
    const newId = `RULE_${Date.now() % 100000}`;
    const defaultTrack = allPassengerTrackNos[0] ?? 1;
    const rule: StationTrackRoutingRule = {
      id: newId,
      label: `Aturan #${activeRules.length + 1}`,
      serviceType: 'all',
      stopMode: 'any',
      preferredTracks: [defaultTrack],
      forbiddenTracks: [],
    };
    mutateLayout((draft) => ({
      ...draft,
      trackRoutingRules: [...(draft.trackRoutingRules ?? []), rule],
    }));
    setHighlightRuleId(newId);
  };
  const updateRule = (ruleId: string, patch: Partial<StationTrackRoutingRule>) => {
    mutateLayout((draft) => ({
      ...draft,
      trackRoutingRules: (draft.trackRoutingRules ?? []).map((r) =>
        r.id === ruleId ? { ...r, ...patch } : r,
      ),
    }));
  };
  const moveRule = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= activeRules.length) return;
    mutateLayout((draft) => {
      const list = [...(draft.trackRoutingRules ?? [])];
      const [item] = list.splice(index, 1);
      list.splice(target, 0, item);
      return { ...draft, trackRoutingRules: list };
    });
  };
  const deleteRule = (ruleId: string) => {
    if (highlightRuleId === ruleId) setHighlightRuleId(null);
    mutateLayout((draft) => ({
      ...draft,
      trackRoutingRules: (draft.trackRoutingRules ?? []).filter((r) => r.id !== ruleId),
    }));
  };
  const renderTrackPillGroup = (
    selectedList: number[],
    tone: 'pref' | 'forb',
    onToggle: (tn: number) => void,
  ) => {
    const renderRow = (nums: number[], prefix?: string) => (
      <div className="te-pill-wrap" style={{ marginTop: prefix ? 3 : 0 }}>
        {prefix && <span className="te-deck-pill">{prefix}</span>}
        {nums.map((tn) => {
          const active = selectedList.includes(tn);
          return (
            <button
              key={tn}
              type="button"
              className={`te-track-pill ${active ? (tone === 'pref' ? 'is-pref' : 'is-forb') : ''}`}
              onClick={() => onToggle(tn)}
            >
              J{tn}
            </button>
          );
        })}
      </div>
    );
    if (hasUpperDeck && upperPassengerTrackNos.length > 0) {
      return (
        <>
          {renderRow(groundPassengerTrackNos, 'Lt.1')}
          {renderRow(upperPassengerTrackNos, 'Lt.2')}
        </>
      );
    }
    return renderRow(allPassengerTrackNos);
  };

  return (
    <div className="te-tab-body">
      <div className="te-card">
        <div className="te-card-head">
          <span className="te-card-title">
            <Shield size={13} /> Layer 2 · Akses Stasiun
          </span>
        </div>
        <div className="te-card-body">
          <div className="te-preset-row">
            <button
              type="button"
              className="te-chip"
              onClick={() =>
                setStationPolicy({
                  allowedPassThrough: ['intercity', 'commuter', 'freight'],
                  allowedStopping: ['intercity', 'commuter', 'freight'],
                })
              }
            >
              Semua KA
            </button>
            <button
              type="button"
              className="te-chip"
              onClick={() =>
                setStationPolicy({
                  allowedPassThrough: ['intercity', 'commuter', 'freight'],
                  allowedStopping: ['commuter'],
                })
              }
            >
              Stop KRL
            </button>
            <button
              type="button"
              className="te-chip"
              onClick={() =>
                setStationPolicy({
                  allowedPassThrough: ['intercity', 'freight'],
                  allowedStopping: ['intercity', 'freight'],
                })
              }
            >
              Tanpa KRL
            </button>
            <button
              type="button"
              className="te-chip"
              onClick={() =>
                setStationPolicy({
                  allowedPassThrough: ['intercity', 'commuter', 'freight'],
                  allowedStopping: [],
                })
              }
            >
              Melintas LS
            </button>
          </div>
          <div className="te-policy-matrix">
            <div className="te-policy-head">
              <span>Layanan</span>
              <span>Melintas</span>
              <span>Berhenti</span>
            </div>
            {SERVICE_META.map((svc) => (
              <div key={svc.id} className="te-policy-row">
                <span>{svc.label}</span>
                <input
                  type="checkbox"
                  checked={effectivePolicy.allowedPassThrough.includes(svc.id)}
                  onChange={() => toggleStationService('allowedPassThrough', svc.id)}
                />
                <input
                  type="checkbox"
                  checked={effectivePolicy.allowedStopping.includes(svc.id)}
                  onChange={() => toggleStationService('allowedStopping', svc.id)}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="te-card">
        <div className="te-card-head">
          <span className="te-card-title">Layer 3 · Prioritas Jalur</span>
          <button type="button" className="te-mini-btn" onClick={addNewRoutingRule}>
            <Plus size={12} /> Rule
          </button>
        </div>
        <div className="te-card-body">
          {activeRules.length === 0 ? (
            <div className="te-empty-hint">Belum ada aturan jalur.</div>
          ) : (
            <div className="te-rule-list">
              {activeRules.map((rule, idx) => {
                const isHi = highlightRuleId === rule.id;
                return (
                  <div key={rule.id} className={`te-rule-card ${isHi ? 'is-highlighted' : ''}`}>
                    <div className="te-rule-top">
                      <input
                        type="text"
                        className="te-rule-label-input"
                        value={rule.label}
                        onChange={(e) => updateRule(rule.id, { label: e.target.value })}
                      />
                      <div className="te-rule-btns">
                        <button
                          type="button"
                          className={`te-tiny-btn ${isHi ? 'active' : ''}`}
                          title="Sorot di VDU"
                          onClick={() => setHighlightRuleId(isHi ? null : rule.id)}
                        >
                          <Eye size={11} />
                        </button>
                        <button
                          type="button"
                          className="te-tiny-btn"
                          disabled={idx === 0}
                          onClick={() => moveRule(idx, -1)}
                        >
                          <ArrowUp size={11} />
                        </button>
                        <button
                          type="button"
                          className="te-tiny-btn"
                          disabled={idx === activeRules.length - 1}
                          onClick={() => moveRule(idx, 1)}
                        >
                          <ArrowDown size={11} />
                        </button>
                        <button
                          type="button"
                          className="te-tiny-btn danger"
                          onClick={() => deleteRule(rule.id)}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                    <div className="te-preset-row">
                      {(
                        [
                          ['all', 'Semua'],
                          ['intercity', 'KAJJ'],
                          ['commuter', 'KRL'],
                          ['freight', 'BRG'],
                        ] as const
                      ).map(([sv, lbl]) => (
                        <button
                          key={sv}
                          type="button"
                          className={`te-chip ${(rule.serviceType ?? 'all') === sv ? 'active' : ''}`}
                          onClick={() => updateRule(rule.id, { serviceType: sv })}
                        >
                          {lbl}
                        </button>
                      ))}
                      {(
                        [
                          ['any', 'Semua'],
                          ['stopping', 'Stop'],
                          ['pass_through', 'LS'],
                        ] as const
                      ).map(([sm, lbl]) => (
                        <button
                          key={sm}
                          type="button"
                          className={`te-chip ${(rule.stopMode ?? 'any') === sm ? 'active' : ''}`}
                          onClick={() => updateRule(rule.id, { stopMode: sm })}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                    <div className="te-field-grid">
                      <label className="te-field">
                        <span>Segmen</span>
                        <select
                          value={rule.segmentId ?? ''}
                          onChange={(e) =>
                            updateRule(rule.id, {
                              segmentId: e.target.value || undefined,
                            })
                          }
                        >
                          <option value="">Semua Segmen</option>
                          {incidentSegments.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="te-field">
                        <span>Tujuan</span>
                        <select
                          value={rule.nextStationId ?? ''}
                          onChange={(e) =>
                            updateRule(rule.id, {
                              nextStationId: e.target.value || undefined,
                            })
                          }
                        >
                          <option value="">Semua Tujuan</option>
                          {adjacentStations.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.code} ({st.name})
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="te-track-picker">
                      <span className="te-mini-heading">Prioritas</span>
                      {renderTrackPillGroup(rule.preferredTracks, 'pref', (tn) => {
                        const active = rule.preferredTracks.includes(tn);
                        const nextPref = active
                          ? rule.preferredTracks.filter((x) => x !== tn)
                          : [...rule.preferredTracks, tn];
                        const nextForb = (rule.forbiddenTracks ?? []).filter((x) => x !== tn);
                        updateRule(rule.id, {
                          preferredTracks: nextPref,
                          forbiddenTracks: nextForb,
                        });
                      })}
                    </div>
                    <div className="te-track-picker">
                      <span className="te-mini-heading">Terlarang</span>
                      {renderTrackPillGroup(rule.forbiddenTracks ?? [], 'forb', (tn) => {
                        const curForb = rule.forbiddenTracks ?? [];
                        const active = curForb.includes(tn);
                        const nextForb = active ? curForb.filter((x) => x !== tn) : [...curForb, tn];
                        const nextPref = rule.preferredTracks.filter((x) => x !== tn);
                        updateRule(rule.id, {
                          preferredTracks: nextPref,
                          forbiddenTracks: nextForb,
                        });
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
