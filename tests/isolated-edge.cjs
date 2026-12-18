// Only in-process Request objects, no sockets. Never execute the production storage SDK.
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const {webcrypto,pbkdf2Sync,randomBytes}=require("node:crypto");
const {site,env,writes,session}=require('./session-fixture.cjs');
const root=path.resolve(process.env.BUNDLE || path.join(__dirname,'..'));
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const passwords={};
for (const role of ["teacher","leader"]) {
  const salt=randomBytes(16);
  passwords[role]=randomBytes(24).toString('hex');
  env["BAOFEN_"+role.toUpperCase()+"_PASS_HASH"]=["pbkdf2-sha256",600000,salt.toString('hex'),pbkdf2Sync(passwords[role],salt,600000,32,"sha256").toString('hex')].join('$');
}
function store(db) {
  const entries=new Map(db?[["shared_db_v1.json",structuredClone(db)]]:[]);
  return {entries,reads:[],written:[],get bytes(){return this.reads.reduce((a,b)=>a+b[1],0)},
    async get(key){
      const value=entries.get(key)??null;
      this.reads.push([key,value?Buffer.byteLength(JSON.stringify(value)):0]);
      return structuredClone(value);
    },
    async setJSON(key,value,options){
      if(options.onlyIfNew && entries.has(key))throw Object.assign(Error('occupied'),{code:"PRECONDITION_FAILED"});
      entries.set(key,structuredClone(value));this.written.push(key);
    },async delete(key){entries.delete(key)}
  };
}
function instance(name,blob,time=Date.now){
  const source=read('edge-functions/api/'+name+'.js').replace('export async function onRequest','async function onRequest');
  const fn=vm.runInNewContext(source+'\ngetStrongStore=()=>fixture;onRequest',{
    fixture:blob,Request,Response,URL,Headers,URLSearchParams,TextEncoder,TextDecoder,Uint8Array,
    crypto:webcrypto,structuredClone,setTimeout,console,Date:class extends Date{static now(){return time()}}
  });
  return async (method='GET',body,headers={},query='',environment=env,ip='192.0.2.1')=>{
    const pending=[];
    const request=new Request(site+'/api/'+name+query,{method,headers,body:typeof body==='string'?body:JSON.stringify(body)});
    request.eo={clientIp:ip};
    const r=await fn({request,env:environment,waitUntil(task){pending.push(task)}});
    await Promise.all(pending);
    const text=await r.text();
    return {status:r.status,headers:Object.fromEntries(r.headers),data:text?JSON.parse(text):null,text};
  };
}
function data(){
  const papers=require('../data/papers.json'),rules=require('../data/rules.json'),syllabuses=require('../data/syllabuses.json');
  const students=Object.fromEntries(papers.map(p=>[p.id,[]]));
  const p=papers.find(p=>p.id==="autumn_2026_12_math_1");
  for(let i=1;i<=2;i++)students[p.id].push({paper_id:p.id,id:'fake_'+i,student_no:'PRIVATE-NO-'+i,name:i===1?'合成甲':'另一位乙',class_type:'腾飞',class_name:'虚拟班',scores:Object.fromEntries(p.questions.map(q=>[q.id,Math.floor(q.score*.8)]))});
  return {papers,rules,syllabuses,students,version:123,rules_calibration_version:2,updated_at:1780000000000};
}
module.exports={site,env,session,writes,root,read,instance,store,data,passwords};
