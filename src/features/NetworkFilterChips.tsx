import { View } from 'react-native';
import { useCarriers } from '@/features/carriers';
import { strings } from '@/i18n';
import { kindName } from '@/lib/network';
import type { NetworkFilter } from '@/lib/networkFilter';
import { kindsOf, toggled } from '@/lib/networkFilter';
import { CarrierBadge } from '@/features/transit/CarrierBadge';
import { Chip, chipRow } from '@/ui/Chip';
import { Txt } from '@/ui/Txt';
import { VehiclePicture } from '@/ui/VehiclePicture';

/** Carriers and kinds side by side, for the map and for a trip. Nothing picked means everything. */
export function NetworkFilterChips({ filter, onChange }: { filter: NetworkFilter; onChange: (filter: NetworkFilter) => void }) {
  const carriers = useCarriers().filter((carrier) => carrier.available);
  const ids = carriers.map(({ id }) => id);
  const kinds = kindsOf(carriers);
  if (carriers.length === 0) return null;
  return (
    <View>
      <Txt token="label">{strings.carriers.title}</Txt>
      <View role="group" accessibilityLabel={strings.carriers.title} style={chipRow}>
        {carriers.map(({ id, name }) => (
          <Chip key={id} label={name} selected={filter.carriers.includes(id)} onPress={() => onChange({ ...filter, carriers: toggled(filter.carriers, id, ids) })}>
            <CarrierBadge carrierId={id} large />
          </Chip>
        ))}
      </View>
      <Txt token="label">{strings.carriers.kinds}</Txt>
      <View role="group" accessibilityLabel={strings.carriers.kinds} style={chipRow}>
        {kinds.map((kind) => (
          <Chip key={kind} label={kindName(kind)} selected={filter.kinds.includes(kind)} onPress={() => onChange({ ...filter, kinds: toggled(filter.kinds, kind, kinds) })}>
            <VehiclePicture kind={kind} height={24} />
            <Txt token="label">{kindName(kind)}</Txt>
          </Chip>
        ))}
      </View>
    </View>
  );
}
