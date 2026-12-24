import type { Route } from './route';
import type { Stop } from './stop';

export interface SearchResult {
  routes: Route[];
  stops: Stop[];
}
