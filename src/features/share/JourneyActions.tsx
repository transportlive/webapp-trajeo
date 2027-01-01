import { StyleSheet, View } from 'react-native';
import type { Itinerary } from '@/models/itinerary';
import { siteOrigin } from '@/features/displays/page';
import { ownPlaces } from '@/features/language';
import { network } from '@/features/network';
import type { TripPlace } from '@/features/trip';
import { trip } from '@/features/trip';
import { strings } from '@/i18n';
import { locale } from '@/i18n/language';
import { serviceNow } from '@/lib/clock';
import { journeyLink, journeyOf } from '@/lib/journeyLink';
import { canPrint, printPage } from '@/lib/printSheet';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { Button, ButtonRow } from '@/ui/Button';
import { Printer, Share2 } from '@/ui/icons';
import { Meta } from '@/ui/Txt';
import { ShareOutcome, useShare } from './ShareOutcome';
import { journeySheet } from './journeySheet';

/** "Home" or "My position" is true for one person only, and tells about them. */
const nameless = (place: TripPlace) => ({ lat: place.lat, lon: place.lon, name: ownPlaces().includes(place.name) ? '' : place.name });

/** Shares a journey, or puts it on paper. What the link tells is said before it leaves. */
export function JourneyActions({ itinerary }: { itinerary: Itinerary }) {
  const ends = useStore(trip, (state) => state.selectedFor);
  const link = ends ? journeyLink(siteOrigin(), journeyOf(itinerary, nameless(ends.from), nameless(ends.to), ends.maxWalkMeters)) : '';
  const { share, outcome } = useShare(link, strings.trip.title);
  const print = () => printPage(journeySheet(itinerary, ends, network.get().byId, serviceNow()), locale());
  if (!ends) return null;
  return (
    <View style={styles.block}>
      <ButtonRow>
        <Button label={strings.share.journey} icon={Share2} onPress={share} />
        {canPrint() ? <Button label={strings.share.print} icon={Printer} onPress={print} /> : null}
      </ButtonRow>
      <Meta>{strings.share.journeyNote}</Meta>
      <ShareOutcome outcome={outcome} link={link} label={strings.share.journeyByHand} />
    </View>
  );
}

const styles = StyleSheet.create({ block: { marginTop: space.x3, gap: space.x2 } });
