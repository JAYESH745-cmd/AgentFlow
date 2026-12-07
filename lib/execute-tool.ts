import axios from 'axios';
import { Agent as HttpAgent } from 'node:http';
import { Agent as HttpsAgent } from 'node:https';
import { z } from 'zod';
import { safeLookup, validateTargetUrl } from './safe-network';
import { resolvePathParameters } from './url-path-parameters';

const pair = z.object({ name: z.string().min(1).max(256), value: z.string().max(8192) });
const toolSchema = z.object({
  method: z.enum(['GET', 'POST']),
  url: z.string().url().max(4096),
  includeApiKey: z.boolean().optional(),
  apiKey: z.string().max(8192).optional(),
  apiKeyParamName: z.string().max(256).optional(),
  apiKeyLocation: z.enum(['query', 'header', 'both']).optional(),
  queryParams: z.array(pair).max(100).optional(),
  headerParams: z.array(pair).max(100).optional(),
  bodyParams: z.string().max(65536).optional(),
});
const paramsSchema = z.record(z.string(), z.union([z.string().max(8192), z.number(), z.boolean(), z.null()]));
const forbiddenHeaders = new Set(['host', 'connection', 'transfer-encoding', 'content-length', 'proxy-authorization', 'proxy-connection', 'upgrade']);
const httpAgent = new HttpAgent({ lookup: safeLookup });
const httpsAgent = new HttpsAgent({ lookup: safeLookup });

export async function executeTool(rawTool: unknown, rawParams: unknown) {
  const tool = toolSchema.parse(rawTool);
  const params = paramsSchema.parse(rawParams ?? {});
  const context: Record<string, string | number | boolean | null> = { ...params, apiKey: tool.apiKey ?? '' };
  const interpolate = (value: string) => value.replace(/\{([^{}]+)\}/g, (match, key: string) => {
    if (!Object.hasOwn(context, key)) throw new Error(`Missing parameter: ${key}`);
    return String(context[key]);
  });
  const url = resolvePathParameters(tool.url, params);
  validateTargetUrl(url);
  const headers: Record<string, string> = {};
  if (tool.method === 'POST') headers['Content-Type'] = 'application/json';
  if (tool.includeApiKey && tool.apiKey) {
    if (tool.apiKeyLocation === 'query' || tool.apiKeyLocation === 'both') {
      url.searchParams.append(tool.apiKeyParamName || 'access_key', tool.apiKey);
    }
    if (tool.apiKeyLocation === 'header' || tool.apiKeyLocation === 'both') {
      headers.Authorization = `Bearer ${tool.apiKey}`;
    }
  }
  for (const item of tool.queryParams ?? []) url.searchParams.append(item.name, interpolate(item.value));
  for (const item of tool.headerParams ?? []) {
    if (forbiddenHeaders.has(item.name.toLowerCase())) throw new Error('Unsupported request header');
    headers[item.name] = interpolate(item.value);
  }

  function interpolateJson(value: unknown): unknown {
    if (typeof value === 'string') return interpolate(value);
    if (Array.isArray(value)) return value.map(interpolateJson);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, interpolateJson(item)]));
    }
    return value;
  }
  let body: unknown;
  if (tool.method === 'POST' && tool.bodyParams) {
    try { body = interpolateJson(JSON.parse(tool.bodyParams)); }
    catch { throw new Error('Invalid JSON body or missing parameter'); }
  }
  const response = await axios.request({
    url: url.toString(), method: tool.method, headers, data: body,
    httpAgent, httpsAgent, proxy: false, maxRedirects: 0,
    timeout: 15000, maxContentLength: 1024 * 1024, maxBodyLength: 1024 * 1024,
    validateStatus: () => true,
  });
  if (response.status < 200 || response.status >= 300) {
    return { success: false, error: `API returned status ${response.status}`, status: response.status };
  }
  return { success: true, data: response.data as unknown, status: response.status };
}
