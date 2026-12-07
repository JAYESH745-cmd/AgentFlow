import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowserBackGuard } from '../lib/browser-back-guard.ts';

function environment() {
  let listener;
  let timer;
  const calls = [];
  const history = { state: null, pushState(state) { this.state = state; calls.push('push'); }, back() { calls.push('back'); } };
  return {
    env: { history, location: { href: 'https://app.example/editor' }, addEventListener(_type, fn) { listener = fn; }, removeEventListener() { listener = undefined; }, setTimeout(fn) { timer = fn; return 1; }, clearTimeout() { timer = undefined; } },
    calls, flush() { timer?.(); }, pop() { let stopped = false; listener?.({ stopImmediatePropagation() { stopped = true; } }); return stopped; },
  };
}

test('cancelling browser Back keeps the guard in place', () => {
  const mock = environment();
  const cleanup = installBrowserBackGuard(mock.env, () => false, () => false);
  mock.flush();
  assert.equal(mock.pop(), true);
  assert.deepEqual(mock.calls, ['push', 'push']);
  cleanup();
  assert.deepEqual(mock.calls, ['push', 'push', 'back']);
});

test('confirming browser Back continues once, without intercepting again', () => {
  const mock = environment();
  const cleanup = installBrowserBackGuard(mock.env, () => true, () => false);
  mock.flush();
  assert.equal(mock.pop(), true);
  assert.equal(mock.pop(), false);
  cleanup();
  assert.deepEqual(mock.calls, ['push', 'back']);
});

test('cleanup does not undo an intentional in-app navigation', () => {
  const mock = environment();
  const cleanup = installBrowserBackGuard(mock.env, () => false, () => true);
  mock.flush();
  cleanup();
  assert.deepEqual(mock.calls, ['push']);
});

test('cleanup before the deferred push does not add history', () => {
  const mock = environment();
  const cleanup = installBrowserBackGuard(mock.env, () => false, () => false);
  cleanup();
  mock.flush();
  assert.deepEqual(mock.calls, []);
});
