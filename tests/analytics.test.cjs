const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { readFileSync } = require('node:fs');

test('analytics stores only aggregate public counters and gates every report using Access', async t => {
  const { recordAnalytics, serveAnalytics, pruneAnalytics } = await import('../worker/analytics.mjs');
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(readFileSync('migrations/0001_analytics.sql', 'utf8'));
  const binding = {
    prepare(sql) {
      return { bind: (...args) => ({
        run: () => db.prepare(sql).run(...args),
        all: () => ({ results: db.prepare(sql).all(...args) }),
      }) };
    },
  };
  const env = { LAADHELD_ANALYTICS: binding, ANALYTICS_ACCESS_TEAM: 'laadheld-test', ANALYTICS_ACCESS_AUD: 'test-audience' };
  const tasks = [];
  const ctx = { waitUntil: task => tasks.push(task) };
  const fakeSearch = new Request('https://laadheld.nl/api/national/search?q=Priveadres', {
    headers: { 'CF-Connecting-IP': '192.0.2.1', Referer: 'https://other.invalid/private' },
  });
  const result = new Response('{}', { headers: { 'Content-Type': 'application/json' } });
  recordAnalytics(fakeSearch, result, env, ctx);
  recordAnalytics(fakeSearch, result, env, ctx);
  recordAnalytics(new Request(fakeSearch, { headers: { 'User-Agent': 'KnownBot' } }), result, env, ctx);
  await Promise.all(tasks);
  const rows = db.prepare('select * from analytics_hourly').all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].dimension, 'adreszoekopdracht');
  assert.equal(rows[0].hits, 2);
  assert.doesNotMatch(JSON.stringify(rows), /Priveadres|192\.0\.2\.1|other\.invalid/);

  const keys = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = { ...await crypto.subtle.exportKey('jwk', keys.publicKey), kid: 'test-key' };
  t.mock.method(global, 'fetch', async url => {
    assert.equal(url, 'https://laadheld-test.cloudflareaccess.com/cdn-cgi/access/certs');
    return Response.json({ keys: [jwk] });
  });
  const claims = { iss: 'https://laadheld-test.cloudflareaccess.com', aud: ['test-audience'], exp: Math.floor(Date.now() / 1000) + 60 };
  const data = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'test-key' })).toString('base64url') + '.' +
    Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keys.privateKey, Buffer.from(data));
  const jwt = data + '.' + Buffer.from(signature).toString('base64url');
  for (const suffix of ['', '/data', '/csv']) {
    const url = 'https://laadheld.nl/admin/analytics' + suffix;
    assert.equal((await serveAnalytics(new Request(url), env)).status, 403);
    assert.equal((await serveAnalytics(new Request(url, { headers: { 'Cf-Access-Jwt-Assertion': data + '.bad' } }), env)).status, 403);
    const response = await serveAnalytics(new Request(url, { headers: { 'Cf-Access-Jwt-Assertion': jwt } }), env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    assert.match(await response.text(), /adreszoekopdracht/);
  }
  db.exec("insert into analytics_hourly values ('2020-01-01T04', 'page', '/', 1)");
  await pruneAnalytics(env);
  assert.equal(db.prepare('select count(*) AS total from analytics_hourly').get().total, 1);
});
