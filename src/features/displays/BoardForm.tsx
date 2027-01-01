import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useCarriers } from '@/features/carriers';
import { picked } from '@/features/picker';
import { CarrierBadge } from '@/features/transit/CarrierBadge';
import { strings } from '@/i18n';
import { LANGUAGES, LANGUAGE_NAMES } from '@/i18n/language';
import { kindName } from '@/lib/network';
import { kindsOf, toggled } from '@/lib/networkFilter';
import type { BoardLanguage, BoardTheme } from '@/models/board';
import { space } from '@/theme/tokens';
import { Chip, chipRow } from '@/ui/Chip';
import { Field } from '@/ui/Field';
import { CheckRow, SectionTitle } from '@/ui/Rows';
import { Segmented } from '@/ui/Segmented';
import { Meta, Txt } from '@/ui/Txt';
import { AreaPicker, LinePicker, StopPicker } from './Pickers';
import { MAX_LINES, MAX_STOPS, RADII, WIDGETS } from './draft';
import type { Draft } from './draft';

const texts = strings.screens;
const THEMES: BoardTheme[] = ['auto', 'light', 'dark'];
const SPOKEN: BoardLanguage[] = [...LANGUAGES, 'turns'];

/** What the search page picked for this form, once each. */
function usePicked(onChange: (change: (draft: Draft) => Partial<Draft>) => void) {
  useEffect(() => {
    picked.set({ route: null, stop: null, area: null });
    return picked.subscribe(() => {
      const { route, stop, area } = picked.get();
      if (!route && !stop && !area) return;
      picked.set({ route: null, stop: null, area: null });
      onChange(({ type, routeIds, stopIds, area: before }) => {
        const radii = RADII[type];
        const radiusMeters = before?.radiusMeters ?? radii[1];
        return {
          ...(route && !routeIds.includes(route.id) ? { routeIds: [...routeIds, route.id].slice(0, MAX_LINES) } : null),
          ...(stop && !stopIds.includes(stop.id) ? { stopIds: [...stopIds, stop.id].slice(0, MAX_STOPS) } : null),
          // 60 characters at most, and 5 decimals: a metre.
          ...(area ? { area: { name: (area.name || texts.unnamedPlace).slice(0, 60), lat: Number(area.lat.toFixed(5)), lon: Number(area.lon.toFixed(5)), radiusMeters } } : null),
        };
      });
    });
  }, [onChange]);
}

function CarrierChoice({ picks, onChange }: { picks: string[]; onChange: (ids: string[]) => void }) {
  const carriers = useCarriers().filter(({ available }) => available);
  return (
    <View role="group" accessibilityLabel={texts.carriers} style={chipRow}>
      {carriers.map(({ id, name }) => (
        <Chip key={id} label={name} selected={picks.includes(id)} onPress={() => onChange(picks.includes(id) ? picks.filter((other) => other !== id) : [...picks, id])}>
          <CarrierBadge carrierId={id} large />
        </Chip>
      ))}
    </View>
  );
}

function DeparturesFields({ draft, set }: { draft: Draft; set: (patch: Partial<Draft>) => void }) {
  const kinds = kindsOf(useCarriers().filter(({ available }) => available));
  return (
    <>
      <SectionTitle>{texts.where}</SectionTitle>
      <Segmented
        label={texts.where}
        value={draft.where}
        options={[{ value: 'stops', label: texts.byStops }, { value: 'area', label: texts.byArea }]}
        onChange={(where) => set({ where })}
      />
      {draft.where === 'stops' ? (
        <StopPicker title={texts.stops} ids={draft.stopIds} most={MAX_STOPS} onChange={(stopIds) => set({ stopIds })} />
      ) : (
        <AreaPicker title={texts.place} area={draft.area} radii={RADII.departures} onChange={(area) => set({ area })} />
      )}
      <LinePicker ids={draft.routeIds} most={MAX_LINES} hint={draft.routeIds.length ? texts.linesHint : texts.allLines} onChange={(routeIds) => set({ routeIds })} />
      <SectionTitle>{texts.kinds}</SectionTitle>
      <View role="group" accessibilityLabel={texts.kinds} style={chipRow}>
        {kinds.map((kind) => (
          <Chip key={kind} label={kindName(kind)} selected={draft.kinds.includes(kind)} onPress={() => set({ kinds: toggled(draft.kinds, kind, kinds) })}>
            <Txt token="label">{kindName(kind)}</Txt>
          </Chip>
        ))}
      </View>
    </>
  );
}

function WatchFields({ draft, set }: { draft: Draft; set: (patch: Partial<Draft>) => void }) {
  const toggle = (widget: (typeof WIDGETS)[number], on: boolean) => set({ widgets: WIDGETS.filter((other) => (other === widget ? on : draft.widgets.includes(other))) });
  return (
    <>
      <SectionTitle>{texts.carriers}</SectionTitle>
      <Meta>{texts.carriersHint}</Meta>
      <CarrierChoice picks={draft.carriers} onChange={(carriers) => set({ carriers })} />
      <LinePicker ids={draft.routeIds} most={MAX_LINES} hint={texts.linesHint} onChange={(routeIds) => set({ routeIds })} />
      <AreaPicker title={texts.depot} note={texts.depotNote} area={draft.area} radii={RADII.watch} removable onChange={(area) => set({ area })} />
      <SectionTitle>{texts.widgets}</SectionTitle>
      <Meta>{texts.noDriver}</Meta>
      {WIDGETS.map((widget) => (
        <CheckRow key={widget} label={`${texts.widgetNames[widget][0]}. ${texts.widgetNames[widget][1]}.`} checked={draft.widgets.includes(widget)} onChange={(on) => toggle(widget, on)} />
      ))}
      <StopPicker title={texts.watchedStops} ids={draft.stopIds} most={MAX_STOPS} onChange={(stopIds) => set({ stopIds })} />
    </>
  );
}

export function BoardForm({ draft, onChange }: { draft: Draft; onChange: (change: (draft: Draft) => Partial<Draft>) => void }) {
  const set = (patch: Partial<Draft>) => onChange(() => patch);
  usePicked(onChange);
  return (
    <View>
      <Field label={texts.name} hint={texts.nameHint} value={draft.name} onChangeText={(name) => set({ name })} maxLength={60} />
      {draft.type === 'watch' ? <WatchFields draft={draft} set={set} /> : <DeparturesFields draft={draft} set={set} />}
      <SectionTitle>{texts.language}</SectionTitle>
      <Segmented
        label={texts.language}
        value={draft.language}
        options={SPOKEN.map((value) => (value === 'turns' ? { value, label: texts.turns } : { value, label: LANGUAGE_NAMES[value], lang: value }))}
        onChange={(language) => set({ language })}
      />
      <Meta>{texts.turnsHint}</Meta>
      <SectionTitle>{texts.theme}</SectionTitle>
      <View style={styles.theme}>
        <Segmented label={texts.theme} value={draft.theme} options={THEMES.map((value) => ({ value, label: texts.themes[value] }))} onChange={(theme) => set({ theme })} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ theme: { marginBottom: space.x4 } });
