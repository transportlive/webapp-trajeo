import { strings } from '@/i18n';
import { PeekArea } from './Sheet';
import { SheetHeader } from './SheetHeader';
import { Pending } from './States';

/** A sheet page before its first answer. The title names the page only once something went wrong. */
export function SheetPending({ title, resource, lines = 3 }: { title: string; resource: React.ComponentProps<typeof Pending>['resource']; lines?: number }) {
  return (
    <PeekArea>
      <SheetHeader title={resource.error ? title : strings.common.loading} />
      <Pending resource={resource} lines={lines} />
    </PeekArea>
  );
}
