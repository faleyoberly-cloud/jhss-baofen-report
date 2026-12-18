// Only mounted by the V3.23 HTTPS build. File/offline and separate Python builds have their own lifecycle.
(() => {
  const net = window.fetch.bind(window);
  const form = document.querySelector("#staffLogin");
  const message = form.querySelector("[role=status]");
  const password = form.querySelector("input");
  const submit = form.querySelector("button");
  const exit = document.querySelector("#staffLogout");
  const broadcast = "baofen:signout";
  let expired = false, expires = 0;
  function purge() {
    try {
      for (const key of Object.keys(localStorage)) {
        if (/^(?:jiahui_baofen|jhss_share_|baofen[_:-])/i.test(key) && key !== broadcast) localStorage.removeItem(key);
      }
      for(const key of Object.keys(sessionStorage)){
        if(/^(?:jiahui_baofen|jhss_share_|baofen[_:-])/i.test(key))sessionStorage.removeItem(key);
      }
    } catch (_) {}
  }
  purge();
  const share = new URLSearchParams(location.search).get("share");
  if (document.documentElement.classList.contains("family-redirect"))return;
  if (share !== null || location.hash.startsWith("#share-data=")) {
    location.replace("/share.html?share="+encodeURIComponent(share || "expired"));
    return;
  }
  function shield() {
    document.documentElement.classList.add("staff-locked");
    document.querySelectorAll("dialog[open]").forEach(el=>el.close());
    document.querySelectorAll("iframe").forEach(el=>el.remove());
    document.querySelector(".app-shell")?.remove();
    form.hidden=false;
    password.value="";
    purge();
    window.dispatchEvent(new Event("baofen:lock"));
  }
  function lock(notify=true) {
    if (expired) return;
    expired=true;
    shield();
    if(notify) {
      try {localStorage.setItem(broadcast,String(Date.now()));} catch(_){}
    }
    location.replace("/?locked=1");
  }
  window.BaofenSession={lock};
  window.addEventListener("storage",event=>{if(event.key===broadcast && expires)lock(false);});
  window.addEventListener("pageshow",event=>{if(event.persisted)location.reload();});
  window.addEventListener("pagehide",()=>{document.documentElement.classList.add("staff-locked");});
  document.addEventListener("visibilitychange",()=>{
    if(expires && document.visibilityState==="visible" && Date.now()>=expires)lock();
  });
  window.fetch=async (input,options={})=>{
    const url=new URL(typeof input==="string"?input:input.url||input,location.href);
    if(url.origin!==location.origin || !url.pathname.startsWith("/api/"))return net(input,options);
    if(expired)throw Error("会话已结束");
    const response=await net(input,options);
    if(response.status===401 && !url.pathname.startsWith("/api/auth/"))lock();
    return response;
  };
  async function auth(op,body){
    const options=body ? {method:"POST",headers:{"Content-Type":"application/json","X-Requested-With":"JHSS-Baofen"},body:JSON.stringify(body)} : {};
    const response=await net("/api/auth/"+op,{...options,cache:"no-store",credentials:"same-origin"});
    const data=await response.json().catch(()=>null);
    if(!response.ok || !data?.ok){
      if(response.status===401)purge();
      throw Error(op==="me" && response.status===401 ? "" : data?.detail||"登录服务暂不可用");
    }
    return data;
  }
  exit.addEventListener("click",async()=>{
    if(expired)return;
    expired=true;
    shield();
    message.textContent="正在退出…";
    submit.disabled=true;
    try {localStorage.setItem(broadcast,String(Date.now()));} catch(_){}
    try {await auth("logout",{});location.replace("/?locked=1");}
    catch(_){
      message.textContent="本页已锁定，尚未确认退出。请重试，或清除此站点 Cookie。";
      submit.textContent="重试退出";
      submit.disabled=false;
      password.disabled=true;
      form.onsubmit=async e=>{
        e.preventDefault();
        try{await auth("logout",{});location.replace("/?locked=1");}catch(_){}
      };
    }
  });
  async function enter(op,body){
    submit.disabled=true;
    message.textContent=op==="me"?"正在检查登录状态…":"正在登录…";
    try{
      const data=await auth(op,body);
      if(expired)return;
      const seed=window.__OFFLINE_DB__;
      Object.assign(seed,data.presets,{rules:structuredClone(data.presets.default_rules)});
      window.baofenRole=data.role;
      document.documentElement.dataset.staffRole=data.role;
      expires=data.expires*1000;
      setTimeout(()=>lock(),Math.max(0,expires-Date.now()));
      exit.textContent=(data.role==="leader"?"组长":"教师")+" · 退出登录";
      const script=document.createElement("script");
      script.src="/static/workspace-v323.js";
      script.onload=()=>{
        if(expired)return;
        form.hidden=true;
        document.documentElement.classList.remove("staff-locked");
        document.dispatchEvent(new Event("baofen:ready"));
      };
      script.onerror=()=>{message.textContent="工作台载入失败，请刷新页面";};
      document.body.appendChild(script);
    }catch(err){
      message.textContent=err.message;
      submit.disabled=false;
      password.focus();
    }
  }
  form.onsubmit=event=>{
    event.preventDefault();
    const value=password.value;
    password.value="";
    if(!submit.disabled && value)enter("login",{password:value});
  };
  if(new URL(location.href).searchParams.has("locked")){
    history.replaceState(null,"","/");
    password.focus();
  }else enter("me");
})();
