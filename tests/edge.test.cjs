// Local-only cross-stack fixtures. No credentials, students, or state are loaded from a real deployment.
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {webcrypto,createHmac}=require("node:crypto"),{spawnSync}=require("node:child_process");
const root=path.join(__dirname,".."),read=name=>fs.readFileSync(path.join(root,name),"utf8");
const rules=JSON.parse(read("data/rules.json"));
const {site,env:fixtureEnv,session}=require("./session-fixture.cjs");
const staff=session("teacher"),admin=session("leader");
const stateKey="shared_db_v1.json",copy=structuredClone;
function localStore() {
  const entries=new Map([[stateKey,{version:1,papers:[],rules:copy(rules),students:{},rules_calibration_version:1}]]); let reads=0,conflicts=0;
  return {entries,get reads(){return reads},get conflicts(){return conflicts},async get(k,opt){assert.equal(opt.consistency,"strong");reads++;return copy(entries.get(k)||null)},
    async setJSON(k,v,opt){await new Promise(r=>setTimeout(r,2));if(opt.onlyIfNew && entries.has(k)){conflicts++;throw Object.assign(Error("already committed"),{code:"PRECONDITION_FAILED"})}entries.set(k,copy(v))}};
}
function handler(name,store) {
  const source=read("edge-functions/api/"+name+".js").replace("export async function onRequest","async function onRequest");
  const f=vm.runInNewContext(source+"\ngetStrongStore=()=>fixtureStore;onRequest",{fixtureStore:store,Request,Response,Headers,URL,URLSearchParams,Uint8Array,TextDecoder,TextEncoder,crypto:webcrypto,structuredClone,setTimeout,console});
  return async(method,search="",body,headers={},env=fixtureEnv)=>{
    const raw=typeof body==="string"?body:JSON.stringify(body);
    if(headers===signedWebhook) headers=signature(body);
    const response=await f({env,request:new Request(site+"/api/"+name+search,{method,body:raw,headers}),waitUntil(p){p.catch(()=>{})}});
    return {status:response.status,headers:response.headers,data:await response.json()};
  };
}
const sample={workOrderId:"order-one",student:{studentName:"合成学生",studentNo:"SYNTH-1"},productLineId:"350848578677248000",gradeId:"910000000000000002",subjectId:"910000000000000082",subjectName:"数学",evaluationType:"STAGE",validity:"VALID",reviewStatus:"COMPLETED",examMonth:"2026-12",paperId:"fixture-12",paperName:"合成阶段考",reviewedAt:"2026-12-05T09:00:00+08:00",questionScores:[{displayNo:"1",questionId:"qa",fullScore:100,earnedScore:55,difficulty:"EASY",tag:"合成待核对"}]};
const signedWebhook=Symbol("signed webhook");
function signature(body){const t=String(Math.floor(Date.now()/1000)),raw=JSON.stringify(body);return {"X-JHSS-Timestamp":t,"X-JHSS-Signature":createHmac("sha256",fixtureEnv.JHSS_MP_HMAC_SECRET).update(t+"."+raw).digest("hex")};}
test("trusted roles and signature are checked before reading storage",async()=>{
 const s=localStore(),push=handler("middle-platform-sync",s),cloud=handler("cloud-state",s),share=handler("share-plan",s);
 assert.equal((await push("POST","",sample,{},{})).status,503);
 assert.equal((await push("GET","?op=config")).status,401);assert.equal((await cloud("GET")).status,401);
 assert.equal((await push("PUT","?op=config",{enabled:true},staff)).status,403);assert.equal((await share("POST","",{},{})).status,401);
 assert.equal((await cloud("POST","",{action:"update_rules",rules},staff)).status,403);
 assert.equal((await cloud("GET","?op=backup",undefined,staff)).status,403);
 assert.equal((await cloud("POST","",{action:"set_security"},{...admin,origin:"https://different.invalid"})).status,403);
 assert.equal((await push("POST","",sample,{Authorization:"Bearer ignored","X-JHSS-Timestamp":"incomplete"})).status,401);assert.equal(s.reads,0);
 const got=await push("POST","",sample,signature(sample));assert.equal(got.status,200,JSON.stringify(got.data));assert.equal(got.data.auth_mode,"hmac_sha256");
});
test("family share reads a bounded independent projection, expires and uses only-if-new",async()=>{
 const s=localStore(),share=handler("share-plan",s);const payload={student_name:"合成学生",student_no:"NOT-PUBLIC",subjects:[{subject:"数学",target_display:"参考 70",scores:{q1:66},abilities:[{name:"运算",score100:66,studentNo:"NOT-PUBLIC"}]}]};
 const created=await share("POST","",payload,staff);assert.equal(created.status,200);assert.match(created.data.id,/^jh[0-9a-f]{32}\.\d{13}\.[0-9a-f]{64}$/);assert.equal(created.data.url,"./share.html?share="+created.data.id);
 const get=()=>share("GET","?id="+created.data.id);const got=await get();assert.equal(got.status,200);assert.match(got.headers.get("cache-control"),/^private, max-age=300$/);assert(!JSON.stringify(got.data).includes("NOT-PUBLIC"));assert(!JSON.stringify(got.data).includes('"scores"'));
 s.entries.get("shares/"+created.data.id+".json").expires_at=new Date(0).toISOString();assert.equal((await get()).status,410);
 assert.equal((await share("GET","?id=jh0000000000")).status,410);
});
test("work-order retries preserve independent records and recompute admission against the winning journal",async()=>{
 const store=localStore(),push=handler("middle-platform-sync",store),cloud=handler("cloud-state",store);
 const send=r=>push("POST","",r,signedWebhook);
 const first=await send(sample);assert.equal(first.status,200,JSON.stringify(first.data));assert.equal(first.data.guarantee_calc.eligible,false);assert(!first.data.report_preview_url.includes("studentId="));
 const count=store.entries.size;
 assert.equal((await send(sample)).data.status,"duplicate");assert.equal(store.entries.size,count);
 const revised=copy(sample);revised.reviewedAt="2026-12-06T01:00:00Z";revised.questionScores[0].earnedScore=56;assert.equal((await send(revised)).data.status,"updated");
 assert.equal((await send(sample)).data.reason_code,"STALE_REVISION");const conflict=copy(revised);conflict.questionScores[0].earnedScore=58;assert.equal((await send(conflict)).status,409);
 const pair=await Promise.all([send({...sample,workOrderId:"S2"}),send({...sample,workOrderId:"S3"})]);assert(pair.every(r=>r.status===200));assert(store.conflicts>0);
 const db=(await cloud("GET","",undefined,staff)).data.db;assert.equal(db.students["mp_fixture-12"].length,3);
 assert.equal((await push("GET","?op=lookup&studentNo=SYNTH-1",undefined,staff)).status,409);
 assert.equal((await push("GET","?op=lookup&workOrderId=S2&studentNo=none",undefined,staff)).data.found,false);
 const bad={...sample,workOrderId:"S4",subjectId:910000000000000080};assert.equal((await send(bad)).status,400);
 const inactive={...sample,workOrderId:"S4",examMonth:"2026-11"};assert.equal((await send(inactive)).data.reason_code,"MONTH_NOT_ALLOWED");
 const config=await push("GET","?op=config",undefined,staff);assert(config.data.recent_logs.length>0);assert(!config.data.recent_logs.some(r=>"student_name" in r||"student_no" in r));
});
test("Python and Edge calculate the same response for a synthetic accepted work order",async()=>{
 const py=spawnSync(process.env.PYTHON||"python3",["-B","-c",`import json,sys
from engine import DEFAULT_RULES
from middle_platform_integration import ingest_work_order
db={"papers":[],"students":{},"rules":DEFAULT_RULES}
record=json.load(sys.stdin)
print(json.dumps(ingest_work_order(db,record,{}),ensure_ascii=False))`],{cwd:root,input:JSON.stringify(sample),encoding:"utf8"});
 assert.equal(py.status,0,py.stderr);const native=JSON.parse(py.stdout);
 const edge=(await handler("middle-platform-sync",localStore())("POST","",sample,signature(sample))).data;
 for(const key of ["status","admitted","subject","detected_month","student_id","paper_id","work_order_id","matched_questions","total_questions","report_preview_url","guarantee_calc"])assert.deepEqual(edge[key],native[key],key);
});

