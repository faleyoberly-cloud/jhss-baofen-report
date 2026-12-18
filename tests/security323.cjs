// Regression tests for local authorization, serialization, traffic and limits. No remote targets.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {env,session,writes,instance,store,data,passwords}=require('./isolated-edge.cjs');
const teacher=session('teacher'),leader=session('leader');
const plan={student_name:'合成甲',student_no:'PRIVATE',phone:'13800000001',note:'136 0000 0000',subjects:[{subject:'数学',scores:{q:3},student_id:'PRIVATE',tiers:[1],abilities:[{name:'推理',score100:70,scores:[1]}],stages:[{name:'复习',student_no:'PRIVATE'}]}]};
test('401 public cloud read/write + share write, tampered/expired cookies: no storage calls',async()=>{
 const b=store(data()),call=instance('cloud-state',b);
 for(const h of [{},session('teacher',1),{...teacher,cookie:teacher.cookie.replace('teacher','leader')}]){
  for(const method of ['GET','POST'])assert.equal((await call(method,method==='POST'?{}:undefined,h)).status,401);
  assert.equal((await instance('share-plan',b)('POST',plan,h)).status,401);
 }
 assert.equal(b.bytes,0);assert.equal(b.reads.length+b.written.length,0);
});
test('teacher denied all destructive writes before any reads, missing CSRF and wrong source denied',async()=>{
 const b=store(data()),api=instance('cloud-state',b);
 for (const action of ['replace_all','delete_paper','delete_student','upsert_syllabuses','update_rules','set_leader_lock','set_mp_config','import_students','replace_paper','update_questions','init_seed'])
  assert.equal((await api('POST',{action},teacher)).status,403,action);
 for(const h of [{cookie:leader.cookie},{...leader,origin:'https://invalid.example'},{...leader,'X-Requested-With':''}]){
  assert.equal((await api('POST',{action:'set_leader_lock',locked:true},h)).status,403);
 }
 assert.equal(b.reads.length+b.written.length,0);
 assert.equal((await api('POST',{action:'set_leader_lock',locked:true},leader)).data.db.leader_locked,true);
});
test('seed never writes existing or missing databases; empty restore blocked',async()=>{
 const db=data(),b=store(db),api=instance('cloud-state',b);
 const seed={...db,students:Object.fromEntries(db.papers.map(p=>[p.id,[]]))};
 assert.deepEqual((await api('POST',{action:'init_seed',seed},leader)).data.db.students,db.students);
 assert.equal((await api('POST',{action:'replace_all',base_version:123,db:seed},leader)).status,409);
 const empty=store();assert.equal((await instance('cloud-state',empty)('POST',{action:'init_seed',seed},leader)).status,503);
 assert.equal(empty.written.length+b.written.length,0);
});
test('login locks attempts 5 and 6 across cold isolates for 15 minutes, both roles sign in and logout expires cookie',async()=>{
 let now=Date.now();const b=store(),login=()=>instance('auth/login',b,()=>now);
 const codes=[];
 for(let i=0;i<6;i++)codes.push((await login()('POST',{password:'invalid-fixture'},writes)).status);
 assert.deepEqual(codes,[401,401,401,401,429,429]);
 now+=899000;assert.equal((await login()('POST',{password:passwords.teacher},writes)).status,429);
 now+=1001;
 for(const role of ['teacher','leader']){
  const r=await login()('POST',{password:passwords[role]},writes);
  assert.equal(r.status,200);assert.equal(r.data.role,role);
  const header=r.headers['set-cookie'];assert.match(header,/Max-Age=604800; HttpOnly; Secure; SameSite=Strict; Path=\//);
  const auth={...writes,cookie:header.split(';')[0]};
  assert.equal((await instance('auth/me',b,()=>now)('GET',undefined,auth)).data.role,role);
  assert.equal((await instance('auth/me',b,()=>now+604800000)('GET',undefined,auth)).status,401);
  assert.match((await instance('auth/logout',b)('POST',{},auth)).headers['set-cookie'],/Max-Age=0;/);
 }
 assert(b.written.every(k=>k.startsWith('guard-v1/')));
});
test('HMAC missing configuration, unsigned, stale, size and depth limits: no storage',async()=>{
 const b=store(),mp=instance('middle-platform-sync',b);
 assert.equal((await mp('POST',{},writes,'',{})).status,503);
 assert.equal((await mp('POST',{},writes)).status,401);
 assert.equal((await mp('POST',{},{'X-JHSS-Timestamp':'1000000000','X-JHSS-Signature':'0'.repeat(64)})).status,401);
 assert.equal((await mp('POST',' '.repeat(1000001))).status,413);
 const share=instance('share-plan',b);
 assert.equal((await share('POST',{...plan,note:'测'.repeat(41000)},teacher)).status,413);
 for(const handler of [share,instance('cloud-state',b)]) {
  for(const k of ['constructor','prototype','__proto__'])assert.equal((await handler('POST',JSON.stringify({...plan,extra:{[k]:{a:1}}}),teacher)).status,400);
  assert.equal((await handler('POST','['.repeat(26)+']'.repeat(26),teacher)).status,400);
 }
 assert.equal(b.reads.length+b.written.length,0);
});
test('one independent family projection, 30-day validity checked before storage and no cookie permissions',async()=>{
 let now=Date.now();const b=store(data()),share=instance('share-plan',b,()=>now);
 const created=await share('POST',plan,teacher);assert.equal(created.status,200);
 const {id}=created.data;
 const read=id=>share('GET',undefined,{},'?id='+id);
 const good=await read(id);
 assert.equal(good.status,200);assert.equal(good.headers['cache-control'],'private, max-age=300');assert.equal(good.headers['x-robots-tag'],'noindex, nofollow');
 assert.deepEqual(Object.keys(good.data.plan).sort(),['advisor','date','note','student_name','subjects']);
 assert.deepEqual(Object.keys(good.data.plan.subjects[0]).sort(),['abilities','current_total','full_mark','is_grade_subject','radar_title','stages','subject','target_display','target_eligible','target_short','teacher','weak_items']);
 assert(!/student_no|student_id|PRIVATE|scores|tiers|rates|另一位|136|138|receipt/.test(good.text));
 assert.equal(good.data.plan.student_name,'合同学');
 assert.equal((await instance('cloud-state',b)('GET',undefined,{cookie:'__Host-baofen='+id})).status,401);
 b.reads=[];
 for(const invalid of ['abc','jh'+'0'.repeat(30),id.slice(0,-1)+(id.endsWith('a')?'b':'a')])assert((await read(invalid)).status>=400);
 now+=30*86400000;assert.equal((await read(id)).status,410);
 assert.equal(b.reads.length,0);
});
test('share writes capped across isolates',async()=>{
 const b=store(),share=instance('share-plan',b);
 for(let i=0;i<60;i++)assert.equal((await share('POST',plan,teacher)).status,200);
 assert.equal((await instance('share-plan',b)('POST',plan,teacher)).status,429);
});
test('V3.22 byte accounting: 50-byte head, unchanged poll and cold event replay, no full snapshot',async()=>{
 const db=data(),b=store(db),query='?since=123&delta=1&ev=1';
 const cold=()=>instance('cloud-state',b);
 assert.equal((await cold()('GET',undefined,teacher)).status,200);
 assert.equal(Buffer.byteLength(JSON.stringify(b.entries.get('head-v1.json'))),50);
 b.reads=[];assert((await cold()('GET',undefined,teacher,query)).data.unchanged);
 assert.equal(b.bytes,50);assert.deepEqual(b.reads.map(r=>r[0]),['head-v1.json','changes-v2/124.json']);
 const row=db.students.autumn_2026_12_math_1[0];
 const put=await cold()('POST',{action:'upsert_student',paper_id:row.paper_id,student:{...row,confirmed_target:98},base_student:row},teacher);
 assert.equal(put.status,200);b.reads=[];
 const delta=await cold()('GET',undefined,teacher,query);
 assert.equal(delta.data.events[0].student.confirmed_target,98);
 assert.equal(delta.data.version,124);assert(!delta.data.db);assert(!b.reads.some(([k])=>k==='shared_db_v1.json'));
 console.log('Simulated storage bytes unchanged=50; delta='+b.bytes+'; reads='+JSON.stringify(b.reads));
});
