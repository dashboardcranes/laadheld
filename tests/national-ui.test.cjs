const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');const initial=require('../web/local-verified.json'),{distanceKm}=require('../web/geo.js');
test('changing national points cannot show or import an earlier point price; unsupported selection clears the quote',async()=>{
 const fixed=Date.parse(initial.checked+'T12:00:00Z');
 class TestDate extends Date { constructor(...args){ super(...(args.length?args:[fixed])); } static now(){return fixed;} }
 const nodes={},listeners={},pending=new Map();let renders=0;const el=id=>nodes[id]??={id,value:'',disabled:false,hidden:false,dataset:{},events:{},_html:'',get innerHTML(){return this._html},set innerHTML(v){this._html=v;const match=/option value="([^"]+)"/.exec(v);if(match)this.value=match[1]},textContent:'',addEventListener(k,fn){this.events[k]=fn},insertAdjacentHTML(_,v){this._html+=v},scrollIntoView(){}};
 Object.assign(el('quick-kwh'),{value:'25'});el('quick-sessions').value='8';el('quick-parking').value='0';el('quick-network').value=el('quick-type').value='all';el('quick-radius').value='3';
 const state={plans:[],locations:[{id:1,name:'Existing',ndwId:'NL-existing',kwh:10,n:2}],mode:'month',demo:false};
 const context={document:{hidden:false,getElementById:el,addEventListener(k,fn){(listeners[k]??=[]).push(fn)},dispatchEvent(e){for(const fn of listeners[e.type]||[])fn(e)}},window:{},navigator:{},$ :el,state,uid:2,editLoc:null,editPlan:null,render(){renders++},tariff:()=>({available:false,confirmed:false,kwh:'',start:0,minute:0,free:0,cap:'',pct:0,scope:'session',idle:0,grace:0,other:0}),money:n=>'EUR '+n.toFixed(2),esc:s=>String(s??''),distanceKm,Date:TestDate,Intl,URLSearchParams,AbortController,AbortSignal,CustomEvent:class{constructor(type,x){this.type=type;this.detail=x.detail}},fetch:async url=>{if(url==='/local-verified.json')return {ok:true,json:async()=>initial};const id=new URL('https://x'+url).searchParams.get('id');return await new Promise(resolve=>pending.set(id,resolve))}};
 vm.runInNewContext(fs.readFileSync('web/quick.js','utf8'),context);await new Promise(r=>setImmediate(r));const first=initial.points[0].id;
 assert.equal(el('quick-controls').hidden,true);assert.equal(pending.has(first),false);
 context.document.dispatchEvent({type:'laadheld:quote-point',detail:{...initial.points[0],party:'NUO',operator:'Vattenfall InCharge',type:'AC'}});await new Promise(r=>setImmediate(r));assert.equal(el('quick-controls').hidden,false);
 const b={id:'NL-NUO-B',address:'Eindhoven testpunt',operator:'Vattenfall InCharge',coordinates:[5.4,51.4],type:'AC'};context.document.dispatchEvent({type:'laadheld:quote-point',detail:b});await new Promise(r=>setImmediate(r));
 const option={key:'incharge-own',provider:'vattenfall-incharge',card:'Vattenfall InCharge',kwh:.3256,month:0,once:0,start:0,checked:initial.checked,validFrom:initial.validFrom,reviewAfter:initial.reviewAfter,source:'Verified point B',condition:'Own card'};
 pending.get(b.id)({ok:true,json:async()=>({status:'ready',point:b,options:[option],fetchedAt:new Date().toISOString()})});await new Promise(r=>setImmediate(r));
 pending.get(first)({ok:true,json:async()=>({status:'ready',point:initial.points[0],options:[{...option,kwh:.4619}]})});await new Promise(r=>setImmediate(r));assert.match(el('quick-result').innerHTML,/Eindhoven testpunt/);assert.doesNotMatch(el('quick-result').innerHTML,/Gevers/);
 el('quick-import').events.click();assert.equal(renders,1);assert.equal(state.locations[0].name,'Existing');const location=state.locations.find(l=>l.ndwId===b.id);assert.equal(state.plans[0].tariffs[location.id].kwh,.3256);assert.match(state.plans[0].tariffs[location.id].source,/NL-NUO-B/);
 const c={...b,id:'NL-ALL-C',operator:'Allego',address:'Unknown-price point'};context.document.dispatchEvent({type:'laadheld:quote-point',detail:c});await new Promise(r=>setImmediate(r));assert.equal(el('quick-import').disabled,true);pending.get(c.id)({ok:true,json:async()=>({status:'unsupported',point:c,options:[],reason:'Exact card tariff missing'})});await new Promise(r=>setImmediate(r));assert.match(el('quick-result').innerHTML,/Exact card tariff missing/);assert.doesNotMatch(el('quick-result').innerHTML,/EUR 8.14/);el('quick-import').events.click();assert.equal(renders,1);
});

test('tariff reports use a reviewable email without sending data', () => {
 for (const file of fs.readdirSync('web').filter(name=>name.endsWith('.html'))) {
  assert.match(fs.readFileSync('web/'+file,'utf8'),/<footer>.*href="mailto:info@laadheld\.nl"/s);
 }
 const quick=fs.readFileSync('web/quick.js','utf8');
 assert.match(quick,/encodeURIComponent\(body\)/);
 assert.match(quick,/validUntil:o\.reviewAfter/);
});
