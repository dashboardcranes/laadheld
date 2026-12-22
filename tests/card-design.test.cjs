const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('the card and business entry links expand their correct comparison sections',()=>{
 const html=fs.readFileSync('web/index.html','utf8'),js=fs.readFileSync('web/app.js','utf8');
 for(const id of ['catalog','sneladvies','zakelijk']){assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);assert(html.includes('href="#'+id+'"'))}
 assert(html.includes('280105543df662e'));
 const els={'advanced-comparison':{open:false},zakelijk:{open:false}};
 const events={},win={},location={hash:'#catalog'};
 vm.runInNewContext(js.slice(js.indexOf('function openComparisonForHash('),js.indexOf('openComparisonForHash(location.hash);')+'openComparisonForHash(location.hash);'.length),{$:id=>els[id],document:{addEventListener:(name,cb)=>events[name]=cb},window:{addEventListener:(name,cb)=>win[name]=cb},location});
 assert.equal(els['advanced-comparison'].open,true);
 assert.equal(els.zakelijk.open,false);
 els['advanced-comparison'].open=false;
 events.click({target:{closest:()=>({getAttribute:()=> '#zakelijk'})}});
 assert.equal(els['advanced-comparison'].open,true);
 assert.equal(els.zakelijk.open,true);
 els['advanced-comparison'].open=false;
 location.hash='#sneladvies';win.hashchange();
 assert.equal(els['advanced-comparison'].open,false);
});
