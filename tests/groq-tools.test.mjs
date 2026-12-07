import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGroqTools, resolveGroqToolCall } from '../lib/groq-tools.ts';

test('builds safe function definitions and resolves a configured API tool', () => {
  const tools = [{ id: 'api-1', name: 'Task API', method: 'GET', parameters: { id: 'string' }, apiKey: 'secret', url: 'https://example.com' }];
  const definitions = makeGroqTools(tools);
  assert.equal(definitions[0].function.name, 'api_tool_0');
  assert.deepEqual(definitions[0].function.parameters.required, ['id']);
  assert.ok(!JSON.stringify(definitions).includes('secret'));
  const call = { id: 'call-1', type: 'function', function: { name: 'api_tool_0', arguments: '{"id":"1"}' } };
  assert.deepEqual(resolveGroqToolCall(call, definitions, tools), { tool: tools[0], parameters: { id: '1' } });
});

test('accepts a configured API without parameters', () => {
  const tools = [{ id: 'api-1', name: 'Demo Task API', method: 'GET', parameters: {} }];
  const definitions = makeGroqTools(tools);
  const call = { id: 'call-1', type: 'function', function: { name: 'api_tool_0', arguments: '{}' } };
  assert.deepEqual(resolveGroqToolCall(call, definitions, tools).parameters, {});
});

test('rejects unknown tools, missing arguments, and extra arguments', () => {
  const tools = [{ id: 'api-1', name: 'Task API', method: 'GET', parameters: { id: 'string' } }];
  const definitions = makeGroqTools(tools);
  const call = (name, args) => ({ id: 'call-1', type: 'function', function: { name, arguments: args } });
  assert.throws(() => resolveGroqToolCall(call('unknown', '{"id":"1"}'), definitions, tools));
  assert.throws(() => resolveGroqToolCall(call('api_tool_0', '{}'), definitions, tools));
  assert.throws(() => resolveGroqToolCall(call('api_tool_0', '{"id":"1","extra":"x"}'), definitions, tools));
  assert.throws(() => resolveGroqToolCall(call('api_tool_0', '{"id":1}'), definitions, tools));
  assert.throws(() => resolveGroqToolCall(call('api_tool_0', 'invalid'), definitions, tools));
});
