/** On the web a stored token could be read by any injected script: memory only. */
let token: string | null = null;

export const secureToken = {
  read: async () => token,
  write: async (value: string) => {
    token = value;
  },
  clear: async () => {
    token = null;
  },
};