// Each case starts with an empty SQLite database and an independent in-memory Blob.
// Both real HTTP handlers receive the same generated records. All identifiers below are fixtures.
const cases=[];
function contract(name,mods,expected,config={}) {
  const changes=Array.isArray(mods)?mods:[mods];
  const records=changes.map(change=>({...copy(sample),...change}));
  cases.push({name,records,expected:Array.isArray(expected)?expected:[expected],config});
}
const pointsItem=(full,earned)=>[{displayNo:"1",questionId:"qa",fullScore:full,earnedScore:earned}];
contract("accepted baseline",{},"imported");
for (const [name,changes,code] of [
  ["product ID",{productLineId:"other"},"PRODUCT_LINE_MISMATCH"],
  ["missing product with matching name",{productLineId:null,productLineName:"高中私塾"},"PRODUCT_LINE_MISSING"],
  ["assessment scene",{evaluationType:"MOCK"},"EVALUATION_TYPE_MISMATCH"],
  ["grade ID",{gradeId:"other"},"GRADE_MISMATCH"],
  ["missing grade with matching name",{gradeId:null,gradeName:"高三"},"GRADE_MISSING"],
  ["review incomplete",{reviewStatus:"PENDING"},"REVIEW_STATUS_NOT_COMPLETED"],
  ["invalidated",{validity:" invalid "},"VALIDITY_INVALID"],
  ["malformed validity",{validity:{bad:true}},"VALIDITY_INVALID"],
  ["subject ID",{subjectId:"other"},"SUBJECT_NOT_SUPPORTED"],
  ["subject name only",{subjectId:null,subjectName:"数学"},"SUBJECT_NOT_SUPPORTED"],
  ["month outside allowlist",{examMonth:"2026-11"},"MONTH_NOT_ALLOWED"],
  ["review time is not exam month",{examMonth:null},"MONTH_UNDETECTED"],
  ["explicit malformed month prevents fallback",{examMonth:"2026-12-02",examTime:"2026-12-02"},"MONTH_UNDETECTED"],
  ["exam time beats permitted title",{examMonth:null,examTime:"2026-11-23",paperName:"2026.12 合成卷"},"MONTH_NOT_ALLOWED"],
]) contract(name,changes,code);
contract("missing legacy validity",{validity:null},"imported");
contract("other validity enum",{validity:"LEGACY_OK"},"imported");
contract("month gate with legacy ID and relaxed config",{examMonth:"2026-11"},"MONTH_NOT_ALLOWED",{strict_month_filter:false,allowed_paper_ids:[sample.paperId]});
contract("unknown month with allowed exam ID",{examMonth:null,examId:"fixture-exam"},"MONTH_UNDETECTED",{strict_month_filter:false,allowed_exam_ids:["fixture-exam"]});
contract("disabled writes",{},"SYNC_DISABLED",{enabled:false});
contract("empty month allowlist",{},"MONTH_NOT_ALLOWED",{allowed_months:[]});
contract("explicit month before title and date",{paperName:"2026年11月合成卷",examTime:"2026-11-18"},"imported");
contract("title overrides creation time",{examMonth:null,paperName:"2026年12月合成卷",createTime:"2026-11-18"},"imported");
contract("creation time fallback",{examMonth:null,createTime:"2026-12-18"},"imported");
contract("manual mapping required",{},"PAPER_NOT_MAPPED",{auto_create_paper:false});
contract("safe string external identifiers",{workOrderId:"9007199254740993123",paperId:"合成 / 外部卷 123"},"imported");
contract("unsafe JSON number",{workOrderId:Number.MAX_SAFE_INTEGER+1},400);
contract("wrong declared full",{fullScore:101},400);
contract("zero declared full",{fullScore:0},400);
contract("score overflow",{questionScores:pointsItem(100,101)},400);
contract("boolean score",{questionScores:pointsItem(100,false)},400);
contract("nested blank scores",{questionScores:[{displayNo:"1",difficulty:"HARD",blanks:[{displayNo:"1(1)",questionId:"a",earnedScore:20,fullScore:25},{displayNo:"1(2)",questionId:"b",earnedScore:35,fullScore:75}]}]},"imported");
contract("fallback paper with no external ID",{paperId:null},"imported");
const newer={reviewedAt:"2026-12-07T09:00:00+08:00",questionScores:pointsItem(100,60)};
contract("monotonic revisions",[{}, {}, newer, {}, {...newer,questionScores:pointsItem(100,61)}],["imported","duplicate","updated","STALE_REVISION",409]);
contract("same student number distinct work orders",[{}, {workOrderId:"synthetic-two"}],["imported","imported"]);
contract("changed student number",[{}, {...newer,student:{studentNo:"OTHER",studentName:"合成学生"}}],["imported",409]);
contract("wrong total on an existing paper",[{}, {workOrderId:"second",fullScore:99}],["imported",400]);
contract("different question with same printed number",[{}, {workOrderId:"second",questionScores:[{...sample.questionScores[0],questionId:"different"}]}],["imported",400]);

