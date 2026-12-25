import { Redirect } from 'expo-router';
import { mapChoice } from '@/features/map/choice';
import { MapChoice } from '@/features/map/MapChoice';
import { useStore } from '@/lib/store';

/** What was touched on the map. A page like the others, so that the way back closes it. */
export default function ChoicePage() {
  const choice = useStore(mapChoice, (state) => state.choice);
  return choice ? <MapChoice choice={choice} /> : <Redirect href="/" />;
}
