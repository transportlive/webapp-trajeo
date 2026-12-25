import type { PreparedPhoto } from './photoFile';

/** From memory: the policy of the host refuses to fetch a `blob:` address, and rightly so. */
export function appendFile(form: FormData, field: string, { base64 }: PreparedPhoto) {
  if (!base64) throw new Error('the photo has no content');
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  form.append(field, new Blob([bytes], { type: 'image/jpeg' }), 'photo.jpg');
}
