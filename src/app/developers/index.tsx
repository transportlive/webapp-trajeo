import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { absoluteUrl } from '@/api/client';
import { useResource } from '@/api/resource';
import { NetworkAttributions } from '@/features/Attributions';
import { CodeBlock } from '@/features/developers/CodeBlock';
import { MCP_TOOLS, apiExamples, mcpExamples } from '@/features/developers/examples';
import type { ApiLanguage, McpClient } from '@/features/developers/examples';
import { openOutside } from '@/features/navigation';
import { strings } from '@/i18n';
import type { DeveloperOffer } from '@/models/developers';
import { space } from '@/theme/tokens';
import { Button, LinkButton } from '@/ui/Button';
import { Divided, SectionTitle } from '@/ui/Rows';
import { Screen } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { Notice, Pending } from '@/ui/States';
import { Meta, Txt } from '@/ui/Txt';
import { ExternalLink } from '@/ui/icons';

const texts = strings.developers;
const LANGUAGES: ApiLanguage[] = ['curl', 'javascript', 'python'];
const CLIENTS: McpClient[] = ['claudeCode', 'vscode', 'codex', 'gemini'];

function Paragraphs({ items }: { items: readonly string[] }) {
  return (
    <View style={styles.paragraphs}>
      {items.map((item) => (
        <Txt key={item}>{item}</Txt>
      ))}
    </View>
  );
}

function Endpoints({ endpoints }: Pick<DeveloperOffer, 'endpoints'>) {
  return endpoints.map(({ method, path, units }) => (
    <Divided key={method + path}>
      <View accessible style={styles.line}>
        <Txt token="meta" style={styles.mono}>{`${method} ${path}`}</Txt>
        <Meta>{texts.units(units)}</Meta>
      </View>
    </Divided>
  ));
}

export default function DevelopersScreen() {
  const offer = useResource('developers', api.developerOffer, { staleMs: 300_000 });
  const [language, setLanguage] = useState<ApiLanguage>('curl');
  const [client, setClient] = useState<McpClient>('claudeCode');
  const mcpUrl = absoluteUrl('/v1/mcp');
  const mcp = mcpExamples(mcpUrl)[client];
  return (
    <Screen>
      <Paragraphs items={texts.intro} />
      {offer.data?.enabled === false ? <Notice text={texts.closed} /> : null}
      <View style={styles.action}>
        <Button label={texts.manage} kind="primary" onPress={() => router.push('/developers/tokens')} />
      </View>
      <Meta>{texts.variable}</Meta>

      <SectionTitle>{texts.apiTitle}</SectionTitle>
      <Txt>{texts.apiIntro}</Txt>
      <View style={styles.action}>
        <Segmented label={texts.language} value={language} onChange={setLanguage} options={LANGUAGES.map((value) => ({ value, label: texts.languages[value] }))} />
      </View>
      <CodeBlock text={apiExamples(absoluteUrl(''))[language]} copyLabel={texts.copyExample} />
      <LinkButton label={strings.data.apiDocs} role="link" icon={ExternalLink} hint={strings.common.opensOutside} onPress={() => void openOutside(absoluteUrl('/v1/openapi.json'))} />

      <SectionTitle>{texts.mcpTitle}</SectionTitle>
      <Txt>{texts.mcpIntro}</Txt>
      <CodeBlock title={texts.mcpAddress} text={mcpUrl} copyLabel={texts.copyAddress} />
      <View style={styles.action}>
        <Segmented label={texts.client} value={client} onChange={setClient} options={CLIENTS.map((value) => ({ value, label: texts.clients[value] }))} />
      </View>
      <CodeBlock title={mcp.file} text={mcp.text} copyLabel={texts.copyConfig} />
      {client === 'gemini' ? <Meta>{texts.geminiNote}</Meta> : null}
      <Paragraphs items={texts.otherClients} />

      <SectionTitle>{texts.toolsTitle}</SectionTitle>
      {MCP_TOOLS.map(([name, units]) => (
        <Divided key={name}>
          <View accessible style={styles.tool}>
            <View style={styles.pair}>
              <Txt token="meta" style={styles.mono}>{name}</Txt>
              <Meta>{texts.units(units)}</Meta>
            </View>
            <Txt>{texts.tools[name]}</Txt>
          </View>
        </Divided>
      ))}

      <SectionTitle>{texts.limitsTitle}</SectionTitle>
      <Pending resource={offer} lines={3} />
      {offer.data ? <Paragraphs items={texts.limits(offer.data)} /> : null}

      <SectionTitle>{texts.endpointsTitle}</SectionTitle>
      <Txt>{texts.endpointsIntro}</Txt>
      {offer.data ? <Endpoints endpoints={offer.data.endpoints} /> : null}

      <SectionTitle>{texts.licenseTitle}</SectionTitle>
      <Paragraphs items={texts.license} />
      <NetworkAttributions />

      <SectionTitle>{texts.fairTitle}</SectionTitle>
      <Paragraphs items={texts.fair} />
      <LinkButton label={strings.data.title} onPress={() => router.push('/network/data')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  paragraphs: { gap: space.x2, marginVertical: space.x1 },
  action: { marginVertical: space.x3 },
  mono: { fontFamily: 'monospace', fontSize: 13, flexShrink: 1 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: space.x3 },
  line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: space.x3, paddingVertical: space.x2 },
  tool: { paddingVertical: space.x2 },
});
