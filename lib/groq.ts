import OpenAI from 'openai';
import { fetchMutation } from 'convex/nextjs';
import { makeFunctionReference } from 'convex/server';
import { NextResponse } from 'next/server';
import { GroqRequestError, requestGroq, type GroqMessage, type GroqOptions, type GroqReservation } from './groq-core';

export { recentHistory, type GroqMessage } from './groq-core';
export const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-20b';
const reserve = makeFunctionReference<'mutation', { reservedTokens: number }, GroqReservation>('groqQuota:reserve');

export function groqErrorResponse(error: unknown) {
  if (!(error instanceof GroqRequestError)) return null;
  const headers = error.retryAfter ? { 'Retry-After': String(error.retryAfter) } : undefined;
  return NextResponse.json({ error: error.message, retryAfter: error.retryAfter }, { status: error.status, headers });
}

export async function groqComplete(messages: GroqMessage[], token: string, options: GroqOptions) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new GroqRequestError('GROQ_API_KEY is not configured on the server.', 503);
  const client = new OpenAI({ apiKey, baseURL: 'https://api.groq.com/openai/v1', maxRetries: 0, timeout: 30000 });
  return requestGroq(messages, options,
    reservedTokens => fetchMutation(reserve, { reservedTokens }, { token }),
    () => client.chat.completions.create({
      model: process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL,
      messages,
      max_completion_tokens: options.maxTokens,
      ...(options.json ? { response_format: { type: 'json_object' as const } } : {}),
      ...(options.tools?.length ? { tools: options.tools, tool_choice: options.toolChoice ?? 'auto', parallel_tool_calls: false } : {}),
    }),
  );
}
