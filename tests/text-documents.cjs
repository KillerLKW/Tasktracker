'use strict';
const {chromium,webkit}=require('playwright');
const {PDFDocument}=require('pdf-lib');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const url=process.env.TEST_URL||require('node:url').pathToFileURL(path.resolve('index.html')).href;
const wk=process.argv.includes('wk'),phone=process.argv.includes('phone'),suffix=phone?'phone':wk?'ipad':'desktop';
const dir=process.env.NOTE_TEST_DIR||fs.mkdtempSync(path.join(require('node:os').tmpdir(),'textdocs-'));
const out=ext=>path.join(dir,'text-'+suffix+ext);
(async()=>{
 const browser=await (wk?webkit:chromium).launch(wk?{headless:true}:{channel:'msedge',headless:true});
 const p=await browser.newPage({viewport:phone?{width:390,height:844}:wk?{width:820,height:1100}:{width:1280,height:840},isMobile:wk||phone,hasTouch:wk||phone,acceptDownloads:true});
 const n=s=>p.locator('#nb-'+s), click=s=>n(s).click(), cards=p.locator('#nb-cards .nb-open');
 const source='# Vorlesung · Mechanik\n\n**Aufgabe** für nächste Woche\n- Lagerkräfte bestimmen\n- Maße prüfen\n\n$F = m \\cdot a$\n\n<em>kein HTML</em>\n';
 const shot=name=>p.screenshot({path:out(name+'.png')});
 const errors=[];
 p.on('pageerror',err=>{errors.push(err.message);console.error(err.stack?.slice(0,320))});
 p.setDefaultTimeout(5800);
 async function download(ext){
   const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}),n('export').selectOption(ext)]);
   await dl.saveAs(out('.'+ext));return fs.readFileSync(out('.'+ext));
 }
 async function checkLayout(){
   assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('dialog[open].nb,.nb#nb-library,.nb .nb-row,.nb .nb-row button:not(#nb-name),#nb-preview')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+1).map(e=>[e.id,e.clientWidth,e.scrollWidth])),[]);
 }
 try{
   await p.goto(url+'#notizen');await p.waitForFunction(()=>tasksLoaded&&!fileBusy);await n('new-text').waitFor();await p.waitForFunction(()=>document.querySelector('#nb-status').textContent);
   await checkLayout();await shot('library');await click('new-text');
   assert.equal(await n('mode').inputValue(),'text');assert.ok(await n('paper').isHidden());
   await n('title').fill('Meine Mitschrift');await click('submit');await click('live-toggle');await n('content').waitFor();
   assert.equal(await p.evaluate(()=>document.activeElement.id),'nb-content');
   assert.ok(await n('pad').isHidden());assert.ok(await n('tools').isHidden());
   await n('content').fill(source);await checkLayout();await shot('edit');
   await click('preview-toggle');await n('preview').locator('svg').waitFor();await checkLayout();await shot('preview');
   assert.equal(await p.locator('#nb-preview em').count(),0);
   await click('preview-toggle');assert.equal(await n('content').inputValue(),source);
   await click('config');await n('folder').fill('Vorlesungen');await click('submit');
   await click('exit');await p.reload();await cards.first().click();
   assert.equal(await n('content').inputValue(),source);
   for(const ext of ['txt','md'])assert.equal((await download(ext)).toString('utf8'),source);
   const note=JSON.parse(await download('ttnote'));assert.equal(note.documentType,'text');
   const long=source+Array.from({length:78},(_,i)=>'Zeile '+(i+1)+' · Drehmoment und Kräfte').join('\n');
   await n('content').fill(long);
   const pdf=await PDFDocument.load(await download('pdf'));assert.equal(pdf.getPageCount(),3);
   await click('exit');
   for(const ext of ['txt','md','ttnote']){
     await n('file').setInputFiles(out('.'+ext));await click('submit');await n('content').waitFor();
     assert.equal(await n('content').inputValue(),source);await click('exit');
   }
   await click('new');assert.equal(await n('mode').inputValue(),'a4');await n('mode').selectOption('text');
   await click('submit');await n('content').fill('Notiz');await click('fmt-F');assert.match(await n('content').inputValue(),/\*\*/);await click('exit');
   await click('new');await click('submit');await n('pad').waitFor();await click('text');await n('pad').click({position:{x:180,y:80}});
   await n('content').fill('Zeichenfläche');await click('done');assert.equal(await p.locator('.nb-items > g').count(),1);
   await click('exit');assert.deepEqual(errors,[]);console.log('PASS text documents '+suffix);
 }catch(e){console.error(e.message,await n('state').textContent().catch(()=>''));await shot('error');process.exitCode=1;}
 finally{await browser.close();}
})().catch(e=>{console.error(e.message.slice(0,500));process.exit(1)});
