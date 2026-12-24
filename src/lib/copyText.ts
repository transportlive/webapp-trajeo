import { Share } from 'react-native';

/** Phones have no clipboard without another package: their share sheet offers "Copy". */
export async function copyText(text: string): Promise<boolean> {
  await Share.share({ message: text });
  // The sheet says enough by itself.
  return false;
}
export const COPIES = false;
