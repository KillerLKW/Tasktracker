const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.TEST_URL||require('node:url').pathToFileURL(require('node:path').resolve('index.html')).href;
async function seed(){
 const d=(n)=>{let x=new Date(); x.setDate(x.getDate()+n);return localDateKey(x)};
 const titles=['Übungsblatt 9 bearbeiten','Schnittgrößen üben','Vorlesung nacharbeiten','Protokoll abgeben','Lernkarten erstellen','Formeln wiederholen','Ergebnisse vergleichen','Offene Fragen sammeln'];
 for (let i=0;i<titles.length;i++){
 const task={id:'probe'+i,title:titles[i],project:['Mathe II','TM I','Elektrotechnik'][i%3],estimate:30,plannedDate:i===3?d(-1):i===4?d(4):i===7?'':d(0),dueDate:i<3?d(i+1):'',completed:i===5};
 if(i===0)task.checklist=[{id:'p1',text:'Aufgabe a',done:true},{id:'p2',text:'Aufgabe b',done:false}];
 if(i===5){task.completedAt=new Date().toISOString(); task.timeTracking={...taskTime.fresh(),totalMs:900000,entries:[{id:'testtime',at:Date.now()-900000,durationMs:900000,mode:'standard'}]};}
 if(i===6)task.deletedAt=new Date().toISOString();
 await taskStorage.add(task);
 }
 tasks=await taskStorage.load();updateProjectOptions();refreshHomeTasks();
}

