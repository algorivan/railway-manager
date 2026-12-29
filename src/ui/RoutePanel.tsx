import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Map } from 'lucide-react';
import { sfx } from '../audio/sfx';
import { sortRoutesNewestFirst } from '../sim/opsSystems';
import { getTrainIdleWindowSummary } from '../sim/engine';
import { getGuideStep } from '../sim/campaignGoals';
import { getStarterCorridorOffers } from '../sim/starterCorridor';
import { useGameStore } from '../store/useGameStore';
import { usePacedGame } from './usePacedGame';
import { FullpageWorkspace } from './FullpageWorkspace';
import { InfoGuideButton } from './GuidebookPanel';
import { PanelSideGuide } from './PanelSideGuide';
import { useRoutePathEditState } from './route/routePanelState';
import { useScheduleDraftState } from './route/routePanelState';
import { useRouteDetailState } from './route/routePanelState';
import { useNewRouteState } from './route/routePanelState';
import { useCorridorFilterState } from './route/routePanelState';
import { RouteManagementTab } from './route/RouteManagementTab';
import { NewRouteTab } from './route/NewRouteTab';
import { NetworkTab } from './route/NetworkTab';

export function RoutePanel() {
  const game = usePacedGame();
  const setActivePanel = useGameStore((s) => s.setActivePanel);
  const routeDraftFromId = useGameStore((s) => s.routeDraftFromId);
  const routeDraftIdleTrainId = useGameStore((s) => s.routeDraftIdleTrainId);
  const routeDraftToId = useGameStore((s) => s.routeDraftToId);
  const routeDraftFreightContractId = useGameStore((s) => s.routeDraftFreightContractId);
  const clearRoutePairDraft = useGameStore((s) => s.clearRoutePairDraft);
  const setCampaignSheet = useGameStore((s) => s.setCampaignSheet);
  const routeInitialTab = useGameStore((s) => s.routeInitialTab);
  const clearRouteDraftFromId = useGameStore((s) => s.clearRouteDraftFromId);
  const clearRouteInitialTab = useGameStore((s) => s.clearRouteInitialTab);
  const detail = useRouteDetailState(game);
  const starterPackage = game?.campaign?.starterPackage;
  const firstRouteDraft =
    starterPackage && Object.keys(game?.routes ?? {}).length === 0
      ? { fromId: starterPackage.stationIds[0], toId: starterPackage.destinationId }
      : null;
  const newRoute = useNewRouteState(game, routeDraftFromId, routeDraftIdleTrainId, {
    firstRoute: firstRouteDraft,
    toId: routeDraftToId,
    freightContract: routeDraftFreightContractId
      ? game?.freightContracts?.[routeDraftFreightContractId]
      : undefined,
  });
  useEffect(() => {
    clearRoutePairDraft();
  }, [clearRoutePairDraft]);
  const schedule = useScheduleDraftState();

  const [tab, setTab] = useState<'routes' | 'timetable' | 'new' | 'network'>(() => {
    if (!game) return 'routes';
    if (routeInitialTab) return routeInitialTab;
    if (routeDraftFromId) return 'new';
    if (game.tutorialStep === 4) return 'timetable';
    if (game.tutorialStep === 3 || firstRouteDraft) return 'new';
    const guideStep = getGuideStep(game);
    if (guideStep === 'add_trips' || guideStep === 'schedule_two' || guideStep === 'extra_trains') return 'timetable';
    return 'routes';
  });

  useEffect(() => {
    if (routeInitialTab) {
      setTab(routeInitialTab);
      clearRouteInitialTab();
    }
  }, [routeInitialTab, clearRouteInitialTab]);

  useEffect(() => {
    if (routeDraftFromId && routeDraftFromId !== '__NEW__') {
      newRoute.setFromId(routeDraftFromId);
      setTab('new');
    } else if (routeDraftIdleTrainId) {
      const latestGame = useGameStore.getState().game;
      const idleSummary = latestGame ? getTrainIdleWindowSummary(latestGame, routeDraftIdleTrainId) : null;
      const bestSt = idleSummary?.stationWindows[0]?.stationId ?? idleSummary?.anchorStationIds[0];
      if (bestSt) newRoute.setFromId(bestSt);
      setTab('new');
    }
  }, [routeDraftFromId, routeDraftIdleTrainId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActivePanel(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActivePanel]);
  const pathEdit = useRoutePathEditState();
  const routeDetailRef = useRef<HTMLDivElement>(null);
  const [routeSearch, setRouteSearch] = useState('');
  const [routeFilter, setRouteFilter] = useState<'all' | 'active' | 'no_fleet' | 'deficit' | 'unconfigured'>(
    'all',
  );
  const corridors = useCorridorFilterState();

  const unlockedStations = useMemo(
    () => (game ? Object.values(game.stations).filter((s) => s.unlocked && !s.isJunctionNode) : []),
    [game?.stations],
  );

  if (!game) return null;
  const routes = sortRoutesNewestFirst(game.routes);

  const showNewRouteGuide = tab === 'new' && game.tutorialStep === 3;
  const showScheduleGuide = tab === 'timetable' && game.tutorialStep === 4 && routes.length > 0;
  const showRouteSideGuide = showNewRouteGuide || showScheduleGuide;

  return (
    <FullpageWorkspace
      label="Halaman Rute, Jadwal dan Jaringan"
      icon={<Map size={16} />}
      title="Rute, Jadwal & Jaringan"
      info={<InfoGuideButton topic="ops" />}
      guide={
        showRouteSideGuide && (
          <>
            {showNewRouteGuide && (
              <PanelSideGuide
                tag={`RELASI ${newRoute.newRouteRedStep}/5`}
                title="Panduan Buat Relasi"
                instruction={
                  newRoute.newRouteRedStep === 1
                    ? game.company.startingHub === 'east'
                      ? '1. Pilih Stasiun Awal: Surabaya Gubeng (SGU)'
                      : '1. Pilih Stasiun Awal: Jakarta Gambir (GMR)'
                    : newRoute.newRouteRedStep === 2
                      ? game.company.startingHub === 'east'
                        ? '2. Pilih Stasiun Tujuan: Malang (ML)'
                        : '2. Pilih Stasiun Tujuan: Bandung (BD)'
                      : newRoute.newRouteRedStep === 3
                        ? '3. Kenali Karakteristik Relasi (Jarak, Jalur Ganda, Efisiensi)'
                        : newRoute.newRouteRedStep === 4
                          ? '4. Baca Supply & Demand penumpang koridor ini'
                          : '5. Beri Nama Layanan KA lalu klik Resmikan Relasi Baru'
                }
                actions={
                  <button
                    type="button"
                    className="game-btn primary u-p-4-10 u-fs-10"
                    onClick={() => {
                      sfx.click();
                      newRoute.setNewRouteRedStep((s) => (s >= 5 ? 1 : ((s + 1) as 1 | 2 | 3 | 4 | 5)));
                    }}
                  >
                    {newRoute.newRouteRedStep < 5 ? 'Lanjut →' : 'Ulang'}
                  </button>
                }
              />
            )}
            {showScheduleGuide && (
              <PanelSideGuide
                tag={`JADWAL ${schedule.schedRedStep}/6`}
                title="Panduan GAPEKA (Nilai A)"
                instruction={
                  schedule.schedRedStep === 1
                    ? '1. Pilih Stasiun Pemberhentian (Ekspres, Antarkota, atau Lokal).'
                    : schedule.schedRedStep === 2
                      ? '2. Geser slider Berangkat ke jam pagi 06:00–08:30 WIB.'
                      : schedule.schedRedStep === 3
                        ? '3. Geser slider Kembali agar jeda langsir aman ≥ 25 mnt.'
                        : schedule.schedRedStep === 4
                          ? '4. Geser Frekuensi ke 2× PP (keberangkatan Pagi & Sore PP).'
                          : schedule.schedRedStep === 5
                            ? '5. Atur Headway Pagi–Sore (7–9 jam) hingga Nilai GAPEKA = A.'
                            : '6. Nilai A tercapai! Tinjau grafik lalu klik Simpan GAPEKA (+Rp 12 M).'
                }
                actions={
                  <div className="u-iflex u-gap-5">
                    {schedule.schedRedStep > 1 && (
                      <button
                        type="button"
                        className="game-btn u-p-4-9 u-fs-10"
                        onClick={() => {
                          sfx.click();
                          schedule.setSchedRedStep((prev) => Math.max(1, prev - 1) as 1 | 2 | 3 | 4 | 5 | 6);
                        }}
                      >
                        ← Sebelumnya
                      </button>
                    )}
                    {schedule.schedRedStep < 6 && (
                      <button
                        type="button"
                        className="game-btn primary u-p-4-10 u-fs-10"
                        onClick={() => {
                          sfx.click();
                          schedule.setSchedRedStep((prev) => Math.min(6, prev + 1) as 1 | 2 | 3 | 4 | 5 | 6);
                        }}
                      >
                        Lanjut →
                      </button>
                    )}
                  </div>
                }
              />
            )}
          </>
        )
      }
      tabs={
        <>
          <button type="button" className="tab-btn" onClick={() => setActivePanel('commuter')}>
            KRL
          </button>
          {tab === 'new' ? (
            <button
              type="button"
              className="tab-btn"
              onClick={() => {
                clearRouteDraftFromId();
                setTab('routes');
              }}
            >
              <ArrowLeft size={15} /> Kembali ke Relasi
            </button>
          ) : (
            <button
              type="button"
              className={`tab-btn ${tab !== 'network' ? 'active' : ''}`}
              onClick={() => {
                if (tab === 'network') setTab('routes');
              }}
            >
              Relasi ({routes.length})
            </button>
          )}
          <button
            type="button"
            className={`tab-btn ${tab === 'network' ? 'active' : ''}`}
            onClick={() => setTab('network')}
          >
            Koridor
          </button>
        </>
      }
    >
      <div className="panel-body">
        {getStarterCorridorOffers(game).length > 0 && (
          <div className="first-corridor-note">
            <span>Belum ada koridor yang terbuka.</span>
            <button
              type="button"
              className="game-btn primary"
              onClick={() => {
                sfx.click();
                setActivePanel(null);
                setCampaignSheet('corridor');
              }}
            >
              Beli koridor pertama
            </button>
          </div>
        )}
        {(tab === 'routes' || tab === 'timetable') && (
          <RouteManagementTab
            game={game}
            detail={detail}
            schedule={schedule}
            tab={tab}
            setTab={setTab}
            pathEdit={pathEdit}
            routeDetailRef={routeDetailRef}
            routeSearch={routeSearch}
            setRouteSearch={setRouteSearch}
            routeFilter={routeFilter}
            setRouteFilter={setRouteFilter}
            unlockedStations={unlockedStations}
            routes={routes}
          />
        )}

        {tab === 'new' && (
          <NewRouteTab
            game={game}
            newRoute={newRoute}
            schedule={schedule}
            tab={tab}
            detail={detail}
            setTab={setTab}
            unlockedStations={unlockedStations}
          />
        )}

        {tab === 'network' && (
          <NetworkTab game={game} corridors={corridors} unlockedStations={unlockedStations} routes={routes} />
        )}
      </div>
    </FullpageWorkspace>
  );
}
