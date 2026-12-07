export type GroqToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } };
export type GroqTool = { type: 'function'; function: { name: string; description: string; parameters: { type: 'object'; properties: Record<string, { type: 'string' }>; required: string[]; additionalProperties: false } } };
export type GroqMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: GroqToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };
export type GroqReservation = { allowed: boolean; tooLarge: boolean; retryAfter: number };
export type GroqOptions = { maxTokens: number; json?: boolean; tools?: GroqTool[]; toolChoice?: 'auto' | 'none' };
export type GroqReply = { choices: Array<{ finish_reason: string | null; message: { content: string | null; tool_calls?: Array<{ id: string; type: string; function?: { name: string; arguments: string } }> } }> };

export class GroqRequestError extends Error {
  readonly status: number;
  readonly retryAfter?: number;
  constructor(message: string, status: number, retryAfter?: number) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

export async function requestGroq(
  messages: GroqMessage[], options: GroqOptions,
  reserve: (tokens: number) => Promise<GroqReservation>,
  complete: () => Promise<GroqReply>,
) {
  // Byte count plus message overhead is deliberately conservative. Completion
  // tokens are reserved up front, including any model reasoning tokens.
  const reservedTokens = new TextEncoder().encode(JSON.stringify({ messages, tools: options.tools })).byteLength + options.maxTokens + 256;
  if (reservedTokens > 1_000_000) {
    throw new GroqRequestError('This request is too large for the configured Groq token budget. Shorten the workflow or message.', 413);
  }
  let result: GroqReservation;
  try { result = await reserve(reservedTokens); }
  catch { throw new GroqRequestError('Groq usage controls are unavailable. Check the Convex setup.', 503); }
  if (!result.allowed) {
    if (result.tooLarge) throw new GroqRequestError('This request is too large for the configured Groq token budget. Shorten the workflow or message.', 413);
    throw new GroqRequestError(`The app's Groq usage limit was reached. Please try again in ${result.retryAfter} seconds.`, 429, result.retryAfter);
  }
  try {
    const completion = await complete();
    const choice = completion.choices[0];
    if (choice?.finish_reason === 'length') throw new GroqRequestError('Groq reached the output limit. Simplify the workflow or request.', 422);
    const rawCalls = choice?.message.tool_calls ?? [];
    if (rawCalls.length > 1 || (rawCalls.length && (options.toolChoice === 'none' || !options.tools?.length))) {
      throw new GroqRequestError('Groq returned an unexpected tool call.', 502);
    }
    const toolCalls: GroqToolCall[] = rawCalls.map(call => {
      if (call.type !== 'function' || !call.id || !call.function || typeof call.function.name !== 'string' || typeof call.function.arguments !== 'string') {
        throw new GroqRequestError('Groq returned an invalid tool call.', 502);
      }
      return { id: call.id, type: 'function', function: call.function };
    });
    if (!choice?.message.content && !toolCalls.length) throw new GroqRequestError('Groq returned an empty response.', 502);
    return { content: choice.message.content, toolCalls };
  } catch (error) {
    if (error instanceof GroqRequestError) throw error;
    const providerError = error as { status?: number; code?: string | null; headers?: { get(name: string): string | null } } | null;
    if (providerError?.status === 429) {
      const seconds = Number(providerError.headers?.get('retry-after'));
      const retryAfter = Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 60;
      throw new GroqRequestError(`Groq's rate limit was reached. Please try again in ${retryAfter} seconds.`, 429, retryAfter);
    }
    if (providerError?.status === 401 || providerError?.status === 403) {
      throw new GroqRequestError('Groq rejected the API key or model permissions.', 503);
    }
    if (providerError?.code === 'tool_use_failed') {
      throw new GroqRequestError('Groq could not generate a valid tool call. Please try again or simplify the agent instructions.', 502);
    }
    throw new GroqRequestError('Groq could not process the request. Please try again later.', 502);
  }
}

export function recentHistory(history: Array<{ role: 'user' | 'assistant'; content: string }>): GroqMessage[] {
  const selected: GroqMessage[] = [];
  let bytes = 0;
  for (const message of history.slice(-10).reverse()) {
    const size = new TextEncoder().encode(message.content).byteLength;
    if (bytes + size > 1200) break;
    selected.unshift(message);
    bytes += size;
  }
  return selected;
}
