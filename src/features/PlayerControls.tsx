import * as Haptics from 'expo-haptics';
import { Platform, StyleSheet, View } from 'react-native';
import { useFeedMode } from '@/features/config';
import { liveStatus } from '@/features/mapDriver';
import { PAST_SPEEDS, pastPlayer, pastState } from '@/features/past';
import { TimeSlider } from '@/features/TimeSlider';
import { strings } from '@/i18n';
import { useStore } from '@/lib/store';
import { formatClock, formatDay } from '@/lib/time';
import { space } from '@/theme/tokens';
import { Button, ButtonRow } from '@/ui/Button';
import { Segmented } from '@/ui/Segmented';
import { ErrorNotice, Notice } from '@/ui/States';
import { Txt } from '@/ui/Txt';

export function stepPlayer(seconds: number) {
  const { at } = pastState.get();
  pastPlayer.pause();
  if (at !== null) pastPlayer.seek(at + seconds);
  if (Platform.OS !== 'web') void Haptics.selectionAsync();
}

/** Clock, track and buttons of a recording. */
export function PlayerControls({ min, max, context }: { min: number; max: number; context?: string | null }) {
  const { range, at, playing, loading, error, gap } = useStore(pastState, (state) => state);
  const replayed = useFeedMode() === 'replay';
  const demo = range?.demo ?? replayed;
  const vehicles = useStore(liveStatus, (state) => state.visible);
  return (
    <>
      <Txt token="signXL" style={{ opacity: loading ? 0.6 : 1 }}>
        {at === null ? '--:--' : formatClock(at)}
      </Txt>
      <Txt token="meta" color="inkSecondary">
        {[at !== null && formatDay(at), context, at !== null && !gap && !loading && strings.past.vehicles(vehicles), strings.past.approximate].filter(Boolean).join(' · ')}
      </Txt>
      {at !== null && range ? (
        <TimeSlider min={min} max={max} value={at} onStart={() => pastPlayer.pause()} onChange={(value) => pastPlayer.seek(value)} />
      ) : null}
      <ButtonRow>
        <Button label={strings.past.minusShort} onPress={() => stepPlayer(-60)} style={styles.small} />
        <Button
          label={playing ? strings.past.pause : strings.past.play}
          kind="primary"
          disabled={at === null}
          onPress={() => (playing ? pastPlayer.pause() : pastPlayer.play())}
          style={styles.small}
        />
        <Button label={strings.past.plusShort} onPress={() => stepPlayer(60)} style={styles.small} />
      </ButtonRow>
      {demo ? <Notice text={strings.past.demo} /> : null}
      {gap ? <Notice text={strings.past.gap} /> : null}
      {error ? <ErrorNotice error={error} onRetry={() => at !== null && pastPlayer.seek(at)} /> : null}
    </>
  );
}

export function SpeedChoice() {
  const speed = useStore(pastState, (state) => state.speed);
  return (
    <View style={styles.block}>
      <Segmented
        label={strings.past.speed}
        value={speed}
        onChange={(value) => pastPlayer.setSpeed(value)}
        options={PAST_SPEEDS.map((value) => ({ value, label: `${value}×`, spoken: `${strings.past.speed} ${value}` }))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  small: { flexBasis: 0, paddingHorizontal: space.x2 },
  block: { marginTop: space.x4 },
});
