/**
 * 家辉私塾高三保分测算系统 · EdgeOne Makers 云端多老师共享同步接口
 * 路由: /api/cloud-state (GET 读取最新强一致状态 | POST 原子合并写入)
 * 存储: EdgeOne Blob Storage (@edgeone/pages-blob v0.0.20, 免费 1 GB, 强一致性读写)
 */

const __pagesBlobModule = (() => {
  const module = { exports: {} };
  const exports = module.exports;
"use strict";var U=Object.defineProperty;var we=Object.getOwnPropertyDescriptor;var Se=Object.getOwnPropertyNames;var xe=Object.prototype.hasOwnProperty;var Ee=(t,e)=>{for(var n in e)U(t,n,{get:e[n],enumerable:!0})},be=(t,e,n,r)=>{if(e&&typeof e=="object"||typeof e=="function")for(let s of Se(e))!xe.call(t,s)&&s!==n&&U(t,s,{get:()=>e[s],enumerable:!(r=we(e,s))||r.enumerable});return t};var Te=t=>be(U({},"__esModule",{value:!0}),t);var ot={};Ee(ot,{InvalidKeyError:()=>x,InvalidStoreNameError:()=>w,MissingProjectIdError:()=>R,PagesBlobError:()=>y,PreconditionFailedError:()=>T,QuotaExceededError:()=>b,RateLimitedError:()=>B,Store:()=>k,getStore:()=>st,listStores:()=>it});module.exports=Te(ot);var y=class extends Error{code;constructor(e,n){super(`PagesBlob: ${n}`),this.name="PagesBlobError",this.code=e}},x=class extends y{constructor(e){super("INVALID_KEY",e)}},w=class extends y{constructor(e){super("INVALID_STORE_NAME",e)}},A=class extends y{constructor(e){super("MISSING_ENVIRONMENT",`Environment not configured for Pages Blob. Missing: ${e.join(", ")}. Supply these properties when creating a store, or ensure the function is running in a Pages environment.`)}},Pe="If usage just dropped back under the limit, wait a few minutes and retry.",Ie={storage:"write denied: storage quota exceeded (free plan 1 GB). Reads and deletes still work; delete objects or upgrade the plan.","complex-operations":"write denied: complex operation quota (writes and lists) exceeded. Reads and deletes still work; upgrade the plan or wait until usage is back under the limit.",egress:"write denied: egress bandwidth quota exceeded. Only deletes still work; upgrade the plan or wait until usage is back under the limit."},b=class extends y{reason;overMetrics;constructor(e={}){let n=e.reason&&Ie[e.reason]||"write denied: blob quota exceeded.";super("QUOTA_EXCEEDED",`${n} ${Pe}`),this.reason=e.reason,this.overMetrics=e.overMetrics??[]}},B=class extends y{constructor(){super("RATE_LIMITED","request rate limited, please retry later")}},R=class extends y{constructor(){super("MISSING_PROJECT_ID","projectId is required when using API token mode. Please supply { name, projectId, token } to getStore() / listStores().")}},p=class extends y{constructor(e){super("CREDENTIAL_ERROR",e)}},h=class extends y{statusCode;constructor(e,n){super("COS_ERROR",`COS returned ${e}: ${n}`),this.statusCode=e}},T=class extends y{constructor(){super("PRECONDITION_FAILED","conditional write failed (key already exists)")}};var Ae=new TextEncoder;function E(t){if(t==="")throw new x("Blob key must not be empty.");if(t.startsWith("/")||t.startsWith("%2F"))throw new x("Blob key must not start with forward slash (/).");if(t.length>200&&Ae.encode(t).length>600)throw new x("Blob key must be a sequence of Unicode characters whose UTF-8 encoding is at most 600 bytes long.")}function Z(t){if(t==="")throw new w("Store name must not be empty.");if(t.includes("/")||t.includes(":"))throw new w("Store name must not contain forward slashes (/) or colons (:).");if(!/^[a-zA-Z0-9_-]+$/.test(t))throw new w("Store name must only contain letters, digits, underscores, and hyphens.");if(t.length>64)throw new w("Store name must be a sequence of Unicode characters whose UTF-8 encoding is at most 64 bytes long.")}var k=class{cosClient;storeName;defaultConsistency;constructor(e,n,r="eventual"){this.cosClient=e,this.storeName=n,this.defaultConsistency=r}resolveConsistency(e){return e??this.defaultConsistency}async set(e,n,r){E(e);let s=await this.cosClient.putObject(this.storeName,e,n,{onlyIfNew:r?.onlyIfNew,cacheControl:r?.cacheControl});if(r?.onlyIfNew&&s.statusCode===412)throw new T}async setJSON(e,n,r){E(e);let s=JSON.stringify(n),i=await this.cosClient.putObject(this.storeName,e,s,{onlyIfNew:r?.onlyIfNew,contentType:"application/json",cacheControl:r?.cacheControl});if(r?.onlyIfNew&&i.statusCode===412)throw new T}async createUploadUrl(e,n){E(e);let{url:r,expiresAt:s}=await this.cosClient.createPresignedPutUrl(this.storeName,e,{expireSeconds:n?.expireSeconds,contentType:n?.contentType});return{url:r,key:e,expiresAt:s}}async get(e,n){E(e);let r=this.resolveConsistency(n?.consistency),s=n?.type??"text",i=await this.cosClient.getObjectBody(this.storeName,e,s,r);return i===null?null:s==="json"?JSON.parse(i):i}async getMetadata(e,n){E(e);let r=this.resolveConsistency(n?.consistency);return this.cosClient.headObject(this.storeName,e,r)}async getWithHeaders(e,n){E(e);let r=this.resolveConsistency(n?.consistency);return this.cosClient.getObjectWithHeaders(this.storeName,e,r)}async delete(e){E(e),await this.cosClient.deleteObject(this.storeName,e)}async list(e){let n=e?.paginate!==!1,r=e?.limit,s=[],i=[],o=this.resolveConsistency(e?.consistency),a=e?.cursor||"",d=!0,u;for(;d;){let f=r!==void 0?r-s.length:1e3,c=Math.min(f,1e3);if(c<=0)break;let l=await this.cosClient.listObjects(this.storeName,{prefix:e?.prefix,delimiter:e?.directories?"/":void 0,marker:a||void 0,maxKeys:c,consistency:o});for(let g=0;g<l.contents.length;g++)s.push(l.contents[g]);for(let g=0;g<l.commonPrefixes.length;g++)i.push(l.commonPrefixes[g]);r!==void 0&&s.length>=r?(s.length=r,(l.isTruncated||l.contents.length===c)&&(u=l.nextMarker),d=!1):l.isTruncated?!n&&r===void 0?(u=l.nextMarker,d=!1):a=l.nextMarker:d=!1}return{blobs:s,directories:i,...u?{cursor:u}:{}}}};var Re=new TextEncoder,ke=Array.from({length:256},(t,e)=>e.toString(16).padStart(2,"0"));function q(t){return Re.encode(t)}function se(t){let e=t instanceof Uint8Array?t:new Uint8Array(t),n="";for(let r=0;r<e.length;r++)n+=ke[e[r]];return n}var Me={name:"HMAC",hash:"SHA-1"},ve=16,De=3600,Ke=60,J=new Map,Q=new Map,ee=new Map;function H(t,e,n){if(t.has(e))t.delete(e);else if(t.size>=ve){let r=t.keys().next().value;r!==void 0&&t.delete(r)}t.set(e,n)}async function ie(t){return crypto.subtle.importKey("raw",q(t),Me,!1,["sign"])}async function Oe(t){let e=J.get(t);if(e)return e;let n=await ie(t);return H(J,t,n),n}async function oe(t,e){let n=await crypto.subtle.sign("HMAC",t,q(e));return se(n)}async function ae(t,e){let n=await Oe(t),r=await oe(n,e);return ie(r)}async function _e(t,e){let n=Q.get(t);if(n&&e>=n.start&&e<n.validUntil)return{keyTime:n.keyTime,cryptoKey:n.cryptoKey};let r=`${e};${e+De}`,s=await ae(t,r);return H(Q,t,{start:e,validUntil:e+Ke,keyTime:r,cryptoKey:s}),{keyTime:r,cryptoKey:s}}async function $e(t,e){let n=`${t}\0${e}`,r=ee.get(n);if(r)return r;let s=await ae(t,e);return H(ee,n,s),s}async function je(t){let e=await crypto.subtle.digest("SHA-1",q(t));return se(e)}function N(t){return encodeURIComponent(t).replace(/[!'()*]/g,e=>"%"+e.charCodeAt(0).toString(16).toUpperCase())}function K(t){try{return decodeURIComponent(t)}catch{return t}}function F(t){return t.split("/").map(e=>K(e)).join("/")}function z(t){return F(K(t))}function ce(t){return t.split("/").map(e=>N(K(e))).join("/")}var Be=new Set(["cache-control","content-disposition","content-encoding","content-length","content-md5","content-type","expect","expires","if-match","if-modified-since","if-none-match","if-unmodified-since","origin","range","transfer-encoding"]);function Ne(t){return t==="host"||t==="x-cos-security-token"?!1:!!(Be.has(t)||t.startsWith("x-cos-"))}function te(t){if(!t)return[];let e=[];for(let[n,r]of Object.entries(t))r!=null&&e.push([n.toLowerCase(),String(r)]);return e.sort(([n],[r])=>n<r?-1:n>r?1:0),e}function ne(t){return t.map(([e,n])=>`${N(e)}=${N(n)}`).join("&")}function re(t){return t.map(([e])=>N(e)).join(";")}async function de(t){let e=t.method.toLowerCase(),n=t.pathname.startsWith("/")?t.pathname:`/${t.pathname}`,r=Math.floor(Date.now()/1e3),s,i;if(t.expireSeconds===void 0){let I=await _e(t.secretKey,r);s=I.keyTime,i=I.cryptoKey}else s=`${r};${r+t.expireSeconds}`,i=await $e(t.secretKey,s);let a=te(t.headers).filter(([I])=>Ne(I)),d=re(a),u=ne(a),f=te(t.query),c=re(f),l=ne(f),g=`${e}
${n}
${l}
${u}
`,m=`sha1
${s}
${await je(g)}
`,S=await oe(i,m),j=["q-sign-algorithm=sha1",`q-ak=${t.secretId}`,`q-sign-time=${s}`,`q-key-time=${s}`,`q-header-list=${d}`,`q-url-param-list=${c}`,`q-signature=${S}`].join("&"),V={};for(let[I,Ce]of a)V[I]=Ce;return{authorization:j,signedHeaders:V}}async function le(t){let e=new URL(t.domain),n=K(t.key),r=`/${F(n)}`,s=`/${ce(n)}`;e.pathname=s;let{authorization:i}=await de({method:t.method,pathname:r,query:t.query,headers:t.headers,secretId:t.credential.secretId,secretKey:t.credential.secretKey,expireSeconds:t.expireSeconds});if(t.query)for(let[o,a]of Object.entries(t.query))a!=null&&e.searchParams.set(o,String(a));for(let o of i.split("&")){let a=o.indexOf("=");if(a===-1)continue;let d=o.slice(0,a),u=o.slice(a+1);e.searchParams.set(d,u)}return t.credential.sessionToken&&e.searchParams.set("x-cos-security-token",t.credential.sessionToken),e.toString()}async function P(t){let e=new URL(t.domain),n=t.key?K(t.key):"",r=n?`/${F(n)}`:"/",s=n?`/${ce(n)}`:"/";if(e.pathname=s,t.query)for(let[c,l]of Object.entries(t.query))l!=null&&e.searchParams.set(c,String(l));let{authorization:i}=await de({method:t.method,pathname:r,query:t.query,headers:t.headers,secretId:t.credential.secretId,secretKey:t.credential.secretKey}),o=new Headers;if(t.headers)for(let[c,l]of Object.entries(t.headers))l!=null&&o.set(c,String(l));o.set("Authorization",i),t.credential.sessionToken&&o.set("x-cos-security-token",t.credential.sessionToken);let a=e.toString(),d={method:t.method,headers:o,body:t.body??void 0,signal:t.signal},u=2,f;for(let c=0;c<=u;c++)try{return await fetch(a,d)}catch(l){if(f=l,l instanceof DOMException&&l.name==="AbortError")throw l;c<u&&await new Promise(g=>setTimeout(g,1e3*(c+1)))}throw f}var Le="blob.edgeone.site",Ue="blob-nocache.edgeone.site",qe="max-age=0, stale-while-revalidate=60",_=class t{credentialManager;bucket="";region="";keyPrefix="";cachedDomain="";uncachedDomain="";initialized=!1;static buildErrorDetail(e,n,r,s,i){let o=r?`${n}/${r}`:n,a=i?` [request-id: ${i}]`:"";return`${e} ${o} - ${He(s)}${a}`}constructor(e){this.credentialManager=e}computeSubdomain(e){let n=[];if(e.appId&&n.push(e.appId),e.zoneId&&n.push(e.zoneId),e.projectId&&n.push(e.projectId),n.length>=2)return n.join("-");if(e.resourcePrefix){let s=e.resourcePrefix.replace(/\/?\*$/,"").split("/").filter(Boolean);if(s.length>=2)return s.slice(0,Math.min(s.length,3)).join("-")}return""}initFromCredential(e){if(this.initialized)return;!this.keyPrefix&&e.resourcePrefix&&(this.keyPrefix=e.resourcePrefix.replace(/\/?\*$/,""));let n=e.edgeRegion==="CN",r=e.cosMainland,s=e.cosOverseas,i=n?r||s:s||r;!this.bucket&&i&&(this.bucket=i.bucket,this.region=i.region);let{cachedDomain:o,uncachedDomain:a}=e;if(!o||!a){let d=this.computeSubdomain(e);if(!d)throw new h(0,"unable to derive tenant subdomain from credential; missing appId/zoneId/projectId or resourcePrefix");o||=`https://${d}.${Le}`,a||=`https://${d}.${Ue}`}this.cachedDomain=o,this.uncachedDomain=a,this.initialized=!0}async ensureInitialized(){if(this.initialized)return;let e=await this.credentialManager.getCredential();this.initFromCredential(e)}async resolveContext(e){let n=await this.credentialManager.getCredential();return this.initialized||this.initFromCredential(n),{domain:e==="strong"?this.uncachedDomain:this.cachedDomain,credential:G(n)}}buildCosKey(e,n){return`${this.keyPrefix}/${e}/${n}`}async getDomains(){return await this.ensureInitialized(),{cached:this.cachedDomain,uncached:this.uncachedDomain}}async putObject(e,n,r,s){let i=await this.ensureWriteAllowed();this.initialized||this.initFromCredential(i);let o=this.uncachedDomain,a=G(i),d=this.buildCosKey(e,n),{defaultCacheControl:u=qe}=i,f=s?.cacheControl===null?void 0:s?.cacheControl??u,c={};s?.onlyIfNew&&(c["x-cos-forbid-overwrite"]="true"),f&&(c["Cache-Control"]=f),s?.contentType&&(c["Content-Type"]=s.contentType);let l;try{let g=await P({domain:o,method:"PUT",key:d,headers:c,body:r,credential:a});if(s?.onlyIfNew&&(g.status===409||g.status===412))return await O(g),{etag:"",statusCode:412};if(g.ok){let S=g.headers.get("etag")||"";return await O(g),{etag:S,statusCode:g.status}}let m=await M(g);l=new h(g.status,t.buildErrorDetail("PUT",o,d,m||`status ${g.status}`,v(g)))}catch(g){l=new h(0,t.buildErrorDetail("PUT",o,d,D(g)))}throw await this.explainWriteFailure(l)}async ensureWriteAllowed(){let e=await this.credentialManager.getCredential();if(e.writeAllowed!==!1)return e;let n=e;try{n=await this.credentialManager.refreshCredential()}catch{}return ue(n),n}async explainWriteFailure(e){if(![0,403,550].includes(e.statusCode))return e;try{let n=await this.credentialManager.refreshCredential();ue(n)}catch(n){if(n instanceof b)return n}return e}async createPresignedPutUrl(e,n,r){let s=await this.ensureWriteAllowed();this.initialized||this.initFromCredential(s);let i=this.uncachedDomain,o=G(s),a=this.buildCosKey(e,n),d={};r?.contentType&&(d["Content-Type"]=r.contentType);let u=r?.expireSeconds??3600,f=await le({domain:i,method:"PUT",key:a,headers:d,credential:o,expireSeconds:u}),c=Math.floor(Date.now()/1e3)+u;return{url:f,expiresAt:c}}async getObjectBody(e,n,r,s){let{domain:i,credential:o}=await this.resolveContext(s),a=this.buildCosKey(e,n);try{let d=await P({domain:i,method:"GET",key:a,credential:o});if(d.status===404)return await O(d),null;if(!d.ok){let u=await M(d);throw new h(d.status,t.buildErrorDetail("GET",i,a,u||`status ${d.status}`,v(d)))}switch(r){case"arrayBuffer":return await d.arrayBuffer();case"blob":return await d.blob();case"stream":return d.body??new ReadableStream({start(u){u.close()}});default:return await d.text()}}catch(d){throw d instanceof h?d:new h(0,t.buildErrorDetail("GET",i,a,D(d)))}}async getObjectWithHeaders(e,n,r){let{domain:s,credential:i}=await this.resolveContext(r),o=this.buildCosKey(e,n);try{let a=await P({domain:s,method:"GET",key:o,credential:i});if(a.status===404)return await O(a),null;if(!a.ok){let f=await M(a);throw new h(a.status,t.buildErrorDetail("GET",s,o,f||`status ${a.status}`,v(a)))}let d=await a.text(),u=ge(a.headers);return{body:d,headers:u}}catch(a){throw a instanceof h?a:new h(0,t.buildErrorDetail("GET",s,o,D(a)))}}async headObject(e,n,r){let{domain:s,credential:i}=await this.resolveContext(r),o=this.buildCosKey(e,n);try{let a=await P({domain:s,method:"HEAD",key:o,credential:i});if(a.status===404)return null;if(!a.ok){let u=await M(a);throw new h(a.status,t.buildErrorDetail("HEAD",s,o,u||`status ${a.status}`,v(a)))}let d=ge(a.headers);return{cacheControl:d["cache-control"],contentType:d["content-type"],etag:d.etag,headers:d}}catch(a){throw a instanceof h?a:new h(0,t.buildErrorDetail("HEAD",s,o,D(a)))}}async deleteObject(e,n){let{domain:r,credential:s}=await this.resolveContext("strong"),i=this.buildCosKey(e,n);try{let o=await P({domain:r,method:"DELETE",key:i,credential:s});if(o.status===204||o.status===404||o.ok){await O(o);return}let a=await M(o);throw new h(o.status,t.buildErrorDetail("DELETE",r,i,a||`status ${o.status}`,v(o)))}catch(o){throw o instanceof h?o:new h(0,t.buildErrorDetail("DELETE",r,i,D(o)))}}async listObjects(e,n){await this.ensureInitialized();let r=`${this.keyPrefix}/${e}/`,s=n?.prefix?r+n.prefix:r;return this.getBucketRaw({prefix:s,delimiter:n?.delimiter,marker:n?.marker,maxKeys:n?.maxKeys,consistency:n?.consistency,stripPrefix:r})}async listStores(e){let n=[],r="",s=!0;await this.ensureInitialized();let i=`${this.keyPrefix}/`;for(;s;){let o=await this.getBucketRaw({prefix:i,delimiter:"/",maxKeys:1e3,marker:r||void 0,consistency:e});for(let a of o.commonPrefixes){let d=a.startsWith(i)?a.slice(i.length,-1):a.slice(0,-1);d&&n.push(d)}if(s=o.isTruncated,r=o.nextMarker,!s||!r)break}return n}async getBucketRaw(e){let{domain:n,credential:r}=await this.resolveContext(e.consistency),s={prefix:z(e.prefix)};e.delimiter&&(s.delimiter=e.delimiter),e.marker&&(s.marker=z(e.marker)),e.maxKeys&&(s["max-keys"]=e.maxKeys);try{let i=await P({domain:n,method:"GET",query:s,credential:r});if(!i.ok){let a=await M(i);throw new h(i.status,t.buildErrorDetail("LIST",n,e.prefix,a||`status ${i.status}`,v(i)))}let o=await i.text();return Xe(o,e.stripPrefix)}catch(i){throw i instanceof h?i:new h(0,t.buildErrorDetail("LIST",n,e.prefix,D(i)))}}};function G(t){return{secretId:t.tmpSecretId,secretKey:t.tmpSecretKey,sessionToken:t.sessionToken}}async function O(t){try{t.body&&typeof t.body.cancel=="function"&&await t.body.cancel()}catch{}}function ue(t){if(t.writeAllowed===!1)throw new b({reason:t.writeDeniedReason,overMetrics:t.overMetrics})}function He(t){return t.replace(/[a-zA-Z0-9\-]+\.cos\.[a-zA-Z0-9\-.]+\.myqcloud\.com/gi,"[cos-origin]").replace(/[a-zA-Z0-9\-]+\.cos\.[a-zA-Z0-9\-.]+\.tencentcos\.cn/gi,"[cos-origin]")}async function M(t){try{return await t.text()}catch{return""}}function v(t){return t.headers.get("x-cos-request-id")||t.headers.get("x-eo-log-id")||void 0}function D(t){let e=t,n=e.message||String(t),r=e.cause;if(r){let s=r.message||r.code||"";return s?`${n} (${s})`:n}return n}function ge(t){let e={};return t.forEach((n,r)=>{e[r.toLowerCase()]=n}),e}var Fe=/<Key>([\s\S]*?)<\/Key>/,ze=/<ETag>([\s\S]*?)<\/ETag>/,Ge=/<Prefix>([\s\S]*?)<\/Prefix>/;function Xe(t,e){let n=[],r=e?e.length:0,s=/<Contents>([\s\S]*?)<\/Contents>/g,i;for(;(i=s.exec(t))!==null;){let l=i[1],g=Fe.exec(l);if(g!==null){let m=X(g[1]),S=r>0&&m.startsWith(e)?m.slice(r):m;if(S){let j=ze.exec(l);n.push({key:S,etag:j?j[1]:""})}}}let o=[],a=/<CommonPrefixes>([\s\S]*?)<\/CommonPrefixes>/g;for(;(i=a.exec(t))!==null;){let l=Ge.exec(i[1]);if(l!==null){let g=X(l[1]),m=r>0&&g.startsWith(e)?g.slice(r):g;m&&o.push(m)}}let u=fe(t,"<IsTruncated>","</IsTruncated>")==="true",f=fe(t,"<NextMarker>","</NextMarker>"),c=f?X(f):"";return{contents:n,commonPrefixes:o,isTruncated:u,nextMarker:c}}function fe(t,e,n){let r=t.indexOf(e);if(r===-1)return null;let s=r+e.length,i=t.indexOf(n,s);return i===-1?null:t.slice(s,i)}function X(t){return t.indexOf("&")===-1?t:t.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,"&")}var We="prod";function W(){let t=typeof process<"u"?process.env.PAGES_BLOB_STS_ENV:void 0;return t==="test"||t==="prod"?t:We}var Ye=300,Ve=6e4,Ze=64,Je=500,Qe=3e3,et="https://blob-sts.edgeone.site/",C=new Map,$=class{authToken;projectId;cached=null;lastForcedRefreshAt=0;inflight=null;inflightRefresh=null;constructor(e,n){this.authToken=e,this.projectId=n}getCacheKey(){return`${W()}\0${this.authToken}\0${this.projectId??""}`}writeCache(e,n,r){this.cached=n;let s=C.get(e),i=r??s?.lastForcedRefreshAt??this.lastForcedRefreshAt;if(C.has(e))C.delete(e);else if(C.size>=Ze){let o=C.keys().next().value;o!==void 0&&C.delete(o)}C.set(e,{credential:n,lastForcedRefreshAt:i})}async getCredential(){let e=this.getCacheKey(),n=C.get(e);return n&&!this.isExpired(n.credential)?(this.cached=n.credential,n.credential):(this.inflight||(this.inflight=this.fetchCredential(!1).then(r=>(this.writeCache(e,r),r)).finally(()=>{this.inflight=null})),this.inflight)}async refreshCredential(){let e=this.getCacheKey(),n=C.get(e),r=Date.now(),s=Math.max(this.lastForcedRefreshAt,n?.lastForcedRefreshAt??0);return n&&!this.isExpired(n.credential)&&r-s<Ve?(this.cached=n.credential,n.credential):(this.inflightRefresh||(this.lastForcedRefreshAt=r,n&&(n.lastForcedRefreshAt=r),this.inflightRefresh=this.fetchCredential(!0).then(i=>(this.writeCache(e,i,r),i)).finally(()=>{this.inflightRefresh=null})),this.inflightRefresh)}clearCache(){this.cached=null,C.delete(this.getCacheKey())}isExpired(e){let n=Math.floor(Date.now()/1e3);return e.expiredTime-n<Ye}async fetchCredential(e=!1){let s=JSON.stringify(this.projectId?{ProjectId:this.projectId}:{}),i={"Content-Type":"application/json",Authorization:`Bearer ${this.authToken}`,"X-Env":W()};e&&(i["X-SKIP-CACHE"]="true");for(let o=1;o<=3;o++){let a=new AbortController,d=setTimeout(()=>a.abort(),1e4),u;try{u=await fetch(et,{method:"POST",headers:i,body:s,signal:a.signal})}catch(l){if(o<3){await L(500*o);continue}throw new p(`failed to obtain STS credential: ${l.message||"timeout"}`)}finally{clearTimeout(d)}if(u.status===413)throw await Y(u),new p("storage quota exceeded");if(u.status===429){let l=u.headers.get("X-RateLimit-Reset");if(await Y(u),o<3){await L(tt(l,500*o));continue}throw new p("rate limited, please retry later")}if(!u.ok){if(u.status>=500&&o<3){await Y(u),await L(500*o);continue}let l=await u.text().catch(()=>"unknown error");throw new p(`failed to obtain STS credential: ${u.status} ${l}`)}let f=await u.json(),c=f.data&&typeof f.data=="object"?f.data:f;if(c.tmpSecretId&&c.tmpSecretKey&&c.sessionToken&&c.expiredTime){let l=c.cosMainland,g=c.cosOverseas,m=u.headers.get("X-Edge-Region")||void 0;return{tmpSecretId:c.tmpSecretId,tmpSecretKey:c.tmpSecretKey,sessionToken:c.sessionToken,expiredTime:c.expiredTime,appId:c.appId||void 0,zoneId:c.zoneId||void 0,projectId:c.projectId||void 0,resourcePrefix:c.resourcePrefix||void 0,cosMainland:l||void 0,cosOverseas:g||void 0,edgeRegion:m,defaultCacheControl:typeof c.defaultCacheControl=="string"&&c.defaultCacheControl?c.defaultCacheControl:void 0,cachedDomain:he(c.cachedDomain),uncachedDomain:he(c.uncachedDomain),writeAllowed:typeof c.writeAllowed=="boolean"?c.writeAllowed:void 0,writeDeniedReason:typeof c.writeDeniedReason=="string"&&c.writeDeniedReason?c.writeDeniedReason:void 0,overMetrics:Array.isArray(c.overMetrics)?c.overMetrics.filter(S=>typeof S=="string"):void 0}}if(c.code!==void 0&&c.code!==0){let l=c.msg||c.message||"unknown error";throw new p(`credential exchange failed (code=${c.code}): ${l}`)}if(f.code!==void 0&&f.code!==0){let l=f.msg||f.message||"unknown error";throw new p(`credential exchange failed (code=${f.code}): ${l}`)}if(o<3){await L(500*o);continue}throw new p("invalid STS credential response")}throw new p("invalid STS credential response")}};function he(t){if(typeof t!="string")return;let e=t.trim().replace(/\/+$/,"");if(e)return/^https?:\/\//i.test(e)?e:`https://${e}`}function tt(t,e){if(!t)return e;let n=Number(t);if(!Number.isFinite(n))return e;let r=n*1e3-Date.now();return Math.min(Math.max(r,Je),Qe)}async function Y(t){try{t.body&&typeof t.body.cancel=="function"&&await t.body.cancel()}catch{}}function L(t){return new Promise(e=>setTimeout(e,t))}var nt="{{PAGES_BLOB_DEPLOY_CREDENTIAL}}";function me(){let t={},e=rt();if(e)t.deployCredential=e;else{let r=ye("PAGES_BLOB_DEPLOY_CREDENTIAL");r&&(t.deployCredential=r)}let n=ye("PAGES_PROJECT_ID");return n&&(t.projectId=n),t}function rt(){let t=nt;if(!(t.startsWith("{{")&&t.endsWith("}}")))return t||void 0}function ye(t){if(typeof process<"u"&&process.env&&process.env[t])return process.env[t];if(typeof globalThis<"u"&&globalThis.__EO_CTX_ENV__&&globalThis.__EO_CTX_ENV__[t])return globalThis.__EO_CTX_ENV__[t]}function st(t){let e=typeof t=="string"?t:t.name;Z(e);let n=pe(typeof t=="string"?void 0:t),r=new $(n.authToken,n.projectId),s=new _(r);return new k(s,e,n.consistency??"eventual")}async function it(t){let e=pe(t?{name:"__list__",projectId:t.projectId,token:t.token,consistency:t.consistency}:void 0),n=new $(e.authToken,e.projectId);return{stores:(await new _(n).listStores(e.consistency)).map(i=>({name:i}))}}function pe(t){let e=me(),n=t?.token||e.deployCredential,r=t?.projectId||e.projectId;if(t?.token||e.projectId){if(!r)throw new R;if(!n)throw new A(["token"]);return{authToken:n,projectId:r,consistency:t?.consistency}}if(t?.projectId&&!n)throw new A(["token"]);if(!e.deployCredential)throw new A(["deployCredential"]);return{authToken:e.deployCredential,consistency:t?.consistency}}0&&(module.exports={InvalidKeyError,InvalidStoreNameError,MissingProjectIdError,PagesBlobError,PreconditionFailedError,QuotaExceededError,RateLimitedError,Store,getStore,listStores});

  return module.exports;
})();

const { getStore } = __pagesBlobModule;

const STORE_NAME = "jhss-baofen-shared";
const STATE_KEY = "shared_db_v1.json";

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
function getStrongStore(context) {
  if (context && context.env) {
    globalThis.__EO_CTX_ENV__ = context.env;
  }
  return getStore({ name: STORE_NAME, consistency: "strong" });
}

const EDGE_RULE_PRESETS = {
  "default_rules": {
    "语文": {
      "full_mark": 150,
      "has_grade": false,
      "bands": [
        {"label":"≤90","max":90,"rates":{"①":0.65,"②":0.3,"③":0.0,"④":0.0}},
        {"label":"90<分数≤105","max":105,"rates":{"①":0.65,"②":0.35,"③":0.05,"④":0.05}},
        {"label":"105<分数≤115","max":115,"rates":{"①":0.7,"②":0.4,"③":0.1,"④":0.05}},
        {"label":">115","max":null,"rates":{"①":0.7,"②":0.4,"③":0.15,"④":0.1}}
      ]
    },
    "数学": {
      "full_mark": 150,
      "has_grade": false,
      "bands": [
        {"label":"≤65（极低基础）","max":65,"rates":{"①":0.15,"②":0.05,"③":0,"④":0}},
        {"label":"65<分数≤84（薄弱）","max":84,"rates":{"①":0.35,"②":0.2,"③":0.05,"④":0}},
        {"label":"84<分数≤105（夯实）","max":105,"rates":{"①":0.38,"②":0.2,"③":0.05,"④":0}},
        {"label":"105<分数≤125（提分）","max":125,"rates":{"①":0.4,"②":0.25,"③":0.1,"④":0}},
        {"label":">125（冲刺拔尖）","max":null,"rates":{"①":0.5,"②":0.3,"③":0.15,"④":0.05}}
      ],
      "min_guarantee_score": 84
    },
    "英语": {
      "full_mark": 140,
      "has_grade": false,
      "bands": [
        {"label":"≤60（极低基础）","max":60,"rates":{"①":0.15,"②":0.05,"③":0.0,"④":0.0}},
        {"label":"60<分数≤77（薄弱）","max":77,"rates":{"①":0.35,"②":0.2,"③":0.05,"④":0.0}},
        {"label":"77<分数≤98（夯实）","max":98,"rates":{"①":0.55,"②":0.4,"③":0.1,"④":0.0}},
        {"label":"98<分数≤115（提分）","max":115,"rates":{"①":0.55,"②":0.4,"③":0.1,"④":0.05}},
        {"label":">115（冲刺拔尖）","max":null,"rates":{"①":0.55,"②":0.4,"③":0.15,"④":0.05}}
      ],
      "min_guarantee_score": 77
    },
    "物理": {
      "full_mark": 100,
      "has_grade": true,
      "grades": [{"min":90,"grade":"A"},{"min":85,"grade":"B+"},{"min":78,"grade":"B"},{"min":73,"grade":"B-"},{"min":null,"grade":"不保分"}],
      "bands": [
        {"label":"≤38（极低基础）","max":38,"rates":{"①":0.15,"②":0.05,"③":0,"④":0}},
        {"label":"38<分数≤50（薄弱）","max":50,"rates":{"①":0.35,"②":0.2,"③":0.05,"④":0}},
        {"label":"50<分数≤68（夯实）","max":68,"rates":{"①":0.4,"②":0.3,"③":0.2,"④":0.05}},
        {"label":"68<分数≤82（提分）","max":82,"rates":{"①":0.45,"②":0.35,"③":0.2,"④":0.1}},
        {"label":">82（冲A拔尖）","max":null,"rates":{"①":0.5,"②":0.3,"③":0.25,"④":0.15}}
      ]
    },
    "化学": {
      "full_mark": 100,
      "has_grade": true,
      "grades": [{"min":90,"grade":"A"},{"min":85,"grade":"B+"},{"min":78,"grade":"B"},{"min":65,"grade":"B-"},{"min":null,"grade":"不保分"}],
      "bands": [
        {"label":"≤38（极低基础）","max":38,"rates":{"①":0.15,"②":0.05,"③":0.0,"④":0.0}},
        {"label":"38<分数≤50（薄弱）","max":50,"rates":{"①":0.35,"②":0.2,"③":0.05,"④":0.0}},
        {"label":"50<分数≤68（夯实）","max":68,"rates":{"①":0.5,"②":0.35,"③":0.2,"④":0.05}},
        {"label":"68<分数≤82（提分）","max":82,"rates":{"①":0.5,"②":0.35,"③":0.2,"④":0.1}},
        {"label":">82（冲A拔尖）","max":null,"rates":{"①":0.55,"②":0.35,"③":0.25,"④":0.15}}
      ]
    }
  },
  "ermo_reference_rules": {
    "语文": {
      "full_mark": 150,
      "has_grade": false,
      "bands": [
        {"label":"≤90","max":90,"rates":{"①":0.65,"②":0.3,"③":0.0,"④":0.0}},
        {"label":"90<分数≤105","max":105,"rates":{"①":0.65,"②":0.35,"③":0.05,"④":0.05}},
        {"label":"105<分数≤115","max":115,"rates":{"①":0.7,"②":0.4,"③":0.1,"④":0.05}},
        {"label":">115","max":null,"rates":{"①":0.7,"②":0.4,"③":0.15,"④":0.1}}
      ]
    },
    "数学": {
      "full_mark": 150,
      "has_grade": false,
      "bands": [
        {"label":"≤105","max":105,"rates":{"①":0.75,"②":0.4,"③":0.1,"④":0.0}},
        {"label":"105<分数≤115","max":115,"rates":{"①":0.75,"②":0.45,"③":0.15,"④":0.1}},
        {"label":"115<分数≤125","max":125,"rates":{"①":0.8,"②":0.5,"③":0.2,"④":0.1}},
        {"label":">125","max":null,"rates":{"①":0.8,"②":0.5,"③":0.25,"④":0.15}}
      ]
    },
    "英语": {
      "full_mark": 140,
      "has_grade": false,
      "bands": [
        {"label":"≤100","max":100,"rates":{"①":0.75,"②":0.4,"③":0.1,"④":0.0}},
        {"label":"100<分数≤115","max":115,"rates":{"①":0.75,"②":0.45,"③":0.15,"④":0.1}},
        {"label":"115<分数≤125","max":125,"rates":{"①":0.8,"②":0.5,"③":0.2,"④":0.1}},
        {"label":">125","max":null,"rates":{"①":0.8,"②":0.5,"③":0.25,"④":0.15}}
      ]
    },
    "物理": {
      "full_mark": 100,
      "has_grade": true,
      "grades": [{"min":90,"grade":"A"},{"min":85,"grade":"B+"},{"min":78,"grade":"B"},{"min":65,"grade":"B-"},{"min":null,"grade":"不保分"}],
      "bands": [
        {"label":"≤65","max":65,"rates":{"①":0.75,"②":0.4,"③":0.1,"④":0.0}},
        {"label":"65<分数≤75","max":75,"rates":{"①":0.75,"②":0.45,"③":0.15,"④":0.1}},
        {"label":"75<分数≤85","max":85,"rates":{"①":0.8,"②":0.5,"③":0.2,"④":0.1}},
        {"label":">85","max":null,"rates":{"①":0.8,"②":0.5,"③":0.25,"④":0.15}}
      ]
    },
    "化学": {
      "full_mark": 100,
      "has_grade": true,
      "grades": [{"min":90,"grade":"A"},{"min":85,"grade":"B+"},{"min":78,"grade":"B"},{"min":65,"grade":"B-"},{"min":null,"grade":"不保分"}],
      "bands": [
        {"label":"≤65","max":65,"rates":{"①":0.75,"②":0.4,"③":0.1,"④":0.0}},
        {"label":"65<分数≤75","max":75,"rates":{"①":0.75,"②":0.45,"③":0.15,"④":0.1}},
        {"label":"75<分数≤85","max":85,"rates":{"①":0.8,"②":0.5,"③":0.2,"④":0.1}},
        {"label":">85","max":null,"rates":{"①":0.8,"②":0.5,"③":0.25,"④":0.15}}
      ]
    }
  }
};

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
