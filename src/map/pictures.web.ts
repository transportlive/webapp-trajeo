import bus from '../../assets/vehicles/web/map-bus.png';
import metro from '../../assets/vehicles/web/map-metro.png';
import train from '../../assets/vehicles/web/map-train.png';
import tram from '../../assets/vehicles/web/map-tram.png';

/** Image pixels per point. */
export const PICTURE_RATIO = 2;

/** The web export ignores @2x files, hence these plain ones. */
export const webPictures: Record<string, number> = { 'picture-bus': bus, 'picture-train': train, 'picture-tram': tram, 'picture-metro': metro };
