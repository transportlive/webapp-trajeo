/** On the web a stored token could be read by any injected script: memory only. */
function slot() {
  let kept: string | null = null;
  return {
    read: async () => kept,
    write: async (value: string) => {
      kept = value;
    },
    clear: async () => {
      kept = null;
    },
  };
}

export const secureToken = slot();
export const endedTokens = slot();
