import { Image } from 'expo-image';
import type { VehicleKind } from '@/api/types';
import { vehiclePictures } from './vehiclePictures';

const RATIO = 48 / 40;

/** Picture of a bus, tram or metro. Always decorative: the kind is also written or spoken. */
export function VehiclePicture({ kind, height = 40 }: { kind: VehicleKind; height?: number }) {
  return (
    <Image
      source={vehiclePictures[kind]}
      style={{ width: height * RATIO, height, flexShrink: 0 }}
      contentFit="contain"
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
