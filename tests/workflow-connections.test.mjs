import test from 'node:test';
import assert from 'node:assert/strict';
import { splitConnection } from '../lib/workflow-connections.ts';

test('inserting a node preserves the original branch and target handles', () => {
  const edge = { id: 'old', source: 'condition', sourceHandle: 'else', target: 'finish', targetHandle: 'input', selected: true };
  const [first, second] = splitConnection(edge, 'new-api', 'ApiNode', 'first', 'second');
  assert.deepEqual([first.source, first.sourceHandle, first.target, first.targetHandle], ['condition', 'else', 'new-api', null]);
  assert.deepEqual([second.source, second.sourceHandle, second.target, second.targetHandle], ['new-api', null, 'finish', 'input']);
  assert.notEqual(first.id, second.id);
  assert.equal(first.selected, false);
  assert.equal(second.selected, false);
  assert.equal(edge.target, 'finish');
});

test('branching nodes retain the existing route on their first output', () => {
  const edge = { id: 'old', source: 'a', target: 'b' };
  for (const [type, handle] of [['WhileNode', 'body'], ['IfElseNode', 'if'], ['ApprovalNode', 'if']]) {
    const [, continuation] = splitConnection(edge, 'new', type, 'first', 'second');
    assert.equal(continuation.sourceHandle, handle);
  }
});
