import { useGameStore } from '../store/useGameStore';
import { TrainDetails } from './trainDrawer/TrainDetails';
import { RescueTrainDetails } from './trainDrawer/RescueTrainDetails';

export { TrainsetEditor } from './trainDrawer/TrainsetEditor';

export function TrainSideDrawer() {
  const selectedTrainId = useGameStore((s) => s.selectedTrainId);
  const activePanel = useGameStore((s) => s.activePanel);
  const game = useGameStore((s) => (s.selectedTrainId && s.activePanel === null ? s.game : null));
  const train = selectedTrainId ? game?.trainsets[selectedTrainId] : undefined;
  const rescueUnit = selectedTrainId ? game?.rescueUnits?.[selectedTrainId] : undefined;

  if (activePanel !== null || !game) return null;
  if (train) return <TrainDetails key={train.id} game={game} train={train} />;
  if (rescueUnit) return <RescueTrainDetails key={rescueUnit.id} game={game} rescueUnit={rescueUnit} />;
  return null;
}