function compareOutcomes(edge,native,expected,name) {
  assert.equal(edge.status,native.status,name+" HTTP status");
  if (typeof expected==="number") return assert.equal(edge.status,expected,name);
  assert.equal(edge.status,200,name);
  for (const row of [edge.data,native.data]) assert.equal(row.reason_code || row.status,expected,name);
  const publicFields=["status","admitted","reason_code","subject","detected_month","paper_id","student_id","matched_questions","total_questions","guarantee_calc","report_preview_url"];
  if(edge.data.admitted) publicFields.push("month_source");
  for(const key of publicFields)assert.deepEqual(edge.data[key],native.data[key],`${name} / ${key}`);
}
test("synthetic HTTP contract parity across all six gates and source revisions",async t=>{
  const py=spawnSync(process.env.PYTHON||"python3",["-B",path.join(__dirname,"edge_native_contract.py")],{cwd:root,input:JSON.stringify(cases),encoding:"utf8",maxBuffer:4000000});
  assert.equal(py.status,0,py.stderr);const native=JSON.parse(py.stdout);
  for (const [i,recordCase] of cases.entries()) await t.test(recordCase.name,async()=>{
    const store=localStore(),edge=handler("middle-platform-sync",store);
    if(Object.keys(recordCase.config).length) assert.equal((await edge("PUT","?op=config",recordCase.config,admin)).status,200);
    for (const [j,record] of recordCase.records.entries()) {
      const reply=await edge("POST","",record,signedWebhook);
      compareOutcomes(reply,native[i][j],recordCase.expected[j],recordCase.name);
    }
  });
});

