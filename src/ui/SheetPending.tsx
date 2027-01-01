import { ApiError } from '@/api/client';
import { strings } from '@/i18n';
import { PeekArea } from './Sheet';
import { SheetHeader } from './SheetHeader';
import { Notice, Pending } from './States';

/** A sheet page before its first answer. The title names the page only once something went wrong. */
export function SheetPending({ title, resource, lines = 3, gone }: {
  title: string;
  resource: React.ComponentProps<typeof Pending>['resource'];
  lines?: number;
  /** What to say, and to offer, when the server knows no such thing. */
  gone?: { text: string; action: string; onAction: () => void };
}) {
  const isGone = resource.error instanceof ApiError && resource.error.status === 404;
  return (
    <PeekArea>
      <SheetHeader title={resource.error ? title : strings.common.loading} />
      {gone && isGone ? <Notice {...gone} tone="danger" /> : <Pending resource={resource} lines={lines} />}
    </PeekArea>
  );
}
