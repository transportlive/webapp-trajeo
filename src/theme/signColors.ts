import type { Scheme } from './tokens';
import { palettes } from './tokens';

function luminance(hex: string): number {
  const channel = (at: number) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

export function contrastRatio(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

export interface SignColors {
  body: string;
  text: string;
  /** Outline needed in dark mode, where the body melts into the map. */
  outline: string | null;
}

const FALLBACK = '#FFCD00';

/** Colours of a line sign, from the route colour of the feed (without "#"). */
export function getSignColors(routeColor: string | null | undefined, scheme: Scheme): SignColors {
  const color = routeColor && /^[0-9a-f]{6}$/i.test(routeColor) ? `#${routeColor}` : FALLBACK;
  const body = palettes[scheme].signBody;
  if (contrastRatio(color, body) >= 4.5) {
    return { body, text: color, outline: scheme === 'dark' ? color : null };
  }
  const text = contrastRatio('#FFFFFF', color) >= contrastRatio('#000000', color) ? '#FFFFFF' : '#000000';
  return { body: color, text, outline: scheme === 'dark' ? '#FFFFFF' : null };
}

const HEX = /^#?([0-9a-f]{6})$/i;

/** Colours of the short name of a carrier. Its own pair when it can be read, else black or white on its colour. */
export function getBadgeColors(color: string | null | undefined, textColor: string | null | undefined): { background: string; text: string } {
  const background = `#${HEX.exec(color ?? '')?.[1] ?? '465257'}`;
  const wanted = HEX.exec(textColor ?? '');
  if (wanted && contrastRatio(`#${wanted[1]}`, background) >= 4.5) return { background, text: `#${wanted[1]}` };
  return { background, text: contrastRatio('#FFFFFF', background) >= contrastRatio('#000000', background) ? '#FFFFFF' : '#000000' };
}
