import {dashboardLoginPage, hasDashboardSession} from './dashboard-session.mjs';

const pagePaths = new Set(['/', '/laadpas-vergelijken/', '/laadkosten-berekenen/', '/openbaar-laden/', '/bronnen.html', '/laden-den-haag/', '/laden-rotterdam/', '/laden-amsterdam/', '/laden-utrecht/', '/laden-delft/']);
const apiPaths = new Map([
  ['/api/national/search', 'adreszoekopdracht'],
  ['/api/national/quote', 'tariefopvraging'],
  ['/api/ndw/map', 'kaartopvraging'],
]);

const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
const restricted = (body, status) => new Response(body, { status, headers: privateHeaders });
const base64url = value => Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
const decodePart = value => JSON.parse(new TextDecoder().decode(base64url(value)));

export async function hasAnalyticsAccess(request, env) {
  const tenant = env.ANALYTICS_ACCESS_TEAM;
  const audience = env.ANALYTICS_ACCESS_AUD;
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!tenant || !/^[a-z0-9-]+$/.test(tenant) || !audience || !token || token.length > 10000) return false;
  try {
    const [header, payload, signature, extra] = token.split('.');
    if (!signature || extra !== undefined) return false;
    const { alg, kid } = decodePart(header);
    if (alg !== 'RS256' || typeof kid !== 'string') return false;
    const claims = decodePart(payload);
    const issuer = 'https://' + tenant + '.cloudflareaccess.com';
    const now = Math.floor(Date.now() / 1000);
    if (claims.iss !== issuer || !Array.isArray(claims.aud) || !claims.aud.includes(audience) ||
        !Number.isFinite(claims.exp) || claims.exp <= now ||
        (claims.nbf !== undefined && (!Number.isFinite(claims.nbf) || claims.nbf > now))) return false;
    const response = await fetch(issuer + '/cdn-cgi/access/certs', {
      signal: AbortSignal.timeout(3000),
      cf: { cacheEverything: true, cacheTtl: 300 },
    });
    if (!response.ok) return false;
    const { keys } = await response.json();
    const jwk = keys.find(key => key.kid === kid && key.kty === 'RSA');
    if (!jwk) return false;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, base64url(signature), new TextEncoder().encode(header + '.' + payload));
  } catch {
    return false;
  }
}

export function recordAnalytics(request, response, env, ctx, outboundProvider = null) {
  const userAgent = request.headers.get('User-Agent') || '';
  const synthetic = /^Laadheld-(?:Headless-Check|Healthcheck)\/\d+(?:\.\d+)*$/i.test(userAgent);
  const enabled = (env.LAADHELD_DASHBOARD_KEY?.length ?? 0) >= 32 || (env.ANALYTICS_ACCESS_TEAM && env.ANALYTICS_ACCESS_AUD);
  if (!enabled || !env.LAADHELD_ANALYTICS || !ctx?.waitUntil || request.method !== 'GET' ||
      request.headers.has('Cf-Access-Jwt-Assertion') ||
      /(?:^|;\s*)__Host-laadheld-admin=/.test(request.headers.get('Cookie') || '') ||
      (!synthetic && /bot|crawler|spider|slurp|headless/i.test(userAgent)) ||
      /prefetch|prerender/i.test(request.headers.get('Sec-Purpose') || '')) return;
  const path = new URL(request.url).pathname;
  const api = apiPaths.get(path);
  const page = pagePaths.has(path) && response.ok && response.headers.get('Content-Type')?.startsWith('text/html');
  const outbound = outboundProvider && path === '/go/' + outboundProvider && response.status === 302;
  if ((!api && !page && !outbound) || (synthetic && !api)) return;
  const hour = new Date().toISOString().slice(0, 13);
  const statusClass = response.ok ? 'ok' : response.status >= 500 ? '5xx' : response.status >= 400 ? '4xx' : 'overig';
  const metric = outbound ? 'aanbieder-doorklik' : page ? 'paginaweergave' : synthetic ? 'api-test-' + statusClass :
    response.ok ? 'api-opvraging' : 'api-fout-' + statusClass;
  ctx.waitUntil((async () => {
    try {
      await env.LAADHELD_ANALYTICS.prepare(
        'INSERT INTO analytics_hourly (hour, metric, dimension) VALUES (?, ?, ?) ' +
        'ON CONFLICT (hour, metric, dimension) DO UPDATE SET hits = hits + 1',
      ).bind(hour, metric, outbound ? outboundProvider : page ? path : api).run();
    } catch {
      console.warn('Analytics-teller tijdelijk onbeschikbaar');
    }
  })());
}

