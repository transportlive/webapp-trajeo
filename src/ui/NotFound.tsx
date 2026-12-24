import { router } from 'expo-router';
import { strings } from '@/i18n';
import { Button } from './Button';
import { Screen } from './Screen';
import { Notice } from './States';

export function NotFound() {
  return (
    <Screen>
      <Notice text={strings.errors.notFound} />
      <Button label={strings.errors.openMap} kind="primary" onPress={() => router.replace('/')} />
    </Screen>
  );
}
