/** React Native reads the file itself from this description. */
export async function appendFile(form: FormData, field: string, uri: string) {
  form.append(field, { uri, name: 'photo.jpg', type: 'image/jpeg' } as unknown as Blob);
}
