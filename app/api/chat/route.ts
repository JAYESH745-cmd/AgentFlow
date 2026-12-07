import { auth } from '@clerk/nextjs/server';
import { fetchQuery } from 'convex/nextjs';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { api } from '@/convex/_generated/api';
import { groqComplete, groqErrorResponse, recentHistory, type GroqMessage } from '@/lib/groq';
import { evaluateCondition } from '@/lib/conditions';
import { executeTool } from '@/lib/execute-tool';
import { readJson } from '@/lib/read-json';
import { makeGroqTools, resolveGroqToolCall } from '@/lib/groq-tools';
import { requestStartsWorkflow, startGraphRun, usesGraphRunner } from '@/lib/workflow-service';
import { clarificationReply, greetingReply, isGreeting } from '@/lib/workflow-intent';

const requestSchema = z.object({
  agentId: z.string().min(1).max(256),
  message: z.string().trim().min(1).max(10000),
  conversationHistory: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(20000) })).max(100).default([]),
});
const configSchema = z.object({
  systemPrompt: z.string().default(''),
  primaryAgentName: z.string().optional(),
  agents: z.array(z.object({ name: z.string(), instruction: z.string(), includeHistory: z.boolean().optional() })).min(1),
  tools: z.array(z.object({ id: z.string(), name: z.string(), description: z.string().optional(), method: z.string(), parameters: z.unknown().optional() }).passthrough()).default([]),
  conditions: z.array(z.object({ condition: z.string(), description: z.string().optional() })).default([]),
});

export async function POST(req: NextRequest) {
  const { userId, getToken } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const input = requestSchema.parse(await readJson(req));
    const token = await getToken({ template: 'convex' });
    if (!token) return NextResponse.json({ error: 'Authentication is not configured' }, { status: 503 });
    const agent = await fetchQuery(api.agent.GetAgentById, { agentId: input.agentId }, { token });
    if (isGreeting(input.message)) return NextResponse.json({ response: greetingReply, timestamp: Date.now() });
    if (usesGraphRunner(agent)) {
      try {
        if (!await requestStartsWorkflow(agent, input.message, token)) return NextResponse.json({ response: clarificationReply, timestamp: Date.now() });
        return NextResponse.json(await startGraphRun(input.agentId, agent, input.message, token, input.conversationHistory));
      }
      catch (error) {
        const groqResponse = groqErrorResponse(error);
        if (groqResponse) return groqResponse;
        const message = error instanceof Error && /^(Workflow |Connect exactly|Add a condition|A workflow|While |API request failed|The API needs|Reload the agent|The workflow)/.test(error.message)
          ? error.message : 'Unable to start the workflow. Check its connections and active runs.';
        return NextResponse.json({ error: message }, { status: 400 });
      }
    }
    const config = configSchema.parse(agent.agentToolConfig);
    const primary = config.agents.find(item => item.name === config.primaryAgentName) ?? config.agents[0];
    const tools = makeGroqTools(config.tools);
    const instruction = `${config.systemPrompt}\n\n${primary.instruction}\n\n` +
      (tools.length ? 'Use the available tools when needed. Ask for missing required information and do not invent tool results.' : 'You have no external tools. Do not claim to have called an API.');
    const messages: GroqMessage[] = [
      { role: 'system', content: instruction },
      ...(primary.includeHistory === false ? [] : recentHistory(input.conversationHistory)),
      { role: 'user', content: input.message },
    ];
    const completion = await groqComplete(messages, token, { maxTokens: 768, tools });
    let answer = completion.content ?? '';
    const toolCall = completion.toolCalls[0];
    let toolResult: Awaited<ReturnType<typeof executeTool>> | null = null;
    if (toolCall) {
      let resolved: ReturnType<typeof resolveGroqToolCall<typeof config.tools[number]>>;
      try { resolved = resolveGroqToolCall(toolCall, tools, config.tools); }
      catch { return NextResponse.json({ error: 'The model returned an invalid or unknown tool call.' }, { status: 400 }); }
      const { tool, parameters } = resolved;
      for (const condition of config.conditions) {
        let allowed: boolean;
        try { allowed = evaluateCondition(condition.condition, parameters); }
        catch { return NextResponse.json({ error: 'The workflow contains an unsupported or invalid condition' }, { status: 400 }); }
        if (!allowed) return NextResponse.json({ response: `I cannot proceed because the condition is not met: ${condition.description ?? condition.condition}`, toolResult: null, timestamp: Date.now() });
      }
      try { toolResult = await executeTool(tool, parameters); }
      catch { return NextResponse.json({ error: 'Tool request failed or was rejected' }, { status: 400 }); }
      if (!toolResult.success) answer = `Tool execution failed: ${toolResult.error}`;
      else {
        const data = JSON.stringify(toolResult.data) ?? 'null';
        const summary = Buffer.from(data).subarray(0, 1200).toString('utf8');
        try {
          const final = await groqComplete([
            ...messages,
            { role: 'assistant', content: completion.content, tool_calls: completion.toolCalls },
            { role: 'tool', tool_call_id: toolCall.id, content: `${summary}${Buffer.byteLength(data) > 1200 ? ' [truncated]' : ''}` },
            { role: 'user', content: 'Summarize the tool result for the user without making another tool call.' },
          ], token, { maxTokens: 768, tools, toolChoice: 'none' });
          answer = final.content ?? '';
        } catch (error) {
          const limited = groqErrorResponse(error);
          if (!limited) throw error;
          // The tool has already run and may have changed external state; do not
          // ask the user to retry it merely because response formatting failed.
          answer = `The tool completed, but Groq could not format its response. Result: ${summary}${Buffer.byteLength(data) > 1200 ? ' [truncated]' : ''}`;
        }
      }
    }
    return NextResponse.json({ response: answer, toolResult, timestamp: Date.now() });
  } catch (error) {
    const groqResponse = groqErrorResponse(error);
    if (groqResponse) return groqResponse;
    return NextResponse.json({ error: 'Unable to process the message or access this agent' }, { status: 400 });
  }
}
