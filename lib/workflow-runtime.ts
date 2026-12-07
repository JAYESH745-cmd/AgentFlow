import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { groqComplete, recentHistory, type GroqMessage } from './groq';
import { makeGroqTools, resolveGroqToolCall } from './groq-tools';
import { executeTool } from './execute-tool';
import { evaluateCondition } from './conditions';
import { runWorkflow, type WorkflowGraph, type WorkflowState } from './workflow-engine';

const nodeSchema = z.object({ id: z.string(), type: z.string(), data: z.object({ label: z.string().optional(), settings: z.record(z.string(), z.unknown()).optional() }) });
const edgeSchema = z.object({ source: z.string(), target: z.string(), sourceHandle: z.string().nullish() });
const configSchema = z.object({
  systemPrompt: z.string().default(''),
  agents: z.array(z.object({ id: z.string(), name: z.string(), instruction: z.string(), includeHistory: z.boolean().optional() })).min(1),
  tools: z.array(z.object({ id: z.string(), name: z.string(), description: z.string().optional(), method: z.string(), parameters: z.unknown().optional() }).passthrough()).default([]),
});
export const workflowStateSchema = z.object({ nodeId: z.string(), input: z.string(), output: z.string(), lastResult: z.unknown(), history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() })).max(10), iteration: z.number().int().nonnegative(), loopCounts: z.record(z.string(), z.number().int().nonnegative()), steps: z.number().int().nonnegative().max(50), externalCalls: z.number().int().nonnegative().max(50) });

export function workflowDetails(agent: { node?: unknown; edge?: unknown; agentToolConfig?: unknown }) {
  const graph: WorkflowGraph = { nodes: z.array(nodeSchema).max(100).parse(agent.node), edges: z.array(edgeSchema).max(200).parse(agent.edge ?? []) };
  const config = configSchema.parse(agent.agentToolConfig);
  return { graph, config };
}

function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
}
export function workflowHash(details: ReturnType<typeof workflowDetails>) {
  return createHash('sha256').update(canonical(details)).digest('hex');
}
export function signWorkflowState(runId: string, graphHash: string, state: WorkflowState) {
  const secret = process.env.CLERK_SECRET_KEY;
  if (!secret) throw new Error('Workflow signing is not configured.');
  return createHmac('sha256', secret).update(`agentflow-workflow-v1\n${runId}\n${graphHash}\n${canonical(state)}`).digest('hex');
}
export function verifyWorkflowState(runId: string, graphHash: string, state: WorkflowState, signature: string) {
  if (!/^[a-f0-9]{64}$/.test(signature)) return false;
  return timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(signWorkflowState(runId, graphHash, state), 'hex'));
}

function excerpt(value: unknown) {
  const text = typeof value === 'string' ? value : JSON.stringify(value) ?? 'null';
  return Buffer.from(text).subarray(0, 1200).toString('utf8');
}

export async function executeWorkflow(details: ReturnType<typeof workflowDetails>, state: WorkflowState, token: string) {
  const deadline = Date.now() + 300_000;
  return runWorkflow(details.graph, state, {
    deadline,
    evaluate: evaluateCondition,
    runAgent: async (node, current) => {
      const agent = details.config.agents.find(item => item.id === node.id);
      if (!agent) throw new Error('Reload the agent in Preview to update its configuration.');
      const messages: GroqMessage[] = [
        { role: 'system', content: `${details.config.systemPrompt}\n${agent.instruction}\nYou have no tools in this step. Do not claim to call APIs.` },
        ...(agent.includeHistory === false ? [] : recentHistory(current.history)),
        { role: 'user', content: `User request: ${current.input}\nPrevious output: ${excerpt(current.output)}\nLoop iteration: ${current.iteration}` },
      ];
      const reply = await groqComplete(messages, token, { maxTokens: 768 });
      return reply.content ?? '';
    },
    runApi: async (node, current) => {
      const tool = details.config.tools.find(item => item.id === node.id);
      if (!tool) throw new Error('Reload the agent in Preview to update its API configuration.');
      const definitions = makeGroqTools([tool]);
      let parameters: Record<string, string> = {};
      if (definitions[0].function.parameters.required.length) {
        const reply = await groqComplete([
          { role: 'system', content: 'Extract the required API parameters from the provided context and call the available tool. Do not invent missing values.' },
          { role: 'user', content: `User request: ${current.input}\nPrevious output: ${excerpt(current.output)}\nPrevious API result: ${excerpt(current.lastResult)}\nLoop iteration: ${current.iteration}` },
        ], token, { maxTokens: 768, tools: definitions });
        if (!reply.toolCalls[0]) throw new Error('The API needs more information. Provide the required parameters and start again.');
        parameters = resolveGroqToolCall(reply.toolCalls[0], definitions, [tool]).parameters;
      }
      if (Date.now() > deadline) throw new Error('Workflow exceeded its execution time limit.');
      const result = await executeTool(tool, parameters);
      if (!result.success) throw new Error(`API request failed (status ${result.status}).`);
      return result.data ?? null;
    },
  });
}
