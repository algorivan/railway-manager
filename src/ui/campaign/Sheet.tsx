import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

/** Rangka lembar misi: judul, isi yang bisa digulir, dan tombol di bawah */
export function Sheet({
  title,
  kicker,
  onClose,
  children,
  footer,
}: {
  title: string;
  kicker?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="campaign-sheet-backdrop" onClick={onClose}>
      <section
        className="campaign-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="campaign-sheet-head">
          <div>
            {kicker && <span className="campaign-sheet-kicker">{kicker}</span>}
            <h2>{title}</h2>
          </div>
          <button type="button" className="campaign-icon-btn" aria-label="Tutup" onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        <div className="campaign-sheet-body">{children}</div>
        {footer && <footer className="campaign-sheet-foot">{footer}</footer>}
      </section>
    </div>
  );
}
