import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GroqRequestError, recentHistory, requestGroq } from '../lib/groq-core.ts';

const messages = [{ role: 'user', content: 'Hello' }];
const accepted = async () => ({ allowed: true, tooLarge: false, retryAfter: 0 });

test('reserves a conservative budget before sending and returns the response', async () => {
  const calls = [];
  const response = await requestGroq(messages, { maxTokens: 100 }, async tokens => {
    calls.push(['reserve', tokens]);
    return accepted();
  }, async () => {
    calls.push(['complete']);
    return { choices: [{ finish_reason: 'stop', message: { content: 'Hello back' } }] };
  });
  assert.deepEqual(response, { content: 'Hello back', toolCalls: [] });
  assert.deepEqual(calls.map(call => call[0]), ['reserve', 'complete']);
  assert.ok(calls[0][1] >= new TextEncoder().encode(JSON.stringify(messages)).length + 100);
});

test('never calls Groq when the shared budget denies the request', async () => {
  let called = false;
  await assert.rejects(requestGroq(messages, { maxTokens: 100 }, async () => ({ allowed: false, tooLarge: false, retryAfter: 42 }), async () => { called = true; }), error => error instanceof GroqRequestError && error.status === 429 && error.retryAfter === 42 && error.message.includes("app's"));
  assert.equal(called, false);
});

test('passes provider rate limits to the caller without retrying', async () => {
  let attempts = 0;
  await assert.rejects(requestGroq(messages, { maxTokens: 100 }, accepted, async () => {
    attempts++;
    throw { status: 429, headers: new Headers({ 'retry-after': '12' }) };
  }), error => error instanceof GroqRequestError && error.status === 429 && error.retryAfter === 12 && error.message.includes("Groq's"));
  assert.equal(attempts, 1);
});

test('rejects oversized budgets and truncated model responses', async () => {
  await assert.rejects(requestGroq(messages, { maxTokens: 100 }, async () => ({ allowed: false, tooLarge: true, retryAfter: 0 }), async () => { throw new Error('should not run'); }), error => error.status === 413);
  await assert.rejects(requestGroq([{ role: 'user', content: 'x'.repeat(1_000_000) }], { maxTokens: 100 }, accepted, async () => { throw new Error('should not run'); }), error => error.status === 413);
  await assert.rejects(requestGroq(messages, { maxTokens: 100 }, accepted, async () => ({ choices: [{ finish_reason: 'length', message: { content: 'partial' } }] })), error => error.status === 422);
});

test('keeps only recent chat history within the byte budget', () => {
  const history = [{ role: 'user', content: 'x'.repeat(1199) }, { role: 'assistant', content: 'ok' }];
  assert.deepEqual(recentHistory(history), [history[1]]);
});

test('accepts a native tool call and reserves its schema in the token budget', async () => {
  const tool = { type: 'function', function: { name: 'api_tool_0', description: 'Look up a task', parameters: { type: 'object', properties: {}, required: [], additionalProperties: false } } };
  const toolCall = { id: 'call_1', type: 'function', function: { name: 'api_tool_0', arguments: '{}' } };
  let reserved = 0;
  const result = await requestGroq(messages, { maxTokens: 100, tools: [tool] }, async tokens => { reserved = tokens; return accepted(); }, async () => ({ choices: [{ finish_reason: 'tool_calls', message: { content: null, tool_calls: [toolCall] } }] }));
  assert.deepEqual(result, { content: null, toolCalls: [toolCall] });
  assert.ok(reserved >= new TextEncoder().encode(JSON.stringify({ messages, tools: [tool] })).length + 100);
});

test('rejects unexpected parallel, disabled, and malformed tool calls', async () => {
  const tool = { type: 'function', function: { name: 'api_tool_0', description: 'Demo', parameters: { type: 'object', properties: {}, required: [], additionalProperties: false } } };
  const toolCall = { id: 'call_1', type: 'function', function: { name: 'api_tool_0', arguments: '{}' } };
  const reply = calls => async () => ({ choices: [{ finish_reason: 'tool_calls', message: { content: null, tool_calls: calls } }] });
  await assert.rejects(requestGroq(messages, { maxTokens: 100, tools: [tool] }, accepted, reply([toolCall, toolCall])), error => error.status === 502);
  await assert.rejects(requestGroq(messages, { maxTokens: 100, tools: [tool], toolChoice: 'none' }, accepted, reply([toolCall])), error => error.status === 502);
  await assert.rejects(requestGroq(messages, { maxTokens: 100, tools: [tool] }, accepted, reply([{ id: '', type: 'function' }])), error => error.status === 502);
});

test('reports provider tool-generation failures without an automatic retry', async () => {
  let attempts = 0;
  await assert.rejects(requestGroq(messages, { maxTokens: 100 }, accepted, async () => {
    attempts++;
    throw { status: 400, code: 'tool_use_failed' };
  }), error => error.status === 502 && error.message.includes('valid tool call'));
  assert.equal(attempts, 1);
});
