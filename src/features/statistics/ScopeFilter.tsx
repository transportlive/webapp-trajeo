import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useCarriers } from '@/features/carriers';
import { CarrierBadge } from '@/features/transit/CarrierBadge';
import { strings } from '@/i18n';
import { colon } from '@/i18n/formats';
import { kindName } from '@/lib/network';
import { kindsOf } from '@/lib/networkFilter';
import type { DayFilter, StatisticsScope } from '@/models/statistics';
import { space } from '@/theme/tokens';
import { LinkButton } from '@/ui/Button';
import { Chip, chipRow } from '@/ui/Chip';
import { Funnel, X } from '@/ui/icons';
import { Segmented } from '@/ui/Segmented';
import { Meta, Txt } from '@/ui/Txt';
import { VehiclePicture } from '@/ui/VehiclePicture';

const DAYS: DayFilter[] = ['all', 'working', 'resting'];

/** One carrier, one kind of vehicle, one kind of day, or all of them. Closed, it says what is chosen. */
export function ScopeFilter({ scope, onChange, line, withDays }: {
  scope: StatisticsScope;
  onChange: (scope: StatisticsScope) => void;
  /** The page of one line: its carrier and kind are known. */
  line?: boolean;
  withDays: boolean;
}) {
  const [open, setOpen] = useState(false);
  const texts = strings.statistics;
  const carriers = useCarriers();
  const chosen = carriers.find(({ id }) => id === scope.carrier);
  const kinds = kindsOf(chosen ? [chosen] : carriers);
  if (line && !withDays) return null;
  const summary = [
    ...(line ? [] : [chosen?.name ?? texts.allCarriers, scope.kind ? kindName(scope.kind) : null]),
    withDays && (line || scope.days !== 'all') ? texts.daysSpoken[scope.days] : null,
  ]
    .filter(Boolean)
    .join(', ');
  const pickCarrier = (id: string) => {
    const carrier = id === scope.carrier ? undefined : carriers.find((item) => item.id === id);
    onChange({ ...scope, carrier: carrier?.id ?? null, kind: carrier && scope.kind && !carrier.kinds.includes(scope.kind) ? null : scope.kind });
  };
  return (
    <View style={open ? styles.open : null}>
      <LinkButton label={open ? texts.filterClose : `${texts.filter}${colon()} ${summary}`} icon={open ? X : Funnel} onPress={() => setOpen(!open)} />
      {open && !line && carriers.length > 1 ? (
        <>
          <Txt token="label">{strings.carriers.title}</Txt>
          <View role="group" accessibilityLabel={strings.carriers.title} style={chipRow}>
            {carriers.map(({ id, name }) => (
              <Chip key={id} label={name} selected={id === scope.carrier} onPress={() => pickCarrier(id)}>
                <CarrierBadge carrierId={id} large />
              </Chip>
            ))}
          </View>
        </>
      ) : null}
      {open && !line && kinds.length > 1 ? (
        <>
          <Txt token="label">{strings.carriers.kinds}</Txt>
          <View role="group" accessibilityLabel={strings.carriers.kinds} style={chipRow}>
            {kinds.map((kind) => (
              <Chip key={kind} label={kindName(kind)} selected={kind === scope.kind} onPress={() => onChange({ ...scope, kind: kind === scope.kind ? null : kind })}>
                <VehiclePicture kind={kind} height={24} />
                <Txt token="label">{kindName(kind)}</Txt>
              </Chip>
            ))}
          </View>
        </>
      ) : null}
      {open && withDays ? (
        <>
          <Txt token="label">{texts.days}</Txt>
          <Segmented
            label={texts.days}
            value={scope.days}
            onChange={(days) => onChange({ ...scope, days })}
            options={DAYS.map((days) => ({ value: days, label: texts.dayFilters[days], spoken: texts.daysSpoken[days] }))}
          />
          <Meta>{texts.daysNote}</Meta>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ open: { marginBottom: space.x5 } });
