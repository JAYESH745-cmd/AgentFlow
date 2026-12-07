import { v } from 'convex/values';
import { mutation } from './_generated/server';
import { requireUser } from './access';
import { checkGroqBudget, DEFAULT_GROQ_LIMITS, type BudgetLimits } from '../lib/groq-budget';

function limit(name: string, fallback: number, max = 10_000_000): number {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1 || value > max) throw new Error(`Invalid ${name}`);
  return value;
}

export const reserve = mutation({
  args: { reservedTokens: v.number() },
  handler: async (ctx, { reservedTokens }) => {
    await requireUser(ctx);
    if (!Number.isSafeInteger(reservedTokens) || reservedTokens < 1 || reservedTokens > 1_000_000) throw new Error('Invalid token reservation');
    const limits: BudgetLimits = {
      requestsPerMinute: limit('GROQ_RPM_LIMIT', DEFAULT_GROQ_LIMITS.requestsPerMinute),
      requestsPerDay: limit('GROQ_RPD_LIMIT', DEFAULT_GROQ_LIMITS.requestsPerDay, 5000),
      tokensPerMinute: limit('GROQ_TPM_LIMIT', DEFAULT_GROQ_LIMITS.tokensPerMinute),
      tokensPerDay: limit('GROQ_TPD_LIMIT', DEFAULT_GROQ_LIMITS.tokensPerDay),
    };
    const record = await ctx.db.query('GroqUsage').first();
    const now = Date.now();
    const result = checkGroqBudget(record?.events ?? [], now, reservedTokens, limits);
    if (!result.allowed) return { allowed: false, tooLarge: result.tooLarge, retryAfter: result.retryAfter };
    const events = [...result.active, { timestamp: now, tokens: reservedTokens }];
    if (record) await ctx.db.patch(record._id, { events });
    else await ctx.db.insert('GroqUsage', { events });
    return { allowed: true, tooLarge: false, retryAfter: 0 };
  },
});
