import { auth } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { groqComplete, groqErrorResponse, DEFAULT_GROQ_MODEL } from '@/lib/groq';
import { readJson } from '@/lib/read-json';
import { pathParameterNames } from '@/lib/url-path-parameters';

const workflowSchema = z.object({
  startNode: z.string().nullable(),
  flow: z.array(z.object({ id: z.string(), type: z.string(), label: z.string(), settings: z.record(z.string(), z.unknown()), next: z.unknown() })).max(100),
});
const outputSchema = z.object({
  systemPrompt: z.string(),
  primaryAgentName: z.string(),
  agents: z.array(z.object({ id: z.string(), name: z.string(), instruction: z.string(), includeHistory: z.boolean().optional() })).min(1),
  tools: z.array(z.object({ id: z.string(), description: z.string().optional(), assignedAgent: z.string().optional() })).default([]),
  conditions: z.array(z.object({ id: z.string(), condition: z.string(), description: z.string().optional(), ifBranch: z.string().nullable().optional(), elseBranch: z.string().nullable().optional() })).default([]),
});

const PROMPT = `Generate a JSON object for this visual workflow. Return only valid JSON, no markdown.
Use only the information in the workflow and exact node IDs. Never invent credentials or restrictions.
Return {"systemPrompt":string,"primaryAgentName":string,"agents":[{"id":string,"name":string,"instruction":string,"includeHistory":boolean}],"tools":[{"id":string,"description":string,"assignedAgent":string}],"conditions":[{"id":string,"condition":string,"description":string,"ifBranch":string|null,"elseBranch":string|null}]}.
For each AgentNode, describe its configured instructions and which connected API tools to use. For each ApiNode, provide a concise description. Conditions must come only from IfElseNode settings and use a single comparison such as data.age >= 18 or data.country === 'India', or a truthiness check such as data.approved. Do not use function calls or multiple comparisons. If a node type is absent, return an empty array for it. An agent is required. API credentials and static values are redacted and restored by the server.`;

export async function POST(req: NextRequest) {
  const { userId, getToken } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { jsonConfig: rawConfig } = z.object({ jsonConfig: z.unknown() }).parse(await readJson(req));
    const jsonConfig = workflowSchema.parse(rawConfig);
    const token = await getToken({ template: 'convex' });
    if (!token) return NextResponse.json({ error: 'Authentication is not configured' }, { status: 503 });
    const safeConfig = { ...jsonConfig, flow: jsonConfig.flow.map(node => {
      if (node.type !== 'ApiNode') {
        // A legacy model name is irrelevant: all agents use the configured Groq model.
        if (node.type === 'AgentNode') return { ...node, settings: { ...node.settings, model: DEFAULT_GROQ_MODEL } };
        return node;
      }
      const settings = node.settings;
      let baseUrl = '';
      try { const url = new URL(String(settings.url)); url.username = ''; url.password = ''; url.search = ''; url.hash = ''; baseUrl = url.toString(); } catch { /* Execution validates URLs. */ }
      const queryParams = Array.isArray(settings.queryParams) ? settings.queryParams.map(item => {
        const parsed = z.object({ name: z.string(), value: z.string(), description: z.string().optional(), isDynamic: z.boolean().optional() }).safeParse(item);
        if (!parsed.success) return null;
        return { ...parsed.data, value: parsed.data.isDynamic && /^\{[\w.-]+\}$/.test(parsed.data.value) ? parsed.data.value : '[redacted]' };
      }).filter(Boolean) : [];
      const redactBody = (value: unknown): unknown => {
        if (typeof value === 'string') return [...value.matchAll(/\{[\w.-]+\}/g)].map(match => match[0]).join(' ') || '[redacted]';
        if (Array.isArray(value)) return value.map(redactBody);
        if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, redactBody(item)]));
        return '[redacted]';
      };
      let bodyParams = '';
      if (typeof settings.bodyParams === 'string' && settings.bodyParams) {
        try { bodyParams = JSON.stringify(redactBody(JSON.parse(settings.bodyParams))); } catch { /* Execution validates bodies. */ }
      }
      return { ...node, settings: { name: settings.name, method: settings.method, url: baseUrl, includeApiKey: settings.includeApiKey, apiKeyLocation: settings.apiKeyLocation, apiKeyParamName: settings.apiKeyParamName, queryParams, bodyParams } };
    }) };
    const completion = await groqComplete([
      { role: 'system', content: PROMPT },
      { role: 'user', content: JSON.stringify(safeConfig) },
    ], token, { maxTokens: 2048, json: true });
    const generated = outputSchema.parse(JSON.parse(completion.content!));

    const agents = generated.agents.flatMap(agent => {
      const node = jsonConfig.flow.find(item => item.type === 'AgentNode' && item.id === agent.id);
      if (!node) return [];
      const includeHistory = typeof node.settings.includeChatHistory === 'boolean' ? node.settings.includeChatHistory : true;
      return [{ ...agent, includeHistory, model: process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL }];
    });
    if (!agents.length) throw new Error('No configured agent was returned');
    const tools = jsonConfig.flow.filter(node => node.type === 'ApiNode').map(node => {
      const { name, method, url, includeApiKey, apiKey, apiKeyParamName, apiKeyLocation, queryParams, headerParams, bodyParams } = node.settings;
      const generatedTool = generated.tools.find(tool => tool.id === node.id);
      const parameters: Record<string, string> = {};
      if (typeof url === 'string') for (const name of pathParameterNames(url)) parameters[name] = 'string';
      if (Array.isArray(queryParams)) for (const item of queryParams) {
        const parsed = z.object({ name: z.string(), value: z.string(), isDynamic: z.boolean() }).safeParse(item);
        if (!parsed.success || !parsed.data.isDynamic) continue;
        const match = parsed.data.value.match(/^\{([\w.-]+)\}$/);
        parameters[match?.[1] || parsed.data.name] = 'string';
      }
      if (typeof bodyParams === 'string') for (const match of bodyParams.matchAll(/\{([\w.-]+)\}/g)) {
        if (match[1] !== 'apiKey') parameters[match[1]] = 'string';
      }
      return { id: node.id, description: generatedTool?.description || `Call ${String(name || node.label)}`, assignedAgent: generatedTool?.assignedAgent, name, method, url, includeApiKey, apiKey, apiKeyParamName, apiKeyLocation, queryParams, headerParams, bodyParams, parameters };
    });
    const conditions = generated.conditions.filter(condition => jsonConfig.flow.some(node => node.type === 'IfElseNode' && node.id === condition.id));
    const primaryAgentName = agents.some(agent => agent.name === generated.primaryAgentName) ? generated.primaryAgentName : agents[0].name;
    return NextResponse.json({ systemPrompt: generated.systemPrompt, primaryAgentName, agents, tools, conditions });
  } catch (error) {
    const groqResponse = groqErrorResponse(error);
    if (groqResponse) return groqResponse;
    return NextResponse.json({ error: 'Failed to generate agent configuration. Check the workflow and try again.' }, { status: 400 });
  }
}
