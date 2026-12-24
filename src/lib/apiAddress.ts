/** Shared by app.config.ts, which stops the build, and by config.ts, which stops an app built another way. */

/** After the host: a port, then simple names, as in https://example.org/api. No query, password, "..", nor "//". */
const REST = '(:\\d{1,5})?(/[a-z0-9][a-z0-9_-]*)*/?$';
const SECURE = new RegExp(`^https://[a-z0-9]([a-z0-9.-]*[a-z0-9])?${REST}`, 'i');
/** This machine, the emulator of Android, or the network of the house or the office. */
const LOCAL = new RegExp(`^http://(localhost|127(\\.\\d+){3}|10(\\.\\d+){3}|192\\.168(\\.\\d+){2}|172\\.(1[6-9]|2\\d|3[01])(\\.\\d+){2}|\\[::1\\]|[\\w-]+\\.local)${REST}`, 'i');

/** Passwords and tokens go to this address: HTTPS, unless `local` allows a server nearby. */
export const isSafeApiAddress = (address: string, local: boolean) => SECURE.test(address) || (local && LOCAL.test(address));
