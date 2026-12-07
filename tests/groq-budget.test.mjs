import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkGroqBudget } from '../lib/groq-budget.ts';

const limits = { requestsPerMinute: 2, requestsPerDay: 3, tokensPerMinute: 100, tokensPerDay: 200 };
const now = 200_000_000;

test('allows a request within both request and token budgets', () => {
  const result = checkGroqBudget([{ timestamp: now - 1000, tokens: 30 }], now, 60, limits);
  assert.equal(result.allowed, true);
});

test('blocks bursts until enough minute capacity expires', () => {
  const events = [{ timestamp: now - 10_000, tokens: 20 }, { timestamp: now - 5_000, tokens: 20 }];
  const result = checkGroqBudget(events, now, 10, limits);
  assert.equal(result.allowed, false);
  assert.equal(result.retryAfter, 50);
  assert.equal(checkGroqBudget(events, now + 50_000, 10, limits).allowed, true);
});

test('enforces rolling daily limits independently of minute limits', () => {
  const events = [1, 2, 3].map(index => ({ timestamp: now - index * 100_000, tokens: 10 }));
  const result = checkGroqBudget(events, now, 10, limits);
  assert.equal(result.allowed, false);
  assert.equal(result.retryAfter, 86100);
});

test('waits for enough token capacity and rejects oversized requests', () => {
  const events = [{ timestamp: now - 20_000, tokens: 30 }, { timestamp: now - 10_000, tokens: 40 }];
  const result = checkGroqBudget(events, now, 70, { ...limits, requestsPerMinute: 10 });
  assert.equal(result.allowed, false);
  assert.equal(result.retryAfter, 50);
  const tooLarge = checkGroqBudget([], now, 101, limits);
  assert.equal(tooLarge.allowed, false);
  assert.equal(tooLarge.tooLarge, true);
});

test('discards events after 24 hours', () => {
  const result = checkGroqBudget([{ timestamp: now - 86_400_000, tokens: 200 }], now, 1, limits);
  assert.equal(result.allowed, true);
  assert.deepEqual(result.active, []);
});
