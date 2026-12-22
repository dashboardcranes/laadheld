const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { readFileSync } = require('node:fs');

test('analytics stores only aggregate public counters and gates every report using Access', async t => {
  const { recordAnalytics, serveAnalytics, pruneAnalytics } = await import('../worker/analytics.mjs');
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(readFileSync('migrations/0001_analytics.sql', 'utf8'));
  db.exec(readFileSync('migrations/0002_dashboard_sessions.sql', 'utf8'));
  db.exec(readFileSync('migrations/0003_analytics_daily.sql', 'utf8'));
  const binding = {
    batch: async statements => {db.exec('BEGIN');try{const results=statements.map(statement=>statement.run());db.exec('COMMIT');return results}catch(error){db.exec('ROLLBACK');throw error}},
    prepare(sql) {
      return { bind: (...args) => ({
        first: () => db.prepare(sql).get(...args),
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
  const {handleDashboardSession} = await import('../worker/dashboard-session.mjs');
  env.LAADHELD_DASHBOARD_KEY = 'test-key-with-at-least-thirty-two-characters';
  const base = 'https://laadheld.nl/admin/analytics';
  const login = (key, origin='https://laadheld.nl') => handleDashboardSession(new Request(base+'/login', {
    method:'POST', headers:{Origin:origin}, body:new URLSearchParams({key}),
  }),env);
  const loginPage=await serveAnalytics(new Request(base),env);
  assert.equal(loginPage.headers.get('Referrer-Policy'),'same-origin');
  assert.match(await loginPage.text(), /Beheersleutel/);
  assert.equal((await serveAnalytics(new Request(base+'/csv'),env)).status,403);
  assert.equal((await login(env.LAADHELD_DASHBOARD_KEY,'https://other.invalid')).status,403);
  assert.equal((await login('wrong')).status,403);
  const loggedIn=await login(env.LAADHELD_DASHBOARD_KEY);
  assert.equal(loggedIn.status,303);
  const cookie=loggedIn.headers.get('Set-Cookie');
  assert.match(cookie,/Secure; HttpOnly; SameSite=Strict/);
  const cookieHeader={Cookie:cookie.split(';')[0]};
  assert.equal((await serveAnalytics(new Request(base+'/csv',{headers:cookieHeader}),env)).status,200);
  assert.doesNotMatch(JSON.stringify(db.prepare('select * from analytics_sessions').all()),new RegExp(cookieHeader.Cookie.split('=')[1]));
  await handleDashboardSession(new Request(base+'/logout',{method:'POST',headers:{...cookieHeader,Origin:'https://laadheld.nl'}}),env);
  assert.equal((await serveAnalytics(new Request(base+'/csv',{headers:cookieHeader}),env)).status,403);
  for(let i=0;i<10;i++)assert.equal((await login('wrong')).status,403);
  assert.equal((await login('wrong')).status,429);
  db.exec("insert into analytics_hourly values ('2020-01-01T04', 'page', '/', 1)");
  await pruneAnalytics(env);
  assert.equal(db.prepare('select count(*) AS total from analytics_hourly').get().total, 1);
  assert.equal(db.prepare("select hits from analytics_daily where day='2020-01-01'").get().hits,1);
  const oldDay=new Date(Date.now()-100*86400000).toISOString().slice(0,10);
  db.prepare("insert into analytics_hourly values (?, 'api-fout', 'adreszoekopdracht', 7)").run(oldDay+'T04');
  db.prepare("insert into analytics_hourly values (?, 'api-fout', 'adreszoekopdracht', 14)").run(oldDay+'T05');
  // A failed archive must never delete old data.
  db.exec("CREATE TRIGGER reject_archive BEFORE INSERT ON analytics_daily BEGIN SELECT RAISE(ABORT, 'archive failed'); END;");
  await assert.rejects(pruneAnalytics(env),/archive failed/);
  assert.equal(db.prepare("select sum(hits) AS hits from analytics_hourly where hour like ?").get(oldDay+'%').hits,21);
  db.exec("DROP TRIGGER reject_archive");
  await pruneAnalytics(env);
  await pruneAnalytics(env);
  assert.equal(db.prepare("select hits from analytics_daily where day=?").get(oldDay).hits,21);
  const historic=await (await serveAnalytics(new Request(base+'/data?days=365&interval=day',{headers:{'Cf-Access-Jwt-Assertion':jwt}}),{...env,LAADHELD_DASHBOARD_KEY:undefined})).json();
  assert.equal(historic.rows.find(r=>r.period===oldDay).hits,21);
  assert.equal((await serveAnalytics(new Request(base+'/data?days=365&interval=hour',{headers:{'Cf-Access-Jwt-Assertion':jwt}}),{...env,LAADHELD_DASHBOARD_KEY:undefined})).status,400);
  const statuses=[200,400,404,500,503,302];const start=tasks.length;
  for(const status of statuses)recordAnalytics(fakeSearch,new Response(null,{status}),env,ctx);
  for(const status of statuses)recordAnalytics(new Request(fakeSearch,{headers:{'User-Agent':'Laadheld-Headless-Check/1.0'}}),new Response(null,{status}),env,ctx);
  await Promise.all(tasks.slice(start));
  const recent=Object.fromEntries(db.prepare('select metric,sum(hits) as hits from analytics_hourly group by metric').all().map(row=>[row.metric,row.hits]));
  assert.deepEqual(recent,{'api-fout-4xx':2,'api-fout-5xx':2,'api-fout-overig':1,'api-opvraging':3,'api-test-4xx':2,'api-test-5xx':2,'api-test-ok':1,'api-test-overig':1});
  assert.equal(db.prepare("select sum(hits) as hits from analytics_daily where metric='api-fout'").get().hits,21);
});
