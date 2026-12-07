import { auth } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';
import { executeTool } from '@/lib/execute-tool';
import { readJson } from '@/lib/read-json';
import { z } from 'zod';

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const { tool, params } = z.object({ tool: z.unknown(), params: z.unknown() }).parse(await readJson(req));
    return NextResponse.json(await executeTool(tool, params));
  } catch {
    return NextResponse.json({ success: false, error: 'Tool request failed or was rejected' }, { status: 400 });
  }
}
