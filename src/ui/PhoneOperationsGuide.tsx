import { useState } from 'react';
import { ArrowUpRight, CalendarClock, ChevronLeft, CircleAlert, TrainFront } from 'lucide-react';
import {
  computeNetworkFinancialAnalysis,
  estimateRescueDispatch,
  formatTrainServiceLabel,
  getConnectionOpportunity,
} from '../sim/engine';
import type { GameState } from '../sim/types';
import { useGameStore } from '../store/useGameStore';
import { PriceTag } from './PriceTag';

export function PhoneOperationsGuide({
  game,
  onBack,
  onResumeGuide,
  onOpenLessons,
}: {
  game: GameState;
  onBack: () => void;
  onResumeGuide: () => void;
  onOpenLessons: () => void;
}) {
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const setSelectedTrainId = useGameStore((s) => s.setSelectedTrainId);
  const setSelectedStationId = useGameStore((s) => s.setSelectedStationId);
  const focusMapLocation = useGameStore((s) => s.focusMapLocation);
  const setDialogueMinimized = useGameStore((s) => s.setDialogueMinimized);
  const decideConnection = useGameStore((s) => s.decideConnection);
  const [result, setResult] = useState<{ message: string; stationId: string } | null>(null);

  const brokenTrain = Object.values(game.trainsets).find((train) => train.status === 'breakdown');
  const emergencyRoute = brokenTrain?.routeId ? game.routes[brokenTrain.routeId] : undefined;
  const emergencySegment = brokenTrain && emergencyRoute && !brokenTrain.blbAtStation && brokenTrain.segmentProgress > 0.02
    ? game.segments[emergencyRoute.segmentIds[brokenTrain.currentSegmentIndex]]
    : undefined;
  const emergencyLocation = emergencySegment?.name ?? (brokenTrain ? game.stations[brokenTrain.lastStationId]?.name : undefined);
  const assignedRescue = brokenTrain?.assignedRescueUnitId
    ? game.rescueUnits?.[brokenTrain.assignedRescueUnitId]
    : undefined;
  const rescueEstimate = brokenTrain && !assignedRescue ? estimateRescueDispatch(game, brokenTrain.id) : null;
  const returningRescue = !brokenTrain && Object.values(game.rescueUnits ?? {}).find((unit) => unit.status === 'returning');
  const connection = !brokenTrain ? getConnectionOpportunity(game) : null;
  const station = connection ? game.stations[connection.stationId] : undefined;
  const boardStation = result ? game.stations[result.stationId] ?? station : station;
  const hasRelasi = Object.keys(game.routes).length > 0;
  const hasCompletedTrip = game.totalTripsCompleted > 0;
  const marginAlert = game.tutorialStep === 'done' && hasCompletedTrip && !brokenTrain
    ? computeNetworkFinancialAnalysis(game).routes.find((route) => route.profitStatus === 'rugi' || route.profitStatus === 'tipis')
    : undefined;

  return (
    <div className="phone-subapp phone-operations">
      <header className="phone-app-header">
        <button type="button" className="phone-header-btn" aria-label="Kembali ke Menu Utama HP" onClick={onBack}>
          <ChevronLeft size={18} />
        </button>
        <div className="phone-chat-title"><strong>Panduan Operasi</strong></div>
      </header>
      <div className="phone-subapp-scroll phone-operations-list">
        {brokenTrain && (
          <section className="phone-operations-card priority">
            <span className="phone-operations-tag"><CircleAlert size={14} /> Emergency</span>
            <h3>{formatTrainServiceLabel(game, brokenTrain)} mogok</h3>
            {emergencyLocation && <p>{emergencyLocation}, delay {Math.round(brokenTrain.delayMin ?? 0)} menit.</p>}
            <p>{assignedRescue
              ? `${assignedRescue.code} sudah ditugaskan. Pantau pemulihan dari Detail KA.`
              : rescueEstimate
                ? <>{rescueEstimate.rescueUnit.code} tersedia, estimasi {rescueEstimate.etaMin} menit <PriceTag amount={rescueEstimate.dispatchFee} size="xs" /></>
                : 'NR belum tersedia. Buka Detail KA untuk melihat opsi pemulihan yang aktif.'}</p>
            <p>Buka Detail KA. Pilih Kirim NR jika tersedia, lalu cek Jadwal saat lintas pulih.</p>
            <button type="button" className="game-btn primary" onClick={() => {
              setActivePanel(null);
              setSelectedTrainId(brokenTrain.id);
              setDialogueMinimized(true);
            }}>Buka Detail KA <ArrowUpRight size={13} /></button>
          </section>
        )}
        {returningRescue && (
          <section className="phone-operations-card">
            <span className="phone-operations-tag"><CalendarClock size={14} /> Recovery</span>
            <h3>Periksa Jadwal Setelah Evakuasi</h3>
            <p>{returningRescue.code} kembali ke depo. Buka Jadwal untuk melihat slot berikutnya dan KA yang masih terlambat.</p>
            <button type="button" className="game-btn primary" onClick={() => {
              setActivePanel('timetable');
              setDialogueMinimized(true);
            }}>Buka Jadwal <ArrowUpRight size={13} /></button>
          </section>
        )}

        {game.tutorialStep !== 'done' && (
          <section className="phone-operations-card">
            <span className="phone-operations-tag"><TrainFront size={14} /> Onboarding</span>
            <h3>Peluit Pertama</h3>
            <p>Buka arahan aktif untuk melihat tombol berikutnya dan dampaknya.</p>
            <button type="button" className="game-btn primary" onClick={onResumeGuide}>Lanjutkan Onboarding</button>
          </section>
        )}

        <p className="phone-operations-result" role="status">{result?.message}</p>
        {connection && station && (
          <section className="phone-operations-card">
            <span className="phone-operations-tag"><CalendarClock size={14} /> Special Event</span>
            <h3>Sambungan 12 Menit</h3>
            <p>{station.name}: {connection.inbound.trainName} tiba {connection.inbound.etaHHMM}, {connection.outbound.trainName} berangkat {connection.outbound.etaHHMM}.</p>
            <div className="phone-operations-options">
              <button type="button" className="phone-reply-chip main" onClick={() => {
                setResult({
                  stationId: station.id,
                  message: decideConnection(connection, 'hold')
                    ? 'Keberangkatan ditahan. Cek jam terbaru dan keterlambatan di papan stasiun.'
                    : 'Slot atau estimasi kedatangan berubah. Cek papan stasiun sebelum memilih lagi.',
                });
              }}>
                <span className="phone-reply-body">
                  <strong>Tahan {connection.holdMinutes} menit</strong>
                  <small>Memberi waktu sambungan. Keberangkatan KA ini mundur dan keterlambatan bertambah.</small>
                </span>
              </button>
              <button type="button" className="phone-reply-chip question" onClick={() => {
                setResult({
                  stationId: station.id,
                  message: decideConnection(connection, 'keep')
                    ? 'Slot dipertahankan. Cek waktu kedatangan dan keberangkatan di papan stasiun.'
                    : 'Slot atau estimasi kedatangan berubah. Cek papan stasiun sebelum memilih lagi.',
                });
              }}>
                <span className="phone-reply-body">
                  <strong>Pertahankan Slot</strong>
                  <small>Jadwal tetap berjalan. KA pengumpan bisa tiba setelah KA utama berangkat.</small>
                </span>
              </button>
            </div>
          </section>
        )}
        {boardStation && (
          <button type="button" className="game-btn" onClick={() => {
            setActivePanel(null);
            setSelectedStationId(boardStation.id);
            focusMapLocation(boardStation.lat, boardStation.lng);
            setDialogueMinimized(true);
          }}>Buka Papan {boardStation.name} <ArrowUpRight size={13} /></button>
        )}

        {game.tutorialStep === 'done' && (
          <section className="phone-operations-card">
            <span className="phone-operations-tag"><TrainFront size={14} /> Growth</span>
            <h3>{marginAlert ? marginAlert.routeName : hasRelasi ? 'Tinjau Layanan' : 'Buka Relasi Perdana'}</h3>
            {marginAlert && (
              <p>Proyeksi okupansi {Math.round(marginAlert.loadFactorPct)}%, laba <PriceTag amount={marginAlert.estDailyProfit} total suffix="per hari" size="xs" /></p>
            )}
            <p>{hasRelasi
              ? 'Buka Keuangan. Bandingkan pendapatan, BBM, kru, dan Maintenance sebelum menambah frekuensi.'
              : 'Buka Rute lalu + Relasi. Cek demand sebelum menetapkan asal dan tujuan.'}</p>
            <button type="button" className="game-btn primary" onClick={() => {
              if (hasRelasi) setActivePanel('staff');
              else useGameStore.getState().openRoutePanelTab('new');
              setDialogueMinimized(true);
            }}>{hasRelasi ? 'Buka Keuangan' : 'Buka + Relasi'} <ArrowUpRight size={13} /></button>
            <button type="button" className="game-btn" onClick={onOpenLessons}>Buka Panduan Lanjutan</button>
          </section>
        )}
      </div>
    </div>
  );
}
