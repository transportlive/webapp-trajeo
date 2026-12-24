import type { Config } from '@/models/config';
import { request } from './client';
import type { Signal } from './client';

export const configApi = {
  config: (signal?: Signal) => request<Config>('/v1/config', { signal }),
};