test("teacher correction survives a duplicate delivery and a subsequent source revision preserves teacher notes",async()=>{
  const store=localStore(),push=handler("middle-platform-sync",store),cloud=handler("cloud-state",store);
  const send=record=>push("POST","",record,signedWebhook);
  const initial=await send(sample);
  const pid=initial.data.paper_id,sid=initial.data.student_id;
  const entered=(await cloud("GET","",undefined,staff)).data.db.students[pid][0];
  const revised={id:sid,paper_id:pid,name:entered.name,class_name:"",class_type:"领航",scores:{q1:81},note:"合成教师备注",contract_score:78};
  const saved=await cloud("POST","",{action:"upsert_student",paper_id:pid,score_schema:2,student:revised},staff);
  assert.equal(saved.status,200,JSON.stringify(saved.data.detail));
  const count=store.entries.size, replay=await send(sample);
  assert.equal(replay.data.status,"duplicate");assert.equal(store.entries.size,count);
  assert.equal(replay.data.guarantee_calc.current_total,81);
  const lookup=await push("GET","?op=lookup&workOrderId=order-one",undefined,staff);
  assert.equal(lookup.data.current_total,81);assert(!("student_name" in lookup.data));
  assert.equal((await send({...sample,...newer})).data.status,"updated");
  const stored=(await cloud("GET","",undefined,staff)).data.db.students[pid][0];
  assert.equal(stored.note,revised.note);assert.equal(stored.contract_score,78);assert.equal(stored.scores.q1,60);
});

