import { router } from 'expo-router';
import { View } from 'react-native';
import { api } from '@/api';
import { useResource } from '@/api/resource';
import { useRoute } from '@/features/network';
import { LineSign, useRouteContext } from '@/features/transit/LineSign';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { formatRadius } from '@/lib/time';
import type { BoardArea } from '@/models/board';
import type { Route } from '@/models/route';
import { Button, IconButton, LinkButton } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Divided, ListRow, SectionTitle } from '@/ui/Rows';
import { Segmented } from '@/ui/Segmented';
import { Meta, Txt } from '@/ui/Txt';
import { X } from '@/ui/icons';

const texts = strings.screens;
const pick = (what: 'stop' | 'route' | 'area') => router.push({ pathname: '/search', params: { pick: what } });

function StopLine({ id, onRemove }: { id: string; onRemove: () => void }) {
  const { data, error } = useResource(`board-stop/${id}`, (signal) => api.stop(id, signal), { staleMs: 3_600_000 });
  const name = data ? placeName(data.stop.name) : (error ? texts.unknownStop : strings.common.loading);
  return <ListRow title={name} trail={<IconButton label={texts.remove(name)} icon={X} onPress={onRemove} />} />;
}

export function StopPicker({ title, ids, most, onChange }: { title: string; ids: string[]; most: number; onChange: (ids: string[]) => void }) {
  return (
    <View>
      <SectionTitle>{title}</SectionTitle>
      <Meta>{texts.stopsHint}</Meta>
      {ids.map((id) => (
        <Divided key={id}>
          <StopLine id={id} onRemove={() => onChange(ids.filter((other) => other !== id))} />
        </Divided>
      ))}
      {ids.length < most ? <LinkButton label={texts.addStop} onPress={() => pick('stop')} /> : null}
    </View>
  );
}

function KnownLine({ route, onRemove }: { route: Route; onRemove: () => void }) {
  const context = useRouteContext(route);
  return (
    <ListRow
      lead={<LineSign route={route} />}
      title={placeName(route.longName)}
      detail={context}
      label={[strings.common.line(route.shortName), placeName(route.longName), context].filter(Boolean).join(', ')}
      trail={<IconButton label={texts.remove(strings.common.line(route.shortName))} icon={X} onPress={onRemove} />}
    />
  );
}

function RouteLine({ id, onRemove }: { id: string; onRemove: () => void }) {
  const route = useRoute(id);
  return route ? <KnownLine route={route} onRemove={onRemove} /> : <ListRow title={id} trail={<IconButton label={texts.remove(id)} icon={X} onPress={onRemove} />} />;
}

export function LinePicker({ ids, most, hint, onChange }: { ids: string[]; most: number; hint: string; onChange: (ids: string[]) => void }) {
  return (
    <View>
      <SectionTitle>{texts.lines}</SectionTitle>
      <Meta>{hint}</Meta>
      {ids.map((id) => (
        <Divided key={id}>
          <RouteLine id={id} onRemove={() => onChange(ids.filter((other) => other !== id))} />
        </Divided>
      ))}
      {ids.length < most ? <LinkButton label={texts.addLine} onPress={() => pick('route')} /> : null}
    </View>
  );
}

export function AreaPicker({ title, note, area, radii, removable, onChange }: {
  title: string;
  note?: string;
  area: BoardArea | null;
  radii: number[];
  removable?: boolean;
  onChange: (area: BoardArea | null) => void;
}) {
  return (
    <View>
      <SectionTitle>{title}</SectionTitle>
      {note ? <Meta>{note}</Meta> : null}
      {area ? (
        <>
          <Field label={texts.placeName} hint={texts.placeNameHint} value={area.name} maxLength={60} onChangeText={(name) => onChange({ ...area, name })} />
          <Txt token="label">{texts.radius}</Txt>
          <Segmented
            label={texts.radius}
            value={area.radiusMeters}
            options={radii.map((value) => ({ value, label: formatRadius(value) }))}
            onChange={(radiusMeters) => onChange({ ...area, radiusMeters })}
          />
          <LinkButton label={texts.changePlace} onPress={() => pick('area')} />
          {removable ? <LinkButton label={texts.removePlace} color="danger" onPress={() => onChange(null)} /> : null}
        </>
      ) : (
        <>
          <Txt color="inkSecondary">{texts.noPlace}</Txt>
          <Button label={texts.choosePlace} onPress={() => pick('area')} />
        </>
      )}
    </View>
  );
}
