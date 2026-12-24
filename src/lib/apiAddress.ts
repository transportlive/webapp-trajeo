/** Shared by app.config.ts, which stops the build, and by config.ts, which stops an app built another way. */

const SECURE = /^https:\/\/[^/@\s]+(\/|$)/i;
/** This machine, the emulator of Android, or the network of the house or the office. */
const LOCAL = /^http:\/\/(localhost|127(\.\d+){3}|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2}|\[::1\]|[\w-]+\.local)(:\d+)?(\/|$)/i;

/** Passwords and tokens go to this address: HTTPS, unless `local` allows a server nearby. */
export const isSafeApiAddress = (address: string, local: boolean) => SECURE.test(address) || (local && LOCAL.test(address));
