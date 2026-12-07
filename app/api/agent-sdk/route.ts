import { auth } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';
import { fetchQuery } from 'convex/nextjs';
import { api } from '@/convex/_generated/api';
import { readJson } from '@/lib/read-json';
import { z } from 'zod';

export async function POST(req: NextRequest) {
  const { userId, getToken } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const token = await getToken({ template: 'convex' });
  if (!token) return NextResponse.json({ error: 'Authentication is not configured' }, { status: 503 });
  try {
    const { agentId } = z.object({ agentId: z.string().min(1).max(256) }).parse(await readJson(req));
    const agent = await fetchQuery(api.agent.GetAgentById, { agentId }, { token });
    return NextResponse.json({ agentToolConfig: agent.agentToolConfig });
  } catch {
    return NextResponse.json({ error: 'Agent not found or unavailable' }, { status: 404 });
  }
}
