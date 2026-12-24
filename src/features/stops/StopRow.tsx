import type { Stop } from '@/models/stop';
import { useCarrier } from '@/features/carriers';
import { strings } from '@/i18n';
import { formatStopName, kindsText } from '@/lib/network';
import { CarrierBadge } from '@/features/transit/CarrierBadge';
import { ListRow } from '@/ui/Rows';

/** A stop with who serves it and with what: two networks may have a stop of the same name. */
export function StopRow({ stop, detail, lead, onPress }: {
  stop: Pick<Stop, 'name' | 'carrierId' | 'kinds'>;
  /** Added after the place. */
  detail?: string | null;
  lead?: React.ReactNode;
  onPress?: () => void;
}) {
  const carrier = useCarrier(stop.carrierId);
  const { stop: name, locality } = formatStopName(stop.name);
  const text = [kindsText(stop.kinds), locality, detail].filter(Boolean).join(' · ');
  return (
    <ListRow
      lead={lead}
      title={name}
      tags={carrier ? <CarrierBadge carrierId={carrier.id} /> : null}
      detail={text}
      label={[name, carrier && strings.carriers.spoken(carrier.name), text].filter(Boolean).join(', ')}
      onPress={onPress}
    />
  );
}
