const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.TEST_URL||require('node:url').pathToFileURL(require('node:path').resolve('index.html')).href;
async function test(engine, width){
 const b=await engine.launch({headless:true,...(engine===chromium?{channel:'msedge'}:{})});
 const p=await b.newPage({viewport:{width,height:900},isMobile:width<1000,hasTouch:width<1000,locale:'de-DE',serviceWorkers:'block'});
 const errors=[],alerts=[];p.setDefaultTimeout(4500);
 p.on('pageerror',err=>errors.push(err.stack.slice(0,250)));
 p.on('dialog',async d=>{if(d.type()==='alert')alerts.push(d.message());await d.accept()});
 const q=s=>p.locator(s).first(),click=async s=>q(s).click(),right=async s=>{await q(s).click({button:'right'});await q('#context-actions').waitFor()};
 const command=async name=>q('#context-actions').getByRole('button',{name,exact:true}).click();
 const ready=async()=>p.waitForFunction(()=>tasksLoaded&&!savingTask&&!fileBusy&&!quickSubtaskSaving);
 const go=async k=>{await p.evaluate(k=>{location.hash=k},k);await p.waitForFunction(k=>activeView===routeView()&&location.hash==='#'+k,k);await ready()};
 const dayTask=i=>'#day [data-cx-task="'+i+'"] .task-open';
 try{
 await p.goto(url+'#heute',{timeout:15000});await ready();
 const verify=await p.evaluate(async()=>{
  const day=localDateKey(new Date());
  const rule={version:1,seriesId:'ser',frequency:'weekly',interval:1,total:null,index:0,skipPauses:false};
  const rows=[{id:'one',title:'A',completed:false,plannedDate:day,repeatRule:rule,unknown:{v:1}},{id:'two',title:'B',completed:false,plannedDate:day}];
  for(const item of rows)await taskStorage.add(item);
  let failed=false;
  try{await taskStorage.changeSelection([rows[0],{...rows[1],title:'wrong'}],{kind:'done',value:true});}catch{failed=true;}
  const unchanged=(await taskStorage.load()).every(x=>!x.completed);
  const base=trackerFiles.fromTasks(rows);
  const next=trackerFiles.changeSelection(base,base.tasks,{kind:'plan',value:'2027-07-14'});
  const done=trackerFiles.changeSelection(next,next.tasks,{kind:'done',value:true});
  const plus=new Date();plus.setDate(plus.getDate()+7);
  const ok=done.tasks.find(t=>t.id==='ser:1')?.planned===localDateKey(plus);
  return [failed,unchanged,ok,base.tasks.length,done.tasks[0].unknown.v];
 });
 assert.deepEqual(verify,[true,true,true,2,1]);
 await p.evaluate(async()=>{tasks=await taskStorage.load();updateProjectOptions();refreshHomeTasks()});
 await right(dayTask('one'));await command('Mehrere auswählen');await click(dayTask('two'));await click('.cx-bar .button-primary');await command('Erledigen');await ready();
 assert.equal(await p.evaluate(()=>tasks.filter(t=>t.completed).length),2);
 assert.equal(await p.evaluate(()=>tasks.filter(t=>t.id==='ser:1').length),1);
 console.log('PASS',width,'browser transaction rollback, series, completion');
 await p.evaluate(()=>{
  const day=localDateKey(new Date());
  const doc={version:1,id:'doc1',name:'Private',projects:[{id:'p',name:'Projekt A',parentId:''},{id:'b',name:'Projekt B',parentId:''}],tasks:[
   {id:'a',title:'Alpha',projectId:'p',status:'open',planned:day,checklist:[{id:'s',text:'Teil A',done:false}]},
   {id:'b2',title:'Beta',projectId:'b',status:'open',planned:day}
  ]};
  fileDocument=doc;tasks=trackerFiles.toTasks(doc);updateProjectOptions();refreshHomeTasks();
 });
 await right(dayTask('a'));await command('Mehrere auswählen');await click(dayTask('b2'));await click('.cx-bar .button-primary');await command('Projekt wechseln …');
 await q('.cx-form select').selectOption('id:b');await click('.cx-form [type=submit]');await p.waitForFunction(()=>!document.querySelector('.cx-form'));await ready();
 assert.deepEqual(await p.evaluate(()=>fileDocument.tasks.map(t=>t.projectId)),['b','b']);
 if(width<1000){await click('.menu-toggle:visible');await p.waitForTimeout(360);}
 await right('#project-menu button[data-project-key="id:p"]');await command('Neues Unterprojekt …');
 await q('.cx-form input').fill('Unterprojekt');await click('.cx-form [type=submit]');await p.waitForFunction(()=>!document.querySelector('.cx-form'));await ready();
 assert.equal(await p.evaluate(()=>fileDocument.projects.find(p=>p.name==='Unterprojekt')?.parentId),'p');
 await go('aufgaben');await click('.quick-subtasks:visible summary');await right('.quick-subtask-list li:visible label span');await command('In Aufgabe umwandeln …');await click('.cx-form [type=submit]');await p.waitForFunction(()=>!document.querySelector('.cx-form'));await ready();
 assert.deepEqual(await p.evaluate(()=>[readTask('a').checklist.length,fileDocument.tasks.at(-1).title,fileDocument.tasks.at(-1).projectId]),[0,'Teil A','b']);
 console.log('PASS',width,'file hierarchy, batch assignment, checklist conversion');
 await p.waitForTimeout(700);await go('heute');
 await p.evaluate(()=>{
   const session={accountId:'user'};
   Object.defineProperty(trackerCloud,'session',{get:()=>session});
   Object.defineProperty(trackerCloud,'config',{get:()=>({clientId:'test'})});
   const remote={...structuredClone(fileDocument),id:'remoteDoc',name:'Team'};
   remote.tasks=remote.tasks.slice(0,1);remote.tasks[0].title='Gamma';remote.tasks[0].projectId='p';
   window.latestDoc=remote;window.writes=0;
   cloudSpaces=[{id:'first',title:'Private',personal:true,owner_id:'user',revision:1,project_rows:fileDocument.projects},{id:'other',title:'Team',personal:false,owner_id:'member',revision:1,project_rows:remote.projects}];
   cloudLink={fileId:'first',clientId:'test',accountId:'user',scope:'test|user|first',etag:'"1"',owner:'user',personal:true,title:'Private',base:structuredClone(fileDocument)};
   fileDirty=false;cloudNextSync=Date.now()+1e7;syncCloudTracker=async()=>{};trackerCloud.spaces=async()=>cloudSpaces;
   trackerCloud.get=async id=>({id,etag:'"1"',document:structuredClone(latestDoc)});
   trackerCloud.put=async(id,next,etag)=>{
      if(id!=='other'||etag!=='"1"')throw Error('wrong target');
      if(window.rejectChange)throw Object.assign(Error('conflict'),{conflict:true});
      latestDoc=structuredClone(next);writes++;return {id,etag:'"2"',document:structuredClone(next)};
   };
   trackerCloud.people=async()=>[];trackerCloud.notebook=async()=>[];
   taskScope.controls();updateProjectOptions();refreshHomeTasks();
 });
 await p.waitForFunction(()=>viewApp.tasks.some(t=>t.title==='Gamma'));
 const gamma=()=>p.locator('#day .task-open').filter({hasText:'Gamma'}).first();
 await gamma().click({button:'right'});await command('Mehrere auswählen');await click(dayTask('a'));
 await click('.cx-bar .button-primary');await command('Termin ändern');await command('Frist ändern …');
 await q('.cx-form input').fill('2028-05-10');await click('.cx-form [type=submit]');await p.waitForFunction(()=>!document.querySelector('.cx-form'));await ready();
 assert.deepEqual(await p.evaluate(()=>[readTask('a').due,latestDoc.tasks[0].due,writes,latestDoc.tasks[0].id]),['2028-05-10','2028-05-10',1,'a']);
 await go('aufgaben');await p.locator('.home-project-heading button').filter({hasText:'Team'}).first().click({button:'right'});
 await command('Neue Aufgabe hier …');assert.equal(await q('#task-destination').inputValue(),'other');assert.equal(await q('#task-project').inputValue(),'id:p');await click('#cancel-task');
 await go('heute');await right(dayTask('a'));await command('Mehrere auswählen');await gamma().click();await p.evaluate(()=>window.rejectChange=true);
 await q('.cx-bar').getByText('Morgen',{exact:true}).click();await ready();
 await p.waitForFunction(()=>!savingTask&&document.querySelector('.cx-bar strong').innerText.startsWith('1 '));
 assert.ok(alerts.pop()?.includes('1 von 2'));assert.equal(await p.evaluate(()=>writes),1);
 assert.deepEqual(alerts,[]);assert.deepEqual(errors,[]);
 console.log('PASS',width,'same id across trackers, remote targeting, partial failure & retained selection');
 }catch(e){console.error(width,e.stack.slice(0,700),alerts,errors,await q('#context-actions').innerText().catch(()=>''));if(process.env.QA)await p.screenshot({path:'context-'+width+'-advanced.png'});process.exitCode=1}
 finally{await b.close()}
}
(async()=>{await test(chromium,1344);await test(webkit,393)})();
