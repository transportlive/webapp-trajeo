/** Letters and digits of a code. Those that look alike from across a room are left out. */
const LETTERS = /^[2-9CFHJKMNPRTVWXY]$/;
const LOOKS_LIKE: Record<string, string> = { Z: '2', S: '5', G: '6', B: '8', U: 'V' };
export const CODE_LENGTH = 8;

/** What was typed, as the television shows it. What no code holds is kept, so that the server or the form can refuse it. */
export const readCode = (typed: string) =>
  [...typed.toUpperCase().replace(/[\s._-]/g, '')].map((letter) => LOOKS_LIKE[letter] ?? letter).join('');

export const isCode = (code: string) => code.length === CODE_LENGTH && [...code].every((letter) => LETTERS.test(letter));

/** Two groups of four are easier to carry from one screen to the other. */
export const groupsOf = (code: string) => [code.slice(0, CODE_LENGTH / 2), code.slice(CODE_LENGTH / 2)];
