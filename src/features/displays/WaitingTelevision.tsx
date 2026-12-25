import { useMemo } from 'react';
import { View } from 'react-native';
import { strings } from '@/i18n';
import { frameFor } from '@/lib/display';
import { palettes } from '@/theme/tokens';
import { useScheme } from '@/theme/useTheme';
import { QrCode } from '@/ui/QrCode';
import { CodeTiles } from './CodeTiles';
import { DisplayLook, Say, useLook } from './kit';
import { siteOrigin, spokenAddress } from './page';

const texts = strings.television;
export const CONNECT_PATH = '/boards/connect';

function Step({ number, text }: { number: number; text: string }) {
  const { unit } = useLook();
  return (
    <View style={{ flexDirection: 'row', gap: 16 * unit }}>
      <Say size={38} font="bold" color="accent">
        {`${number}.`}
      </Say>
      <View style={{ flex: 1 }}>
        <Say size={38} lines={3}>
          {text}
        </Say>
      </View>
    </View>
  );
}

/** What a television shows until somebody has typed its code. Read from across a room, with nothing to press. */
export function WaitingTelevision({ code, known, failed, width, height }: { code: string | null; known: boolean; failed: boolean; width: number; height: number }) {
  const scheme = useScheme();
  const { unit, portrait } = frameFor(width, height);
  const palette = palettes[scheme];
  const look = useMemo(() => ({ unit, portrait, scheme, palette }), [unit, portrait, scheme, palette]);
  const address = spokenAddress(CONNECT_PATH);
  return (
    <DisplayLook value={look}>
      <View style={{ width, height, backgroundColor: palette.base, padding: 72 * unit, justifyContent: 'center', gap: 56 * unit }}>
        <View style={{ gap: 12 * unit }}>
          <Say size={72} font="bold" lines={2}>
            {texts.title}
          </Say>
          {known ? (
            <Say size={34} color="inkSecondary" lines={2}>
              {texts.ended}
            </Say>
          ) : null}
        </View>
        <View style={{ flexDirection: portrait ? 'column' : 'row', alignItems: portrait ? 'flex-start' : 'center', gap: 64 * unit }}>
          <QrCode text={siteOrigin() + CONNECT_PATH} size={(portrait ? 480 : 380) * unit} label={texts.qr(address)} />
          <View style={{ ...(portrait ? { width: '100%' as const } : { flex: 1 }), gap: 22 * unit }}>
            <Step number={1} text={texts.open(address)} />
            <Step number={2} text={texts.signIn} />
            <Step number={3} text={texts.type} />
          </View>
        </View>
        <View accessibilityLiveRegion="polite" style={{ gap: 20 * unit, minHeight: 230 * unit }}>
          {code ? <CodeTiles code={code} label={texts.spoken(code)} size={(portrait ? 100 : 132) * unit} palette={palette} /> : null}
          <Say size={30} font={failed ? 'semibold' : 'regular'} color={failed ? 'danger' : 'inkSecondary'} lines={2}>
            {failed ? texts.noNetwork : code ? texts.renewed : texts.preparing}
          </Say>
        </View>
      </View>
    </DisplayLook>
  );
}
