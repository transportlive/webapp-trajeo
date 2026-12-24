import { deviceIdStore } from './deviceIdStore';

let cached: Promise<string> | null = null;

function randomUuid(): string {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Random id that limits abuse of the reports, and lets the server recognise this device at sign-in.
 * It is created when first needed, never at launch, and says nothing about the device.
 */
export function getDeviceId(): Promise<string> {
  cached ??= (async () => {
    const stored = await deviceIdStore.read().catch(() => null);
    if (stored) return stored;
    const created = randomUuid();
    await deviceIdStore.write(created).catch(() => {});
    return created;
  })();
  return cached;
}
