import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFilm } from '@/features/film';
import { NoFilm } from '@/features/NoFilm';
import { collection, focusMap, useMapScene } from '@/features/mapScene';
import { goBack } from '@/features/navigation';
import { pastPlayer, pastState } from '@/features/past';
import { PlayerControls, SpeedChoice } from '@/features/PlayerControls';
import { filmStart, zoneDraft } from '@/features/zone';
import { strings } from '@/i18n';
import { dateField, parseDateTime } from '@/lib/brussels';
import { bboxAround } from '@/lib/geo';
import { useStore } from '@/lib/store';
import { formatClock } from '@/lib/time';
import { space } from '@/theme/tokens';
import { Button, ButtonRow } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { PeekArea } from '@/ui/Sheet';
import { Notice } from '@/ui/States';
import { Meta } from '@/ui/Txt';

const WINDOW = 1_800;
const DAY = 86_400;

const moment = (at: number) => strings.zone.moment(dateField(at), formatClock(at));

export default function FilmPage() {
  const film = useFilm();
  return film === 'all' ? <Player /> : <NoFilm title={strings.zone.filmTitle} text={film === 'general' ? strings.past.noZoneFilm : undefined} pending={film === null} />;
}

/** Recording of a circle, half an hour at a time. */
function Player() {
  const { center, radiusMeters } = useStore(zoneDraft, (state) => state);
  const limits = useStore(filmStart, (state) => state);
  const range = useStore(pastState, (state) => state.range);
  const [from, setFrom] = useState(limits.at);
  const [time, setTime] = useState(formatClock(limits.at));
  const [invalid, setInvalid] = useState<string | null>(null);

  useMapScene(
    useMemo(() => ({ stops: collection([]), zone: center ? { center, radiusMeters, editable: false } : null }), [center, radiusMeters]),
  );
  useEffect(() => {
    if (!center) return;
    // After the sheet has taken its new height.
    const timer = setTimeout(() => focusMap({ bbox: bboxAround(center, radiusMeters) }), 60);
    return () => clearTimeout(timer);
  }, [center, radiusMeters]);
  useEffect(() => {
    if (center) pastPlayer.openZone({ center, radiusMeters }, from, from + WINDOW);
  }, [center, radiusMeters, from]);
  useEffect(() => () => pastPlayer.close(), []);

  if (!center) {
    return (
      <PeekArea>
        <Notice text={strings.zone.how} />
        <Button label={strings.zone.open} onPress={() => router.replace('/zone')} />
      </PeekArea>
    );
  }

  const fits = (start: number) => start >= limits.min && start + WINDOW <= limits.max;
  const go = (start: number) => {
    setFrom(start);
    setTime(formatClock(start));
    setInvalid(null);
  };
  const goToTime = () => {
    const start = parseDateTime(dateField(from), time);
    if (start === null) setInvalid(strings.trip.invalidTime);
    else if (fits(start)) go(start);
    else setInvalid(strings.zone.filmLimits(moment(Math.ceil(limits.min / 60) * 60), moment(limits.max - WINDOW)));
  };

  return (
    <View>
      <PeekArea>
        {range ? <PlayerControls min={range.from} max={range.to} context={null} /> : null}
      </PeekArea>
      <View style={styles.block}>
        <ButtonRow>
          <Button label={strings.zone.previousWindow} disabled={!fits(from - WINDOW)} onPress={() => go(from - WINDOW)} />
          <Button label={strings.zone.nextWindow} disabled={!fits(from + WINDOW)} onPress={() => go(from + WINDOW)} />
        </ButtonRow>
        <ButtonRow>
          <Button label={strings.past.previousDay} disabled={!fits(from - DAY)} onPress={() => go(from - DAY)} />
          <Button label={strings.past.nextDay} disabled={!fits(from + DAY)} onPress={() => go(from + DAY)} />
        </ButtonRow>
      </View>
      <View style={styles.block}>
        <Field
          label={strings.zone.filmStart}
          value={time}
          onChangeText={setTime}
          onSubmitEditing={goToTime}
          keyboardType="numbers-and-punctuation"
          maxLength={5}
          error={invalid}
        />
        <Button label={strings.zone.filmGo} onPress={goToTime} />
      </View>
      <SpeedChoice />
      <View style={styles.block}>
        <Button label={strings.zone.filmBack} onPress={() => goBack('/zone')} />
      </View>
      <Meta style={styles.note}>
        {`${strings.zone.filmNote} ${strings.past.smoothed(30)}`}
      </Meta>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: space.x4, gap: space.x2 },
  note: { marginTop: space.x4 },
});
