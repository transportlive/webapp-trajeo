import type { PreparedPhoto } from './photoFile';

/** React Native reads the file itself from this description. */
export function appendFile(form: FormData, field: string, { uri }: PreparedPhoto) {
  form.append(field, { uri, name: 'photo.jpg', type: 'image/jpeg' } as unknown as Blob);
}
