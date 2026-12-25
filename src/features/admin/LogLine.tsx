import { strings } from '@/i18n';
import { formatClock, formatDate } from '@/lib/time';
import type { LogEntry } from '@/models/admin';
import { ListRow } from '@/ui/Rows';

const texts = strings.admin;
const nameOf = (id: string, name: string | null) => (id === 'operator' ? texts.operator : (name ?? `${id.slice(0, 8)}… (${texts.gone})`));

export function LogLine({ entry, short }: { entry: LogEntry; short?: boolean }) {
  const { at, admin, adminName, account, accountName, action, reason } = entry;
  const done = texts.actions[action] ?? action;
  const title = short ? done.charAt(0).toUpperCase() + done.slice(1) : `${nameOf(account, accountName)} : ${done}`;
  const detail = [texts.by(nameOf(admin, adminName), `${formatDate(at)}, ${formatClock(at)}`), reason].filter(Boolean).join('\n');
  return <ListRow title={title} detail={detail} />;
}