test("conditional conflict rechecks an admin gate before committing a work order",async()=>{
  const store=localStore(),push=handler("middle-platform-sync",store),cloud=handler("cloud-state",store);
  const set=store.setJSON.bind(store);
  let gateClosed=false;
  store.setJSON=async function(key,record,options){
    if(!gateClosed && record.event?.action==="mp_upsert_work_order") {
      gateClosed=true;
      const result=await push("PUT","?op=config",{enabled:false},admin);
      assert.equal(result.status,200);
    }
    return set(key,record,options);
  };
  const response=await push("POST","",sample,signedWebhook);
  assert.equal(response.data.reason_code,"SYNC_DISABLED");assert.equal(store.conflicts,1);
  const state=(await cloud("GET","",undefined,staff)).data.db;
  assert.equal(state.mp_config.enabled,false);assert.equal(state.papers.length,0);assert.equal(Object.keys(state.students).length,0);
});

test("batch handles each record atomically and retry completes an interrupted storage write",async()=>{
  const store=localStore(),push=handler("middle-platform-sync",store),cloud=handler("cloud-state",store),set=store.setJSON.bind(store);
  let interrupted=false;
  store.setJSON=async(key,value,options)=>{
    if (!interrupted && value.event?.student?.mp_work_order_id==="fixture-incomplete") {interrupted=true;throw Error("synthetic interrupted write");}
    return set(key,value,options);
  };
  const interruptedRecord={...sample,workOrderId:"fixture-incomplete"};
  const batch=()=>push("POST","?op=batch",{records:[sample,interruptedRecord,{...sample,workOrderId:"fixture-skipped",examMonth:"2026-11"}]},signedWebhook);
  const first=await batch();assert.equal(first.data.summary.imported,1);assert.equal(first.data.summary.errors,1);assert.equal(first.data.summary.skipped,1);
  const partial=(await cloud("GET","",undefined,staff)).data.db;
  assert.equal(partial.students["mp_fixture-12"].length,1);
  const retry=await batch();assert.equal(retry.data.summary.imported,1);assert.equal(retry.data.summary.duplicate,1);assert.equal(retry.data.summary.errors,0);
  const complete=(await cloud("GET","",undefined,staff)).data.db;assert.equal(complete.students["mp_fixture-12"].length,2);
});

test("a bad family base is rejected before any snapshot is stored; malformed saved metadata expires",async()=>{
  const store=localStore(),share=handler("share-plan",store),payload={student_name:"合成学生",subjects:[{subject:"物理"}]};
  const count=store.entries.size;
  const invalid=await share("POST","",payload,staff,{...fixtureEnv,JHSS_SHARE_BASE_URL:"relative-value"});
  assert.equal(invalid.status,503);assert.equal(store.entries.size,count);
  assert.equal((await share("POST","",payload,staff,{...fixtureEnv,JHSS_SHARE_BASE_URL:"https://family.invalid/baofen"})).status,503);
  const created=await share("POST","",payload,staff,{...fixtureEnv,JHSS_SHARE_BASE_URL:site});
  assert.equal(created.status,200);assert.match(created.data.url,/^\.\/share\.html\?share=jh/);
  const id=created.data.id,key="shares/"+id+".json",saved=store.entries.get(key);
  for (const patch of [{id:"other"},{version:1},{created_at:new Date(Date.now()+600000).toISOString()},{expires_at:new Date(Date.now()+31*86400000).toISOString()}]) {
    store.entries.set(key,{...saved,...patch});
    assert.equal((await share("GET","?id="+id)).status,410);
  }
});

test("retired edit passcodes have no effect on staff roles or leader locks",async()=>{
  const store=localStore(), cloud=handler("cloud-state",store);
  const db=store.entries.get(stateKey);
  db.security={salt:"legacy",hash:"legacy"};
  db.leader_locked=true;
  db.papers.push({id:"custom_fixture",name:"模拟",built_in:false,questions:[]});
  db.students.custom_fixture=[];
  const current=await cloud("GET","",undefined,staff);
  assert.equal(current.data.db.protected,false);
  assert.equal(current.data.db.leader_locked,true);
  const remove={action:"delete_paper",paper_id:"custom_fixture"};
  assert.equal((await cloud("POST","",remove,staff)).status,403);
  const done=await cloud("POST","",remove,admin);
  assert.equal(done.status,200);
  assert.equal(done.data.db.leader_locked,true);
  assert.deepEqual(done.data.db.papers,[]);
  assert.equal((await cloud("POST","",{action:"set_leader_lock",locked:false},staff)).status,403);
  assert.ok([400,404].includes((await cloud("POST","",{action:"set_security",enabled:true},admin)).status));
});
