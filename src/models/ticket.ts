export interface TicketOptions {
  officialOnly: boolean;
  notice: string;
  purchase: { website: string; ios?: string | null; android?: string | null };
  products: { name: string; network: string; priceCents: number; validFrom: string; validTo?: string | null }[];
  source: string;
  sourceDate: string;
}
