import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { mailSecrets, readMailSecret, takeMailSecret } from '@/lib/mailLink';
import { useStore } from '@/lib/store';

/** The secret of the link that opened this page. */
export function useMailSecret(page: 'reset' | 'confirm'): string | null {
  const params = useLocalSearchParams<{ '#'?: string }>();
  const kept = useStore(mailSecrets, (state) => state[`/account/${page}`] ?? null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    takeMailSecret();
    // Another link opened in the same tab.
    window.addEventListener('hashchange', takeMailSecret);
    return () => window.removeEventListener('hashchange', takeMailSecret);
  }, []);
  return kept ?? readMailSecret(params['#']);
}
