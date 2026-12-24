/**
 * Design tokens of docs/design/spec.md, section 2. The accent replaces the one of the spec:
 * it comes from the navy of the mascot. Contrast is checked in tests/format.test.ts.
 */

const light = {
  base: '#F3F5F6',
  raised: '#FFFFFF',
  sunken: '#E4E9EB',
  ink: '#141A1C',
  inkSecondary: '#465257',
  lineControl: '#758287',
  lineSubtle: '#CBD3D6',
  accent: '#2A4490',
  accentOn: '#FFFFFF',
  accentSoft: '#E1E8F8',
  late: '#A23600',
  early: '#1B5C9E',
  ok: '#1E6643',
  danger: '#AD231C',
  /** The way around, on the map and beside the words. No line, delay or alert has it. */
  detour: '#8A1C7C',
  detourOn: '#FFFFFF',
  past: '#2C4A5E',
  pastOn: '#FFFFFF',
  signBody: '#15181A',
  mapLand: '#EDF0EF',
  mapBuilt: '#E5E9E8',
  mapWater: '#C3D7E0',
  mapForest: '#DDE6DC',
  mapRoad: '#FFFFFF',
  trafficFree: '#2C8A57',
  trafficSlow: '#C25E00',
  trafficJammed: '#B80F14',
};

export type Palette = typeof light;
export type Scheme = 'light' | 'dark';

const dark: Palette = {
  base: '#111618',
  raised: '#1B2225',
  sunken: '#0B0F10',
  ink: '#EDF1F2',
  inkSecondary: '#AEBABE',
  lineControl: '#74838A',
  lineSubtle: '#333D41',
  accent: '#A9BCF7',
  accentOn: '#0B1636',
  accentSoft: '#25335F',
  late: '#FFA266',
  early: '#90C2FF',
  ok: '#84D3A5',
  danger: '#FFA097',
  detour: '#F59AE6',
  detourOn: '#3A0834',
  past: '#B5D3E4',
  pastOn: '#10222E',
  signBody: '#050607',
  mapLand: '#1A2022',
  mapBuilt: '#1F2628',
  mapWater: '#0F2530',
  mapForest: '#1B2822',
  mapRoad: '#30393D',
  trafficFree: '#4FA377',
  trafficSlow: '#FFB04D',
  trafficJammed: '#FF5F52',
};

export const palettes: Record<Scheme, Palette> = { light, dark };

/**
 * Colours of the mascot, the same in both themes. Honey only marks an earned badge, on navy:
 * yellow anywhere else would read as a line sign.
 */
export const brand = { navy: '#1F3161', onNavy: '#FFFFFF', honey: '#FFC61A', sky: '#D3E5F6' };

/** Delay colours on the black sign, the same in both themes. */
export const onSign = { late: '#FFA266', early: '#90C2FF', plain: '#EDF1F2' };

export const space = { x1: 4, x2: 8, x3: 12, x4: 16, x5: 24, x6: 32, x7: 48 };
export const radius = { sign: 3, control: 10, sheet: 18 };
export const size = { touch: 48, row: 60, icon: 22, panel: 380, column: 640 };
export const edge = 16;
export const WIDE_BREAKPOINT = 840;

export const fonts = {
  regular: 'SofiaSans_400Regular',
  semibold: 'SofiaSans_600SemiBold',
  bold: 'SofiaSans_700Bold',
  condensed: 'SofiaSansExtraCondensed_700Bold',
  condensedHeavy: 'SofiaSansExtraCondensed_800ExtraBold',
};

export const type = {
  signXL: { fontFamily: fonts.condensedHeavy, fontSize: 44, lineHeight: 46 },
  minutes: { fontFamily: fonts.condensed, fontSize: 30, lineHeight: 32 },
  title: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 29 },
  heading: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 24 },
  body: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 24 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 24 },
  meta: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 20 },
  label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 17 },
  signM: { fontFamily: fonts.condensedHeavy, fontSize: 20, lineHeight: 22 },
};
export type TypeToken = keyof typeof type;

export const motion = { press: 90, swap: 180, camera: 450, sheet: { damping: 30, stiffness: 300, mass: 1 } };
