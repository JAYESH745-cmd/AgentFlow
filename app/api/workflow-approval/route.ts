import { auth } from '@clerk/nextjs/server';
import { fetchQuery } from 'convex/nextjs';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { api } from '@/convex/_generated/api';
import type { Id } from '@/convex/_generated/dataModel';
import { readJson } from '@/lib/read-json';
import { approveGraphRun } from '@/lib/workflow-service';
import { groqErrorResponse } from '@/lib/groq';

export async function POST(req: NextRequest) {
  const { userId, getToken } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const input = z.object({ agentId: z.string().min(1), runId: z.string().min(1), decision: z.enum(['approve', 'reject']) }).parse(await readJson(req));
    const token = await getToken({ template: 'convex' });
    if (!token) return NextResponse.json({ error: 'Authentication is not configured' }, { status: 503 });
    const agent = await fetchQuery(api.agent.GetAgentById, { agentId: input.agentId }, { token });
    return NextResponse.json(await approveGraphRun(input.agentId, agent, token, input.runId as Id<'WorkflowRun'>, input.decision));
  } catch (error) {
    const groqResponse = groqErrorResponse(error);
    if (groqResponse) return groqResponse;
    const message = error instanceof Error && /^(This approval|The workflow changed|Workflow |Connect exactly|While |API request failed|The API needs|Reload the agent|The workflow)/.test(error.message)
      ? error.message : 'Could not resume this approval. Refresh and check the workflow status.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
