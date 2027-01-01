import { accountsApi } from './accounts';
import { adminApi } from './admin';
import { addressesApi } from './addresses';
import { alertsApi } from './alerts';
import { apiTokensApi } from './apiTokens';
import { boardsApi } from './boards';
import { carriersApi } from './carriers';
import { configApi } from './config';
import { commuteAlertsApi } from './commuteAlerts';
import { contributionsApi } from './contributions';
import { dashboardApi } from './dashboard';
import { departuresApi } from './departures';
import { detoursApi } from './detours';
import { favoritesApi } from './favorites';
import { historyApi } from './history';
import { namesApi } from './names';
import { networkApi } from './network';
import { openDataApi } from './openData';
import { photosApi } from './photos';
import { plannerApi } from './planner';
import { recoveryApi } from './recovery';
import { reportsApi } from './reports';
import { statisticsApi } from './statistics';
import { televisionsApi } from './televisions';
import { trafficApi } from './traffic';
import { vehiclesApi } from './vehicles';
import { zonesApi } from './zones';

/** Every request to the backend. One file per module of it; screens never build an address themselves. */
export const api = {
  ...accountsApi,
  ...adminApi,
  ...addressesApi,
  ...alertsApi,
  ...apiTokensApi,
  ...boardsApi,
  ...carriersApi,
  ...commuteAlertsApi,
  ...configApi,
  ...contributionsApi,
  ...dashboardApi,
  ...departuresApi,
  ...detoursApi,
  ...favoritesApi,
  ...historyApi,
  ...namesApi,
  ...networkApi,
  ...openDataApi,
  ...photosApi,
  ...plannerApi,
  ...recoveryApi,
  ...reportsApi,
  ...statisticsApi,
  ...televisionsApi,
  ...trafficApi,
  ...vehiclesApi,
  ...zonesApi,
};
