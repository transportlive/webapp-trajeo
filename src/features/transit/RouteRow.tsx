import { memo } from 'react';
import type { Route } from '@/models/route';
import { useCarrier } from '@/features/carriers';
import { CarrierBadge } from '@/features/transit/CarrierBadge';
import { LineSign, useRouteContext } from '@/features/transit/LineSign';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { ListRow } from '@/ui/Rows';

export const RouteRow = memo(function RouteRow({ route, detail, onPress, trail }: {
  route: Route;
  detail?: string | null;
  onPress?: (route: Route) => void;
  trail?: React.ReactNode;
}) {
  const context = useRouteContext(route);
  const carrier = useCarrier(route.carrierId);
  const secondary = [context, detail].filter(Boolean).join(' · ');
  return (
    <ListRow
      lead={<LineSign route={route} />}
      title={placeName(route.longName)}
      tags={carrier ? <CarrierBadge carrierId={carrier.id} /> : null}
      detail={secondary}
      label={[strings.common.line(route.shortName), carrier && strings.carriers.spoken(carrier.name), placeName(route.longName), secondary].filter(Boolean).join(', ')}
      onPress={onPress ? () => onPress(route) : undefined}
      trail={trail}
    />
  );
});
