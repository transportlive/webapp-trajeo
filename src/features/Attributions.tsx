import { View } from 'react-native';
import { useCarriers } from '@/features/carriers';
import { serverConfig } from '@/features/config';
import { openOutside } from '@/features/navigation';
import { strings } from '@/i18n';
import { useStore } from '@/lib/store';
import { space } from '@/theme/tokens';
import { LinkButton } from '@/ui/Button';
import { ExternalLink } from '@/ui/icons';
import { Txt } from '@/ui/Txt';

/** Who the timetables, positions and alerts come from: every carrier, with its licence. */
export function NetworkAttributions() {
  const config = useStore(serverConfig, (state) => state.config);
  const carriers = useCarriers();
  const listed = config?.attributions?.filter((item) => item.id !== 'addresses') ?? [];
  const items = listed.length ? listed : carriers.length ? carriers.map((carrier) => carrier.attribution) : config ? [config.attribution] : [];
  if (items.length === 0) return <Txt>{strings.sources.feedFallback}</Txt>;
  return items.map(({ text, url, license }) => (
    <View key={text} style={{ marginBottom: space.x2 }}>
      <Txt>{text}</Txt>
      <LinkButton label={license} role="link" icon={ExternalLink} hint={strings.common.opensOutside} onPress={() => void openOutside(url)} />
    </View>
  ));
}
