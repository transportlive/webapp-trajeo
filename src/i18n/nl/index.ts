import type { Texts } from '../index';
import { account } from './account';
import { carrierTexts } from './carriers';
import { commuteAlerts } from './commuteAlerts';
import { contributions } from './contributions';
import { detours } from './detours';
import { developers } from './developers';
import { general } from './general';
import { insights } from './insights';
import { learnPages } from './learnPages';
import { legalPages } from './legalPages';
import { mailTexts } from './mail';
import { map } from './map';
import { roles } from './roles';
import { shareTexts } from './share';
import { statistics } from './statistics';
import { televisions } from './televisions';
import { traffic } from './traffic';
import { trips } from './trips';

/** Dutch as it is used in Belgium. Loaded only by those who read it. */
export const nl: Texts = {
  strings: { ...general, ...map, ...trips, ...insights, ...account, ...carrierTexts, ...statistics, ...developers, ...contributions, ...detours, ...traffic, ...roles, ...televisions, ...mailTexts, ...commuteAlerts, ...shareTexts },
  learnPages,
  legalPages,
};
