export interface ChartMark {
  /** In full: read aloud, and first column of the table. */
  label: string;
  /** Nothing was recorded then, which is not the same as zero. */
  missing?: boolean;
  /** Recorded in part: the share that was, between 0 and 1. */
  partial?: number;
}

/** Round value just above `max`, so that the top line of a chart carries a plain number. */
export function niceMax(max: number, steps: readonly number[] = [1, 2, 5, 10]): number {
  if (max <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(max));
  return (steps.find((step) => step * power >= max) ?? 10) * power;
}

/**
 * Bottom of a line of shares: the ten percent below the lowest one, so that its changes can be seen.
 * At least a fifth of the scale is kept, else a point more or less would look like a fall.
 */
export const shareFloor = (min: number) => Math.min(8, Math.max(0, Math.floor(min * 10 + 1e-9))) / 10;

/** Like `niceMax` for a delay in seconds: a whole number of minutes. */
export const niceMinutes = (seconds: number) => 60 * Math.max(1, niceMax(Math.ceil(seconds / 60), [1, 2, 3, 5, 10]));

/** Bar with a square foot on the zero line and a rounded end, growing up or down. */
export function barPath(x: number, zero: number, end: number, width: number, radius = 4): string {
  const height = Math.abs(end - zero);
  if (height < 0.5) return '';
  const r = Math.min(radius, width / 2, height);
  const s = end < zero ? 1 : -1;
  return `M${x} ${zero}V${end + s * r}Q${x} ${end} ${x + r} ${end}H${x + width - r}Q${x + width} ${end} ${x + width} ${end + s * r}V${zero}Z`;
}

/** Diagonal lines over a stretch of the chart. Neighbouring stretches continue each other. */
export function hatchPath(x: number, width: number, height: number, gap = 7): string {
  let path = '';
  // Each line is the set of points where x + y is a multiple of the gap.
  for (let sum = Math.ceil(x / gap) * gap; sum < x + width + height; sum += gap) {
    const left = Math.max(x, sum - height);
    const right = Math.min(x + width, sum);
    if (right > left) path += `M${left} ${sum - left}L${right} ${sum - right}`;
  }
  return path;
}

/** Runs of consecutive known points: a hole in the data is a hole in the line. */
export function segments(values: (number | null)[]): number[][] {
  const runs: number[][] = [];
  values.forEach((value, index) => {
    if (value === null) return;
    const run = runs[runs.length - 1];
    if (run && run[run.length - 1] === index - 1) run.push(index);
    else runs.push([index]);
  });
  return runs;
}
