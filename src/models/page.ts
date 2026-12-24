export interface Page<T> {
  items: T[];
  nextCursor?: string | null;
}

export type FeedList<T> = Page<T> & { feedTime: number };
