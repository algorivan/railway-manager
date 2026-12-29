import { StatusMark } from './Chips';
import type { ReactNode } from 'react';
import { ClipboardList } from 'lucide-react';

export interface SideGuideChecklistItem {
  label: string;
  ok: boolean;
}

interface PanelSideGuideProps {
  tag: string;
  title?: string;
  instruction: string;
  checklist?: SideGuideChecklistItem[];
  actions?: ReactNode;
  footerNote?: string;
}

/**
 * Separate sticky side placeholder for Panduan Rakit & all tutorial checklists.
 * On desktop (>= 900px), sits cleanly BESIDE the panel; on mobile, pins ABOVE the
 * scrollable panel body so players ALWAYS see instructions while scrolling down!
 */
export function PanelSideGuide({
  tag,
  title,
  instruction,
  checklist,
  actions,
  footerNote,
}: PanelSideGuideProps) {
  return (
    <aside
      className="panel-side-guide"
      aria-label={title ?? tag}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="panel-side-guide-head">
        <span className="tutorial-red-tag">
          <ClipboardList size={11} />
          {tag}
        </span>
        {title && <span className="panel-side-guide-title">{title}</span>}
      </div>

      <div className="panel-side-guide-text">{instruction}</div>

      {checklist && checklist.length > 0 && (
        <div className="panel-side-guide-checks">
          {checklist.map((it) => (
            <span
              key={it.label}
              className="badge-tag mono"
              style={{
                background: it.ok ? 'var(--emerald)' : '#ffffff',
                color: it.ok ? '#ffffff' : '#991b1b',
                border: `1px solid ${it.ok ? 'var(--emerald)' : '#ef4444'}`,
                fontSize: 9.5,
              }}
            >
              <StatusMark ok={it.ok} size={10} /> {it.label}
            </span>
          ))}
        </div>
      )}

      {actions && <div className="panel-side-guide-actions">{actions}</div>}

      {footerNote && <div className="panel-side-guide-note">{footerNote}</div>}
    </aside>
  );
}
