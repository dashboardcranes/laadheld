const test=require('node:test'),assert=require('node:assert/strict');
const {providerLink,directProviders}=require('../web/provider-links.js');
test('only fixed, verified provider routes are allowed and no caller information is forwarded',async()=>{
 const {outboundDestinations,outboundResponse}=await import('../worker/outbound.mjs');
 assert.deepEqual([...directProviders].sort(),Object.keys(outboundDestinations).sort());
 for(const key of directProviders){
  const result=outboundResponse(new Request('https://laadheld.nl/go/'+key+'?url=https://evil.invalid&private=yes'));
  assert.equal(result.slug,key);assert.equal(result.response.status,302);assert.equal(result.response.headers.get('Location'),outboundDestinations[key]);assert.equal(result.response.headers.get('Referrer-Policy'),'no-referrer');assert.match(providerLink(key),/\/go\//);assert.doesNotMatch(providerLink(key),/sponsored|gesponsord/i);
 }
 for(const path of ['/go/toString','/go/__proto__','/go/https://evil.invalid','/go/essent/other'])assert.equal(outboundResponse(new Request('https://laadheld.nl'+path)),null);
 assert.equal(providerLink('unknown'),'');assert.equal(outboundResponse(new Request('https://laadheld.nl/go/essent',{method:'POST'})).response.status,405)
});
test('public Worker counts only intended provider link GETs and refuses arbitrary redirects',async()=>{
 const {default:w}=await import('../worker/public.mjs');
 let rows=[],pending=[];const env={LAADHELD_DASHBOARD_KEY:'01234567890123456789012345678901',LAADHELD_ANALYTICS:{prepare:()=>({bind:(...args)=>({run:()=>rows.push(args)})})}};
 const ctx={waitUntil:p=>pending.push(p)};
 for(const request of [new Request('https://laadheld.nl/go/essent?private=hidden'),new Request('https://laadheld.nl/go/essent',{method:'HEAD'}),new Request('https://laadheld.nl/go/essent',{headers:{'User-Agent':'Laadheld-Headless-Check/1.0'}}),new Request('https://laadheld.nl/go/essent',{headers:{'Sec-Purpose':'prefetch'}})]) assert.equal((await w.fetch(request,env,ctx)).status,302);
 await Promise.all(pending);assert.equal(rows.length,1);assert.deepEqual(rows[0].slice(1),['aanbieder-doorklik','essent']);assert.equal((await w.fetch(new Request('https://laadheld.nl/go/unknown'),env,ctx)).status,404);
});
