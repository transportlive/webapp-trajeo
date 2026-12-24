import type { BusBody, Crowding } from './vehicle';

export interface CrowdingReceipt {
  vehicleHandle: number;
  crowding: Crowding;
  positionChecked: boolean;
}

export interface BodyReceipt {
  vehicleHandle: number;
  body: { value: BusBody; reports: number };
  positionChecked?: boolean;
}
