import { Search, X } from 'lucide-react';
import { sfx } from '../../audio/sfx';
import type { NetworkFinancialAnalysis } from '../../sim/engine';
import type { Dispatch, SetStateAction } from 'react';

interface RouteProfitFiltersProps {
  search: string;
  setSearch: Dispatch<SetStateAction<string>>;
  statusFilter: 'all' | 'untung' | 'tipis' | 'rugi' | 'nonaktif';
  setStatusFilter: Dispatch<SetStateAction<'all' | 'untung' | 'tipis' | 'rugi' | 'nonaktif'>>;
  sortBy: 'profit_desc' | 'profit_asc' | 'cost_desc' | 'margin_desc';
  setSortBy: Dispatch<SetStateAction<'profit_desc' | 'profit_asc' | 'cost_desc' | 'margin_desc'>>;
  analysis: NetworkFinancialAnalysis;
}

/** Pencarian, filter, dan urutan daftar laba per relasi. */
export function RouteProfitFilters({
  search,
  setSearch,
  statusFilter,
  setStatusFilter,
  sortBy,
  setSortBy,
  analysis,
}: RouteProfitFiltersProps) {
  return (
    <div className="game-card u-p-10-12 u-gap-8">
      <div
        className="u-row u-gap-7 u-p-7-12 u-r-full u-bg-surface-alt"
        style={{ border: '1px solid var(--rule-soft)' }}
      >
        <Search size={13} color="var(--muted)" />
        <input
          className="u-border-none u-bg-none u-fs-11-5 u-fw-600 u-w-full u-c-ink"
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari relasi / kode..."
          style={{ outline: 'none' }}
        />
        {search && (
          <button
            className="u-border-none u-bg-none u-pointer u-p-2 u-c-muted"
            type="button"
            onClick={() => setSearch('')}
          >
            <X size={11} />
          </button>
        )}
      </div>

      <div className="u-row u-between u-gap-6 u-wrap">
        <div className="u-flex u-gap-4 u-wrap">
          {(
            [
              ['all', `Semua (${analysis.routes.length})`],
              ['untung', `Untung (${analysis.profitableCount})`],
              ['tipis', `Tipis (${analysis.thinMarginCount})`],
              ['rugi', `Rugi (${analysis.lossCount})`],
              ['nonaktif', `Kosong (${analysis.inactiveCount})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`game-btn ${statusFilter === id ? 'primary' : ''} u-p-3-7 u-fs-9-5`}
              onClick={() => {
                sfx.click();
                setStatusFilter(id);
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="u-flex u-gap-3 u-wrap">
          {(
            [
              ['profit_desc', 'Laba ↓'],
              ['profit_asc', 'Rugi ↑'],
              ['cost_desc', 'Biaya ↓'],
              ['margin_desc', 'Margin ↓'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`game-btn ${sortBy === id ? 'primary' : ''} u-p-2-6 u-fs-9`}
              onClick={() => {
                sfx.click();
                setSortBy(id);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
