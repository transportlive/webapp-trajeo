import { fr } from './fr';
import { typeset } from './typography';

/** Every language file must have this shape. */
export type Strings = typeof fr;

/** Only French is available today. Select the language here when others exist. */
export const strings: Strings = typeset(fr);
