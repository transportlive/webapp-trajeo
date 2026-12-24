export interface RuntimeConfig {
  address: string;
  /** Accepts a server without HTTPS on this machine or a private network. */
  local: boolean;
  /** Empty when the publisher did not give it. */
  publisher: (field: string) => string;
}

/** Only the web image is set up when it starts: a phone app keeps the values of its build. */
export const runtimeConfig: RuntimeConfig | null = null as RuntimeConfig | null;
