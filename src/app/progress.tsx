import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { session } from '@/api/session';
import { useCarriers } from '@/features/carriers';
import { serverConfig } from '@/features/config';
import { network } from '@/features/network';
import { isLevelUp, learning, localBadges, preferences } from '@/features/preferences';
import { strings } from '@/i18n';
import { useResource } from '@/lib/resource';
import { useStore } from '@/lib/store';
import { brand, radius, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Check } from '@/ui/icons';
import { LinkButton } from '@/ui/Button';
import { SectionTitle } from '@/ui/Rows';
import { MascotNote } from '@/ui/MascotNote';
import { Screen } from '@/ui/Screen';
import { ErrorNotice, Notice, Skeleton } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';

const PHOTO_BADGES = new Set(['portraitist', 'family_album']);

/** Navy when earned, outlined otherwise. Never black and yellow: that is a line sign. */
function Badge({ name, rule, earned }: { name: string; rule: string; earned: boolean }) {
  const palette = usePalette();
  return (
    <View
      accessible
      accessibilityLabel={`${name}. ${rule}. ${earned ? strings.progress.earned : strings.progress.notEarned}.`}
      style={[
        styles.badge,
        earned
          ? { backgroundColor: brand.navy, borderColor: brand.navy }
          : { borderColor: palette.lineControl, borderStyle: 'dashed' },
      ]}
    >
      <View style={styles.badgeName}>
        {earned ? <Check size={18} strokeWidth={3} color={brand.honey} /> : null}
        <Txt token="signM" style={earned ? { color: brand.onNavy } : undefined}>
          {name}
        </Txt>
      </View>
      <Txt token="label" style={earned ? { color: brand.onNavy } : undefined} color="inkSecondary">
        {rule}
      </Txt>
    </View>
  );
}

export default function ProgressScreen() {
  const signedIn = useStore(session, (state) => state.status === 'signedIn');
  const shown = useStore(preferences, (state) => state.gamification);
  const photosEnabled = useStore(serverConfig, (state) => state.config?.photosEnabled ?? false);
  const local = useStore(learning, (state) => state);
  const carriers = useCarriers();
  const routes = useStore(network, (state) => state.byId);
  const { data, error, refresh } = useResource(signedIn && shown ? 'me/progress' : null, api.progress, { staleMs: 60_000 });
  // Compared with the level seen before this visit, so that the news stays until the page closes.
  const [seenLevel] = useState(() => preferences.get().seenLevel);
  const level = data?.level;
  useEffect(() => {
    if (level) preferences.set({ seenLevel: level });
  }, [level]);
  if (!shown) {
    return (
      <Screen>
        <Notice text={strings.progress.hidden} />
      </Screen>
    );
  }
  const available = carriers.filter((carrier) => carrier.available).map(({ id }) => id);
  const earned = new Set([...(data?.badges ?? []), ...localBadges(local, (id) => routes.get(id)?.carrierId, available)]);
  return (
    <Screen>
      {signedIn ? (
        data ? (
          <MascotNote height={112}>
            <View accessible>
              <Txt token="title">
                {isLevelUp(seenLevel, data.level)
                  ? strings.progress.levelUp(strings.progress.levels[data.level])
                  : strings.progress.levels[data.level]}
              </Txt>
              <Txt>{strings.progress.points(data.points)}</Txt>
              {data.nextLevelAt ? (
                <Meta>
                  {strings.progress.next(data.nextLevelAt)}
                </Meta>
              ) : null}
            </View>
          </MascotNote>
        ) : error ? (
          <ErrorNotice error={error} onRetry={refresh} />
        ) : (
          <Skeleton lines={2} />
        )
      ) : (
        <MascotNote>
          <Txt>{strings.progress.needsAccount}</Txt>
          <LinkButton label={strings.rule.createAccount} onPress={() => router.push('/account/sign-in')} />
        </MascotNote>
      )}
      <SectionTitle>{strings.progress.badges}</SectionTitle>
      <View style={styles.badges}>
        {Object.entries(strings.badges)
          .filter(([key]) => (photosEnabled || !PHOTO_BADGES.has(key)) && (key !== 'every_network' || available.length > 1))
          .map(([key, [name, rule]]) => (
            <Badge key={key} name={name} rule={rule} earned={earned.has(key)} />
          ))}
      </View>
      <SectionTitle>{strings.progress.rulesTitle}</SectionTitle>
      {strings.progress.rules.map((rule) => (
        <Txt key={rule} style={styles.rule}>
          {rule}
        </Txt>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  badges: { gap: space.x2 },
  badge: { borderWidth: 1.5, borderRadius: radius.sign, paddingHorizontal: space.x3, paddingVertical: space.x2 },
  badgeName: { flexDirection: 'row', alignItems: 'center', gap: space.x2 },
  rule: { marginBottom: space.x2 },
});
