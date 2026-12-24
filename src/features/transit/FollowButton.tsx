import { Bookmark, BookmarkCheck } from '@/ui/icons';
import { router } from 'expo-router';
import type { FollowKind } from '@/models/favorite';
import { useFollow } from '@/features/follows';
import { strings } from '@/i18n';
import { Button } from '@/ui/Button';

/** Opens the follow settings: a follow always starts by choosing when it matters. */
export function FollowButton({ kind, id, name }: { kind: FollowKind; id: string; name: string }) {
  const follow = useFollow(kind, id);
  const words = kind === 'route' ? strings.line : strings.stop;
  return (
    <Button
      label={follow ? words.following : words.follow}
      icon={follow ? BookmarkCheck : Bookmark}
      kind="primary"
      selected={follow ? true : undefined}
      hint={strings.rule.title}
      onPress={() => router.push({ pathname: '/follow/[kind]/[id]', params: { kind, id, name } })}
    />
  );
}
