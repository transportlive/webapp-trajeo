import { accountsApi } from './accounts';
import { addressesApi } from './addresses';
import { alertsApi } from './alerts';
import { carriersApi } from './carriers';
import { configApi } from './config';
import { dashboardApi } from './dashboard';
import { departuresApi } from './departures';
import { favoritesApi } from './favorites';
import { historyApi } from './history';
import { networkApi } from './network';
import { openDataApi } from './openData';
import { photosApi } from './photos';
import { plannerApi } from './planner';
import { reportsApi } from './reports';
import { statisticsApi } from './statistics';
import { vehiclesApi } from './vehicles';
import { zonesApi } from './zones';

/** Every request to the backend. One file per module of it; screens never build an address themselves. */
export const api = {
  ...accountsApi,
  ...addressesApi,
  ...alertsApi,
  ...carriersApi,
  ...configApi,
  ...dashboardApi,
  ...departuresApi,
  ...favoritesApi,
  ...historyApi,
  ...networkApi,
  ...openDataApi,
  ...photosApi,
  ...plannerApi,
  ...reportsApi,
  ...statisticsApi,
  ...vehiclesApi,
  ...zonesApi,
};
