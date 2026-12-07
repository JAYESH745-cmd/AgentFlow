import test from 'node:test';
import assert from 'node:assert/strict';
import { pathParameterNames, resolvePathParameters } from '../lib/url-path-parameters.ts';

test('extracts and substitutes a dynamic path parameter', () => {
  const template = 'https://jsonplaceholder.typicode.com/todos/{taskId}';
  assert.deepEqual(pathParameterNames(template), ['taskId']);
  assert.equal(resolvePathParameters(template, { taskId: '2' }).toString(), 'https://jsonplaceholder.typicode.com/todos/2');
});

test('URL values cannot change the destination or escape their segment', () => {
  const template = 'https://example.com/items/{item}';
  const result = resolvePathParameters(template, { item: 'a/b?x=1' });
  assert.equal(result.hostname, 'example.com');
  assert.equal(result.pathname, '/items/a%2Fb%3Fx%3D1');
  assert.throws(() => resolvePathParameters(template, { item: '..' }));
  assert.throws(() => resolvePathParameters(template, {}));
  assert.throws(() => pathParameterNames('https://example.com/items/pre-{item}'));
});
