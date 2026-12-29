const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const { PDFDocument }=require('pdf-lib');
const url=process.env.TEST_URL||require('node:url').pathToFileURL(path.resolve('index.html')).href;
const dir=fs.mkdtempSync(path.join(require("node:os").tmpdir(),"notebook-"));
process.chdir(dir);
const wk=process.argv.includes('wk'),mobile=process.argv.includes('phone'),suffix=mobile?'phone':wk?'ipad':'desktop';
(async()=>{
const browser=await (wk?webkit:chromium).launch(wk?{headless:true}:{channel:'msedge',headless:true});
const p=await browser.newPage({viewport:mobile?{width:390,height:844}:wk?{width:820,height:1100}:{width:1280,height:840},isMobile:wk||mobile,hasTouch:wk||mobile,acceptDownloads:true});
p.setDefaultTimeout(4500);const errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,320))});
p.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,150))});
const shot=n=>p.screenshot({path:suffix+n+'.png'}), click=s=>p.click('#nb-'+s),f=s=>p.locator('#nb-'+s);
const check=async()=>{const result=await p.evaluate(()=>[...document.querySelectorAll('dialog[open].nb,.nb#nb-library,.nb .nb-row')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+1).map(e=>[e.id,e.className,e.clientWidth,e.scrollWidth]));assert.deepEqual(result,[])};
const down=async ext=>{const [dl]=await Promise.all([p.waitForEvent('download',{timeout:14000}),f('export').selectOption(ext)]);await dl.saveAs(suffix+'.'+ext);console.log(ext,fs.statSync(suffix+'.'+ext).size)};
try{
await p.goto(url+'#notizen');await f('new').waitFor();await p.waitForFunction(()=>tasksLoaded&&!fileBusy);await shot('library');await check();
await click('new');await f('title').fill('Übung 6 · Magnetfeld');await f('folder').fill('Elektrotechnik');await check();await shot('settings');await click('submit');await f('pad').waitFor();await check();
let box=await f('page').boundingBox();
const point=(x,y)=>[box.x+x*box.width/794,box.y+y*box.height/1123];
await click('text');await p.mouse.click(...point(60,60));await f('content').fill('# Magnetfeld eines Leiters\n**Gegeben**   Strom I und Abstand r\n\n$B = \\frac{\\mu_0 I}{2 \\pi r}$     $r = \\sqrt{x^2+y^2}$\n\n| Leiter | Strom |\n| --- | --- |\n| A | 12 A |');await shot('type');await click('done');await click('pen');
box=await f('page').boundingBox();await p.mouse.move(...point(120,380));await p.mouse.down();await p.mouse.move(...point(370,420),{steps:20});await p.mouse.move(...point(500,350),{steps:16});await p.mouse.up();
await click('marker');await p.mouse.move(...point(58,118));await p.mouse.down();await p.mouse.move(...point(150,118),{steps:10});await p.mouse.up();await click('undo');await click('redo');await check();await shot('editor');
assert.equal(await p.locator('.nb-items > g').count(),3);
await click('add');await click('prev');
for(let ext of ['md','ttnote','excalidraw','svg','pdf'])await down(ext);
const note=JSON.parse(fs.readFileSync(suffix+'.ttnote'));assert.equal(note.pages[0].items.length,3);assert.equal(note.pages[1].items.length,0);
assert.equal(JSON.parse(fs.readFileSync(suffix+'.excalidraw')).elements.length,3);
assert.equal((await PDFDocument.load(fs.readFileSync(suffix+'.pdf'))).getPageCount(),2);
await click('exit');await p.reload();await p.locator('#nb-cards .nb-open').first().waitFor();await shot('saved');await p.locator('#nb-cards .nb-open').first().click();assert.equal(await p.locator('.nb-items > g').count(),3);await click('exit');
await f('file').setInputFiles(suffix+'.ttnote');await click('submit');await click('eraser');box=await f('page').boundingBox();await p.mouse.click(...point(120,380));assert.equal(await p.locator('.nb-items > g').count(),2);await click('exit');
await f('file').setInputFiles(suffix+'.pdf');await f('submit').waitFor({timeout:14000});await click('submit');await p.locator('.nb-bg image').waitFor();await shot('pdf');await down('pdf');await click('exit');
await f('file').setInputFiles(suffix+'.md');await click('submit');assert.equal(await f('content').inputValue(),fs.readFileSync(suffix+'.md','utf8'));assert.ok(await f('pad').isHidden());await click('exit');
assert.deepEqual(errors,[]); console.log('PASS '+suffix);
}catch(e){console.error(e.message,await f('status').textContent().catch(()=>''),await f('state').textContent().catch(()=>''));await shot('error');process.exitCode=1}finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,450));process.exit(1)})
