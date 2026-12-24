export async function appendFile(form: FormData, field: string, uri: string) {
  form.append(field, await (await fetch(uri)).blob(), 'photo.jpg');
}
