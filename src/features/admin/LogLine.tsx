import { strings } from '@/i18n';
import { formatClock, formatDate } from '@/lib/time';
import type { LogEntry } from '@/models/admin';
import { ListRow } from '@/ui/Rows';

const texts = strings.admin;
/** Anyone may take the name of another admin: the number tells them apart. */
const adminOf = (id: string, name: string | null) => (id === 'operator' ? texts.operator : name ? `${name} (${id.slice(0, 8)})` : nameOf(id, name));
const nameOf = (id: string, name: string | null) => (id === 'operator' ? texts.operator : (name ?? `${id.slice(0, 8)}… (${texts.gone})`));

export function LogLine({ entry, short }: { entry: LogEntry; short?: boolean }) {
  const { at, admin, adminName, account, accountName, action, reason } = entry;
  const opened = /^opened:(\d+)$/.exec(action);
  const done = opened ? texts.opened(Number(opened[1])) : (texts.actions[action] ?? action);
  const title = short || !account ? done.charAt(0).toUpperCase() + done.slice(1) : `${nameOf(account, accountName)} : ${done}`;
  const detail = [texts.by(adminOf(admin, adminName), `${formatDate(at)}, ${formatClock(at)}`), reason].filter(Boolean).join('\n');
  return <ListRow title={title} detail={detail} />;
}
