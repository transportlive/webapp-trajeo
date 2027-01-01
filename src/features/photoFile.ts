import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';

export const MAX_PHOTO_SIDE = 1600;

export interface PreparedPhoto {
  uri: string;
  width: number;
  height: number;
  /** Content, on the web only: a phone reads the file. */
  base64?: string;
}

/** Shrinks and re-encodes the picture: EXIF data and the GPS position are lost on the way. */
export async function preparePhoto(uri: string, width: number, height: number): Promise<PreparedPhoto> {
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > MAX_PHOTO_SIDE) {
    context.resize(width >= height ? { width: MAX_PHOTO_SIDE } : { height: MAX_PHOTO_SIDE });
  }
  const image = await context.renderAsync();
  return image.saveAsync({ format: SaveFormat.JPEG, compress: 0.82, base64: Platform.OS === 'web' });
}
