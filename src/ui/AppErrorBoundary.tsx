import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { dismissBootShell } from '../boot/bootShell';
import { useGameStore } from '../store/useGameStore';
import { captureAppError } from '../utils/telemetry';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'Kesalahan tampilan tidak terduga.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    dismissBootShell();
    captureAppError(error, `react.ErrorBoundary:${info.componentStack?.slice(0, 80) ?? ''}`);
  }

  private handleBackToMenu = () => {
    try {
      useGameStore.setState({
        showMainMenu: true,
        launch: null,
        activePanel: null,
        selectedTrainId: null,
        selectedStationId: null,
        station3DId: null,
      });
    } catch {
      // fallback to reload
    }
    this.setState({ hasError: false, errorMessage: '' });
  };

  private handleReload = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="onboarding-backdrop" role="alert">
        <div className="boot-loading-card" style={{ maxWidth: 420 }}>
          <div className="boot-loading-banner" style={{ background: 'var(--vermilion)' }}>
            <span>INDONESIA RAILWAY MANAGER · PEMULIHAN SISTEM</span>
            <AlertTriangle size={16} />
          </div>
          <div className="boot-loading-body" style={{ gap: 10, textAlign: 'left', alignItems: 'stretch' }}>
            <strong style={{ fontSize: 15, color: 'var(--ink)' }}>
              Terjadi Gangguan Tampilan
            </strong>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)', lineHeight: 1.45 }}>
              Data permainan Anda tetap aman di penyimpanan lokal &amp; cloud. Laporan error sudah dicatat otomatis.
            </p>
            <div
              className="mono"
              style={{
                fontSize: 10.5,
                padding: '7px 9px',
                borderRadius: 8,
                background: 'var(--vermilion-soft)',
                color: 'var(--vermilion)',
                wordBreak: 'break-word',
              }}
            >
              {this.state.errorMessage}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <button
                type="button"
                className="game-btn primary"
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={this.handleBackToMenu}
              >
                <Home size={13} /> Menu Utama
              </button>
              <button
                type="button"
                className="game-btn"
                style={{ flex: 1, justifyContent: 'center' }}
                onClick={this.handleReload}
              >
                <RotateCcw size={13} /> Muat Ulang
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
