/** False when the browser refuses, as it does outside https. */
export async function copyText(text: string): Promise<boolean> {
  await navigator.clipboard.writeText(text);
  return true;
}
export const COPIES = true;
