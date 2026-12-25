import { isSafeApiAddress } from '@/lib/apiAddress';
import { runtimeConfig } from '@/lib/runtimeConfig';
import identity from '../identity.json';

/**
 * Build-time configuration. Nothing here may be a secret: EXPO_PUBLIC_* values
 * are readable in the shipped app.
 */

/** The name lives in identity.json, shared with app.config.ts. */
export const APP_NAME = identity.name;
export const APP_VERSION = '0.1.0';

/** Version of the terms shown in the app and sent when an account is created. The server refuses any other. */
export const TERMS_VERSION = '2026-12';
/** Version of the photo licence shown before a photo is sent. */
export const PHOTO_LICENSE_VERSION = '2026-12';

const trimSlash = (value: string) => value.replace(/\/+$/, '');

/** Only a development build may guess its server. app.config.ts stops the others before they are made. */
function apiUrl(): string {
  const address = runtimeConfig?.address ?? (process.env.EXPO_PUBLIC_API_URL || (__DEV__ ? 'http://localhost:8080' : ''));
  const local = runtimeConfig?.local ?? (__DEV__ || process.env.EXPO_PUBLIC_LOCAL_BUILD === '1');
  if (isSafeApiAddress(address, local)) return address;
  throw new Error('The address of the API is missing or not https.');
}

/** With the path under which the API lives, if any: https://example.org/api. Every address starts with it. */
export const API_BASE_URL = trimSlash(apiUrl());
export const LIVE_URL = `${API_BASE_URL.replace(/^http/, 'ws')}/v1/live`;

/**
 * Where the web app is, for the links that a phone makes for a television. In a browser it is the site
 * itself. By default the host of the API: in production both are behind the same one.
 */
export const WEB_ORIGIN = trimSlash(process.env.EXPO_PUBLIC_WEB_URL || API_BASE_URL.replace(/^(https?:\/\/[^/]+).*$/, '$1'));

/** Time between two updates of the 3D bodies. It grows alone on a device that cannot keep up. */
export const UPDATE_3D_MS = Number(process.env.EXPO_PUBLIC_UPDATE_3D_MS) || 100;

export const MAP_STYLE_URL = {
  light: process.env.EXPO_PUBLIC_MAP_STYLE_LIGHT || 'https://tiles.openfreemap.org/styles/positron',
  dark: process.env.EXPO_PUBLIC_MAP_STYLE_DARK || 'https://tiles.openfreemap.org/styles/dark',
};

export const MAP_ATTRIBUTION = [
  { label: 'OpenFreeMap', url: 'https://openfreemap.org' },
  { label: '© OpenMapTiles', url: 'https://openmaptiles.org' },
  { label: '© contributeurs OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' },
];

export interface PublisherIdentity {
  name: string;
  address: string;
  email: string;
  companyNumber: string;
  vatNumber: string;
  hosting: string;
  moderationContact: string;
}

/**
 * TO BE FILLED IN BY THE OWNER before any release (see README, "À compléter").
 * The web image reads them when it starts (deploy/image/start.sh), the others when they are built.
 * The legal pages print a visible warning for every empty mandatory field.
 */
export const PUBLISHER: PublisherIdentity = {
  name: runtimeConfig?.publisher('publisher-name') ?? (process.env.EXPO_PUBLIC_PUBLISHER_NAME || ''),
  address: runtimeConfig?.publisher('publisher-address') ?? (process.env.EXPO_PUBLIC_PUBLISHER_ADDRESS || ''),
  email: runtimeConfig?.publisher('publisher-email') ?? (process.env.EXPO_PUBLIC_PUBLISHER_EMAIL || ''),
  companyNumber: runtimeConfig?.publisher('publisher-company-number') ?? (process.env.EXPO_PUBLIC_PUBLISHER_COMPANY_NUMBER || ''),
  vatNumber: runtimeConfig?.publisher('publisher-vat-number') ?? (process.env.EXPO_PUBLIC_PUBLISHER_VAT_NUMBER || ''),
  hosting: runtimeConfig?.publisher('publisher-hosting') ?? (process.env.EXPO_PUBLIC_PUBLISHER_HOSTING || ''),
  moderationContact: runtimeConfig?.publisher('moderation-contact') ?? (process.env.EXPO_PUBLIC_MODERATION_CONTACT || ''),
};

/** Belgium, [west, south, east, north]: the first view until the server gave its own (`map.bounds`). */
export const DEFAULT_BOUNDS: [number, number, number, number] = [2.5, 49.45, 6.41, 51.52];
