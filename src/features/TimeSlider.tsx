import { strings } from '@/i18n';
import { formatClock, formatDay, formatWeekdayClock } from '@/lib/time';
import { Slider } from '@/ui/Slider';

/** Time track. Arrow keys move by 1 min, page keys by 15 min, screen reader steps too. */
export function TimeSlider({ min, max, value, onStart, onChange }: {
  min: number;
  max: number;
  value: number;
  onStart: () => void;
  onChange: (value: number) => void;
}) {
  const span = Math.max(1, max - min);
  const formatEnd = formatDay(min) === formatDay(max) ? formatClock : formatWeekdayClock;
  return (
    <Slider
      label={strings.past.slider}
      valueText={`${formatClock(value)}, ${formatDay(value)}`}
      ratio={(value - min) / span}
      ends={[formatEnd(min), formatEnd(max)]}
      color="past"
      onStart={onStart}
      onMove={(ratio) => onChange(Math.round((min + ratio * span) / 15) * 15)}
      onStep={(direction, big) => {
        onStart();
        onChange(value + direction * (big ? 900 : 60));
      }}
    />
  );
}
