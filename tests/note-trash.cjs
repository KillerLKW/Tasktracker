'use strict';
const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const url = process.env.TEST_URL || require('node:url').pathToFileURL(path.resolve('index.html')).href;
const wk = process.argv.includes('wk'), phone = process.argv.includes('phone');
const size = phone ? 'phone' : wk ? 'ipad' : 'desktop';
(async () => {
  const b = await (wk ? webkit : chromium).launch(wk ? {headless:true} : {headless:true,channel:'msedge'});
  const p = await b.newPage({viewport:phone?{width:390,height:844}:wk?{width:820,height:1100}:{width:1280,height:840},isMobile:wk||phone,hasTouch:wk||phone});
  const errors = [];
  p.setDefaultTimeout(5200);
  p.on('pageerror', e => { errors.push(e.message); console.error(e.stack.slice(0,320)); });
  const click = id => p.locator('#nb-'+id).click();
  const folder = name => p.locator('#nb-folders button').filter({hasText:name}).click();
  const note = title => p.locator('.nb-card').filter({hasText:title});
  const snap = async name => {
    const overflow = await p.evaluate(()=>[...document.querySelectorAll('#nb-library,.nb-card,.nb-trash-actions,.nb-trash-actions button,dialog.nb[open]')].filter(e=>e.clientWidth && e.scrollWidth>e.clientWidth+1).map(e=>[e.id,e.className,e.scrollWidth,e.clientWidth]));
    assert.deepEqual(overflow,[]);
    if(process.env.NOTE_TEST_DIR)await p.screenshot({path:path.join(process.env.NOTE_TEST_DIR,size+'-trash-'+name+'.png')});
  };
  const ask = async (target, ok, pattern) => {
    let question;
    p.once('dialog',async d=>{question=d.message();await (ok?d.accept():d.dismiss());});
    await target.click();assert.match(question,pattern);
  };
  const localRows = () => p.evaluate(()=>new Promise((resolve,reject)=>{
    const db=indexedDB.open('tasktracker-notebook-v1',1);
    db.onsuccess=()=>{const req=db.result.transaction('docs').objectStore('docs').getAll();req.onsuccess=()=>resolve(req.result);};
    db.onerror=()=>reject(db.error);
  }));
  try {
    await p.goto(url+'#notizen');await p.waitForFunction(()=>tasksLoaded&&!fileBusy);
    await click('new-text');await p.fill('#nb-title','Beispieltext');await click('submit');
    await p.fill('#nb-content','Wiederfinden');await click('exit');
    await click('new');await p.fill('#nb-title','Zeichnung');await click('submit');
    await p.locator('#nb-pad').click({position:{x:200,y:90}});
    await click('exit');await note('Zeichnung').waitFor();
    await snap('cards');
    await ask(note('Beispieltext').locator('.nb-trash'),false,/Papierkorb/);
    await note('Beispieltext').waitFor();
    await ask(note('Beispieltext').locator('.nb-trash'),true,/Papierkorb/);
    await note('Beispieltext').waitFor({state:'detached'});
    await note('Zeichnung').locator('.nb-open').click();await click('config');await snap('settings');
    await click('archive');await folder('Archiv');
    await note('Zeichnung').locator('.nb-open').click();await click('config');
    await ask(p.locator('#nb-delete'),true,/Papierkorb/);
    await p.locator('#nb-edit').waitFor({state:'hidden'});
    await p.reload();await folder('Papierkorb');
    await note('Zeichnung').waitFor();await snap('bin');
    await note('Beispieltext').locator('.nb-open').click();
    assert.ok(await p.locator('#nb-preview').isVisible());assert.ok(await p.locator('#nb-config').isHidden());await click('exit');
    await note('Zeichnung').locator('.nb-restore').click();await note('Zeichnung').waitFor({state:'detached'});
    await folder('Alle Notizen');await note('Zeichnung').locator('.nb-open').click();
    assert.equal(await p.locator('.nb-items > g').count(),1);await click('exit');
    await p.evaluate(()=>location.hash='#papierkorb');await click('open-trash');
    await note('Beispieltext').waitFor();
    await ask(note('Beispieltext').locator('.nb-danger'),false,/endgültig löschen/);
    await note('Beispieltext').waitFor();
    await ask(note('Beispieltext').locator('.nb-danger'),true,/endgültig löschen/);
    await note('Beispieltext').waitFor({state:'detached'});await p.reload();
    await note('Zeichnung').waitFor();await folder('Papierkorb');
    assert.equal(await p.locator('.nb-card').count(),0);
    const rows=await localRows();assert.equal(rows.length,1);assert.equal(rows[0].body.title,'Zeichnung');
    assert.deepEqual(errors,[]);console.log('PASS '+size+' delete, cancel, archive, reload, preview, restore, purge, task trash link');
  } catch(e) {
    console.error(e.message.slice(0,550));
    if(process.env.NOTE_TEST_DIR)await p.screenshot({path:path.join(process.env.NOTE_TEST_DIR,size+'-trash-error.png')});
    process.exitCode=1;
  } finally {await b.close();}
})().catch(e=>{console.error(e.message);process.exit(1)});
