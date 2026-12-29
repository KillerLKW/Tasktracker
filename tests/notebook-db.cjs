const { PGlite } = require('@electric-sql/pglite');
const db = new PGlite(), assert=require('node:assert/strict'), fs=require('node:fs');
const [A,B,C,X,Y,N]=Array.from({length:6},()=>require('node:crypto').randomUUID());
const run=(id,sql,args=[])=>db.transaction(async t=>{await t.exec('set local role authenticated');await t.query("select set_config('request.jwt.claim.sub',$1,true)",[id]);return (await t.query(sql,args)).rows});
(async()=>{
await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated,anon;");
for(const f of ['setup','notes','notes'])await db.exec(fs.readFileSync('supabase/'+f+'.sql','utf8'));
await db.query("insert into auth.users values($1),($2),($3)",[A,B,C]);
const doc={version:1,tasks:[],projects:[]};
await db.query("insert into public.tracker_spaces(id,owner_id,personal,title,document) values($1,$2,false,'AB',$3),($4,$5,false,'C',$3)",[X,A,doc,Y,C]);
await db.query('insert into public.tracker_members values($1,$2)',[X,B]);
const see=async u=>(await run(u,'select * from public.tracker_notes')).length;
const save=(u,v,x,actor=u)=>run(u,'select public.tracker_note_save($1,$2,$3,$4,$5)',[actor,N,v,x,{version:1,pages:[{}]}]);
await save(A,0,null); assert.equal(await see(B),0);assert.equal(await see(A),1);
await assert.rejects(save(A,1,Y));await save(A,1,X);assert.equal(await see(B),1);assert.equal(await see(C),0);
await assert.rejects(save(B,2,X));await assert.rejects(save(B,2,null,A));await assert.rejects(save(A,1,null));
assert.equal((await run(B,"update public.tracker_notes set rev=5 returning id")).length,0);
await save(A,2,null);assert.equal(await see(B),0);await save(A,3,X);assert.equal(await see(B),1);
await db.query('delete from public.tracker_members where space_id=$1',[X]);assert.equal(await see(B),0);
console.log('PASS private, shared, revocation, conflict, actor, edit/insert isolation');await db.close()})().catch(e=>{console.error(e.message,e.detail);process.exit(1)})
