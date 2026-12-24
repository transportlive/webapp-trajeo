import * as Haptics from 'expo-haptics';
import { useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { ApiError, NetworkError } from '@/api/client';
import { session } from '@/api/session';
import { locate } from '@/features/location';
import { useMapScene } from '@/features/mapScene';
import { goBack } from '@/features/navigation';
import { strings } from '@/i18n';
import type { LatLon } from '@/lib/geo';
import { invalidateResources } from '@/lib/resource';
import { useStore } from '@/lib/store';
import type { Palette } from '@/theme/tokens';
import { radius, size, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Pressy } from '@/ui/Pressy';
import { PeekArea } from '@/ui/Sheet';
import { SheetHeader } from '@/ui/SheetHeader';
import { Notice, errorText } from '@/ui/States';
import { Txt } from '@/ui/Txt';

type Outcome = { text: string; tone: keyof Palette; done: boolean };

function explain(error: unknown): Outcome {
  if (error instanceof NetworkError) return { text: strings.report.offline, tone: 'danger', done: false };
  if (error instanceof ApiError) {
    if (error.code === 'too_far') return { text: strings.report.tooFar, tone: 'danger', done: false };
    if (error.code === 'no_vehicle' || error.code === 'not_found') return { text: strings.report.gone, tone: 'danger', done: true };
    if (error.code === 'rate_limited' || error.code === 'conflict') return { text: strings.report.limited, tone: 'danger', done: true };
  }
  return { text: errorText(error), tone: 'danger', done: false };
}

export interface ReportOption<T> {
  value: T;
  label: string;
  detail?: string;
  picture: React.ReactNode;
}

/** Two taps in all. Choices of equal weight: a state, not a complaint. */
export function ReportForm<T>({ handle, title, options, earnsPoints, send }: {
  handle: number | null;
  title: string;
  options: ReportOption<T>[];
  earnsPoints?: boolean;
  /** Tells whether the server could check that the user is near the vehicle. */
  send: (value: T, position: LatLon | null, signedIn: boolean) => Promise<{ positionChecked?: boolean }>;
}) {
  const palette = usePalette();
  const signedIn = useStore(session, (state) => state.status === 'signedIn');
  const [sending, setSending] = useState<T | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  useMapScene(useMemo(() => ({ selectedVehicle: handle }), [handle]));

  if (handle === null) {
    return (
      <PeekArea>
        <SheetHeader title={strings.vehicle.title} />
        <Notice text={strings.report.gone} />
      </PeekArea>
    );
  }

  const choose = async (value: T) => {
    setSending(value);
    setOutcome(null);
    try {
      // Refusing the position is allowed: the report then weighs less.
      const receipt = await send(value, await locate(), signedIn);
      setOutcome({ text: receipt.positionChecked === false ? strings.report.sentUnchecked : strings.report.sent, tone: 'ok', done: true });
      invalidateResources(`vehicle/${handle}`);
      if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      setOutcome(explain(error));
    } finally {
      setSending(null);
    }
  };

  return (
    <PeekArea>
      <SheetHeader title={title} />
      {outcome ? (
        <View accessibilityLiveRegion="assertive" style={[styles.outcome, { borderLeftColor: palette[outcome.tone] }]}>
          <Txt token="bodyStrong" color={outcome.tone}>
            {outcome.text}
          </Txt>
        </View>
      ) : null}
      {outcome?.done ? (
        <Button label={strings.report.back} onPress={() => goBack()} />
      ) : (
        <View style={styles.choices}>
          {options.map(({ value, label, detail, picture }) => (
            <Pressy
              key={label}
              disabled={sending !== null}
              accessibilityLabel={[label, detail].filter(Boolean).join(', ')}
              accessibilityState={{ busy: sending === value }}
              onPress={() => void choose(value)}
              style={[styles.choice, { borderColor: palette.lineControl }]}
            >
              {picture}
              <View style={styles.grow}>
                <Txt token="bodyStrong">{sending === value ? strings.report.sending : label}</Txt>
                {detail ? (
                  <Txt token="meta" color="inkSecondary">
                    {detail}
                  </Txt>
                ) : null}
              </View>
            </Pressy>
          ))}
        </View>
      )}
      <Txt token="meta" color="inkSecondary" style={styles.note}>
        {`${strings.report.privacy} ${strings.report.device}`}
      </Txt>
      {signedIn || !earnsPoints ? null : (
        <Txt token="meta" color="inkSecondary" style={styles.note}>
          {strings.report.noPoints}
        </Txt>
      )}
    </PeekArea>
  );
}

const styles = StyleSheet.create({
  choices: { gap: space.x2 },
  choice: {
    minHeight: size.row,
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: space.x4,
    paddingVertical: space.x2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.x4,
  },
  grow: { flex: 1 },
  note: { marginTop: space.x3 },
  outcome: { borderLeftWidth: 3, paddingLeft: space.x3, paddingVertical: space.x2, marginBottom: space.x3 },
});
