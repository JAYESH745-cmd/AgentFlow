import test from 'node:test';
import assert from 'node:assert/strict';
import { isGreeting, intentAllowsRun, explicitlyRequestsTool } from '../lib/workflow-intent.ts';

test('simple greetings are recognized without confusing greetings with tasks', () => {
  for (const message of ['hello', ' HI! ', 'Good morning.', 'hello there']) assert.equal(isGreeting(message), true);
  for (const message of ['hello, get task 1', 'hi there, run the workflow', 'get task 1', '']) assert.equal(isGreeting(message), false);
});

test('clear requests for a named API or numbered task are recognized', () => {
  const tools = ['Demo Task API'];
  for (const message of ['could you tell me about the task 2', 'Use the Demo Task API and tell me the title and completion status of task 2', 'task 2']) assert.equal(explicitlyRequestsTool(message, tools), true);
  for (const message of ['hello', 'what can the Demo Task API do?', 'do not use the Demo Task API', 'task 2']) assert.equal(explicitlyRequestsTool(message, message === 'task 2' ? ['Weather API'] : tools), false);
});

test('only a valid explicit true classifier result can start a run', () => {
  for (const response of [null, '', 'no', '{}', '{"start":"true"}', '{"start":false}', '[]', '{"start":true']) assert.equal(intentAllowsRun(response), false);
  assert.equal(intentAllowsRun('{"start":true}'), true);
});
