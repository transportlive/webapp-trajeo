import { Platform, Text } from 'react-native';
import type { TextProps } from 'react-native';
import type { Palette, TypeToken } from '@/theme/tokens';
import { type as typeTokens } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

export interface TxtProps extends TextProps {
  token?: TypeToken;
  color?: keyof Palette;
  heading?: boolean;
}

/** All text of the app. Follows the system text size without a cap. */
export function Txt({ token = 'body', color = 'ink', heading, style, ...props }: TxtProps) {
  const palette = usePalette();
  return (
    <Text
      {...(heading ? { role: 'heading' as const } : null)}
      {...props}
      style={[typeTokens[token], { color: palette[color] }, style]}
    />
  );
}

/** For a text in a known language, whatever that of the app: a screen reader then pronounces it well. */
export const spokenIn = (lang: string | null | undefined): Pick<TextProps, 'accessibilityLanguage'> =>
  lang ? (Platform.OS === 'web' ? ({ lang } as object) : { accessibilityLanguage: lang }) : {};

/** Secondary information: a source, a condition, an age. */
export const Meta = (props: Omit<TxtProps, 'token'>) => <Txt token="meta" color="inkSecondary" {...props} />;
