import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Writes a private temporary file, offers it to the share sheet, then removes it. */
export async function saveTextFile(name: string, content: string) {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(content);
  try {
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json' });
  } finally {
    file.delete();
  }
}
