import { Image } from 'expo-image';
import type { VehicleKind } from '@/models/vehicle';
import { vehiclePictures } from './vehiclePictures';

const RATIO = 48 / 40;

/** Picture of a train, metro, tram or bus. Always decorative: the kind is also written or spoken. */
export function VehiclePicture({ kind, height = 40 }: { kind: VehicleKind; height?: number }) {
  return (
    <Image
      source={vehiclePictures[kind] ?? vehiclePictures.bus}
      style={{ width: height * RATIO, height, flexShrink: 0 }}
      contentFit="contain"
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