function offsetHour(days) {
  return new Date(Date.now() - days * 86400000).toISOString().slice(0, 13);
}

export async function pruneAnalytics(env) {
  if (!env.LAADHELD_ANALYTICS) return;
  const db = env.LAADHELD_ANALYTICS;
  const now = Math.floor(Date.now() / 1000);
  const cutoff = offsetHour(89).slice(0, 10) + 'T00';
  // D1 batch is atomic: if archiving fails, deletion fails too. Repeating the
  // job safely processes only rows still present; completed days cannot double-count.
  await db.batch([
    db.prepare('INSERT INTO analytics_daily (day, metric, dimension, hits) ' +
      'SELECT substr(hour, 1, 10), metric, dimension, sum(hits) FROM analytics_hourly WHERE hour < ? ' +
      'GROUP BY substr(hour, 1, 10), metric, dimension ' +
      'ON CONFLICT(day, metric, dimension) DO UPDATE SET hits = hits + excluded.hits').bind(cutoff),
    db.prepare('DELETE FROM analytics_hourly WHERE hour < ?').bind(cutoff),
    db.prepare('DELETE FROM analytics_sessions WHERE expires_at <= ?').bind(now),
    db.prepare('DELETE FROM analytics_login_limits WHERE bucket < ?').bind(Math.floor(now / 900) - 1),
  ]);
}

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

