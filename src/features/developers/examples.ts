/**
 * Examples to copy. The token is never written in them: they all read it from the
 * environment variable NAVIBEE_TOKEN, or ask for it.
 */
export const TOKEN_VARIABLE = 'NAVIBEE_TOKEN';

const PATH = '/v1/search?q=Namur%20gare';
const json = (value: unknown) => JSON.stringify(value, null, 2);

export type ApiLanguage = 'curl' | 'javascript' | 'python';

export const apiExamples = (base: string): Record<ApiLanguage, string> => ({
  curl: `curl -H "Authorization: Bearer $${TOKEN_VARIABLE}" \\
  '${base}${PATH}'`,
  javascript: `// Node.js
const response = await fetch('${base}${PATH}', {
  headers: { Authorization: \`Bearer \${process.env.${TOKEN_VARIABLE}}\` },
});
if (response.status === 429) {
  console.log('Retry in', response.headers.get('Retry-After'), 's');
} else {
  console.log(await response.json());
}`,
  python: `import json, os, urllib.request

request = urllib.request.Request(
    "${base}${PATH}",
    headers={"Authorization": "Bearer " + os.environ["${TOKEN_VARIABLE}"]},
)
with urllib.request.urlopen(request) as response:
    print(json.load(response))`,
});

export type McpClient = 'claudeCode' | 'vscode' | 'codex' | 'gemini';

export const mcpExamples = (url: string): Record<McpClient, { file: string; text: string }> => ({
  claudeCode: {
    file: '.mcp.json',
    text: json({ mcpServers: { navibee: { type: 'http', url, headers: { Authorization: `Bearer \${${TOKEN_VARIABLE}}` } } } }),
  },
  vscode: {
    file: '.vscode/mcp.json',
    text: json({
      inputs: [{ type: 'promptString', id: 'navibee-token', description: 'Navibee token', password: true }],
      servers: { navibee: { type: 'http', url, headers: { Authorization: 'Bearer ${input:navibee-token}' } } },
    }),
  },
  codex: {
    file: '~/.codex/config.toml',
    text: `[mcp_servers.navibee]
url = "${url}"
bearer_token_env_var = "${TOKEN_VARIABLE}"`,
  },
  gemini: {
    file: 'Terminal',
    text: `gemini mcp add --transport http \\
  --header "Authorization: Bearer $${TOKEN_VARIABLE}" \\
  navibee ${url}`,
  },
});

/** The tools of the MCP server with the units of a whole call, as in its module `mcp` (`catalog.rs`). */
export const MCP_TOOLS = [
  ['find_stop', 2],
  ['find_place', 2],
  ['next_departures', 1],
  ['plan_trip', 10],
  ['live_vehicles', 2],
  ['line_info', 2],
  ['alerts', 1],
  ['network_status', 1],
  ['punctuality_statistics', 3],
] as const;
export type McpTool = (typeof MCP_TOOLS)[number][0];
