import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LineSign } from '@/features/transit/LineSign';
import { strings } from '@/i18n';
import { placeName } from '@/i18n/names';
import { colon } from '@/i18n/formats';
import type { LineGroup } from '@/lib/lineGroups';
import { isService } from '@/lib/lineGroups';
import { LinkButton } from '@/ui/Button';
import { Chip, chipRow } from '@/ui/Chip';
import { Meta } from '@/ui/Txt';

const FIRST_LINES = 6;

/** What a line is called when only its number shows: its course, or how many it has. */
export const groupText = ({ route, ids, detail }: LineGroup) =>
  [strings.common.line(route.shortName), detail ?? (ids.length > 1 && isService(route) ? strings.stop.courses(ids.length) : placeName(route.longName))].join(', ');

/** One chip per line of a stop. A few first: a large station has dozens. */
export function LineFilter({ groups, value, onChange }: { groups: LineGroup[]; value: string | null; onChange: (key: string | null) => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? groups : groups.slice(0, FIRST_LINES);
  return (
    <View>
      <View accessibilityLabel={strings.stop.filter} style={chipRow}>
        {shown.map((group) => (
          <Chip key={group.key} label={`${strings.stop.filter}${colon()} ${groupText(group)}`} selected={value === group.key} onPress={() => onChange(value === group.key ? null : group.key)}>
            {/* A sign alone would keep to the top of the chip. */}
            <View>
              <LineSign route={group.route} />
            </View>
            {group.detail ? <Meta style={styles.detail}>{group.detail}</Meta> : null}
          </Chip>
        ))}
      </View>
      {shown.length < groups.length ? <LinkButton label={strings.stop.allLines(groups.length)} onPress={() => setAll(true)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ detail: { flexShrink: 1 } });
