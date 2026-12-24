import { Text } from 'react-native';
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

/** Secondary information: a source, a condition, an age. */
export const Meta = (props: Omit<TxtProps, 'token'>) => <Txt token="meta" color="inkSecondary" {...props} />;
