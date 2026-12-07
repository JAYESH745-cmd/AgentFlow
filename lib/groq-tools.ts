import type { GroqTool, GroqToolCall } from './groq-core';

export type ConfiguredTool = { id: string; name: string; description?: string; method: string; parameters?: unknown };

export function makeGroqTools(tools: ConfiguredTool[]): GroqTool[] {
  return tools.map((tool, index) => {
    const record = tool.parameters && typeof tool.parameters === 'object' && !Array.isArray(tool.parameters)
      ? tool.parameters as Record<string, unknown> : {};
    const names = Object.entries(record)
      .filter(([key, value]) => typeof value === 'string' && key.length > 0 && key.length <= 100 && !['__proto__', 'constructor', 'prototype'].includes(key))
      .map(([key]) => key);
    if (names.length !== Object.keys(record).length || names.length > 100) throw new Error('Invalid tool parameter configuration');
    return {
      type: 'function' as const,
      function: {
        name: `api_tool_${index}`,
        description: `${tool.name}: ${tool.description || `Call this ${tool.method} API.`}`.slice(0, 1000),
        parameters: { type: 'object' as const, properties: Object.fromEntries(names.map(name => [name, { type: 'string' as const }])), required: names, additionalProperties: false as const },
      },
    };
  });
}

export function resolveGroqToolCall<T extends ConfiguredTool>(call: GroqToolCall, definitions: GroqTool[], tools: T[]) {
  const index = definitions.findIndex(definition => definition.function.name === call.function.name);
  if (index < 0 || !tools[index]) throw new Error('Unknown tool');
  let args: unknown;
  try { args = JSON.parse(call.function.arguments); } catch { throw new Error('Invalid tool arguments'); }
  if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Invalid tool arguments');
  const values = args as Record<string, unknown>;
  const required = definitions[index].function.parameters.required;
  if (Object.keys(values).some(key => !required.includes(key) || typeof values[key] !== 'string') ||
      required.some(key => !Object.hasOwn(values, key) || typeof values[key] !== 'string')) {
    throw new Error('Invalid tool arguments');
  }
  return { tool: tools[index], parameters: values as Record<string, string> };
}
