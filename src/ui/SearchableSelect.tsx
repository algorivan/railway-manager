import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { sfx } from '../audio/sfx';

export interface SearchableSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  badgeColor?: string;
  searchText?: string;
}

interface SearchableSelectProps {
  options: SearchableSelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
}

/**
 * Universal Search Box + Dropdown component used across all panels in Indonesia Railway Manager.
 */
export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = 'Pilih...',
  searchPlaceholder = 'Cari...',
  disabled = false,
  className = '',
  style,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      setQuery('');
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => {
      const hay = `${o.label} ${o.sublabel ?? ''} ${o.badge ?? ''} ${o.searchText ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [options, query]);

  return (
    <div ref={wrapperRef} style={{ position: 'relative', ...style }}>
      <button
        type="button"
        disabled={disabled}
        className={`${`game-select ${className}`.trim()} u-row u-between u-gap-6 u-text-left`}
        style={{ cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.6 : 1, paddingRight: 8 }}
        onClick={() => {
          if (disabled) return;
          sfx.click();
          setOpen((prev) => !prev);
        }}
      >
        <span className="u-truncate u-flex-1 u-min-w-0">
          {selected ? (
            <>
              <strong>{selected.label}</strong>
              {selected.sublabel && (
                <span className="mono u-fs-10 u-c-muted" style={{ marginLeft: 5 }}>
                  {selected.sublabel}
                </span>
              )}
            </>
          ) : (
            <span className="u-c-muted">{placeholder}</span>
          )}
        </span>
        <ChevronDown size={13} color="var(--muted)" style={{ flexShrink: 0 }} />
      </button>

      {open && !disabled && (
        <div
          className="u-col u-r-12 u-clip"
          style={{ position: 'absolute', top: 'calc(100% + 5px)', left: 0, right: 0, zIndex: 70, background: '#ffffff', border: '1px solid var(--rule)', boxShadow: 'var(--shadow-float)', maxHeight: 240 }}
        >
          <div
            className="u-row u-gap-6 u-p-6-8 u-bg-paper"
            style={{ borderBottom: '1px solid var(--rule-soft)' }}
          >
            <Search size={12} color="var(--cobalt)" style={{ flexShrink: 0 }} />
            <input
              className="u-border-none u-bg-none u-fs-11-5 u-fw-600 u-w-full u-c-ink"
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              style={{ outline: 'none' }}
            />
            {query && (
              <button
                className="u-border-none u-bg-none u-pointer u-p-2 u-c-muted"
                type="button"
                onClick={() => setQuery('')}
              >
                <X size={11} />
              </button>
            )}
          </div>

          <div className="u-scroll-y u-flex-1">
            {filtered.length === 0 ? (
              <div className="u-fs-11 u-c-muted u-text-center" style={{ padding: '10px 8px' }}>
                Tidak ada hasil untuk "{query}".
              </div>
            ) : (
              filtered.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    className="u-row u-w-full u-text-left u-p-6-9 u-pointer u-between u-gap-6"
                    key={opt.value}
                    type="button"
                    style={{ border: 'none', borderBottom: '1px solid var(--rule-soft)', background: isSelected ? 'var(--cobalt-soft)' : '#ffffff' }}
                    onClick={() => {
                      sfx.click();
                      onChange(opt.value);
                      setOpen(false);
                    }}
                  >
                    <div className="u-min-w-0 u-flex-1">
                      <div className="u-truncate u-fs-11-5 u-c-ink" style={{ fontWeight: isSelected ? 800 : 700 }}>
                        {opt.label}
                      </div>
                      {opt.sublabel && (
                        <div className="mono u-fs-9-5 u-c-muted">
                          {opt.sublabel}
                        </div>
                      )}
                    </div>
                    {opt.badge && (
                      <span
                        className="badge-tag mono u-fs-8 u-p-1-4 u-bg-paper u-shrink-0"
                        style={{ color: opt.badgeColor ?? 'var(--cobalt)', border: `1px solid ${opt.badgeColor ?? 'var(--cobalt)'}` }}
                      >
                        {opt.badge}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
