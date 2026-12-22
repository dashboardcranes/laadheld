const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const load=()=>import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync('worker/index.js','utf8')).toString('base64'));
const tariff=(price=.3817,extra={})=>({id:'one',party_id:'NUO',country_code:'NL',currency:'EUR',type:'REGULAR',elements:[{price_components:[{type:'ENERGY',price,vat:21,step_size:1}],restrictions:{start_date:'2026-10-01'}}],...extra});
const point=(party='NUO')=>({id:`NL-${party}-one`,operator:party==='NUO'?'Vattenfall InCharge':'Fastned',party,type:party==='NUO'?'AC':'DC',coordinates:[4.3,52.1],groups:[{power_type:party==='NUO'?'AC3':'DC',tariff_ids:['one']}]});
test('national InCharge matches actual point tariff to regional published gross price, never uses Hague everywhere',async()=>{const {nationalOptions}=await load();let d=nationalOptions(point(),[tariff(.2691)],'2026-12-04');assert.equal(d.status,'ready');assert.equal(d.options[0].kwh,.3256);assert.notEqual(d.options[0].kwh,.4619);assert.equal(nationalOptions(point(),[tariff(.999)],'2026-12-04').status,'unsupported')});
test('unknown VAT, time windows, thresholds, extra fees, larger steps and multiple price elements are never silently zero',async()=>{const {flatEnergy}=await load();for(const change of [t=>t.elements[0].price_components[0].vat=null,t=>t.elements[0].restrictions.start_time='07:00',t=>t.elements[0].restrictions.min_kwh=10,t=>t.elements[0].price_components.push({type:'FLAT',price:1}),t=>t.elements[0].price_components[0].step_size=1000,t=>t.elements.push(t.elements[0]),t=>t.min_price={incl_vat:2}]){let t=tariff();change(t);assert.ok(flatEnergy(t,'2026-10-25').reason)}assert.ok(flatEnergy(tariff(.3817,{start_date_time:'2026-10-25T22:00:00Z'}),'2026-10-25','2026-10-25T12:00:00Z').reason)});
test('unreviewed networks, missing connector mapping, differing connector prices and expired reviews cannot produce advice',async()=>{const {nationalOptions}=await load();for(const p of [{...point(),party:'ALL'}, {...point(),id:'NL-ALL-one'}, {...point(),operator:'Unknown'}, {...point(),groups:[{power_type:'AC3',tariff_ids:[]}]}])assert.equal(nationalOptions(p,[tariff()],'2026-12-04').options.length,0);let p=point();p.groups.push({power_type:'AC3',tariff_ids:['two']});assert.equal(nationalOptions(p,[tariff(),tariff(.2691,{id:'two'})],'2026-12-04').status,'unsupported');assert.equal(nationalOptions(point(),[tariff()],'2027-01-04').status,'unsupported')});
test('Fastned direct and app apply only to actual NL Fastned DC points with matching tariff',async()=>{const {nationalOptions}=await load();let t=tariff(.6364,{party_id:'FAS'}),d=nationalOptions(point('FAS'),[t],'2026-12-04');assert.equal(d.status,'ready');assert.deepEqual(d.options.map(o=>o.kwh),[.77,.693]);assert.ok(d.options[1].condition.includes('zonder externe laadpas'));assert.equal(nationalOptions(point('FAS'),[tariff(.75,{party_id:'FAS'})],'2026-12-04').status,'unsupported')});
test('streaming multi-tariff scan matches all full identifiers in one source pass',async()=>{const {findTariffs}=await load();const data=[tariff(),tariff(.2691,{id:'two'}),tariff(.3,{id:'unrelated'})];let body=new Response(JSON.stringify(data)).body;assert.deepEqual((await findTariffs(body,'NL','NUO',['one','two'])).map(t=>t.id),['one','two'])});
test('national endpoints validate coordinates and query bounds before making external requests',async()=>{const {default:w,nlCoordinates}=await load();assert.equal(nlCoordinates(5.1,52.1),true);assert.equal(nlCoordinates(2,48),false);const ctx={waitUntil(){}};for(const url of ['https://x/api/national/search?q=x','https://x/api/national/quote?id=NL-NUO-one&lon=2&lat=48','https://x/api/national/quote?id=NL-NUO-one'])assert.equal((await w.fetch(new Request(url),{},ctx)).status,400)});
test('national server verifies point identity against NDW, uses selected tariff and PDOK returns disambiguated locations',async t=>{t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-04T12:00:00Z')});const old=global.fetch;try{global.fetch=async url=>{let u=String(url);if(u.includes('locatieserver'))return new Response(JSON.stringify({response:{docs:[{weergavenaam:'Groningen, Groningen',centroide_ll:'POINT(6.56 53.22)'},{weergavenaam:'Bad',centroide_ll:'POINT(2 48)'}]}}));if(u.includes('features?'))return new Response(JSON.stringify({features:[{id:'NL-NUO-one',geometry:{coordinates:[4.3,52.1]},properties:{cpo_id:'NUO',operator_name:'Vattenfall InCharge',address:'Teststraat',availabilities:point().groups}}]}));return new Response(JSON.stringify([tariff()]))};const {default:w}=await load(),ctx={waitUntil(){}},env={TARIFFS:{fetch:async()=>new Response(JSON.stringify({fetchedAt:new Date().toISOString(),tariffs:{[JSON.stringify(['NL','NUO','one'])]:tariff()}}))}};let r=await w.fetch(new Request('https://x/api/national/quote?id=NL-NUO-one&lon=4.3&lat=52.1'),env,ctx);assert.equal(r.status,200);let d=await r.json();assert.equal(d.status,'ready');assert.equal(d.options[0].kwh,.4619);assert.equal((await w.fetch(new Request('https://x/api/national/quote?id=NL-NUO-fake&lon=4.3&lat=52.1'),env,ctx)).status,404);let places=await (await w.fetch(new Request('https://x/api/national/search?q=Groningen'),{},ctx)).json();assert.equal(places.places.length,1);assert.deepEqual(places.places[0].coordinates,[6.56,53.22])}finally{global.fetch=old}});

test('OCPI takes the first matching price per dimension without double counting', async () => {
 const {pointPublishedModel}=await load();
 const t=tariff(.4);
 t.elements.push({price_components:[
  {type:'ENERGY',price:.8,vat:21,step_size:1},
  {type:'FLAT',price:1,vat:21,step_size:1}
 ]});
 const {model}=pointPublishedModel(point(),[t],'2026-12-04');
 assert.equal(model.kwh,.484);
 assert.equal(model.start,1.21);
});

test('district searches promote exact named PDOK areas without changing ordinary street or postcode ordering',async t=>{
 const {default:w}=await load(),ctx={waitUntil(){}},calls=[];
 const make=(type,name,coordinate,fields={})=>({type,id:name,weergavenaam:name,centroide_ll:'POINT('+coordinate+')',...fields});
 t.mock.method(global,'fetch',async url=>{
  const u=new URL(url); calls.push(u);
  const q=u.searchParams.get('q'),area=u.searchParams.get('fq').includes('wijk');
  const docs=q==='Scheveningen' ? area ? [
   make('buurt','Oud Scheveningen', '4.27 52.10',{buurtnaam:'Oud Scheveningen'}),
   make('wijk','Wijk 07 Scheveningen, Den Haag','4.2734 52.1042',{wijknaam:'Wijk 07 Scheveningen'})
  ]:[make('weg','Klein Scheveningen, Kropswolde','6.704 53.144',{straatnaam:'Klein Scheveningen'})]:
  q==='Delft'?[make('woonplaats','Delft, Delft','4.36 52.01',{woonplaatsnaam:'Delft'})]:
  [make('adres','Stationsplein 19','4.9 52.37')];
  return Response.json({response:{docs}});
 });
 const search=async q=>(await (await w.fetch(new Request('https://x/api/national/search?'+new URLSearchParams({q})),{},ctx)).json()).places;
 assert.equal((await search('Scheveningen'))[0].label,'Wijk 07 Scheveningen, Den Haag');
 assert.equal((await search('Delft'))[0].label,'Delft, Delft');
 assert.equal((await search('1012AB'))[0].label,'Stationsplein 19');
 assert.equal(calls.length,4);
});
