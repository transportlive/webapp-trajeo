import { useMemo } from 'react';
import { View } from 'react-native';
import { useCarrierNames } from '@/features/carriers';
import { strings } from '@/i18n';
import { frameFor, trustOf } from '@/lib/display';
import { formatClock, formatDay } from '@/lib/time';
import type { ShownBoard } from '@/models/board';
import { palettes } from '@/theme/tokens';
import { useScheme } from '@/theme/useTheme';
import { TriangleAlert } from '@/ui/icons';
import { DeparturesView } from './DeparturesView';
import { DisplayLook, Say } from './kit';
import { WatchView } from './WatchView';

const texts = strings.display;
const HEADER = 118;
const NOTICE = 62;
const FOOTER = 48;
const EDGE = 48;

/** The whole of a screen, for a television as for the preview of its owner. */
export function DisplayBoard({ board: { name, theme, data }, width, height, now }: { board: ShownBoard; width: number; height: number; now: number }) {
  const device = useScheme();
  const carrierNames = useCarrierNames();
  const scheme = theme === 'auto' ? device : theme;
  const frame = frameFor(width, height);
  const { unit, portrait } = frame;
  const palette = palettes[scheme];
  const look = useMemo(() => ({ unit, portrait, scheme, palette }), [unit, portrait, scheme, palette]);
  const trust = trustOf(now - data.time);
  const notices = [
    trust === 'old' ? texts.old(formatClock(data.time)) : trust === 'timetable' ? texts.oldTimetable(formatClock(data.time)) : '',
    trust === 'fresh' && data.silentCarriers.length ? texts.silent(carrierNames(data.silentCarriers)) : '',
    data.demo ? texts.demo : '',
  ].filter(Boolean);
  const urgent = trust !== 'fresh';
  const inner = { width: width - 2 * EDGE * unit, height: height - (HEADER + FOOTER + (notices.length ? NOTICE : 0)) * unit };
  const carriers = [...new Set(data.lines.flatMap(({ carrierId }) => carrierId ?? []))];
  return (
    <DisplayLook value={look}>
      <View style={{ width, height, backgroundColor: palette.base, paddingHorizontal: EDGE * unit, overflow: 'hidden' }}>
        <View style={{ height: HEADER * unit, flexDirection: 'row', alignItems: 'center', gap: 32 * unit }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Say size={portrait ? 44 : 52} font="bold">
              {name}
            </Say>
          </View>
          <Say size={portrait ? 24 : 30} color="inkSecondary">
            {formatDay(now)}
          </Say>
          <Say size={76} font="bold">
            {formatClock(now)}
          </Say>
        </View>
        {notices.length ? (
          <View accessibilityLiveRegion="polite" style={{ height: NOTICE * unit, flexDirection: 'row', alignItems: 'center', gap: 16 * unit }}>
            <TriangleAlert size={34 * unit} strokeWidth={2} color={palette[urgent ? 'danger' : 'inkSecondary']} />
            <Say size={32} font="semibold" color={urgent ? 'danger' : 'inkSecondary'} style={{ flexShrink: 1 }}>
              {notices.join(' · ')}
            </Say>
          </View>
        ) : null}
        <View style={{ height: inner.height }}>
          {data.type === 'watch' ? <WatchView data={data} now={now} trust={trust} {...inner} /> : <DeparturesView data={data} now={now} trust={trust} height={inner.height} />}
        </View>
        <View style={{ height: FOOTER * unit, justifyContent: 'center' }}>
          <Say size={22} color="inkSecondary">
            {texts.source(carrierNames(carriers))}
          </Say>
        </View>
      </View>
    </DisplayLook>
  );
}
