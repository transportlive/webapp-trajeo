export type LevelKey = 'passenger' | 'regular' | 'landmark' | 'connector' | 'lookout';

export interface Progress {
  points: number;
  level: LevelKey;
  nextLevelAt?: number | null;
  badges: string[];
}
