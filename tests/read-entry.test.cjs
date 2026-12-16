const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const {webcrypto} = require("node:crypto");
const read = f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8");

test("manual entry caps whole and fractional scores while preserving blanks, zero and partial decimals",()=>{
  const src=read("static/app.js");
  const normalize=vm.runInNewContext(src.slice(src.indexOf("function normalizeEntryScore"),src.indexOf("function stepScore"))+"\nnormalizeEntryScore");
  for(const [raw,expected] of [["101.5","4.5"],["4.51","4.5"],["0.","0."],["0.5","0.5"],["0","0"],["",""],["-1","-1"],["NaN","NaN"]]){
    const input={value:raw,dataset:{full:"4.5"}};
    normalize(input);
    assert.equal(input.value,expected);
  }
});

test("compact snapshot uses only exact local matches, preserves edits and falls back to ordinary JSON",async()=>{
  const paper={id:"summer_demo",questions:["Q".repeat(400)]};
  const seed={papers:[paper],syllabuses:["A".repeat(900)],students:{summer_demo:[{name:"example",note:"B".repeat(350)}]}};
  const env={crypto:webcrypto,TextEncoder,Uint8Array,Response,window:{__OFFLINE_DB__:seed}};
  const client=read("offline_runtime.js"),api=read("edge-functions/api/cloud-state.js");
  const context=vm.createContext(env);
  const [index,expand]=vm.runInContext(client.slice(client.indexOf("  let partIndex;"),client.indexOf("  async function fetchCloudJSON"))+"\n[seedParts,expandState]",context);
  const respond=vm.runInContext(api.slice(api.indexOf("function jsonResp("),api.indexOf("// BEGIN EDGE ACCESS CHECKS"))+
     api.slice(api.indexOf("async function stateResponse("),api.indexOf("export async function onRequest("))+"\nstateResponse",context);
  const known=await index();
  const req=new Request("https://fixture.invalid/",{headers:{"X-Baofen-Parts":[...known.keys()].join(",")}});
  const result={db:structuredClone(seed),version:42};
  result.db.students.summer_demo[0].note="changed";
  const data=await(await respond(result,req,Date.now())).json();
  assert.equal(data.refs.length,2);
  assert.equal(data.packed.students.summer_demo[0].note,"changed");
  assert.throws(()=>expand(structuredClone(data),new Map()));
  seed.papers[0].questions[0]="local change";
  assert.deepEqual(JSON.parse(JSON.stringify(expand(data,known))),result);
  assert.deepEqual(await(await respond(result,new Request(req.url),Date.now())).json(),result);
});
