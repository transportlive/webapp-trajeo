import { useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import { radius, size, space, type as typeTokens } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Txt } from './Txt';

interface FieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  hint?: string;
  error?: string | null;
  ref?: React.Ref<TextInput>;
}

export function Field({ label, hint, error, ref, multiline, ...props }: FieldProps) {
  const palette = usePalette();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Txt token="label">{label}</Txt>
      <TextInput
        ref={ref}
        {...props}
        multiline={multiline}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        aria-invalid={Boolean(error)}
        placeholderTextColor={palette.inkSecondary}
        selectionColor={palette.accent}
        onFocus={(event) => {
          setFocused(true);
          props.onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          props.onBlur?.(event);
        }}
        style={[
          typeTokens.body,
          styles.input,
          multiline && styles.multiline,
          { color: palette.ink, backgroundColor: palette.raised, borderColor: error ? palette.danger : focused ? palette.accent : palette.lineControl },
          focused && styles.focused,
          Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
        ]}
      />
      {error || hint ? (
        <Txt token="meta" color={error ? 'danger' : 'inkSecondary'}>
          {error ?? hint}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.x1, marginBottom: space.x4 },
  input: { minHeight: size.touch, borderWidth: 1, borderRadius: radius.control, paddingHorizontal: space.x3, paddingVertical: space.x2, margin: 1 },
  focused: { borderWidth: 2, margin: 0 },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
});
