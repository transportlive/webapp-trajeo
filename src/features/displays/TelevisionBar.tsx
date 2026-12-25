import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { strings } from '@/i18n';
import { frameFor } from '@/lib/display';
import { space } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';
import { Button, ButtonRow } from '@/ui/Button';
import { Txt } from '@/ui/Txt';
import { fillScreen } from './page';
import { leaveBoard } from './useTelevision';

const texts = strings.television;
const SHOWN_MS = 15_000;
const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** Shown for a moment after a key of the remote control or a touch: the board itself has nothing to press. */
export function TelevisionBar() {
  const palette = usePalette();
  const { width, height } = useWindowDimensions();
  // Read from a sofa: larger than the buttons of a page.
  const scale = Math.max(1, frameFor(width, height).unit * 1.7);
  /** Grows with each key, so that the bar stays while it is used. */
  const [touched, setTouched] = useState(0);
  const [asking, setAsking] = useState(false);
  const bar = useRef<View>(null);
  const shown = touched > 0;
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const buttons = () => [...((bar.current as unknown as HTMLElement | null)?.querySelectorAll<HTMLElement>('[role=button],button') ?? [])];
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAsking(false);
        return setTouched(0);
      }
      setTouched((count) => count + 1);
      const step = STEPS[event.key];
      const list = buttons();
      if (!step || !list.length) return;
      event.preventDefault();
      const at = list.indexOf(document.activeElement as HTMLElement);
      list[at < 0 ? 0 : (at + step + list.length) % list.length].focus();
    };
    const onClick = () => setTouched((count) => count + 1);
    window.addEventListener('keydown', onKey);
    window.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('click', onClick);
    };
  }, []);
  // The first button takes the focus: a remote control may only have arrows and OK.
  useEffect(() => {
    if (Platform.OS === 'web' && shown) (bar.current as unknown as HTMLElement | null)?.querySelector<HTMLElement>('[role=button],button')?.focus();
  }, [shown, asking]);
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => {
      setTouched(0);
      setAsking(false);
    }, SHOWN_MS);
    return () => clearTimeout(timer);
  }, [shown, touched]);
  if (!shown) return null;
  return (
    <View ref={bar} style={[styles.bar, { backgroundColor: palette.raised, borderColor: palette.lineControl, transformOrigin: 'bottom', transform: [{ scale }] }]}>
      {asking ? <Txt>{texts.disconnectNote}</Txt> : null}
      <ButtonRow>
        {asking ? (
          <>
            <Button label={strings.common.cancel} onPress={() => setAsking(false)} />
            <Button label={texts.confirm} kind="danger" onPress={() => void leaveBoard()} />
          </>
        ) : (
          <>
            <Button label={texts.fullScreen} kind="primary" onPress={fillScreen} />
            <Button label={texts.disconnect} onPress={() => setAsking(true)} />
          </>
        )}
      </ButtonRow>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', bottom: space.x6, alignSelf: 'center', maxWidth: 720, borderWidth: 1, borderRadius: 18, padding: space.x5, gap: space.x3 },
});
