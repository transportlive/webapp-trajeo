import type { VehiclePose } from './scene';

export interface CameraPose {
  center: { lat: number; lon: number };
  bearing: number;
  pitch: number;
  zoom: number;
}

export const PITCH_3D = 55;
const FOLLOW_PITCH = 60;
const FOLLOW_ZOOM = 18.7;
/** Time to cover about two thirds of a turn: a corner is followed, not copied. */
const TURN_SECONDS = 0.9;
const ENTER_SECONDS = 0.45;
/** The vehicle sits a little below the middle, to leave room for the street ahead. */
const LOOK_AHEAD_METERS = 14;
/** With reduced motion the view only turns, in one step, for a real change of direction. */
const STEP_DEGREES = 50;

const RAD = Math.PI / 180;
const turnTo = (from: number, to: number) => ((to - from + 540) % 360) - 180;

/** Camera to ask for when the 3D switch is turned on or off. */
export function cameraFor3D(enabled: boolean, zoom: number): { pitch: number; bearing?: number; zoom: number } {
  return enabled ? { pitch: PITCH_3D, zoom: Math.max(zoom, 17) } : { pitch: 0, bearing: 0, zoom: Math.min(zoom, 18) };
}

/**
 * Camera behind one vehicle. Call `start` with the current camera, then
 * `next` at each step. The host stops calling it as soon as the user touches
 * the map; nothing has to be undone.
 */
export class FollowCamera {
  private pose: CameraPose | null = null;
  private readonly reducedMotion: boolean;

  constructor(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
  }

  start(current: CameraPose) {
    this.pose = { ...current, center: { ...current.center } };
    if (this.reducedMotion) {
      this.pose.pitch = FOLLOW_PITCH;
      this.pose.zoom = FOLLOW_ZOOM;
      this.pose.bearing = NaN;
    }
  }

  next(vehicle: VehiclePose, elapsedSeconds: number): CameraPose {
    const pose = this.pose;
    if (!pose) throw new Error('FollowCamera.start was not called');
    if (this.reducedMotion) {
      if (Number.isNaN(pose.bearing) || Math.abs(turnTo(pose.bearing, vehicle.heading)) > STEP_DEGREES) pose.bearing = vehicle.heading;
    } else {
      const enter = 1 - Math.exp(-elapsedSeconds / ENTER_SECONDS);
      pose.pitch += (FOLLOW_PITCH - pose.pitch) * enter;
      pose.zoom += (FOLLOW_ZOOM - pose.zoom) * enter;
      pose.bearing = (pose.bearing + turnTo(pose.bearing, vehicle.heading) * (1 - Math.exp(-elapsedSeconds / TURN_SECONDS)) + 360) % 360;
    }
    const latPerMeter = 1 / 111_195;
    const ahead = LOOK_AHEAD_METERS * latPerMeter;
    pose.center.lat = vehicle.lat + Math.cos(pose.bearing * RAD) * ahead;
    pose.center.lon = vehicle.lon + (Math.sin(pose.bearing * RAD) * ahead) / Math.cos(vehicle.lat * RAD);
    return pose;
  }
}
