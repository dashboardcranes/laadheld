const ttl = 8 * 60 * 60;
const cookieName = '__Host-laadheld-admin';
const base = '/admin/analytics';
const headers = {'Cache-Control':'private, no-store','X-Robots-Tag':'noindex','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const enc = new TextEncoder();
const hex = data => Array.from(new Uint8Array(data), b => b.toString(16).padStart(2,'0')).join('');
const hash = async value => hex(await crypto.subtle.digest('SHA-256',enc.encode(value)));
const sessionHash = (token, env) => hash(env.LAADHELD_DASHBOARD_KEY + ':' + token);
const cookie = (value,age) => cookieName+'='+value+'; Path=/; Max-Age='+age+'; Secure; HttpOnly; SameSite=Strict';
const respond = (body,status,extra) => new Response(body,{status,headers:{...headers,...extra}});

export async function hasDashboardSession(request,env) {
 const token = request.headers.get('Cookie')?.split(';').map(part=>part.trim()).find(part=>part.startsWith(cookieName+'='))?.slice(cookieName.length+1);
 if (!env.LAADHELD_ANALYTICS || (env.LAADHELD_DASHBOARD_KEY?.length ?? 0)<32 || !/^[a-f0-9]{64}$/.test(token||'')) return false;
 try {
  return !!await env.LAADHELD_ANALYTICS.prepare('SELECT 1 FROM analytics_sessions WHERE token_hash = ? AND expires_at > ?')
   .bind(await sessionHash(token,env),Math.floor(Date.now()/1000)).first();
 } catch { return false; }
}

export function dashboardLoginPage() {
 return respond('<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Laadheld beheer</title><link rel="stylesheet" href="/style.css"><main class="guide-page"><h1>Laadheld beheer</h1><form method="post" action="/admin/analytics/login"><label>Beheersleutel<input name="key" type="password" maxlength="160" autocomplete="current-password" required></label> <button type="submit">Inloggen</button></form></main></html>',200,{
  'Content-Type':'text/html;charset=utf-8','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; style-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
 });
}

export async function handleDashboardSession(request,env){
 if(!env.LAADHELD_ANALYTICS||(env.LAADHELD_DASHBOARD_KEY?.length ?? 0)<32)return respond('Beheer is nog niet ingericht',503);
 const url=new URL(request.url);
 if(request.method!=='POST'||request.headers.get('Origin')!==url.origin)return respond('Toegang geweigerd',403);
 const db=env.LAADHELD_ANALYTICS;
 try{
  if(url.pathname===base+'/logout'){
   const token=request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-laadheld-admin=([a-f0-9]{64})(?:;|$)/)?.[1];
   if(token)await db.prepare('DELETE FROM analytics_sessions WHERE token_hash = ?').bind(await sessionHash(token,env)).run();
   return respond(null,303,{Location:base,'Set-Cookie':cookie('',0)});
  }
  if(!request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded'))return respond('Ongeldig verzoek',400);
  const reader=request.body?.getReader();
  if(!reader)return respond('Ongeldig verzoek',400);
  let length=0;const chunks=[];
  while(true){const {value,done}=await reader.read();if(done)break;length+=value.length;
   if(length>1024){await reader.cancel();return respond('Verzoek te groot',413);}chunks.push(value);
  }
  const bytes=new Uint8Array(length);let offset=0;
  for(const part of chunks){bytes.set(part,offset);offset+=part.length;}
  const key=new URLSearchParams(new TextDecoder().decode(bytes)).get('key');
  const now=Math.floor(Date.now()/1000);
  const bucket=Math.floor(now/900);
  const reserved=await db.prepare('INSERT INTO analytics_login_limits (bucket, attempts) VALUES (?, 1) ON CONFLICT(bucket) DO UPDATE SET attempts = attempts + 1 WHERE attempts < 12 RETURNING attempts').bind(bucket).first();
  if(!reserved)return respond('Te veel pogingen. Probeer over een kwartier opnieuw.',429,{'Retry-After':'900'});
  const expected=await hash(env.LAADHELD_DASHBOARD_KEY);
  const supplied=await hash(key||'');
  let diff=0;
  for(let i=0;i<expected.length;i++)diff|=expected.charCodeAt(i)^supplied.charCodeAt(i);
  if(diff)return respond('Ongeldige beheersleutel',403);
  const token=hex(crypto.getRandomValues(new Uint8Array(32)));
  await db.prepare('INSERT INTO analytics_sessions (token_hash, expires_at) VALUES (?, ?)').bind(await sessionHash(token,env),now+ttl).run();
  return respond(null,303,{Location:base,'Set-Cookie':cookie(token,ttl)});
 }catch{return respond('Beheer tijdelijk niet beschikbaar',503);}
}
