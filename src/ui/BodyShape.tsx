import Svg, { Circle, Path, Rect } from 'react-native-svg';
import type { BusBody } from '@/models/vehicle';
import { usePalette } from '@/theme/useTheme';

/** Points per metre of the real vehicle: the three pictures keep their relative lengths. */
const SCALE = 4;
const WIDTH = 18 * SCALE + 2;
const HEIGHT = 20;

const SHAPES: Record<Exclude<BusBody, 'unknown'>, { sections: number[]; wheels: number[] }> = {
  standard: { sections: [12], wheels: [2.7, 8.6] },
  articulated: { sections: [10.6, 7.4], wheels: [2.7, 8.6, 14.6] },
  midi: { sections: [9.3], wheels: [2.2, 6.7] },
};

/** Side view of a bus, front to the left. */
export function BodyShape({ body }: { body: Exclude<BusBody, 'unknown'> }) {
  const palette = usePalette();
  const { sections, wheels } = SHAPES[body];
  return (
    <Svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
      {sections.map((length, index) => {
        const x = 1 + sections.slice(0, index).reduce((sum, item) => sum + item * SCALE, 0);
        const isLast = index === sections.length - 1;
        const width = length * SCALE - (isLast ? 0 : 3);
        return [
          <Rect key={`hull${index}`} x={x} y={1} width={width} height={14} rx={2} fill={palette.ink} />,
          <Rect key={`glass${index}`} x={x + 2} y={4} width={width - 4} height={5} fill={palette.raised} />,
        ];
      })}
      {sections.length > 1 ? (
        <Path d={`M${1 + sections[0] * SCALE - 2.5} 2V14M${1 + sections[0] * SCALE - 0.8} 2V14`} stroke={palette.ink} strokeWidth={1} />
      ) : null}
      {wheels.map((x) => (
        <Circle key={x} cx={1 + x * SCALE} cy={15.5} r={3} fill={palette.ink} stroke={palette.raised} strokeWidth={1.5} />
      ))}
    </Svg>
  );
}