export async function serveAnalytics(request, env) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return restricted('Methode niet toegestaan', 405);
  const access = env.LAADHELD_DASHBOARD_KEY ? await hasDashboardSession(request, env) : await hasAnalyticsAccess(request, env);
  if (!access) {
    if (request.method === 'GET' && env.LAADHELD_DASHBOARD_KEY && env.LAADHELD_ANALYTICS && new URL(request.url).pathname === '/admin/analytics') return dashboardLoginPage();
    return restricted('Toegang geweigerd', 403);
  }
  if (!env.LAADHELD_ANALYTICS) return restricted('Analytics is nog niet geconfigureerd', 503);
  const url = new URL(request.url);
  const days = Number(url.searchParams.get('days') ?? 7);
  const interval = url.searchParams.get('interval') ?? 'day';
  if (!Number.isInteger(days) || days < 1 || days > (interval === 'hour' ? 89 : 730) || !['hour', 'day'].includes(interval)) {
    return restricted('Ongeldige rapportageperiode of tijdseenheid', 400);
  }
  try {
    const db = env.LAADHELD_ANALYTICS;
    const sinceDay = offsetHour(days - 1).slice(0, 10);
    const { results } = interval === 'hour' ? await db.prepare(
      'SELECT hour AS period, metric, dimension, hits FROM analytics_hourly WHERE hour >= ? ORDER BY period DESC, metric, dimension',
    ).bind(offsetHour(days)).all() : await db.prepare(
      'SELECT period, metric, dimension, sum(hits) AS hits FROM (' +
      'SELECT day AS period, metric, dimension, hits FROM analytics_daily WHERE day >= ? UNION ALL ' +
      'SELECT substr(hour, 1, 10) AS period, metric, dimension, hits FROM analytics_hourly WHERE hour >= ?' +
      ') GROUP BY period, metric, dimension ORDER BY period DESC, metric, dimension',
    ).bind(sinceDay, sinceDay + 'T00').all();

    if (url.pathname.endsWith('/data')) {
      return reply(JSON.stringify({ days, interval, timezone: 'UTC', rows: results }), 'application/json', request);
    }
    if (url.pathname.endsWith('/csv')) {
      const rows = results.map(row => [row.period, row.metric, row.dimension, row.hits].map(value =>
        '"' + String(value).replace(/^[\s=+@-]/, match => "'" + match).replaceAll('"', '""') + '"',
      ).join(','));
      return reply(['periode_utc,metriek,onderdeel,aantal', ...rows].join('\r\n'), 'text/csv;charset=utf-8', request,
        { 'Content-Disposition': 'attachment; filename="laadheld-analytics.csv"' });
    }
    const totals = results.reduce((sum, row) => {
      sum[row.metric] = (sum[row.metric] || 0) + row.hits;
      return sum;
    }, Object.create(null));
    const links = (interval === 'hour' ? [1, 7, 30, 89] : [1, 7, 30, 89, 180, 365, 730]).map(period => '<a href="?days=' + period + '&amp;interval=' + interval + '">' + period + ' dagen</a>').join(' · ');
    const rows = results.map(row => '<tr>' + [row.period, row.metric, row.dimension, row.hits].map(value => '<td>' + escapeHtml(value) + '</td>').join('') + '</tr>').join('');
    const html = '<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>Laadheld analytics</title><link rel="stylesheet" href="/style.css"><body><main class="guide-page">' +
      '<h1>Laadheld analytics</h1>' + (env.LAADHELD_DASHBOARD_KEY ? '<form method="post" action="/admin/analytics/logout"><button type="submit">Uitloggen</button></form>' : '') + '<p>Geaggregeerde verzoeken in UTC. Herkenbare bots worden uitgesloten; gemarkeerde eigen API-tests worden apart geteld. ' +
      'Herhaald laden kan meerdere paginaweergaven tellen; dit zijn geen unieke bezoekers. Tariefopvragingen meten het openen van een prijs bij een laadpunt. Dagtotalen blijven beschikbaar na het vervallen van uurdetails.</p>' +
      '<nav aria-label="Rapportageperiode">' + links + '</nav><h2>Afgelopen ' + days + ' dagen</h2>' +
      '<p><a href="?days=' + days + '&amp;interval=day">Per dag</a> · <a href="?days=' + Math.min(days, 89) + '&amp;interval=hour">Per uur</a> · ' +
      '<a href="/admin/analytics/csv?days=' + days + '&amp;interval=' + interval + '">CSV downloaden</a></p>' +
      (rows ? '<ul><li>Paginaweergaven: ' + (totals.paginaweergave || 0) + '</li><li>API-opvragingen: ' + (totals['api-opvraging'] || 0) +
        '</li><li>Doorkliks naar aanbieders (geen bevestigde aanvragen): ' + (totals['aanbieder-doorklik'] || 0) +
        '</li><li>API 4xx (afgewezen verzoeken): ' + (totals['api-fout-4xx'] || 0) +
        '</li><li>API 5xx (server- of bronfouten): ' + (totals['api-fout-5xx'] || 0) +
        '</li><li>API overige niet-succesvolle antwoorden: ' + (totals['api-fout-overig'] || 0) +
        '</li><li>Historische API-fouten (status onbekend): ' + (totals['api-fout'] || 0) +
        '</li><li>Eigen API-tests (succes / 4xx / 5xx / overig): ' +
        ['ok','4xx','5xx','overig'].map(key=>totals['api-test-'+key]||0).join(' / ') + '</li></ul>' +
        '<div class="table-scroll"><table><thead><tr><th>Periode (UTC)</th><th>Metriek</th><th>Onderdeel</th><th>Aantal</th></tr></thead><tbody>' + rows +
        '</tbody></table></div>' : '<p>Voor deze periode zijn nog geen metingen beschikbaar.</p>') + '</main></body></html>';
    return reply(html, 'text/html;charset=utf-8', request, {
      'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'none'; style-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    });
  } catch {
    return restricted('Analytics tijdelijk niet beschikbaar', 503);
  }
}

function reply(body, type, request, extra) {
  return new Response(request.method === 'HEAD' ? null : body, {
    headers: { ...privateHeaders, 'Content-Type': type, ...extra },
  });
}
