import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startWorkflow, runWorkflow, resumeWorkflow } from '../lib/workflow-engine.ts';
import { evaluateCondition } from '../lib/conditions.ts';

const node = (id, type, settings = {}) => ({ id, type, data: { label: id, settings } });
const edge = (source, target, sourceHandle = null) => ({ source, target, sourceHandle });
const graph = {
  nodes: [node('start', 'StartNodes'), node('agent', 'AgentNode'), node('approval', 'ApprovalNode', { message: 'Continue?' }), node('loop', 'WhileNode', { condition: 'data.iteration < 3', maxIterations: 5 }), node('api', 'ApiNode'), node('end', 'EndNode')],
  edges: [edge('start', 'agent'), edge('agent', 'approval'), edge('approval', 'loop', 'if'), edge('approval', 'end', 'else'), edge('loop', 'api', 'body'), edge('api', 'loop'), edge('loop', 'end', 'exit')],
};

test('pauses before the API, resumes after approval, and loops exactly three times', async () => {
  const calls = [];
  const deps = { evaluate: evaluateCondition, runAgent: async () => { calls.push('agent'); return 'Ready'; }, runApi: async (_node, state) => { calls.push(`api-${state.iteration}`); return { count: state.iteration }; } };
  const initial = await runWorkflow(graph, startWorkflow(graph, 'test'), deps);
  assert.equal(initial.status, 'approval');
  assert.deepEqual(calls, ['agent']);
  assert.equal(initial.message, 'Continue?');
  const result = await runWorkflow(graph, resumeWorkflow(graph, structuredClone(initial.state), 'approve'), deps);
  assert.equal(result.status, 'completed');
  assert.deepEqual(calls, ['agent', 'api-1', 'api-2', 'api-3']);
  assert.deepEqual(result.state.lastResult, { count: 3 });
});

test('rejection takes the reject branch without calling the API', async () => {
  let calls = 0;
  const deps = { evaluate: evaluateCondition, runAgent: async () => 'Ready', runApi: async () => { calls++; return {}; } };
  const initial = await runWorkflow(graph, startWorkflow(graph, 'test'), deps);
  assert.equal(initial.status, 'approval');
  const result = await runWorkflow(graph, resumeWorkflow(graph, structuredClone(initial.state), 'reject'), deps);
  assert.equal(result.status, 'completed');
  assert.equal(calls, 0);
});

test('while loop enforces its cap instead of making another API call', async () => {
  const capped = structuredClone(graph);
  capped.nodes.find(item => item.id === 'loop').data.settings.condition = 'data.iteration < 9';
  capped.nodes.find(item => item.id === 'loop').data.settings.maxIterations = 2;
  let calls = 0;
  const deps = { evaluate: evaluateCondition, runAgent: async () => 'Ready', runApi: async () => { calls++; return {}; } };
  const initial = await runWorkflow(capped, startWorkflow(capped, 'test'), deps);
  await assert.rejects(runWorkflow(capped, resumeWorkflow(capped, structuredClone(initial.state), 'approve'), deps), /iteration limit/);
  assert.equal(calls, 2);
});

test('invalid paths are rejected before any node executes', () => {
  const invalid = { ...graph, edges: graph.edges.filter(item => item.sourceHandle !== 'exit') };
  assert.throws(() => startWorkflow(invalid, 'test'), /exit/);
  assert.throws(() => resumeWorkflow(graph, startWorkflow(graph, 'test'), 'approve'), /not waiting/);
});

test('a zero-iteration loop exits without executing the body', async () => {
  const zero = structuredClone(graph);
  zero.nodes.find(item => item.id === 'loop').data.settings.condition = 'data.iteration < 0';
  let calls = 0;
  const deps = { evaluate: evaluateCondition, runAgent: async () => 'Ready', runApi: async () => { calls++; return {}; } };
  const initial = await runWorkflow(zero, startWorkflow(zero, 'test'), deps);
  const result = await runWorkflow(zero, resumeWorkflow(zero, initial.state, 'approve'), deps);
  assert.equal(result.status, 'completed');
  assert.equal(calls, 0);
});
