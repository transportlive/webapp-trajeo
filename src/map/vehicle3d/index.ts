/**
 * 3D view of the vehicles: extruded polygons in one GeoJSON source, the same on web and native.
 *
 * This folder is only loaded when the 3D view is turned on: import it through
 * `features/view3d.ts`, and for types only anywhere else.
 */
export type { BusBody, VehicleKind } from './body';
export { LiveScene } from './live';
export { UpdatePacer } from './pacer';
export { FollowCamera, cameraFor3D } from './followCamera';
export type { CameraPose } from './followCamera';
export { SOURCE_3D, SOURCE_3D_OPTIONS, VEHICLE_3D_LAYERS, buildLayers3D, fadeFlatLayers, insertLayers3D, light3D } from './layers3d';
export { VehicleScene } from './scene';
export type { Vehicle3D, VehiclePose } from './scene';
export { shows3D } from './view';
export type { View3D } from './view';
