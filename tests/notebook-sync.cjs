const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const url=require('node:url').pathToFileURL(path.resolve('index.html')).href;
process.chdir(require('node:fs').mkdtempSync(path.join(require('node:os').tmpdir(),'notebook-sync-')));
(async()=>{
const browser=await chromium.launch({channel:'msedge',headless:true});
const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});p.setDefaultTimeout(4800);
const errors=[];p.on('pageerror',err=>{errors.push(err.message);console.log(err.stack.slice(0,320))});
const n=s=>p.locator('#nb-'+s),click=s=>n(s).click(),cards=p.locator('#nb-cards button');
try{
await p.goto(url+'#notizen');await p.waitForFunction(()=>tasksLoaded&&!fileBusy);
await p.evaluate(()=>{
  window.who='a'; window.remote=new Map();window.disconnected=false;
  Object.defineProperty(trackerCloud,'session',{get:()=>({accountId:window.who})});
  Object.defineProperty(trackerCloud,'config',{get:()=>({clientId:'test'})});
  cloudSpaces=[{id:'one',title:'Private',personal:true,owner_id:'a',project_rows:[{id:'pid',name:'Projekt A'}]},{id:'shared',title:'Team',personal:false,owner_id:'b',project_rows:[]}];
  cloudNextSync=Date.now()+1e7;cloudLink={fileId:'one',clientId:'test',accountId:'a',scope:'test',owner:'a',personal:true};
  fileDocument={version:1,id:'a',tasks:[],projects:[{id:'pid',name:'Projekt A',parentId:''}]};
  tasks=[{id:'testtask',title:'Testaufgabe',projectId:'pid',project:'Projekt A',description:'Originaltext'}];
  trackerCloud.notebook=async(actor,op,v)=>{
    if(disconnected)throw Error('offline');
    if(op==='index')return [...remote.values()].filter(x=>x.author===actor||x.shared_with==='shared').map(x=>({...x,title:x.body.title,folder:x.body.folder,link:x.body.link})).slice(v,v+200);
    if(op==='read')return structuredClone(remote.get(v));
    const old=remote.get(v.id);
    if((old?.rev||0)!==v.rev)throw Object.assign(Error(),{conflict:true});
    remote.set(v.id,{id:v.id,rev:v.rev+1,author:actor,body:structuredClone(v.body),shared_with:v.share,changed:v.changed});return v.rev+1;
  };views.notes.refresh();
});
p.on('dialog',d=>d.accept());
await p.evaluate(()=>views.notes.forTask('testtask','Originaltext'));await click('description');assert.equal(await n('share').inputValue(),'');
assert.equal(JSON.parse(await n('link').inputValue()).task,'testtask');
await click('submit');await click('exit');await click('close-related');await p.waitForFunction(()=>remote.size===1);
assert.equal(await p.evaluate(()=>[...remote.values()][0].shared_with),'');
await cards.first().click();await click('config');await n('share').selectOption('shared');await click('submit');await click('exit');
await p.waitForFunction(()=>[...remote.values()][0].shared_with==='shared');
console.log('PASS intentional per-note sharing, task text copied');
const as=acct=>p.evaluate(u=>{window.who=u;cloudLink.accountId=u;views.notes.refresh()},acct);
await as('b');await cards.first().click();assert.equal(await n('tools').isVisible(),false);await n('preview').waitFor();
await click('preview-toggle');assert.equal(await n('content').isEditable(),false);
await click('copy');assert.ok(await n('content').isEditable());assert.equal(await n('content').inputValue(),'Originaltext');await click('exit');await p.waitForFunction(()=>remote.size===2);
await as('a');await cards.first().click();await click('config');await n('share').selectOption('');await click('submit');await click('exit');
await p.waitForFunction(()=>![...remote.values()][0].shared_with);await as('b');await p.waitForFunction(()=>document.querySelector('#nb-status').textContent.includes('Synchronisiert'));
assert.equal(await cards.count(),1);assert.match(await cards.first().textContent(),/Kopie/);
console.log('PASS account isolation, readonly sharing, private copy, revocation');
await as('a');await cards.first().click();await p.evaluate(()=>{window.disconnected=true;const r=[...remote.values()][0];r.body.title='Remote';r.rev++});
await click('config');await n('title').fill('Meine Fassung');await click('submit');await click('exit');
await p.waitForFunction(()=>document.querySelector('#nb-status').textContent.includes('offline'));
await p.evaluate(()=>window.disconnected=false);await click('refresh');
await p.waitForFunction(()=>document.querySelector('#nb-cards').textContent.includes('Konfliktkopie'));
await p.waitForFunction(()=>remote.size===3);assert.ok((await cards.allTextContents()).some(t=>t.includes('Remote')));console.log('PASS offline/reconnect concurrent edit fork');
await click('new');await n('mode').selectOption('board');await click('submit');
const event=(type,id,x,y,kind='pen')=>n('pad').dispatchEvent(type,{bubbles:true,pointerId:id,clientX:x,clientY:y,pointerType:kind,button:0,pressure:.67});
await p.evaluate(()=>{document.querySelector('#nb-pad').setPointerCapture=()=>{}});
await event('pointerdown',1,110,310);await event('pointermove',1,120,350);await event('pointerdown',2,45,300,'touch');await event('pointerup',2,45,300,'touch');await event('pointerup',1,160,330);
assert.equal(await p.locator('.nb-items > g').count(),1);
await click('lasso');await event('pointerdown',3,110,310);await event('pointerup',3,110,310);await n('remove').waitFor();
await event('pointerdown',4,110,310);await event('pointermove',4,150,310);await event('pointerup',4,150,310);assert.doesNotMatch(await p.locator('.nb-items>g').first().getAttribute('transform'),/translate\(0 0\)/);
await click('remove');assert.equal(await p.locator('.nb-items > g').count(),0);await click('undo');assert.equal(await p.locator('.nb-items > g').count(),1);
await p.waitForTimeout(460);await event('pointerdown',5,110,320,'touch');await event('pointerdown',6,155,320,'touch');const z=await n('fit').textContent();await event('pointermove',6,205,340,'touch');assert.notEqual(await n('fit').textContent(),z);
await event('pointerup',6,205,340,'touch');await event('pointerup',5,110,320,'touch');
console.log('PASS pen, palm suppression, lasso move, delete, undo, pinch');
assert.deepEqual(errors,[]);
}catch(e){console.error(e.message,await n('status').textContent().catch(()=>''),await n('state').textContent().catch(()=>''));await p.screenshot({path:'integration-error.png'});process.exitCode=1}finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,480));process.exit(1)})
