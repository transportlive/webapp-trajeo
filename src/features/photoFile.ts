import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export const MAX_PHOTO_SIDE = 1600;

export interface PreparedPhoto {
  uri: string;
  width: number;
  height: number;
}

/** Shrinks and re-encodes the picture: EXIF data and the GPS position are lost on the way. */
export async function preparePhoto(uri: string, width: number, height: number): Promise<PreparedPhoto> {
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > MAX_PHOTO_SIDE) {
    context.resize(width >= height ? { width: MAX_PHOTO_SIDE } : { height: MAX_PHOTO_SIDE });
  }
  const image = await context.renderAsync();
  return image.saveAsync({ format: SaveFormat.JPEG, compress: 0.82 });
}
