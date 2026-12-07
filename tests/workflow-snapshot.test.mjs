import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workflowSnapshot } from '../lib/workflow-snapshot.ts';

test('selection and layout measurements do not count as unsaved changes', () => {
  const nodes = [{ id: 'a', position: { x: 0, y: 0 }, data: { label: 'Agent' } }];
  const edges = [{ id: 'e', source: 'a', target: 'b' }];
  const original = workflowSnapshot(nodes, edges);
  assert.equal(workflowSnapshot([{ ...nodes[0], selected: true, dragging: false, measured: { width: 100, height: 50 } }], [{ ...edges[0], selected: true }]), original);
  assert.notEqual(workflowSnapshot([{ ...nodes[0], position: { x: 1, y: 0 } }], edges), original);
  assert.notEqual(workflowSnapshot([{ ...nodes[0], data: { label: 'Changed' } }], edges), original);
});
