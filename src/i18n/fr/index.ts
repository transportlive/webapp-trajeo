import { account } from './account';
import { carrierTexts } from './carriers';
import { developers } from './developers';
import { detours } from './detours';
import { general } from './general';
import { insights } from './insights';
import { map } from './map';
import { statistics } from './statistics';
import { traffic } from './traffic';
import { trips } from './trips';

/** One file per part of the app. */
export const fr = { ...general, ...map, ...trips, ...insights, ...account, ...carrierTexts, ...statistics, ...developers, ...detours, ...traffic };
