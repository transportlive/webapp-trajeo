import { Platform, Share } from 'react-native';

/** `done`: the person saw the sheet of the system, whatever they chose there. */
export type Shared = 'done' | 'copied' | 'refused';

export async function shareLink(url: string, title: string): Promise<Shared> {
  try {
    await Share.share(Platform.OS === 'ios' ? { url } : { message: url, title });
    return 'done';
  } catch {
    return 'refused';
  }
}
