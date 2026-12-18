function cookie(value,age) {
  return {"Set-Cookie":COOKIE+"="+value+"; Max-Age="+age+"; HttpOnly; Secure; SameSite=Strict; Path=/"};
}
async function matchPassword(password,encoded){
  const m=/^pbkdf2-sha256\$([1-9]\d{4,5})\$([a-f0-9]{32})\$([a-f0-9]{64})$/.exec(encoded);
  const iters=m?Number(m[1]):0;
  if(!m||iters<20000||iters>600000) rejectRequest(503,"请配置两级登录口令");
  const raw=await crypto.subtle.importKey("raw",utf8.encode(password),"PBKDF2",false,["deriveBits"]);
  const bits=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:unhex(m[2]),iterations:iters},raw,256);
  const a=new Uint8Array(bits),b=unhex(m[3]);
  let diff=0;
  for(let i=0;i<32;i++)diff|=a[i]^b[i];
  return diff===0;
}
export async function onRequest(ctx) {
  const req=ctx.request, path=new URL(req.url).pathname;
  try {
    checkOrigin(req);
    if(req.method==="OPTIONS")return jsonResp({ok:true});
    if(req.method==="GET" && ["/api/auth","/api/auth/me"].includes(path)){
      const {role,expires}=await requireStaff(ctx);
      return jsonResp({ok:true,role,expires,presets:EDGE_RULE_PRESETS});
    }
    if(req.method!=="POST" || !["/api/auth/login","/api/auth/logout"].includes(path))return jsonResp({ok:false},405);
    verifyWriteOrigin(ctx);
    const body=parseBody(await limitedBody(req,2048));
    if(path.endsWith("/logout"))return jsonResp({ok:true},200,cookie("",0));
    const ip=req.eo?.clientIp || req.headers.get("eo-connecting-ip");
    if(typeof ip!=="string"||!ip)rejectRequest(503,"无法识别客户端地址");
    const rawPass=typeof body?.password==="string"?body.password.trim():"";
    if(!rawPass||rawPass.length>256)rejectRequest(400,"请输入登录口令");
    const p=/^[a-z0-9_-]{1,16}$/i.test(rawPass)?rawPass.toLowerCase():rawPass;
    const commit=await limitState(ctx,"login",ip);
    const [teacher,leader]=await Promise.all(["BAOFEN_TEACHER_PASS_HASH","BAOFEN_LEADER_PASS_HASH"].map(k=>matchPassword(p,setting(ctx,k))));
    if(teacher && leader) rejectRequest(503,"两级口令必须不同");
    await commit(teacher||leader);
    if(!teacher&&!leader)rejectRequest(401,"口令不正确");
    const role=leader?"leader":"teacher", expires=Math.floor(Date.now()/1000)+SESSION_SECONDS;
    const value=["v1",role,expires,randomHex(16)].join(".");
    return jsonResp({ok:true,role,expires,presets:EDGE_RULE_PRESETS},200,cookie(value+"."+await sign(ctx,"session:"+value),SESSION_SECONDS));
  } catch(err){
    return jsonResp({ok:false,detail:err.status?err.message:"认证服务暂不可用"},err.status||503,
      err.status===429?{"Retry-After":"900"}:{});
  }
}
