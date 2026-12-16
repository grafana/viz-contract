// Tests of lib.mjs. Usage: npm test, in scripts/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasLabel } from './lib.mjs';

test('a label with a value is present', () => {
  assert.equal(hasLabel({ le: '0.5' }, 'le'), true);
});

test('an empty, absent or non-string label is absent', () => {
  assert.equal(hasLabel({ le: '' }, 'le'), false);
  assert.equal(hasLabel({ LE: '0.5' }, 'le'), false);
  assert.equal(hasLabel({ le: 5 }, 'le'), false);
  assert.equal(hasLabel(undefined, 'le'), false);
  assert.equal(hasLabel(null, 'le'), false);
});

test('an inherited name is absent', () => {
  for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    assert.equal(hasLabel({}, name), false, name);
  }
  assert.equal(hasLabel(JSON.parse('{"__proto__":"x"}'), '__proto__'), true);
  assert.equal(hasLabel(JSON.parse('{"constructor":"x"}'), 'constructor'), true);
});
