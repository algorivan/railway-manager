import { ArrowLeft, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { sfx } from '../audio/sfx';
import { useGameStore } from '../store/useGameStore';

interface FullpageWorkspaceProps {
  /** Accessible name of the page, e.g. "Halaman Armada" */
  label: string;
  icon: ReactNode;
  title: string;
  /** Info button next to the title */
  info?: ReactNode;
  /** One or two core numbers on the right of the header */
  metrics?: ReactNode;
  /** Tutorial guide shown beside the page on desktop and above it on phones */
  guide?: ReactNode;
  tabs?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Full-page menu with one shared header. The bottom dock stays visible below it. */
export function FullpageWorkspace({
  label,
  icon,
  title,
  info,
  metrics,
  guide,
  tabs,
  className = '',
  children,
}: FullpageWorkspaceProps) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const backToMap = () => {
    sfx.click();
    setActivePanel(null);
  };

  return (
    <div className={`fullpage-workspace ${className}`.trim()} role="region" aria-label={label}>
      <div className="fullpage-workspace-shell">
        {guide && <div className="fullpage-guide-rail">{guide}</div>}
        <div className="fullpage-panel">
          <header className="panel-header">
            <div className="panel-title">
              <button type="button" className="fullpage-back-btn" onClick={backToMap}>
                <ArrowLeft size={13} /> Peta
              </button>
              {icon}
              <span className="fullpage-title-text">{title}</span>
              {info}
            </div>
            <div className="fullpage-header-side">
              {metrics}
              <button type="button" className="panel-close" aria-label="Tutup dan kembali ke peta" onClick={backToMap}>
                <X size={15} />
              </button>
            </div>
          </header>
          {tabs && <nav className="panel-tabs">{tabs}</nav>}
          {children}
        </div>
      </div>
    </div>
  );
}
