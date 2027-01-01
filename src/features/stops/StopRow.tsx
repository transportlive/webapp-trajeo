import type { Stop } from '@/models/stop';
import { useCarrier } from '@/features/carriers';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { kindsText } from '@/lib/network';
import { CarrierBadge } from '@/features/transit/CarrierBadge';
import { ListRow } from '@/ui/Rows';

/** A stop with who serves it and with what: two networks may have a stop of the same name. */
export function StopRow({ stop, detail, lead, onPress }: {
  stop: Pick<Stop, 'name' | 'carrierId' | 'kinds'>;
  /** Added after what serves it. */
  detail?: string | null;
  lead?: React.ReactNode;
  onPress?: () => void;
}) {
  const carrier = useCarrier(stop.carrierId);
  const text = [kindsText(stop.kinds), detail].filter(Boolean).join(' · ');
  return (
    <ListRow
      lead={lead}
      title={placeName(stop.name)}
      tags={carrier ? <CarrierBadge carrierId={carrier.id} /> : null}
      detail={text}
      label={[placeName(stop.name), carrier && strings.carriers.spoken(carrier.name), text].filter(Boolean).join(', ')}
      onPress={onPress}
    />
  );
}
