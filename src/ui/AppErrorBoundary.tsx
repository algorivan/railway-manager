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
          <div className="boot-loading-body u-gap-10 u-text-left" style={{ alignItems: 'stretch' }}>
            <strong className="u-fs-15 u-c-ink">
              Terjadi Gangguan Tampilan
            </strong>
            <p className="u-m-0 u-fs-12 u-c-muted" style={{ lineHeight: 1.4 }}>
              Data simpanan tetap aman.
            </p>
            <div
              className="mono u-fs-10-5 u-p-7-9 u-r-8 u-bg-vermilion-soft u-c-vermilion"
              style={{ wordBreak: 'break-word' }}
            >
              {this.state.errorMessage}
            </div>
            <div className="u-flex u-gap-8 u-mt-4">
              <button
                type="button"
                className="game-btn primary u-flex-1 u-justify-center"
                onClick={this.handleBackToMenu}
              >
                <Home size={13} /> Menu Utama
              </button>
              <button
                type="button"
                className="game-btn u-flex-1 u-justify-center"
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
