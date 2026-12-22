import app from './index.js';
import {handleDashboardSession} from './dashboard-session.mjs';
import {pruneAnalytics, recordAnalytics, serveAnalytics} from './analytics.mjs';
import {outboundResponse} from './outbound.mjs';

const alternateHosts = new Set(['www.laadheld.nl', 'laadheld.onlineworker.workers.dev']);
const guides = new Set(['laadpas-vergelijken', 'laadkosten-berekenen', 'openbaar-laden', 'laden-den-haag', 'laden-rotterdam', 'laden-amsterdam', 'laden-utrecht', 'laden-delft']);

const analyticsPaths = new Set(['/admin/analytics', '/admin/analytics/data', '/admin/analytics/csv']);

export default {
 scheduled(_event, env, ctx) { ctx.waitUntil(pruneAnalytics(env)); },
 async fetch(request,env,ctx){
 const url = new URL(request.url);
 // Consolidate public production aliases without affecting local/preview hosts.
 if (['GET', 'HEAD'].includes(request.method) &&
     (alternateHosts.has(url.hostname) || (url.hostname === 'laadheld.nl' && url.protocol === 'http:'))) {
  url.protocol = 'https:';
  url.hostname = 'laadheld.nl';
  url.port = '';
  if (url.pathname === '/index.html') url.pathname = '/';
  const guide = url.pathname.slice(1).replace(/\.html$/, '');
  if (guides.has(guide)) url.pathname = '/' + guide + '/';
  return Response.redirect(url.href, 301);
 }
 if (url.pathname === '/admin/analytics/login' || url.pathname === '/admin/analytics/logout') return handleDashboardSession(request, env);
 if (analyticsPaths.has(url.pathname)) return serveAnalytics(request, env);
 const outbound=outboundResponse(request);
 if(outbound){if(outbound.slug)recordAnalytics(request,outbound.response,env,ctx,outbound.slug);return outbound.response;}
 const headers=new Headers(request.headers);headers.delete('Authorization');
 const response=await app.fetch(new Request(request,{headers}),env,ctx);
 recordAnalytics(request, response, env, ctx);
 const result=new Response(response.body,response);
 result.headers.set('Referrer-Policy','same-origin');
 const path=url.pathname;
 if(response.status >= 400 || path.startsWith('/api/') || path.startsWith('/tariffs/') || /\.(json|txt)$/.test(path)&&path!=='/robots.txt') result.headers.set('X-Robots-Tag','noindex');
 return result;
}};
