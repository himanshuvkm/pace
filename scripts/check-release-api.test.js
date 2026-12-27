const test = require('node:test');
const assert = require('node:assert/strict');
const { checkReleaseApi } = require('./check-release-api');

test('invalid origins are rejected before making a request', async () => {
  for (const value of [undefined, 'http://pace.test', 'https://localhost:4000',
    'https://127.0.0.1', 'https://user@pace.test', 'https://pace.test/api']) {
    await assert.rejects(checkReleaseApi(value, () => assert.fail()), /EXPO_PUBLIC_API_URL/);
  }
});

test('only a ready API with a healthy persistent database passes', async () => {
  const origin = 'https://pace.test/';
  for (const body of [{}, { status: 'ready', db: { ok: false } },
    { status: 'ready', db: { ok: true, mode: 'memory' } }]) {
    await assert.rejects(checkReleaseApi(origin, () => Response.json(body)));
  }
  await checkReleaseApi(origin, (url, options) => {
    assert.equal(url, origin + 'ready');
    assert.equal(options.redirect, 'error');
    return Response.json({ status: 'ready', db: { ok: true, mode: 'cloud' } });
  });
});
