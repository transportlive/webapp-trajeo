import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { invalidateResources, useResourceFor, writeResource } from '@/api/resource';
import { ContributionActions } from '@/features/contributions/ContributionActions';
import { ContributionDetails } from '@/features/contributions/ContributionDetails';
import { ForModerators } from '@/features/contributions/ForModerators';
import { GITHUB_ORGANISATION, githubProfile, mailAddress } from '@/features/contributions/links';
import { goBack, openOutside } from '@/features/navigation';
import { CodeBlock } from '@/features/developers/CodeBlock';
import { strings } from '@/i18n';
import { formatDate } from '@/lib/time';
import type { Contribution } from '@/models/contribution';
import { space } from '@/theme/tokens';
import { Button, ButtonRow, LinkButton } from '@/ui/Button';
import { Notice, Pending } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';
import { ExternalLink } from '@/ui/icons';

const texts = strings.contributions;
const keyOf = (id: string) => `me/contributions/one/${id}`;

function Request({ contribution }: { contribution: Contribution }) {
  const { id, kind, name, email, state, createdAt, decidedAt, expiresAt } = contribution;
  const profile = contribution.kind === 'person' ? githubProfile(contribution.github) : null;
  const refreshLists = () => {
    invalidateResources('me/contributions/list');
    invalidateResources('me/contributions/waiting');
  };
  return (
    <>
      <Txt token="title" heading>
        {name}
      </Txt>
      <Txt token="bodyStrong">{`${texts.kinds[kind]} · ${texts.states[state]}`}</Txt>
      <Meta>{texts.received(formatDate(createdAt))}</Meta>
      {decidedAt ? <Meta>{texts.decided(formatDate(decidedAt))}</Meta> : null}
      <Meta>{texts.expires(formatDate(expiresAt))}</Meta>
      <View style={styles.block}>
        <ContributionDetails contribution={contribution} />
      </View>
      <Notice text={kind === 'person' ? texts.unverified : texts.unverifiedInstitution} />
      <ButtonRow>
        {profile ? <Button label={texts.openProfile} icon={ExternalLink} onPress={() => void openOutside(profile)} /> : null}
        {email ? <Button label={texts.writeTo} onPress={() => void openOutside(mailAddress(email))} /> : null}
      </ButtonRow>
      {profile ? <CodeBlock text={name} copyLabel={texts.copyName} /> : null}
      <Txt>{texts.byHand}</Txt>
      <LinkButton label={texts.openOrganisation} icon={ExternalLink} role="link" onPress={() => void openOutside(GITHUB_ORGANISATION)} />
      <ContributionActions
        contribution={contribution}
        onChanged={(changed) => {
          writeResource(keyOf(id), changed);
          refreshLists();
        }}
        onDeleted={() => {
          refreshLists();
          goBack('/moderation');
        }}
      />
    </>
  );
}

function OneRequest() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const resource = useResourceFor(id, keyOf, api.contribution, { staleMs: 0 });
  return (
    <>
      <Pending resource={resource} />
      {resource.data ? <Request key={id} contribution={resource.data} /> : null}
    </>
  );
}

export default function ContributionScreen() {
  return (
    <ForModerators title={texts.one}>
      <OneRequest />
    </ForModerators>
  );
}

const styles = StyleSheet.create({ block: { marginTop: space.x4 } });
