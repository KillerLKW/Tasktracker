'use strict';
const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
const {PDFDocument}=require('pdf-lib'),fs=require('node:fs'),path=require('node:path');
const url=process.env.TEST_URL||require('node:url').pathToFileURL(path.resolve('index.html')).href;
const wk=process.argv.includes('wk'),width=Number(process.argv[2])||1366;
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'tt-workspace-'));
(async()=>{
 const b=await (wk?webkit:chromium).launch(wk?{headless:true}:{channel:'msedge',headless:true});
 const p=await b.newPage({viewport:{width,height:width===834?1112:844},isMobile:wk,hasTouch:wk,locale:'de-DE'});
 p.setDefaultTimeout(5600);
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack.slice(0,350))});
 const n=id=>p.locator('#nb-'+id),click=id=>n(id).click(),panel=label=>n('panel').getByRole('button',{name:label,exact:true}).click();
 const snap=async label=>{
   await p.screenshot({path:path.join(dir,label+'.png')});
   assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('dialog[open].nb,#nb-main,#nb-nav,.nb .nb-row,#nb-format,#nb-side-bar,#nb-rich')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>[e.id,e.className,e.scrollWidth,e.clientWidth])),[]);
   assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('dialog[open].nb button>svg:only-child')].filter(e=>{
     const x=e.getBoundingClientRect(),y=e.parentNode.getBoundingClientRect();
     return x.width&&(Math.abs(x.x+x.width/2-y.x-y.width/2)>1||Math.abs(x.y+x.height/2-y.y-y.height/2)>1);
   }).map(e=>e.parentNode.title)),[]);
 };
 async function download(){
   const [dl]=await Promise.all([p.waitForEvent('download'),n('export').selectOption('ttnote')]);
   return JSON.parse(fs.readFileSync(await dl.path(),'utf8'));
 }
 try{
   await p.goto(url+'#notizen');await p.waitForFunction(()=>tasksLoaded&&!fileBusy);
   await p.evaluate(()=>{tasks=[{id:'one',title:'Hebel berechnen',project:'Technische Mechanik'}]});
   await click('new-text');await n('title').fill('Mitschrift');await click('submit');
   await n('rich').fill('Mechanik');await n('rich').selectText();await n('format').getByLabel('Fett',{exact:true}).click();
   await snap('text');await click('live-toggle');assert.equal(await n('content').inputValue(),'**Mechanik**');
   await click('live-toggle');await n('rich').selectText();await n('format').getByLabel('Schriftgröße').selectOption('5');
   await click('live-toggle');assert.match(await n('content').inputValue(),/font size="5"/);
   await n('content').fill('# Energie\n**Mechanik**\n<u>Arbeit</u>\n<font color="#ff0000">Kraft</font>\n<img src=x onerror=alert()>');
   await click('live-toggle');assert.equal(await n('rich').locator('img').count(),0);
   assert.equal(await n('rich').locator('font').getAttribute('color'),'#ff0000');
   await click('preview-toggle');await n('preview').locator('svg').waitFor();await click('preview-toggle');await click('exit');
   const pdf=await PDFDocument.create();
   for(const text of ['Mechanik A','Mechanik B'])pdf.addPage([580,820]).drawText(text,{x:65,y:720,size:24});
   await n('file').setInputFiles({name:'Skript.pdf',mimeType:'application/pdf',buffer:Buffer.from(await pdf.save())});
   await n('submit').waitFor({timeout:18000});await click('submit');
   await click('pdf-text');await n('pdf-bar input').pressSequentially('Mechanik');assert.equal(await n('pdf-bar input').inputValue(),'Mechanik');
   await n('pdf-bar').getByLabel('Nächster Treffer').click();assert.equal(await n('pages').inputValue(),'1');
   assert.ok(await p.locator('#nb-layer .nb-hit').count());await snap('pdf');
   await n('pdf-bar').getByLabel('Markieren').click();await p.locator('.nb-items > g').waitFor({state:'attached'});
   await n('pdf-bar input').fill('');
   await n('layer span').first().selectText();
   assert.match(await p.evaluate(()=>getSelection().toString()),/Mechanik B/);
   await n('pdf-bar').getByLabel('Markieren').click();
   assert.equal(await p.locator('.nb-items > g').count(),2);
   await click('pdf-text');await click('undo');await click('links');
   await n('panel').getByLabel('Aufgabe wählen').selectOption('0');await panel('Verknüpfen');
   await n('panel').getByLabel('Notiz wählen').selectOption({label:'Mitschrift'});await panel('Verknüpfen');await click('dismiss');
   await click('overview');await snap('grid');await n('thumbs').getByLabel('Seite nach vorn').last().click();
   assert.equal(await n('pages').inputValue(),'0');
   await click('links');await panel('Mitschrift');await n('rich').locator('h1').waitFor();
   await click('links');await n('panel').getByRole('button',{name:'Zurück · Skript · S. 1'}).waitFor();await click('dismiss');
   await click('split');await panel('Skript');await n('side-body').locator('image').waitFor();
   await snap('splitText');await n('side-bar').getByLabel('Zum Bearbeiten wechseln').click();await snap('splitPad');
   await click('split');await click('exit');await p.reload();await p.waitForFunction(()=>tasksLoaded&&!fileBusy);
   await p.evaluate(()=>{tasks=[{id:'one',title:'Hebel berechnen',project:'Technische Mechanik'}];views.notes.forTask('one','')});
   await p.locator('#nb-cards .nb-open').first().click();assert.equal(await n('pages').inputValue(),'0');
   assert.equal(await p.locator('.nb-items > g').count(),1);
   await click('exit');await click('close-related');await click('new');await click('submit');
   const draw=async (type,coords,hold=false)=>{
     await n('geometry').selectOption(type);
     const box=await n('page').boundingBox();
     for(const [i,[x,y]] of coords.entries()){
       await p.mouse.move(box.x+box.width*x,box.y+box.width*y,{steps:i?6:1});if(!i)await p.mouse.down();
     }
     if(hold)await p.waitForTimeout(620);await p.mouse.up();
   };
   await draw('auto',[[.1,.07],[.28,.07],[.28,.18],[.1,.18],[.1,.07]],true);
   await draw('ruler',[[.12,.25],[.5,.254]]);
   await draw('oval',[[.38,.05],[.6,.15]]);
   const items=(await download()).pages[0].items;
   assert.deepEqual(items.map(i=>i.points.length),[5,2,97]);assert.equal(items[1].points[0][1],items[1].points[1][1]);
   await draw('cut',[[.3,.25]]);assert.equal((await download()).pages[0].items.length,4);await click('undo');
   await snap('shapes');assert.equal((await download()).pages[0].items.length,3);
   await click('exit');assert.deepEqual(errors,[]);console.log('PASS workspace',width,dir);
 }catch(e){console.error(e.message.slice(0,550),e.stack.split('\n').filter(l=>l.includes('.cjs:')).slice(-2),dir);await p.screenshot({path:path.join(dir,'error.png')});process.exitCode=1;}
 finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
