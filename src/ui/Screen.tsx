import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { edge, size, space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

/** Body of a pushed page: one readable column on every width. */
export function Screen({ children, scroll = true, topInset }: { children: React.ReactNode; scroll?: boolean; topInset?: boolean }) {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const top = topInset ? insets.top + space.x3 : space.x4;
  if (!scroll) {
    return (
      <View style={[styles.fill, { backgroundColor: palette.base, paddingTop: top }]}>
        <View style={[styles.column, styles.fill]}>{children}</View>
      </View>
    );
  }
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.fill, { backgroundColor: palette.base }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.column, { paddingTop: top, paddingBottom: insets.bottom + space.x6 }]}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  column: { width: '100%', maxWidth: size.column, alignSelf: 'center', paddingHorizontal: edge },
});
