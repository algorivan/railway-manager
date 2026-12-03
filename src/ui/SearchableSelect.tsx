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
 * Universal Search Box + Dropdown component used across all panels in Sepur Simulator.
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
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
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
        className={`game-select ${className}`.trim()}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          textAlign: 'left',
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.6 : 1,
          paddingRight: 8,
        }}
        onClick={() => {
          if (disabled) return;
          sfx.click();
          setOpen((prev) => !prev);
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, minWidth: 0 }}>
          {selected ? (
            <>
              <strong>{selected.label}</strong>
              {selected.sublabel && (
                <span className="mono" style={{ fontSize: 10, color: 'var(--muted)', marginLeft: 5 }}>
                  {selected.sublabel}
                </span>
              )}
            </>
          ) : (
            <span style={{ color: 'var(--muted)' }}>{placeholder}</span>
          )}
        </span>
        <ChevronDown size={13} color="var(--muted)" style={{ flexShrink: 0 }} />
      </button>

      {open && !disabled && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 5px)',
            left: 0,
            right: 0,
            zIndex: 70,
            background: '#ffffff',
            border: '1px solid var(--rule)',
            borderRadius: 12,
            overflow: 'hidden',
            boxShadow: 'var(--shadow-float)',
            display: 'flex',
            flexDirection: 'column',
            maxHeight: 240,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 8px',
              borderBottom: '1px solid var(--rule-soft)',
              background: 'var(--paper)',
            }}
          >
            <Search size={12} color="var(--cobalt)" style={{ flexShrink: 0 }} />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              style={{
                border: 'none',
                outline: 'none',
                background: 'transparent',
                fontSize: 11.5,
                fontWeight: 600,
                width: '100%',
                color: 'var(--ink)',
              }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  padding: 2,
                  color: 'var(--muted)',
                }}
              >
                <X size={11} />
              </button>
            )}
          </div>

          <div style={{ overflowY: 'auto', flex: 1 }}>
            {filtered.length === 0 ? (
              <div style={{ padding: '10px 8px', fontSize: 11, color: 'var(--muted)', textAlign: 'center' }}>
                Tidak ada hasil untuk "{query}".
              </div>
            ) : (
              filtered.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '6px 9px',
                      border: 'none',
                      borderBottom: '1px solid var(--rule-soft)',
                      background: isSelected ? 'var(--cobalt-soft)' : '#ffffff',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 6,
                    }}
                    onClick={() => {
                      sfx.click();
                      onChange(opt.value);
                      setOpen(false);
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 11.5, fontWeight: isSelected ? 800 : 700, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {opt.label}
                      </div>
                      {opt.sublabel && (
                        <div className="mono" style={{ fontSize: 9.5, color: 'var(--muted)' }}>
                          {opt.sublabel}
                        </div>
                      )}
                    </div>
                    {opt.badge && (
                      <span
                        className="badge-tag mono"
                        style={{
                          fontSize: 8,
                          padding: '1px 4px',
                          background: 'var(--paper)',
                          color: opt.badgeColor ?? 'var(--cobalt)',
                          border: `1px solid ${opt.badgeColor ?? 'var(--cobalt)'}`,
                          flexShrink: 0,
                        }}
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
