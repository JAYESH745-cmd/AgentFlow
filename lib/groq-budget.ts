export type UsageEvent = { timestamp: number; tokens: number };
export type BudgetLimits = { requestsPerMinute: number; requestsPerDay: number; tokensPerMinute: number; tokensPerDay: number };

export const DEFAULT_GROQ_LIMITS: BudgetLimits = {
  requestsPerMinute: 20, requestsPerDay: 800,
  tokensPerMinute: 6000, tokensPerDay: 160000,
};

export function checkGroqBudget(events: UsageEvent[], now: number, tokens: number, limits: BudgetLimits) {
  const active = events.filter(event => event.timestamp > now - 86_400_000);
  if (tokens > Math.min(limits.tokensPerMinute, limits.tokensPerDay)) {
    return { allowed: false as const, tooLarge: true, retryAfter: 0, active };
  }
  const windows = [
    { length: 60_000, requests: limits.requestsPerMinute, tokens: limits.tokensPerMinute },
    { length: 86_400_000, requests: limits.requestsPerDay, tokens: limits.tokensPerDay },
  ];
  let retryMs = 0;
  for (const window of windows) {
    const relevant = active.filter(event => event.timestamp > now - window.length)
      .sort((a, b) => a.timestamp - b.timestamp);
    let total = relevant.reduce((sum, event) => sum + event.tokens, 0);
    let count = relevant.length;
    for (const event of relevant) {
      if (count < window.requests && total + tokens <= window.tokens) break;
      retryMs = Math.max(retryMs, event.timestamp + window.length - now);
      count -= 1;
      total -= event.tokens;
    }
  }
  if (retryMs > 0) return { allowed: false as const, tooLarge: false, retryAfter: Math.max(1, Math.ceil(retryMs / 1000)), active };
  return { allowed: true as const, active };
}