async function check(engine,w,h) {
 const b=await engine.launch({headless:true,...(engine===chromium?{channel:'msedge'}:{})});
 const p=await b.newPage({viewport:{width:w,height:h},isMobile:w<1000,hasTouch:w<1000,locale:'de-DE',serviceWorkers:'block'});
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.log(w,e.stack.slice(0,320))});
 p.on('dialog',async d=>{if(d.type()==='alert'){errors.push(d.message());console.log(w,d.message())}await d.accept()});
 p.setDefaultTimeout(3750);
 const q=s=>p.locator(s).first(),click=async s=>q(s).click(),key=s=>p.keyboard.press(s);
 const menu=()=>q('#context-actions');
 const cmd=async label=>{await menu().getByRole('button',{name:label,exact:true}).click()};
 const right=async s=>{await q(s).click({button:'right'});await menu().waitFor()};
 const ready=async()=>p.waitForFunction(()=>tasksLoaded&&!savingTask&&!fileBusy&&!quickSubtaskSaving);
 const go=async k=>{await p.evaluate(k=>{location.hash=k},k);await p.waitForFunction(k=>activeView===routeView()&&location.hash==='#'+k,k);await ready()};
 const shot=async n=>{if(process.env.QA)await p.screenshot({path:'context-'+w+'-'+n+'.png'})};
 const fit=async()=>{const bad=await p.evaluate(()=>[...document.querySelectorAll('dialog[open],.page,.cx-bar,.day-list li,.task-card,.week-task')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+3).map(e=>[e.id,e.className,e.scrollWidth-e.clientWidth]));assert.deepEqual(bad,[])};
 const task=i=>'.task-open[data-task-id="probe'+i+'"]:visible';
 try{
 await p.goto(url+'#heute',{timeout:15000});await ready();await p.evaluate(seed);await fit();await shot('day');
 if(process.argv.includes('--gestures')){
 const alignment=async()=>{
  const delta=await p.locator('button.cx-dot:visible').evaluateAll(nodes=>nodes.map(b=>{
   const r=b.getBoundingClientRect(),s=b.querySelector('svg').getBoundingClientRect();
   return Math.max(Math.abs(r.left+r.width/2-s.left-s.width/2),Math.abs(r.top+r.height/2-s.top-s.height/2));
  }).filter(n=>n>1));
  assert.deepEqual(delta,[]);
 };
 await alignment();
await right(task(2));await cmd('Als Nächstes');assert.equal(await q('#day-next .task-open').getAttribute('data-task-id'),'probe2');
 await click('#day-next .cx-more');await cmd('Weitere Aktionen');await cmd('Ganz nach unten');
 assert.equal(await q('#day-more li:last-child .task-open').getAttribute('data-task-id'),'probe2');
 await q('#day-more li:last-child .cx-grip').press('ArrowUp');
 assert.equal(await q('#day-more li:first-child .task-open').getAttribute('data-task-id'),'probe2');
 const before=await q('#day-next .task-open').getAttribute('data-task-id');
 const grip=await q('#day-more .cx-grip').boundingBox(),dest=await q('#day-next .task-open').boundingBox();
 await p.mouse.move(grip.x+9,grip.y+9);await p.mouse.down();await p.waitForTimeout(70);await p.mouse.move(dest.x+10,dest.y+10,{steps:8});await p.mouse.up();
 assert.notEqual(await q('#day-next .task-open').getAttribute('data-task-id'),before);
 await click('#day-next .cx-more');await cmd('Timer starten');await ready();await go('zeiterfassung');await click('#timer-visibility');
 await right('#timer-mini');await cmd('Pausieren');await ready();await right('#timer-mini');await cmd('Fortsetzen');await ready();
 await right('#timer-mini');await cmd('Sitzung beenden');await ready();
 await right('#time-clock');await cmd('Pomodoro einstellen …');await ready();await q('#time-pomodoro-settings[open]').waitFor();
 await right('#time-clock');await cmd('Arbeitszeit bearbeiten …');await q('#time-correction').waitFor();await click('#time-cancel');
 console.log('PASS',w,'drag and reorder, timer commands');
 await go('notizen');await click('#nb-new');await click('#nb-submit');
 const pad=q('#nb-pad');
 await p.evaluate(()=>document.getElementById('nb-pad').setPointerCapture=()=>{});
 const box=await pad.boundingBox(),x=box.x+box.width/2-25,y=box.y+105;
 const event=async(type,dx=0,kind='pen')=>pad.dispatchEvent(type,{bubbles:true,pointerId:3,isPrimary:true,clientX:x+dx,clientY:y,pointerType:kind,button:0,pressure:.67});
 await event('pointerdown');await event('pointermove',36);await event('pointerup',48);
 await click('#nb-lasso');await event('pointerdown',10);await event('pointerup',10);
 await q('#nb-remove').waitFor();await click('#nb-object-actions');await cmd('Duplizieren');
 const marks=p.locator('.nb-items > g');assert.equal(await marks.count(),2);
 await click('#nb-object-actions');await cmd('Größer');await click('#nb-object-actions');await cmd('Kopieren');
 await click('#nb-page-actions');await cmd('Danach einfügen');
 await click('#nb-object-actions');await cmd('Einfügen');assert.equal(await marks.count(),1);
 await click('#nb-page-actions');await cmd('Seite verschieben …');await q('.cx-form input').fill('1');await click('.cx-form button[type=submit]');await p.waitForFunction(()=>document.querySelector('#nb-pages').value==='0');
 await click('#nb-page-actions');await cmd('Davor einfügen');assert.equal(await p.locator('#nb-pages option').count(),3);
 await fit();await alignment();await click('#nb-exit');await go('aufgaben');
 if(w<1000)await click('.menu-toggle:visible');
 await alignment();
 if(w<1000)await click('.menu-close');
 await click('.quick-subtasks:visible summary');await alignment();await right('.quick-subtask-list li:visible label span');
 await cmd('Umbenennen');await q('#task-options').waitFor();await alignment();
 assert.ok(await p.evaluate(()=>document.activeElement.matches('#options-subtasks input[type=text]')));
 await click('#options-cancel');
 assert.deepEqual(errors,[]);console.log('PASS',w,'pen, object clipboard, page move, icon alignment, input focus');
  return;
 }
 assert.equal(await q('#day-count').innerText(),'1 von 4 Aufgaben erledigt');
 await right(task(0));await fit();await shot('menu');await cmd('Weitere Aktionen');await cmd('Duplizieren …');
 assert.equal(await q('#task-title').inputValue(),'Übungsblatt 9 bearbeiten');
 await click('#save-task');await ready();assert.equal(await p.evaluate(()=>tasks.find(t=>!t.id.startsWith('probe')).checklist.filter(i=>i.done).length),0);
 await q(task(1)).press('Shift+F10');await menu().waitFor();await cmd('Mehrere auswählen');
 await click(task(2));await shot('multi');assert.equal(await q('.cx-bar strong').innerText(),'2 ausgewählt');
 await q('.cx-bar').getByText('Morgen',{exact:true}).click();await ready();
 assert.equal(await p.evaluate(()=>tasks.filter(t=>['probe1','probe2'].includes(t.id)&&t.plannedDate!==localDateKey(new Date())&&!t.completed).length),2);
 console.log('PASS',w,'task copy, keyboard, selection, planning');
 await go('aufgaben');await fit();await shot('home');
 const head='.home-project-heading button:visible';
 if(w<1000){
 const a=q(head),pos={isPrimary:true,pointerType:'touch',pointerId:6,button:0,clientX:90,clientY:120};
 await a.dispatchEvent('pointerdown',pos);await a.dispatchEvent('pointermove',{...pos,clientX:104});await p.waitForTimeout(540);assert.ok(!await menu().isVisible());
 await a.dispatchEvent('pointerdown',pos);await a.dispatchEvent('pointermove',{...pos,clientX:92});await p.waitForTimeout(555);await a.dispatchEvent('pointerup',pos);await menu().waitFor();
 }else await right(head);
 await cmd('Neue Aufgabe hier …');assert.notEqual(await q('#task-project').inputValue(),'');await click('#cancel-task');
 await right(task(0));await cmd('Timer starten');await ready();await p.waitForFunction(()=>readTask('probe0').timeTracking?.startedAt!=null);
 await right(task(0));await cmd('Pausieren');await ready();assert.equal(await p.evaluate(()=>readTask('probe0').timeTracking.startedAt),null);
 await click('.quick-subtasks:visible summary');await right('.quick-subtask-list li:visible label span');await cmd('Nach unten');await ready();
 assert.equal(await p.evaluate(()=>readTask('probe0').checklist[1].id),'p1');
 await p.waitForTimeout(650);
 await right('.quick-subtask-list li:visible label span');await cmd('Darunter einfügen');
 await q('#task-options').waitFor();await fit();await shot('editor');
 await p.locator('#options-subtasks input[type=text]').nth(1).fill('Neue Unteraufgabe');await click('#options-save');await ready();
 console.log('PASS',w,'project, time, subtask');
 await go('woche');await q('#week-board .week-task').waitFor({state:'attached'});await fit();await shot('week');
 await right(w<1000?'.mobile-week-heading':'#week-board .week-table td:has(.week-cell-empty)');await cmd('Tutorium hier anlegen …');await click('.cx-form button[type=submit]');await q('#task-dialog').waitFor();
 assert.equal(await q('#task-type').inputValue(),'tutorial');assert.ok(await q('#task-planned').inputValue());await click('#cancel-task');
 if(w<1000)await click('.mobile-week-project:has(.week-task:not(.is-completed)) summary:visible');
 await right('#week-board .week-task:not(.is-completed) .task-open:visible');await cmd('Eine Woche später');await ready();
 await go('statistik');await right(w<1000?'#stats-grid [data-cell]':'.stats-bar:visible');await cmd('Statistik filtern');
 await go('papierkorb');await right('.trash-row h3');await cmd('Wiederherstellen');await ready();
 await go('heute');await right(w<1000?'#mobile-new-task':'#new-task');await cmd('Textdokument');await q('#nb-settings').waitFor();
 await q('#nb-title').fill('Kurznotiz');await click('#nb-submit');await q('#nb-edit').waitFor();await q('#nb-content').fill('Text');await click('#nb-exit');
 await go('notizen');await right('.nb-open');await cmd('Umbenennen …');await q('#nb-title').fill('Testnotiz');await click('#nb-submit');await click('#nb-exit');
 await click('#nb-new');await click('#nb-submit');await click('#nb-page-actions');await cmd('Seite duplizieren');assert.equal(await p.locator('#nb-pages option').count(),2);
 await click('#nb-page-actions');await cmd('Seite löschen …');assert.equal(await p.locator('#nb-pages option').count(),1);
 await fit();await shot('pad');await click('#nb-exit');
 assert.deepEqual(errors,[]);console.log('PASS',w,'week, stats, trash, notes');
 }catch(e){await shot('error');console.log(w,e.stack.slice(0,480),errors,(await menu().innerText().catch(()=>'' )).slice(0,350));process.exitCode=1}
 finally{await b.close()}
}
(async()=>{for(const [e,w,h] of [[chromium,1366,860],[webkit,390,844],[webkit,834,1112],[webkit,320,700]]){
 if(!process.argv.slice(2).some(a=>/^\d+$/.test(a))||process.argv.slice(2).includes(String(w)))await check(e,w,h)
}})();
