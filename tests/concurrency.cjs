// Local loopback only. Loads the selected function with a synthetic, conditional Blob store.
// Usage: node tests/concurrency.cjs [path-to-cloud-state.js] [spread-ms]
const fs=require('node:fs'),vm=require('node:vm'),http=require('node:http'),assert=require('node:assert/strict');
const {randomBytes,webcrypto}=require('node:crypto');
const {AsyncLocalStorage}=require('node:async_hooks');
const path=require('node:path');
const source=fs.readFileSync(process.argv[2]||path.join(__dirname,'../edge-functions/api/cloud-state.js'),'utf8')
  .replace('export async function onRequest','async function onRequest');
const spread=Number(process.argv[3]||0);
const paper=require('../data/papers.json').find(p=>p.id==='autumn_2026_12_math_1');
const rules=require('../data/rules.json'), subjectId=paper.id, qid=paper.questions[0].id;
const fixture=i=>({...paper,id:'fixture_'+i,built_in:false,name:'试算卷'+i});
const papers=[paper,...Array.from({length:20},(_,i)=>fixture(i+20))];
const stateKey='shared_db_v1.json', version=77;
const students=Object.fromEntries(papers.map(p=>[p.id,[]]));
const person=(i,pid=subjectId,score=i%2?0.5:0)=>({id:'synthetic_'+i,name:'合成学生'+i,paper_id:pid,scores:{[qid]:score}});
for(let i=80;i<100;i++)students[subjectId].push(person(i,subjectId,1));
const entries=new Map([[stateKey,{version,rules,papers,students,rules_calibration_version:2}]]);
const pause=t=>new Promise(r=>setTimeout(r,t)),pending=[],metrics=new AsyncLocalStorage();
let collisions=0,late=0,peak=0;
async function io(){
 const ctx=metrics.getStore();
 if(ctx)peak=Math.max(peak,++ctx.count);
 await pause(2+2*Math.random());
}
const store={
 async get(k){await io();return structuredClone(entries.get(k)??null)},
 async list({prefix,limit}){await io();return {blobs:[...entries.keys()].filter(k=>k.startsWith(prefix)).sort().slice(0,limit).map(key=>({key}))}},
 async delete(k){await io();entries.delete(k)},
 async setJSON(k,v,o){
  await io();
  if(k===stateKey&&v.version%16===0)await pause(1450);
  if(o.onlyIfNew&&entries.has(k)){
   collisions++;throw Object.assign(Error('occupied'),{code:'PRECONDITION_FAILED'});
  }
  if(k===stateKey&&entries.get(k).version>v.version)late++;
  entries.set(k,structuredClone(v));
 }
};
const staff=randomBytes(16).toString('hex');
const script=new vm.Script(source+'\ngetStrongStore=()=>fixtureStore;onRequest');
function instance(){
 return script.runInNewContext({fixtureStore:store,Request,Response,Headers,URL,URLSearchParams,Uint8Array,TextDecoder,TextEncoder,crypto:webcrypto,structuredClone,setTimeout,console});
}
const handlers=Array.from({length:100},instance);
const server=http.createServer(async(req,res)=>{
 const chunks=[];for await(const c of req)chunks.push(c);
 const request=new Request('http://localhost/api/cloud-state',{method:'POST',body:Buffer.concat(chunks),headers:{'X-JHSS-Staff-Key':staff}});
 const response=await metrics.run({count:0},()=>handlers[+req.url.slice(1)]({
   request,env:{JHSS_STAFF_PROXY_SECRET:staff},waitUntil(p){pending.push(p)}
 }));
 res.writeHead(response.status);res.end(Buffer.from(await response.arrayBuffer()));
});
function operation(i){
 if(i<20)return {action:'add_paper',paper:fixture(i)};
 const pid=i<40?fixture(i).id:subjectId;
 const students=[person(i,pid)];
 if(i<40)return {action:'import_students',paper_id:pid,students,base_questions:paper.questions,base_students:[],base_version:version};
 if(i<60)return {action:'append_students',paper_id:pid,students};
 return {action:'upsert_student',paper_id:pid,student:students[0],base_student:i>=80?person(i,pid,1):null,create_only:i<80};
}
const stats=arr=>{const a=arr.slice().sort((x,y)=>x-y);return {count:a.length,mean_ms:Math.round(a.reduce((x,y)=>x+y,0)/a.length),p95_ms:Math.round(a[Math.ceil(.95*a.length)-1]),max_ms:Math.round(a.at(-1))}};
async function main(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const codes={},times=[],writes=[],versions=[],failed=[];
 const start=performance.now();
 await Promise.all(handlers.map(async(_,i)=>{
  const body=JSON.stringify({...operation(i),score_schema:2,request_id:randomBytes(12).toString('hex')});
  if(spread)await pause(i*spread/100);
  const t=performance.now();
  for(let attempt=0;attempt<4;attempt++){
   const t0=performance.now();
   const r=await fetch('http://127.0.0.1:'+server.address().port+'/'+i,{method:'POST',body});
   const data=await r.json();
   times.push(performance.now()-t0);codes[r.status]=(codes[r.status]||0)+1;
   if(r.ok){versions.push(data.version);writes.push(performance.now()-t);return}
   if(r.status!==409||attempt===3){failed.push([i,data.detail]);return}
   await pause((200+Math.random()*500)*2**attempt);
  }
 }));
 const wall_ms=Math.round(performance.now()-start);
 await Promise.all(pending);
 const read=async(query='')=>instance()({env:{JHSS_STAFF_PROXY_SECRET:staff},request:new Request('http://localhost/api/cloud-state'+query,{headers:{'X-JHSS-Staff-Key':staff}})});
 const cold=await(await read()).json(),db=cold.db;
 const unchanged=await(await read('?since='+cold.version)).text();
 let missing=0;
 for(let i=0;i<100;i++){
  if(i<20){if(db.papers.filter(p=>p.id===fixture(i).id).length!==1)missing++;continue}
  const rows=db.students[operation(i).paper_id].filter(s=>s.id===person(i).id);
  if(rows.length!==1||rows[0].scores[qid]!==person(i).scores[qid])missing++;
 }
 console.log(JSON.stringify({spread,wall_ms,codes,http:stats(times),writes:stats(writes),collisions,peak,late,failed,missing,version:cold.version,unique:new Set(versions).size,unchanged_bytes:Buffer.byteLength(unchanged)}));
 assert.equal(missing,0);assert.equal(cold.version,version+100);
 assert.deepEqual(versions.sort((a,b)=>a-b),Array.from({length:100},(_,i)=>version+i+1));
 assert(JSON.parse(unchanged).unchanged);
 for(let i=1;i<=100;i++)assert(entries.has('changes-v2/'+(version+i)+'.json'));
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
