export interface Photo {
  id: string;
  routeId: string;
  vehicleModel?: string | null;
  month: string;
  credit: string;
  url: string;
  thumbUrl: string;
}

export interface OwnPhoto extends Photo {
  status: 'pending' | 'approved' | 'rejected' | 'removed';
  reason?: string | null;
}

export interface Notice {
  noticeId: string;
  photoId: string;
  status: 'open' | 'decided';
  receivedAt: number;
  decision?: 'remove' | 'keep' | null;
  reason?: string | null;
  decidedAt?: number | null;
}
