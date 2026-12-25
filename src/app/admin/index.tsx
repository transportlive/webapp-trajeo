import { router } from 'expo-router';
import { ForAdmins } from '@/features/accounts/ForAdmins';
import { useWaitingRequests } from '@/features/admin/AdminEntry';
import { strings } from '@/i18n';
import { Divided, ListRow } from '@/ui/Rows';
import { Meta } from '@/ui/Txt';

const texts = strings.admin;

function Menu() {
  const waiting = useWaitingRequests();
  return (
    <>
      <Divided>
        <ListRow title={texts.accounts} onPress={() => router.push('/admin/accounts')} />
      </Divided>
      <Divided>
        <ListRow title={texts.requests} detail={waiting} onPress={() => router.push('/admin/requests')} />
      </Divided>
      <Divided>
        <ListRow title={texts.statistics} onPress={() => router.push('/admin/statistics')} />
      </Divided>
      <Divided>
        <ListRow title={texts.log} detail={texts.logDetail} onPress={() => router.push('/admin/log')} />
      </Divided>
      <Meta>{texts.limits}</Meta>
    </>
  );
}

export default function AdminScreen() {
  return (
    <ForAdmins title={texts.title}>
      <Menu />
    </ForAdmins>
  );
}
