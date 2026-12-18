// Injected into each standalone handler by security/sync.py. No ambient process credentials.
const SITE = "https://baofen.jhss.vip";
const COOKIE = "__Host-baofen";
const SESSION_SECONDS = 604800;
const utf8 = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
const randomHex = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const unhex = s => Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
const setting = (ctx,key) => typeof ctx.env?.[key]==="string" ? ctx.env[key].trim() : "";
function rejectRequest(status,message,code) { throw Object.assign(new Error(message),{status,code}); }
const policyHeaders = {
  "Strict-Transport-Security":"max-age=31536000; includeSubDomains",
  "X-Content-Type-Options":"nosniff", "X-Frame-Options":"SAMEORIGIN",
  "Referrer-Policy":"no-referrer", "Permissions-Policy":"camera=(), microphone=(), geolocation=()",
  "X-Robots-Tag":"noindex, nofollow",
  "Content-Security-Policy":"default-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'none'"
};
function jsonResp(obj,status=200,extra={}) {
  return new Response(JSON.stringify(obj),{status,headers:{
    ...policyHeaders,"Content-Type":"application/json; charset=utf-8","Cache-Control":"private, no-store",
    "Access-Control-Allow-Origin":SITE,"Access-Control-Allow-Credentials":"true",
    "Access-Control-Allow-Methods":"GET, POST, PUT, OPTIONS",
    "Access-Control-Allow-Headers":"Content-Type, X-Requested-With, X-Baofen-Parts, X-Baofen-Version",
    "Vary":"Origin, Cookie",...extra
  }});
}
function checkOrigin(req) {
  const origin=req.headers.get("origin");
  if (new URL(req.url).origin!==SITE || (origin!==null && origin!==SITE) || req.headers.get("sec-fetch-site")==="cross-site")
    rejectRequest(403,"请求来源无效");
}
function verifyWriteOrigin({request:req}) {
  checkOrigin(req);
  if (["GET","HEAD","OPTIONS"].includes(req.method)) return;
  const h=req.headers;
  let origin=h.get("origin");
  if (origin===null) { try {origin=new URL(h.get("referer")).origin;}catch(_){} }
  if (origin!==SITE || h.get("x-requested-with")!=="JHSS-Baofen") rejectRequest(403,"请从本站提交");
  if (!/^application\/json(?:\s*;|$)/i.test(h.get("content-type")||"")) rejectRequest(415,"需要 JSON 请求");
}
function signingKey(ctx) {
  const s=setting(ctx,"BAOFEN_SESSION_SECRET");
  if (!/^[a-f0-9]{64}$/.test(s)) rejectRequest(503,"会话密钥尚未配置");
  return s;
}
async function macKey(key,usage) {
  return crypto.subtle.importKey("raw",utf8.encode(key),{name:"HMAC",hash:"SHA-256"},false,[usage]);
}
async function sign(ctx,message) {
  return hex(await crypto.subtle.sign("HMAC",await macKey(signingKey(ctx),"sign"),utf8.encode(message)));
}
// Delegate MAC comparison to the native WebCrypto implementation. Never compare hex MACs as strings.
async function timingSafeEqual(secret,input,sig) {
  if (!/^[a-f0-9]{64}$/.test(sig)) return false;
  return crypto.subtle.verify("HMAC",await macKey(secret,"verify"),unhex(sig),input);
}
async function requireStaff(ctx,leader=false) {
  const token=(ctx.request.headers.get("cookie")||"").split(/;\s*/).find(t=>t.startsWith(COOKIE+"="))?.slice(COOKIE.length+1);
  const m=/^v1\.(teacher|leader)\.(\d{10})\.([0-9a-f]{32})\.([a-f0-9]{64})$/.exec(token||"");
  const now=Math.floor(Date.now()/1000);
  if (!m || +m[2]<=now || +m[2]>now+SESSION_SECONDS ||
      !await timingSafeEqual(signingKey(ctx),utf8.encode("session:"+token.slice(0,-65)),m[4]))
    rejectRequest(401,"请登录教师工作台");
  checkOrigin(ctx.request);
  if (leader && m[1]!=="leader") rejectRequest(403,"此操作仅限组长");
  return {role:m[1],expires:+m[2],sid:m[3]};
}
async function limitedBody(request,maxBytes) {
  const cl=Number(request.headers.get("content-length"));
  if (Number.isFinite(cl) && cl>maxBytes) rejectRequest(413,"请求体过大");
  if (Number.isFinite(cl) && cl>0 && typeof request.arrayBuffer==="function") {
    const ab=await request.arrayBuffer();
    if (ab.byteLength>maxBytes) rejectRequest(413,"请求体过大");
    if (ab.byteLength===0) rejectRequest(400,"缺少请求体");
    return new Uint8Array(ab);
  }
  const reader=request.body?.getReader?.();
  if (!reader) {
    if (typeof request.arrayBuffer==="function") {
      const ab=await request.arrayBuffer();
      if (ab.byteLength>maxBytes) rejectRequest(413,"请求体过大");
      if (ab.byteLength===0) rejectRequest(400,"缺少请求体");
      return new Uint8Array(ab);
    }
    rejectRequest(400,"缺少请求体");
  }
  const chunks=[]; let length=0;
  try {
    while(true){
      const {value,done}=await reader.read();
      if(done) break;
      const view=value instanceof Uint8Array ? value
        : ArrayBuffer.isView(value) ? new Uint8Array(value.buffer,value.byteOffset,value.byteLength)
        : value instanceof ArrayBuffer ? new Uint8Array(value)
        : utf8.encode(String(value));
      length+=view.byteLength;
      if(length>maxBytes){await reader.cancel();rejectRequest(413,"请求体过大");}
      chunks.push(view);
    }
  } finally {reader.releaseLock();}
  if(length===0) rejectRequest(400,"缺少请求体");
  const bytes=new Uint8Array(length); let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  return bytes;
}
function parseBody(bytes) {
  let body;
  try {body=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));}
  catch(_){rejectRequest(400,"需要有效的 UTF-8 JSON 请求体");}
  function visit(v,depth) {
    if(typeof v==="number"&&!Number.isFinite(v)) rejectRequest(400,"数值越界");
    if(!v || typeof v!=="object")return;
    if(depth>24)rejectRequest(400,"数据嵌套过深");
    for(const key of Object.keys(v)){
      if(["__proto__","prototype","constructor"].includes(key))rejectRequest(400,"不支持的字段");
      visit(v[key],depth+1);
    }
  }
  visit(body,1);
  return body;
}
