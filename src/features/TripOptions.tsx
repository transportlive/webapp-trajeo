import { useState } from 'react';
import { View } from 'react-native';
import { useCarriers, useTripFilter } from '@/features/carriers';
import { NetworkFilterChips } from '@/features/NetworkFilterChips';
import { preferences } from '@/features/preferences';
import { strings } from '@/i18n';
import { isFiltered } from '@/lib/networkFilter';
import { LinkButton } from '@/ui/Button';
import { Meta } from '@/ui/Txt';

/** Carriers and kinds that the trip may use. Folded, but never silent when it narrows the search. */
export function TripOptions() {
  const [open, setOpen] = useState(false);
  const filter = useTripFilter();
  if (useCarriers().length === 0) return null;
  const count = filter.carriers.length + filter.kinds.length;
  return (
    <View>
      <LinkButton label={open ? strings.trip.optionsHide : [strings.trip.options, count > 0 && strings.carriers.filterCount(count)].filter(Boolean).join(' · ')} onPress={() => setOpen(!open)} />
      {open ? <NetworkFilterChips filter={filter} onChange={(tripFilter) => preferences.set({ tripFilter })} /> : null}
      {open || isFiltered(filter) ? <Meta>{isFiltered(filter) ? strings.trip.narrow : strings.trip.optionsNote}</Meta> : null}
    </View>
  );
}
