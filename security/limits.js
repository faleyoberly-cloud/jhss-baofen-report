// Separate namespaced, immutable rate receipts. onlyIfNew serializes competing isolates.
// The pointer is a hint only. Even if it regresses the next conditional write cannot skip a receipt.
async function limitState(ctx,scope,identity) {
  const key="guard-v1/"+scope+"/"+await sign(ctx,"limit:"+scope+":"+identity)+"/";
  const store=getStrongStore(ctx), opts={type:"json",consistency:"strong"};
  const pointer=key+"head.json";
  let row=await store.get(pointer,opts) || {seq:0,n:0,until:0};
  const next=()=>key+(row.seq+1)+".json";
  async function refresh(){
    for(let i=0;i<12;i++){
      const saved=await store.get(next(),opts);
      if(!saved)return;
      row=saved;
    }
    rejectRequest(429,"访问频繁，请稍后重试");
  }
  await refresh();
  function check(){
    if(row.until>Date.now() && row.n>=(scope==="login"?5:60))
      rejectRequest(429,scope==="login"?"登录尝试过多，已锁定 15 分钟":"分享过于频繁，请稍后再试");
  }
  check();
  return async success=>{
    for(let tryNo=0;tryNo<12;tryNo++){
      check();
      const now=Date.now(), login=scope==="login";
      const n=login && success ? 0 : (row.until>now ? row.n:0)+1;
      const until=login ? now+900000 : row.until>now ? row.until : now+60000;
      const receipt={seq:row.seq+1,n,until};
      try {await store.setJSON(next(),receipt,{onlyIfNew:true,cacheControl:"no-store"});}
      catch(err){if(err.code!=="PRECONDITION_FAILED")throw err;await refresh();continue;}
      row=receipt;
      await store.setJSON(pointer,row,{cacheControl:"no-store"});
      if(login)check();
      return;
    }
    rejectRequest(429,"请求过多");
  };
}
