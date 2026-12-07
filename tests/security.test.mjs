import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCondition } from '../lib/conditions.ts';
import { isPublicAddress, safeLookup, validateTargetUrl } from '../lib/safe-network.ts';
import { requireAgent, requireUser } from '../convex/access.ts';
import { readJson } from '../lib/read-json.ts';

test('only public IP destinations are allowed', () => {
  for (const address of ['127.0.0.1', '10.0.0.1', '169.254.169.254', '172.16.0.1', '192.168.1.1', '::1', '::ffff:127.0.0.1', 'fc00::1', 'fe80::1', '2001:db8::1']) {
    assert.equal(isPublicAddress(address), false, address);
  }
  for (const address of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) {
    assert.equal(isPublicAddress(address), true, address);
  }
  assert.throws(() => validateTargetUrl(new URL('http://127.0.0.1/')));
  assert.throws(() => validateTargetUrl(new URL('http://user:password@example.com/')));
});

test('DNS resolution rejects localhost at connection time', async () => {
  await new Promise((resolve, reject) => {
    safeLookup('localhost', { all: false }, error => {
      try { assert.ok(error); resolve(); } catch (failure) { reject(failure); }
    });
  });
});

test('conditions accept only restricted comparisons and cannot execute code', () => {
  assert.equal(evaluateCondition('data.age >= 18', { age: 20 }), true);
  assert.equal(evaluateCondition("data.country === 'India'", { country: 'France' }), false);
  assert.equal(evaluateCondition('!data.approved', { approved: false }), true);
  assert.throws(() => evaluateCondition('data.constructor.constructor("return process")()', {}));
  assert.throws(() => evaluateCondition('data.age > 1 || true', { age: 20 }));
  assert.throws(() => evaluateCondition('data.missing > 1', {}));
});

test('database access requires a signed-in owner', async () => {
  const makeContext = (identity, user, agent) => ({
    auth: { getUserIdentity: async () => identity },
    db: {
      query: () => ({ filter: () => ({ first: async () => user }) }),
      get: async () => agent,
    },
  });
  await assert.rejects(requireUser(makeContext(null, null, null)), /Unauthenticated/);
  const owner = { _id: 'owner' };
  const identity = { tokenIdentifier: 'issuer|subject' };
  await assert.rejects(requireAgent(makeContext(identity, owner, { userId: 'other' }), 'agent'), /not found/);
  assert.deepEqual(await requireAgent(makeContext(identity, owner, { userId: 'owner' }), 'agent'), { userId: 'owner' });
});

test('JSON bodies are bounded even without a content-length header', async () => {
  const small = new Request('https://example.com', { method: 'POST', body: '{"ok":true}' });
  assert.deepEqual(await readJson(small), { ok: true });
  const stream = new ReadableStream({ start(controller) {
    controller.enqueue(new Uint8Array(2 * 1024 * 1024 + 1));
    controller.close();
  } });
  const large = new Request('https://example.com', { method: 'POST', body: stream, duplex: 'half' });
  await assert.rejects(readJson(large), /too large/);
});
