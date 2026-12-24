import { router } from 'expo-router';
import { strings } from '@/i18n';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Notice } from '@/ui/States';

export default function NotFoundScreen() {
  return (
    <Screen>
      <Notice text={strings.errors.notFound} />
      <Button label={strings.errors.openMap} kind="primary" onPress={() => router.replace('/')} />
    </Screen>
  );
}
