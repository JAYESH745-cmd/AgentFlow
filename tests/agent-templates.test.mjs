import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agentTemplates, createTemplateWorkflow, getAgentTemplate } from '../lib/agent-templates.ts';

test('each template creates a connected and configured workflow', () => {
  assert.ok(agentTemplates.length >= 3);
  assert.equal(new Set(agentTemplates.map(template => template.id)).size, agentTemplates.length);
  for (const template of agentTemplates) {
    assert.equal(getAgentTemplate(template.id), template);
    const { nodes, edges } = createTemplateWorkflow(template);
    assert.deepEqual(nodes.map(node => node.type), ['StartNodes', 'AgentNode', 'EndNode']);
    assert.equal(nodes[1].data.settings.name, template.name);
    assert.ok(nodes[1].data.settings.instruction.length > 30);
    assert.deepEqual(edges.map(({ source, target }) => [source, target]), [['start', 'agent'], ['agent', 'end']]);
    assert.ok(edges.every(edge => nodes.some(node => node.id === edge.source) && nodes.some(node => node.id === edge.target)));
    assert.ok(nodes.every(node => node.type !== 'ApiNode'));
  }
  assert.equal(getAgentTemplate('unknown'), undefined);
});

test('creating a template workflow returns independent copies', () => {
  const first = createTemplateWorkflow(agentTemplates[0]);
  const second = createTemplateWorkflow(agentTemplates[0]);
  first.nodes[1].data.settings.name = 'Changed';
  assert.equal(second.nodes[1].data.settings.name, agentTemplates[0].name);
});
