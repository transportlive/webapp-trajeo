import { account } from './account';
import { carrierTexts } from './carriers';
import { commuteAlerts } from './commuteAlerts';
import { contributions } from './contributions';
import { developers } from './developers';
import { detours } from './detours';
import { general } from './general';
import { insights } from './insights';
import { mailTexts } from './mail';
import { map } from './map';
import { roles } from './roles';
import { shareTexts } from './share';
import { statistics } from './statistics';
import { televisions } from './televisions';
import { traffic } from './traffic';
import { trips } from './trips';

/** One file per part of the app. */
export const fr = { ...general, ...map, ...trips, ...insights, ...account, ...carrierTexts, ...statistics, ...developers, ...contributions, ...detours, ...traffic, ...roles, ...televisions, ...mailTexts, ...commuteAlerts, ...shareTexts };
