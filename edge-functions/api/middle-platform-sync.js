/**
 * 家辉高中私塾高三保分报告系统 · EdgeOne 中台测评工单自动入库接口
 * 路由: /api/middle-platform-sync
 * - POST /api/middle-platform-sync               单条批改完成工单 Webhook 实时接收
 * - POST /api/middle-platform-sync?op=batch      批量同步/补推（最多 200 条）
 * - GET  /api/middle-platform-sync?op=config     查询当前同步月份白名单与最近日志
 * - PUT  /api/middle-platform-sync?op=config     组长会话 更新允许月份/卷次映射
 * - GET  /api/middle-platform-sync?op=lookup&workOrderId=...  中台小按钮反查直达报告链接
 *
 * 准入规则（默认）：
 * 仅录入 高中私塾(350848578677248000) + 高三(910000000000000002) + 阶段考(STAGE) + 已批阅(COMPLETED) + 五科 + 2026-12 新卷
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

// BEGIN EDGE ACCESS CHECKS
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
// END EDGE ACCESS CHECKS

function getStrongStore(context) {
  if (context && context.env) {
    globalThis.__EO_CTX_ENV__ = context.env;
  }
  return getStore({ name: STORE_NAME, consistency: "strong" });
}


const MP_PRODUCT_LINE_ID = "350848578677248000";
const MP_GRADE_SENIOR_3 = "910000000000000002";
const MP_SUBJECT_MAP = {
  "910000000000000081": "语文",
  "910000000000000082": "数学",
  "910000000000000083": "英语",
  "910000000000000087": "化学",
  "910000000000000088": "物理",
};
const SUPPORTED_SUBJECTS = ["语文", "数学", "英语", "物理", "化学"];
const CN_MONTH = { "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10, "十一": 11, "十二": 12 };

function defaultConfig() {
  return {
    enabled: true,
    product_line_id: MP_PRODUCT_LINE_ID,
    product_line_name: "高中私塾",
    evaluation_type: "STAGE",
    evaluation_type_name: "阶段考",
    grade_id: MP_GRADE_SENIOR_3,
    grade_name: "高三",
    required_review_status: "COMPLETED",
    allowed_subjects: [...SUPPORTED_SUBJECTS],
    allowed_months: ["2026-12"],
    strict_month_filter: true,
    allowed_exam_ids: [],
    allowed_paper_ids: [],
    paper_id_map: {},
    auto_create_paper: true,
    updated_at: null,
  };
}

function pick(obj, keys, fallback = "") {
  if (!obj || typeof obj !== "object") return fallback;
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null && String(obj[k]).trim() !== "") return obj[k];
  }
  return fallback;
}

function knownId(raw, key="标识", required=false) {
  if (raw===undefined || raw===null || raw==="") { if(required)rejectRequest(400,"缺少"+key); return ""; }
  if (typeof raw!=="string" && !(typeof raw==="number" && Number.isSafeInteger(raw) && raw>=0)) rejectRequest(400,key+"须以精确字符串传递");
  const s=String(raw).trim();
  if (!s || s.length>160 || /[\u0000-\u001f]/.test(s) || Object.hasOwn(Object.prototype,s)) rejectRequest(400,key+"格式无效");
  return s;
}
async function digest(text) {return hexBytes(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text))));}
async function localId(prefix,id) {
  if(/^[A-Za-z0-9_-]{1,90}$/.test(id)&&!id.startsWith("xh_"))return prefix+id;
  return prefix+"xh_"+(await digest(id)).slice(0,32);
}
function getMonth(raw) {
  const m=String(raw||"").trim().match(/^(20\d{2})[-/.](1[0-2]|0?[1-9])(?=\D|$)/);
  return m?m[1]+"-"+m[2].padStart(2,"0"):null;
}
function detectExamMonth(p) {
  const h=p.header||{},explicit=pick(p,["examMonth","exam_month","month"])||pick(h,["examMonth","exam_month"]);
  if (explicit) {
    const m=String(explicit).trim().match(/^(20\d{2})[-/.](1[0-2]|0?[1-9])$/);
    return {month:m ? m[1]+"-"+m[2].padStart(2,"0") : null,source:"explicit_field"};
  }
  const examTime=p.examTime||h.examTime;
  if (examTime) return {month:getMonth(examTime), source:"timestamp:examTime"};
  const title=[p.paperName,p.paper_name,p.evaluationName,p.evaluation_name,p.examName,p.exam_name,h.examName,h.paperName].filter(Boolean).join(" ");
  const full=title.match(/(20\d{2})\s*[年./-]\s*(1[0-2]|0?[1-9])(?:\s*月|(?=\D|$))/);
  if(full)return {month:full[1]+"-"+full[2].padStart(2,"0"),source:"title_full_date"};
  const short=title.match(/(?:^|\D)(2[5-9])\s*(?:年|[./-]|春|暑|秋|寒)\s*(1[0-2]|0?[1-9])\s*月?/);
  if(short)return {month:"20"+short[1]+"-"+short[2].padStart(2,"0"),source:"title_short_date"};
  const year=(String(p.academicYearName||p.paperCreateTime||p.evaluationCreateTime||p.createTime||h.createTime||"").match(/20\d{2}/)||[])[0]||String(new Date().getFullYear());
  const mon=title.match(/(?:^|\D)(1[0-2]|0?[1-9])\s*月/),cn=title.match(/(十二|十一|十|九|八|七|六|五|四|三|二|一)月/);
  if(mon||cn)return {month:year+"-"+String(mon?Number(mon[1]):CN_MONTH[cn[1]]).padStart(2,"0"),source:mon?"title_month_only":"title_cn_month"};
  for (const k of ["paperCreateTime","evaluationCreateTime","createTime"]) {
    const m=getMonth(p[k]||h[k]);if(m)return {month:m,source:"timestamp:"+k};
  }
  return {month:null,source:"undetected"};
}
function patchConfig(current,patch) {
  if(!patch || typeof patch!=="object" || Array.isArray(patch))rejectRequest(400,"配置格式无效");
  const next={...current};
  for(const key of ["enabled","auto_create_paper","strict_month_filter"]){
    if (key in patch) {if(typeof patch[key]!=="boolean")rejectRequest(400,key+" 须为布尔值");next[key]=patch[key];}
  }
  for(const key of ["allowed_months","allowed_subjects","allowed_paper_ids","allowed_exam_ids"]){
    if (!(key in patch)) continue;
    if(!Array.isArray(patch[key])||patch[key].length>200)rejectRequest(400,key+" 数组无效");
    const list=patch[key].map(x=>knownId(x,key,true));
    if(key==="allowed_months" && !list.every(m=>/^20\d{2}-(0[1-9]|1[0-2])$/.test(m)))rejectRequest(400,"月份格式无效");
    if(key==="allowed_subjects" && (!list.length||!list.every(s=>SUPPORTED_SUBJECTS.includes(s))))rejectRequest(400,"学科无效");
    next[key]=[...new Set(list)];if(key==="allowed_months")next[key].sort();
  }
  if ("paper_id_map" in patch) {
    if(!patch.paper_id_map || typeof patch.paper_id_map!=="object" || Array.isArray(patch.paper_id_map))rejectRequest(400,"试卷映射无效");
    next.paper_id_map=Object.fromEntries(Object.entries(patch.paper_id_map).map(([k,v])=>[knownId(k,"来源卷",true),knownId(v,"目标卷",true)]));
  }
  return Object.keys(patch).length?{...next,updated_at:new Date().toISOString()}:next;
}
const hexBytes = b=>Array.from(b,x=>x.toString(16).padStart(2,"0")).join("");
async function verifyWebhookAuth(context,request,raw) {
  const secret=setting(context,"JHSS_MP_HMAC_SECRET");
  if(secret.length<32) rejectRequest(503,"中台签名密钥未配置");
  const ts=request.headers.get("x-jhss-timestamp")||"";
  const sig=(request.headers.get("x-jhss-signature")||"").replace(/^sha256=/i,"").toLowerCase();
  if(!/^(?:\d{10}|\d{13})$/.test(ts) ||
     Math.abs(Math.floor(Date.now()/1000)-Math.floor(+ts/(ts.length===13?1000:1)))>300)
    rejectRequest(401,"中台签名或时间戳无效");
  const prefix=utf8.encode(ts+"."), input=new Uint8Array(prefix.length+raw.length);
  input.set(prefix);input.set(raw,prefix.length);
  if(!await timingSafeEqual(secret,input,sig))rejectRequest(401,"中台签名或时间戳无效");
  return "hmac_sha256";
}
function points(raw) {
  if (typeof raw !== "number" && !(typeof raw === "string" && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw.trim()))) {
    rejectRequest(400,"题目分数必须为有限非负数");
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) rejectRequest(400,"题目分数必须为有限非负数");
  return n;
}
function scoreValues(it) {
  const full=points(pick(it,["fullScore","score","totalScore","defaultScore"],null));
  const earned=points(pick(it,["earnedScore","getScore","studentScore","scoreGot","earned"],null));
  if (earned>full) rejectRequest(400,"逐题得分超出满分范围");
  return {full, earned};
}
function mpScores(paper,items) {
  const byId=new Map(), byNumber=new Map(), scores={};
  function index(map, key, question) {
    if (key == null || key === "") return;
    const k=String(key).trim();
    if (!map.has(k)) map.set(k,[]);
    map.get(k).push(question);
  }
  for (const parent of paper.questions) {
    for (const q of [parent,...(parent.sub_questions||[])]) {
      for (const key of new Set([q.mp_question_id,q.id])) index(byId,key,q);
      index(byNumber,q.exam_qno||q.qno,q);
    }
  }
  for (const it of items) {
    const id=knownId(pick(it,["questionId","topicId","id"]),"题目标识");
    const no=knownId(pick(it,["displayNo","qno","questionNo"]),"题号");
    const candidates=byId.get(id)||byNumber.get(no)||[];
    if (candidates.length!==1) rejectRequest(400,"题目无法唯一匹配目标卷");
    const q=candidates[0],sc=scoreValues(it);
    if ((id && !byId.has(id) && q.mp_question_id) || Math.abs(Number(q.score)-sc.full)>.001 || Object.hasOwn(scores,q.id)) {
      rejectRequest(400,"逐题标识、满分或重复项不符");
    }
    scores[q.id]=sc.earned;
  }
  for (const parent of paper.questions) {
    const children=parent.sub_questions||[], solved=children.filter(q=>Object.hasOwn(scores,q.id));
    if (Object.hasOwn(scores,parent.id)) {
      if (solved.length) rejectRequest(400,"同一计分组同时提供父题和子题");
    } else if (!children.length || solved.length!==children.length) {
      rejectRequest(400,"逐题成绩未覆盖整卷");
    }
  }
  return scores;
}
function resolveSubject(p) {
  const h = (p.header && typeof p.header === "object") ? p.header : {};
  const sid = String(pick(p, ["subjectId", "subject_id"]) || pick(h, ["subjectId"]) || "").trim();
  return MP_SUBJECT_MAP[sid] || null;
}

function evaluateAdmission(p, cfg) {
  if (cfg.enabled === false) return { admitted: false, reason_code: "SYNC_DISABLED", reason: "中台自动同步当前已关闭" };
  const h = (p.header && typeof p.header === "object") ? p.header : {};
  const plId = String(pick(p, ["productLineId", "product_line_id"]) || pick(h, ["productLineId"]) || "").trim();
  if (!plId) return {admitted:false,reason_code:"PRODUCT_LINE_MISSING",reason:"缺少产品线标识"};
  if (plId !== MP_PRODUCT_LINE_ID) {
    return { admitted: false, reason_code: "PRODUCT_LINE_MISMATCH", reason: `产品线不符：仅录入高中私塾(${MP_PRODUCT_LINE_ID})` };
  }
  const evType = String(pick(p, ["evaluationType", "evaluation_type", "scene"]) || pick(h, ["evaluationType"]) || "").trim().toUpperCase();
  if (evType !== "STAGE" && evType !== "阶段考") {
    return { admitted: false, reason_code: "EVALUATION_TYPE_MISMATCH", reason: `考试类型不符：收到 ${evType || "空"}，仅录入阶段考(STAGE)` };
  }
  const gId = String(pick(p, ["gradeId", "grade_id"]) || pick(h, ["gradeId"]) || "").trim();
  if (!gId) return {admitted:false,reason_code:"GRADE_MISSING",reason:"缺少年级标识"};
  if (gId !== MP_GRADE_SENIOR_3) {
    return { admitted: false, reason_code: "GRADE_MISMATCH", reason: `年级不符：仅录入高三(${MP_GRADE_SENIOR_3})` };
  }
  const st = String(pick(p, ["reviewStatus", "review_status"]) || pick(h, ["reviewStatus"]) || "").trim().toUpperCase();
  const val=p.validity ?? h.validity ?? "";
  if (!["COMPLETED", "已批阅", "已完成"].includes(st)) {
    return { admitted: false, reason_code: "REVIEW_STATUS_NOT_COMPLETED", reason: `工单未批阅完成：当前 ${st || "空"}` };
  }
  if (typeof val!=="string" || val.trim().toUpperCase()==="INVALID") return { admitted: false, reason_code: "VALIDITY_INVALID", reason: "无效工单跳过" };
  const subject = resolveSubject(p);
  const allowedSubj = cfg.allowed_subjects || SUPPORTED_SUBJECTS;
  if (!subject || !allowedSubj.includes(subject)) {
    return { admitted: false, reason_code: "SUBJECT_NOT_SUPPORTED", reason: `非高三保分五科：${subject || "未知"}` };
  }
  const examId = String(pick(p, ["evaluationExamId", "examId", "exam_id"]) || pick(h, ["evaluationExamId"]) || "").trim();
  const paperId = String(pick(p, ["paperId", "paper_id"]) || pick(h, ["paperId"]) || "").trim();
  const dm = detectExamMonth(p);
  const allowedMonths = cfg.allowed_months || ["2026-12"];
  if (!dm.month) return {admitted:false,reason_code:"MONTH_UNDETECTED",reason:"无法识别试卷月份",detected_month:null,month_source:dm.source};
  if (!allowedMonths.includes(dm.month)) return {admitted:false,reason_code:"MONTH_NOT_ALLOWED",reason:"试卷月份不在允许范围",detected_month:dm.month,month_source:dm.source};
  return {admitted:true,subject,detected_month:dm.month,month_source:dm.source,exam_id:examId,paper_id:paperId};
}

function mapTier(diff, coeff) {
  const tiers=["①","②","③","④"];
  if (tiers.includes(diff)) return diff;
  if (/^[1-4]$/.test(String(diff))) return tiers[Number(diff)-1];
  if (coeff !== undefined && coeff !== null && String(coeff).trim() !== "") {
    let c = Number(coeff);
    if (Number.isFinite(c)) {
      if (c > 0 && c <= 1) c *= 100;
      if (c >= 75) return "①";
      if (c >= 50) return "②";
      if (c >= 28) return "③";
      return "④";
    }
  }
  const d = String(diff || "").trim().toUpperCase();
  if (["EASY", "VERY_EASY", "SIMPLE", "简单", "容易"].includes(d)) return "①";
  if (["MEDIUM_HARD", "HARD_MEDIUM", "较难", "中难"].includes(d)) return "③";
  if (["HARD", "VERY_HARD", "DIFFICULT", "困难", "压轴"].includes(d)) return "④";
  return "②";
}

function parseClassTier(level, cls) {
  const t = `${level || ""} ${cls || ""}`;
  for (const k of ["卓越", "领航", "腾飞", "乘风"]) if (t.includes(k)) return k;
  const u = String(level || "").toUpperCase();
  if (u.includes("S+")) return "卓越";
  if (u.startsWith("S")) return "领航";
  if (u.includes("A+")) return "腾飞";
  if (u.startsWith("A")) return "乘风";
  return "领航";
}

function flattenItems(p) {
  const raw = p.questionScores || p.question_scores || p.items || p.questions || p.answerDetails || [];
  if (!Array.isArray(raw)) return [];
  const out = [];
  raw.forEach((it, idx) => {
    if (!it || typeof it !== "object" || Array.isArray(it)) rejectRequest(400,"题目格式无效");
    const subs = it.subQuestions || it.sub_questions || it.blanks;
    if (Array.isArray(subs) && subs.length) {
      const pno = String(pick(it, ["displayNo", "qno", "questionNo"], String(idx + 1)));
      const psec = String(pick(it, ["sectionLabel", "section", "questionTypeName"], "综合题"));
      subs.forEach((sub, si) => {
        if (!sub || typeof sub !== "object" || Array.isArray(sub))rejectRequest(400,"小题格式无效");
        out.push({
          ...sub,
          sectionLabel: sub.sectionLabel || psec,
          displayNo: String(pick(sub, ["displayNo", "qno", "questionNo"], `${pno}(${si + 1})`)),
          tags: sub.knowledgeTags || sub.tags || it.knowledgeTags || it.tags,
          difficulty: sub.difficulty ?? it.difficulty,
          difficultyCoefficient: sub.difficultyCoefficient ?? it.difficultyCoefficient,
        });
      });
    } else {
      out.push(it);
    }
  });
  return out;
}

// Inline for independent Edge function deployment. The offline build checks both copies.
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
const presets = EDGE_RULE_PRESETS;
  const previousRecommended = {
    "数学": {"full_mark":150,"has_grade":false,"bands":[{"label":"≤65（极低基础）","max":65,"rates":{"①":0.15,"②":0.05,"③":0.0,"④":0.0}},{"label":"65<分数≤84（薄弱）","max":84,"rates":{"①":0.35,"②":0.2,"③":0.05,"④":0.0}},{"label":"84<分数≤105（夯实）","max":105,"rates":{"①":0.45,"②":0.3,"③":0.05,"④":0.0}},{"label":"105<分数≤125（提分）","max":125,"rates":{"①":0.45,"②":0.3,"③":0.1,"④":0.0}},{"label":">125（冲刺拔尖）","max":null,"rates":{"①":0.5,"②":0.3,"③":0.15,"④":0.05}}],"min_guarantee_score":84},
    "物理": {"full_mark":100,"has_grade":true,"grades":[{"min":90,"grade":"A"},{"min":85,"grade":"B+"},{"min":78,"grade":"B"},{"min":65,"grade":"B-"},{"min":null,"grade":"不保分"}],"bands":[{"label":"≤38（极低基础）","max":38,"rates":{"①":0.15,"②":0.05,"③":0.0,"④":0.0}},{"label":"38<分数≤50（薄弱）","max":50,"rates":{"①":0.35,"②":0.2,"③":0.05,"④":0.0}},{"label":"50<分数≤68（夯实）","max":68,"rates":{"①":0.5,"②":0.35,"③":0.2,"④":0.05}},{"label":"68<分数≤82（提分）","max":82,"rates":{"①":0.5,"②":0.35,"③":0.2,"④":0.1}},{"label":">82（冲A拔尖）","max":null,"rates":{"①":0.55,"②":0.35,"③":0.25,"④":0.15}}]}
  };
  const rulesCalibrationVersion = 2;
  function sameRuleValue(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
    return Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => Object.hasOwn(b,k) && sameRuleValue(a[k],b[k]));
  }
  function migrateRules(db) {
    if (db.rules_calibration_version === rulesCalibrationVersion) return false;
    if (db.rules_calibration_version == null && sameRuleValue(db.rules, presets.ermo_reference_rules)) {
      db.rules = structuredClone(presets.default_rules);
    } else {
      const changes = {};
      for (const [subject, previous] of Object.entries(previousRecommended)) {
        const current = db.rules?.[subject];
        if (!current || !sameRuleValue(current.bands, previous.bands)) continue;
        const next = presets.default_rules[subject];
        changes[subject] = {...current, bands: structuredClone(next.bands)};
        if (subject === "物理" && sameRuleValue(current.grades, previous.grades)) changes[subject].grades = structuredClone(next.grades);
      }
      if (Object.keys(changes).length) db.rules = {...db.rules, ...changes};
    }
    db.rules_calibration_version = rulesCalibrationVersion;
    return true;
  }

const strongJSON = { type: "json", consistency: "strong" };
const journalKey = v => "changes-v2/" + v + ".json";

// Reverse lexicographic keys put the highest completed snapshot first.
// The V1 key remains a compatibility snapshot. The journal is authoritative.
const checkpointPrefix = "snapshots-v3/";
const checkpointKey = v => checkpointPrefix + String(Number.MAX_SAFE_INTEGER - v).padStart(16, "0") + ".json";
async function latestSnapshot(store) {
  if (store.list) {
    try {
      const {blobs} = await store.list({prefix:checkpointPrefix, consistency:"strong", limit:1, paginate:false});
      const key = blobs?.[0]?.key;
      if (key) {
        const db = await store.get(key, strongJSON);
        if (db && checkpointKey(db.version) === key) return db;
      }
    } catch (_) { /* Fall back to V1 plus journal. */ }
  }
  return store.get(STATE_KEY, strongJSON);
}
function recordRequest(db, rev) {
  if (rev.request_id) db.recentRequests = [...(db.recentRequests || []), rev.request_id].slice(-512);
}
async function checkpoint(store, db) {
  const opts = {cacheControl:"no-store"};
  // Never remove journals. Only retire a snapshot after a newer one is durable.
  try {
    await store.setJSON(checkpointKey(db.version), db, {...opts, onlyIfNew:true});
  } catch (err) {
    if (err.code === "PRECONDITION_FAILED") return;
    console.warn("快照暂不可用，保留兼容检查点");
  }
  await store.setJSON(STATE_KEY, db, opts);
  if (store.delete && db.version > 48) await store.delete(checkpointKey(db.version - 48));
}

async function readFullDb(store, attempt = 0) {
  const db = await latestSnapshot(store);
  if (!db) return null;
  db.version ||= 1;
  while (true) {
    const v0 = db.version + 1;
    const batch = await Promise.all([0, 1, 2, 3].map(d => store.get(journalKey(v0 + d), strongJSON)));
    let n = 0;
    for (const entry of batch) {
      if (!entry) break;
      apply(db, entry.event);
      db.updated_at=entry.updated_at;
      recordRequest(db,entry);
      db.version++;
      n++;
    }
    if (n < 4) break;
  }
  if (db.rules_calibration_version !== rulesCalibrationVersion) {
    const migrated = {rules: db.rules, rules_calibration_version: db.rules_calibration_version};
    migrateRules(migrated);
    const event = {action:"calibrate_rules", rules_calibration_version:rulesCalibrationVersion};
    if (migrated.rules !== db.rules) event.rules = migrated.rules;
    const revision = {event, updated_at:Date.now()};
    try {
      await store.setJSON(journalKey(db.version + 1), revision, {cacheControl:"no-store", onlyIfNew:true});
    } catch (err) {
      if (err.code !== "PRECONDITION_FAILED") throw err;
      if (attempt >= 12) rejectRequest(409, "当前同时保存人数较多，请重试", "WRITE_CONFLICT");
      return readFullDb(store, attempt + 1);
    }
    apply(db,event);
    db.version++;
    db.updated_at = revision.updated_at;
  }
  return db;
}

  function syllabusKey(x){return [x.subject,x.grade,x.tier,x.term].join("|");}
  function mergeSyllabuses(existing, incoming) {
    const byKey = new Map((existing || []).map(item=>[syllabusKey(item),item]));
    incoming.forEach(item=>byKey.set(syllabusKey(item),item));
    return [...byKey.values()];
  }
  function apply(db, e) {
    const pid = e.paper_id;
    switch (e.action) {
      case "upsert_syllabuses": db.syllabuses = mergeSyllabuses(db.syllabuses, e.syllabuses); break;
      case "add_builtins":
        if(e.english)db.papers[db.papers.findIndex(x=>x.id==="summer_2026_english")]=e.english;
        if (e.syllabuses?.length) db.syllabuses = mergeSyllabuses(db.syllabuses, e.syllabuses);
        for (const p of e.papers) { db.papers.push(p); db.students[p.id] = e.students[p.id]; }
        break;
      case "set_security": break; // Ignore legacy journal entries.
      case "set_leader_lock": db.leader_locked = Boolean(e.leader_locked); break;
      case "mp_log_skip": if(e.log_entry){db.mp_sync_logs=[e.log_entry,...(db.mp_sync_logs||[])].slice(0,50);} break;
      case "set_mp_config": db.mp_config = e.mp_config; break;
      case "mp_upsert_work_order": {
        if (e.paper && !db.papers.some(p => p.id === e.paper.id)) {
          db.papers.push(e.paper);
          db.students[e.paper.id] ||= [];
        }
        const list = db.students[pid] ||= [];
        const woId = e.student.mp_work_order_id;
        const idx = list.findIndex(s => s.id === e.student.id || (woId && s.mp_work_order_id === woId));
        if (idx < 0) list.push(e.student); else list[idx] = e.student;
        if (e.log_entry) {
          db.mp_sync_logs ||= [];
          db.mp_sync_logs.unshift(e.log_entry);
          if (db.mp_sync_logs.length > 50) db.mp_sync_logs.length = 50;
        }
        break;
      }
      case "calibrate_rules":
        if (e.rules) db.rules = e.rules;
        db.rules_calibration_version = e.rules_calibration_version ?? 1;
        break;
      case "update_rules":
        db.rules = e.rules;
        if (e.rules_calibration_version != null) db.rules_calibration_version = e.rules_calibration_version;
        break;
      case "replace_all": Object.assign(db, e.db); break;
      case "add_paper": db.papers.push(e.paper); db.students[e.paper.id] = []; break;
      case "rename_paper": db.papers.find(p => p.id === pid).name = e.name; break;
      case "delete_paper": db.papers = db.papers.filter(p => p.id !== pid); delete db.students[pid]; break;
      case "replace_paper": db.papers[db.papers.findIndex(p=>p.id===pid)] = e.paper; db.students[pid] = e.students; break;
      case "update_questions": Object.assign(db.papers.find(p => p.id === pid), {questions:e.questions,full_mark:e.full_mark}); if(e.students)db.students[pid]=e.students; break;
      case "import_students": db.students[pid] = e.students; break;
      case "append_students": {
        const list = db.students[pid] ||= [];
        const sigOf = s => JSON.stringify([s.name, s.scores || {}]);
        const existingIds = new Set(list.map(s => s.id));
        const existingSigs = new Set(list.map(sigOf));
        for (const stu of (e.students || [])) {
          const sig = sigOf(stu);
          if (existingIds.has(stu.id) || (!e.by_id && existingSigs.has(sig))) continue;
          existingIds.add(stu.id);
          existingSigs.add(sig);
          list.push(stu);
        }
        break;
      }
      case "patch_contracts": {
        const list = db.students[pid] || [];
        const cmap = e.contracts || {};
        for (const stu of list) {
          if (Object.prototype.hasOwnProperty.call(cmap, stu.name)) {
            stu.contract_score = cmap[stu.name];
          }
        }
        break;
      }
      case "delete_student": db.students[pid] = (db.students[pid] || []).filter(s => s.id !== e.student_id); break;
      case "upsert_student": {
        const list = db.students[pid] ||= [];
        const index = list.findIndex(s => s.id === e.student.id);
        if (index < 0) list.push(e.student); else list[index] = e.student;
        break;
      }
    }
  }


const scoringLevels=["①","②","③","④"].map(code=>({code,label:code}));
function calcSummary(paper,student,rules) {
  const c=ScoreEngine.calculateStudent(paper,student.scores,rules,student.contract_score,scoringLevels);
  return {current_total:c.current_total,full_mark:paper.full_mark,final_score:c.final_score,grade:c.grade,band_label:c.band_label,eligible:c.guarantee_eligible,guarantee_eligible:c.guarantee_eligible,guarantee_status:c.guarantee_status};
}
function reportUrl(origin,paper,student) {
  const parts=new URLSearchParams({embed:"middle-platform",workOrderId:student.mp_work_order_id||"",action:"report"});
  return origin.replace(/\/$/,"")+"/?"+parts;
}
async function inputFingerprint(row) {
  const sortedJson=object=>"{"+Object.keys(object).sort().map(k=>JSON.stringify(k)+":"+object[k]).join(",")+"}";
  const fields={};
  for (const key of ["name","student_no","mp_student_id","class_name","class_type","campus_name","teacher_name","source_paper","mp_exam_id","mp_paper_id","mp_answer_card_no"]) {
    fields[key]=JSON.stringify(row[key]||"");
  }
  const values={};
  for (const [key,value] of Object.entries(row.scores||{})) {
    const bytes=new Uint8Array(8);
    new DataView(bytes.buffer).setFloat64(0, Number(value)||0, false);
    values[key]=JSON.stringify(hexBytes(bytes));
  }
  fields.scores=sortedJson(values);
  return digest(sortedJson(fields));
}
function validTime(raw) {
  if(!raw)return null;
  let src=String(raw).trim().replace(" ","T");
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(src))rejectRequest(400,"reviewedAt 日期时间无效");
  if(!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(src))src+="+08:00";
  if(!Number.isFinite(Date.parse(src)))rejectRequest(400,"reviewedAt 日期时间无效");
  return new Date(src).toISOString();
}
async function buildIngestEvent(db, payload, origin) {
  if(!payload||typeof payload!=="object"||Array.isArray(payload))rejectRequest(400,"工单格式无效");

  const cfg = db.mp_config || defaultConfig();
  const h = (payload.header && typeof payload.header === "object") ? payload.header : {};
  const stu = (payload.student && typeof payload.student === "object") ? payload.student : {};
  const ids=["workOrderId","work_order_id","productLineId","product_line_id","gradeId","grade_id","subjectId","subject_id","paperId","paper_id","examId","exam_id","evaluationExamId","studentNo","student_no"];
  for (const obj of [payload,h,stu]) {
    for (const [key,value] of Object.entries(obj)) {
      if (ids.includes(key) || key === "id" || /(?:Id|_id|No)$/.test(key)) knownId(value,key);
    }
  }
  const woId=knownId(pick(payload,["workOrderId","work_order_id","id"])||pick(h,["workOrderId","id"]),"workOrderId",true);
  if (!woId) throw Object.assign(new Error("缺少必填字段 workOrderId"), { status: 400 });

  if(payload.header && (typeof payload.header!=="object" || Array.isArray(payload.header)))rejectRequest(400,"header 格式无效");
  const gate = evaluateAdmission(payload, cfg);
  if (!gate.admitted) {
    return {
      skipped: true,
      response: { ok: true, status: "skipped", admitted: false, work_order_id: woId, reason_code: gate.reason_code, reason: gate.reason, detected_month: gate.detected_month || null, month_source:gate.month_source, allowed_months: cfg.allowed_months || ["2026-12"] },
    };
  }
  const studentName = String(pick(stu, ["studentName", "name"]) || pick(payload, ["studentName", "student_name"]) || pick(h, ["studentName"]) || "").trim();
  const studentNo = String(pick(stu, ["studentNo", "student_no"]) || pick(payload, ["studentNo", "student_no"]) || pick(h, ["studentNo"]) || "").trim();
  if (!studentName) throw Object.assign(new Error("缺少学生姓名 studentName"), { status: 400 });
  const items = flattenItems(payload);
  if (!items.length || items.length>1500) throw Object.assign(new Error("缺少逐题批改得分列表 questionScores"), { status: 400 });

  const paperMap = cfg.paper_id_map || {};
  const paperName = String(pick(payload, ["paperName","paper_name","examName","evaluationName"])||pick(h,["examName"])||"").trim();
  const mapped=paperMap[gate.paper_id] || paperMap[gate.exam_id];
  const legacyCandidates=(!gate.paper_id && !gate.exam_id) ? db.papers.filter(x=>x.source==="middle_platform" && !x.middle_platform_paper_id && !x.middle_platform_exam_id && x.subject===gate.subject && x.sync_month===gate.detected_month && x.name===paperName) : [];
  if (legacyCandidates.length>1) rejectRequest(409,"现有试卷无法唯一匹配","AMBIGUOUS_PAPER");
  const legacy=legacyCandidates[0];
  const targetPid=mapped || (gate.paper_id?await localId("mp_",gate.paper_id):gate.exam_id?await localId("mp_exam_",gate.exam_id):legacy?.id||"mp_"+gate.detected_month.replace("-","")+"_"+(await digest(gate.subject+"|"+gate.detected_month+"|"+paperName)).slice(0,10));
  let paper=db.papers.find(p=>p.id===targetPid), newPaper=null;
  if(paper && paper.subject!==gate.subject)rejectRequest(400,"目标试卷学科不符");

  if (!paper) {
    if (mapped || cfg.auto_create_paper === false) {
      return { skipped: true, response: { ok: true, status: "skipped", admitted: false, work_order_id: woId, reason_code: "PAPER_NOT_MAPPED", reason: "未配置试卷映射且关闭了自动建卷" } };
    }
    const questions = items.map((it, i) => {
      const qno = knownId(pick(it, ["displayNo","qno","questionNo"],String(i+1)),"题号",true);
      const sec = String(pick(it, ["sectionLabel", "section", "questionTypeName", "questionType"], "测评题")).trim();
      const fs = scoreValues(it).full;
      const rawTags = it.knowledgeTags || it.tags || it.tag;
      return {
        id: `q${i + 1}`,
        index: i + 1,
        mp_question_id: knownId(pick(it, ["questionId", "topicId", "id"]),"题目标识") || null,
        section: sec,
        module: sec,
        qno,
        score_col: `第${i + 1}题`,
        ...officialTag(gate.subject,rawTags,sec),
        score: Math.round(fs * 100) / 100,
        difficulty: mapTier(pick(it, ["difficulty", "tier"]), pick(it, ["difficultyCoefficient", "difficulty_coefficient"])),
        answer: String(pick(it, ["standardAnswer", "answer"], "以中台标准答案为准")).slice(0, 500),
        stem: String(pick(it, ["stem", "stemSummary"], `中台第 ${qno} 题（${sec}）`)).slice(0, 600),
      };
    });
    const fullMark = Math.round(questions.reduce((s, q) => s + q.score, 0) * 100) / 100;
    const [yr, mn] = gate.detected_month.split("-");
    newPaper = {
      id: targetPid,
      name: paperName || `高三${gate.subject}${yr}年${Number(mn)}月阶段考`,
      category: "middle_platform",
      term: `${yr}年${Number(mn)}月阶段考（中台同步）`,
      sync_month: gate.detected_month,
      subject: gate.subject,
      full_mark: fullMark,
      source: "middle_platform",
      middle_platform_paper_id: gate.paper_id || null,
      middle_platform_exam_id: gate.exam_id || null,
      source_file: `中台测评工单自动同步 (${gate.detected_month})`,
      description: `由家辉教学教研中台（高中私塾·高三·阶段考·${gate.detected_month}）自动同步生成，共 ${questions.length} 题。`,
      created_at: new Date().toISOString(),
      questions,
    };
    paper = newPaper;
  }

  const declared=pick(payload,["fullScore","full_mark"],pick(h,["fullScore"],null));
  if (!(paper.full_mark>0) || (declared!==null && Math.abs(points(declared)-paper.full_mark)>.001)) rejectRequest(400,"卷面满分与题目总分不符");
  const scores=mpScores(paper,items);
  const canonicalId=await localId("mp_wo_",woId);
  let prev=null;
  for(const [pid,list] of Object.entries(db.students)){
    for (const existing of list) {
      if (existing.mp_work_order_id===woId) {
        if (pid!==targetPid || prev) rejectRequest(409,"工单已绑定其他记录","WORK_ORDER_CONFLICT");
        prev=existing;
      } else if (pid===targetPid && existing.id===canonicalId) {
        rejectRequest(409,"工单记录标识冲突","WORK_ORDER_CONFLICT");
      }
    }
  }
  const sourceStudentId=knownId(pick(stu,["studentId","student_id"])||pick(payload,["studentId","student_id"])||pick(h,["studentId"]),"学生标识");
  if (prev) {
    const matchingNo=prev.student_no && studentNo && prev.student_no===studentNo;
    const matchingId=prev.mp_student_id && sourceStudentId && prev.mp_student_id===sourceStudentId;
    if ((prev.student_no && studentNo && !matchingNo) || (prev.mp_student_id && sourceStudentId && !matchingId) ||
        (!matchingNo && !matchingId && prev.name!==studentName)) rejectRequest(409,"工单的学生标识发生冲突","WORK_ORDER_CONFLICT");
  }
  const reviewed=validTime(payload.reviewedAt || h.reviewedAt || payload.reviewed_at);


  const className = String(pick(stu, ["className", "class_name"]) || pick(payload, ["className"]) || pick(h, ["className"]) || "").trim();
  const classLevel = String(pick(stu, ["classLevelName", "class_level_name"]) || pick(payload, ["classLevelName"]) || pick(h, ["classLevelName"]) || "").trim();
  const nowStr = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 19).replace("T", " ");

  const student = {
    id: prev ? prev.id : canonicalId,
    paper_id: targetPid,
    name: studentName,
    student_no: studentNo || prev?.student_no || null,
    mp_student_id:sourceStudentId || prev?.mp_student_id || null,
    grade_level: "高三",
    class_name: className,
    class_type: parseClassTier(classLevel, className),
    campus_name: String(pick(stu, ["campusName"]) || pick(payload, ["campusName"]) || ((className.match(/【([^】]+)】/) || [])[1] || "")).trim() || null,
    teacher_name: String(pick(stu, ["teacherName"]) || pick(payload, ["teacherName", "reviewerName"]) || "").trim() || null,
    source_paper: paperName || paper.name,
    scores,
    contract_score: prev?.contract_score ?? null,
    note: prev?.note ?? `中台工单自动同步（${gate.detected_month}）`,
    source: "middle_platform",
    mp_work_order_id: woId,
    mp_exam_id: gate.exam_id || null,
    mp_paper_id: gate.paper_id || null,
    mp_answer_card_no: knownId(pick(payload,["answerCardNo"]) || pick(h,["answerCardNo"]),"答题卡号")||null,
    mp_reviewed_at: reviewed,
    mp_synced_at: nowStr,
  };
  student.mp_input_fingerprint=await inputFingerprint(student);
  const oldTime=validTime(prev?.mp_reviewed_at);
  if (prev && oldTime && (!reviewed || reviewed<oldTime)) return {response:{ok:true,status:"skipped",admitted:false,reason_code:"STALE_REVISION",work_order_id:woId}};
  const priorFingerprint=prev && (prev.mp_input_fingerprint || await inputFingerprint(prev));
  const duplicate=Boolean(prev && oldTime===reviewed && priorFingerprint===student.mp_input_fingerprint);
  if (prev && oldTime===reviewed && !duplicate) rejectRequest(409,"同一工单修订时间冲突","REVISION_CONFLICT");
  const calc=calcSummary(paper,duplicate ? prev : student,db.rules);
  const preview=reportUrl(origin,paper,student);
  const status=duplicate?"duplicate":prev?"updated":"imported";
  const response={ok:true,admitted:true,status,work_order_id:woId,student_id:student.id,paper_id:targetPid,
    paper_created:Boolean(newPaper),paper_name:paper.name,subject:gate.subject,detected_month:gate.detected_month,
    month_source:gate.month_source,matched_questions:Object.keys(scores).length,total_questions:paper.questions.length,
    guarantee_calc:calc,report_preview_url:preview};
  if(duplicate)return {response};
  const log_entry={at:nowStr,status,reason_code:"ADMITTED",work_order_id:woId,paper_id:targetPid,detected_month:gate.detected_month};
  return {response,event:{action:"mp_upsert_work_order",paper_id:targetPid,paper:newPaper,student:{...prev,...student},log_entry}};
}

// Shared by the live entry form and the standalone data and Excel adapters.
const ScoreEngine = (() => {
  // Excel keeps 15 significant decimal digits and rounds midpoint ties away from zero.
  function roundScore(value, digits = 0) {
    const scale = 10 ** digits;
    const scaled = Number((Math.abs(value) * scale).toPrecision(15));
    return Math.sign(value) * Math.round(scaled) / scale;
  }

  function decimalValue(raw) {
    if (typeof raw === "string" && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw.trim())) return NaN;
    return Number(raw);
  }

  function rawQuestionScore(question, index, scores) {
    const qno = String(question.qno ?? "").trim();
    const simple = qno.replace(/（/g, "(").replace(/）/g, ")");
    const fullWidth = simple.replace(/\(/g, "（").replace(/\)/g, "）");
    const keys = [question.id, String(index + 1), qno, question.score_col, simple, fullWidth,
      `第${simple}题`, `第${fullWidth}题`, `第${index + 1}题`];
    for (const key of keys) {
      if (key && Object.prototype.hasOwnProperty.call(scores, key) && scores[key] != null) return scores[key];
    }
    return undefined;
  }

  function childScore(question, scores) {
    if (!Object.prototype.hasOwnProperty.call(scores, question.id)) return null;
    const raw = scores[question.id];
    if (typeof raw !== "string" && typeof raw !== "number") return null;
    const value = decimalValue(raw);
    return Number.isFinite(value) ? Math.min(Number(question.score), Math.max(0, value)) : null;
  }

  function questionScore(question, index, scores) {
    const children = (question.sub_questions || []).map(child => childScore(child, scores));
    if (children.some(v => v !== null)) return children.reduce((sum, v) => sum + (v || 0), 0);
    const value = decimalValue(rawQuestionScore(question, index, scores));
    return Number.isFinite(value) ? Math.min(Number(question.score), Math.max(0, value)) : 0;
  }

  function normalizeTier(s) {
    const t = String(s || "").trim();
    for (const c of ["①", "②", "③", "④"]) if (t.startsWith(c)) return c;
    if (t === "1" || t === "一") return "①";
    if (t === "2" || t === "二") return "②";
    if (t === "3" || t === "三") return "③";
    if (t === "4" || t === "四") return "④";
    return "②";
  }

  function tierFullLabel(code, levels) {
    const c = normalizeTier(code);
    const f = levels.find((x) => x.code === c);
    return f ? f.label : levels[1].label;
  }

  function matchBand(subject, total, rules) {
    const sr = rules[subject] || rules["物理"];
    for (const b of sr.bands) {
      if (b.max === null || total <= b.max) return b;
    }
    return sr.bands[sr.bands.length - 1];
  }

  function computeGrade(subject, finalScore, rules) {
    const sr = rules[subject];
    if (!sr || !sr.has_grade) return null;
    for (const g of sr.grades || []) {
      if (g.min === null || finalScore >= g.min) return g.grade;
    }
    return "不保分";
  }

  function calculateStudent(paper, scoresMap, rules, contractScore, levels) {
    const subject = paper.subject;
    const questions = paper.questions;
    const tierStats = {};
    for (const c of ["①", "②", "③", "④"]) {
      tierStats[c] = { code: c, label: tierFullLabel(c, levels), count: 0, full: 0, earned: 0, lost: 0, rate: 0, recovered: 0 };
    }
    const secOrder = [];
    const secStats = Object.create(null);
    let totalFull = 0, totalEarned = 0;
    const qDetails = [];

    const parents = [], allocations = [];
    function detail(q, full, earned, section) {
      const code = normalizeTier(q.difficulty);
      return {id: q.id, qno: q.exam_qno || q.qno, section, tag: q.tag, difficulty: code, difficulty_label: tierFullLabel(code, levels),
        full, earned, lost: roundScore(full - earned, 2), score_rate: full ? roundScore(earned / full, 4) : 0};
    }
    questions.forEach((parent, idx) => {
      const children = parent.sub_questions || [];
      const full = Number(parent.score), earned = questionScore(parent, idx, scoresMap);
      const section = parent.section || parent.module || "综合";
      totalFull += full;
      totalEarned += earned;
      if (!secStats[section]) {
        secOrder.push(section);
        secStats[section] = {section, count: 0, full: 0, earned: 0, lost: 0};
      }
      const ss = secStats[section];
      ss.count += children.length || 1;
      ss.full += full;
      ss.earned += earned;
      ss.lost += full - earned;
      const subScores = children.map(q => childScore(q, scoresMap)), exact = subScores.some(v => v !== null);
      const parentRow = detail(parent, full, earned, section), byTier = {};
      (children.length ? children : [parent]).forEach((q, i) => {
        const fm = Number(q.score), tier = normalizeTier(q.difficulty);
        const share = full ? fm / full : 0;
        const actual = !children.length ? earned : exact ? (subScores[i] || 0) : earned * share;
        const lost = !children.length || exact ? fm - actual : (full - earned) * share;
        const ts = tierStats[tier];
        ts.count++; ts.full += fm; ts.earned += actual; ts.lost += lost;
        if (children.length) {
          const part = byTier[tier] || (byTier[tier] = {full: 0, lost: 0});
          part.full += fm; part.lost += lost;
          if (exact) qDetails.push({...detail(q, fm, actual, section), parent_id: parent.id, parent_qno: parent.qno,
            score_mode: "subquestion", entered: subScores[i] !== null});
        }
      });
      if (children.length) {
        parentRow.score_mode = exact ? "exact_parent" : "weighted_parent";
        parentRow.tier_weights = Object.fromEntries(Object.entries(byTier).map(([t,v]) => [t,full ? roundScore(v.full/full,8) : 0]));
        parents.push(parentRow);
        allocations.push([parentRow, byTier]);
      }
      if (!exact) qDetails.push(parentRow);
    });

    totalEarned = Number(totalEarned.toPrecision(15));
    totalFull = Number(totalFull.toPrecision(15));
    const band = matchBand(subject, totalEarned, rules);

    let totalRec = 0;
    const tierList = [];
    for (const c of ["①", "②", "③", "④"]) {
      const ts = tierStats[c];
      const r = Number(band.rates[c]) || 0;
      const rec = ts.lost * r;
      ts.rate = r;
      ts.recovered = roundScore(rec, 4);
      ts.score_rate = ts.full > 0 ? roundScore(ts.earned / ts.full, 4) : null;
      ts.full = roundScore(ts.full, 2);
      ts.earned = roundScore(ts.earned, 2);
      ts.lost = roundScore(ts.lost, 2);
      totalRec += rec;
      tierList.push(ts);
    }

    qDetails.forEach((qd) => {
      const r = Number(band.rates[qd.difficulty]) || 0;
      qd.recovery_rate = r;
      const lost = qd.score_mode === "subquestion" ? qd.full - qd.earned : qd.lost;
      qd.recoverable = roundScore(lost * r, 3);
    });

    for (const [parent, byTier] of allocations) {
      let rec = 0, lost = 0, weighted = 0;
      for (const [tier, v] of Object.entries(byTier)) {
        rec += v.lost * band.rates[tier];
        lost += v.lost;
        weighted += v.full * band.rates[tier];
      }
      parent.recovery_rate = roundScore(lost ? rec/lost : parent.full ? weighted/parent.full : 0, 8);
      parent.recoverable = roundScore(rec, 3);
    }

    const hasOralBonus = subject === "英语" && totalFull === 140;
    const oralBonus = hasOralBonus ? (totalEarned / 140) * 10 : 0;
    const finalFullMark = hasOralBonus ? 150 : roundScore(totalFull);

    const finalRaw = totalEarned + totalRec + oralBonus;
    let finalScore = roundScore(finalRaw);
    if (finalScore > finalFullMark) finalScore = finalFullMark;
    const grade = computeGrade(subject, finalScore, rules);
    let eligible = true;
    if (subject === "物理" || subject === "化学") {
      eligible = grade !== "不保分";
    } else if (subject === "数学" || subject === "英语") {
      const threshold = rules[subject]?.min_guarantee_score;
      eligible = threshold == null || totalEarned > threshold;
    }

    const sections = secOrder.map((sec) => {
      const ss = secStats[sec];
      return {
        section: sec,
        count: ss.count,
        full: roundScore(ss.full, 2),
        earned: roundScore(ss.earned, 2),
        lost: roundScore(ss.lost, 2),
        score_rate: ss.full > 0 ? roundScore(ss.earned / ss.full, 4) : 0,
      };
    });

    const pOrder = { "①": 0, "②": 1, "③": 2, "④": 3 };
    const weakPoints = qDetails
      .filter((x) => x.lost > 0)
      .sort((a, b) => b.recoverable - a.recoverable || pOrder[a.difficulty] - pOrder[b.difficulty] || b.lost - a.lost)
      .slice(0, 10);

    let contractNum = null, contractStatus = null, contractDiff = null;
    if (contractScore !== null && contractScore !== undefined && String(contractScore).trim() !== "") {
      const n = decimalValue(contractScore);
      if (Number.isFinite(n)) {
        contractNum = n;
        contractStatus = "有合同分";
        contractDiff = roundScore(finalScore - n, 2);
      } else {
        contractStatus = String(contractScore).trim();
      }
    }

    return {
      subject,
      paper_id: paper.id,
      full_mark: totalFull,
      final_full_mark: finalFullMark,
      current_total: roundScore(totalEarned, 2),
      score_rate: totalFull > 0 ? roundScore(totalEarned / totalFull, 4) : 0,
      band_label: band.label,
      band_rates: { ...band.rates },
      total_lost: roundScore(totalFull - totalEarned, 2),
      recovered_score: roundScore(totalRec, 2),
      listening_bonus: roundScore(oralBonus, 2),
      final_raw: roundScore(finalRaw, 2),
      final_score: finalScore,
      guarantee_eligible: eligible,
      guarantee_status: eligible ? "可保分" : "建议不保分",
      gain: roundScore(finalScore - totalEarned, 2),
      grade,
      tiers: tierList,
      sections,
      questions: qDetails,
      ...(parents.length ? {parent_questions: parents} : {}),
      weak_points: weakPoints,
      contract_raw: contractScore ?? null,
      contract_num: contractNum,
      contract_status: contractStatus,
      contract_diff: contractDiff,
    };
  }

  return { calculateStudent, questionScore, childScore, rawQuestionScore, roundScore, normalizeTier, tierFullLabel };
})();


const EDGE_CHILD_TAGS = {
  "物理": "0 万有引力与宇宙航行｜万有引力与宇宙航行｜万有引力与宇宙航行\n14 定律的应用｜万有引力定律的应用\n20 不同轨道上的卫星各物理量的比较\n20 中子星与黑洞问题\n20 卫星发射及变轨问题中各物理量的变化\n22 的各个物理量计算\n23 追及相遇问题\n20 发射速度和环绕速度\n20 同步卫星、近地卫星与赤道上物体的比较\n24 的运行中哪些量相同\n20 地球同步卫星与其他卫星的对比\n20 多星运动问题\n20 天体运动中机械能的变化\n20 宇宙学问题\n20 引力势能及其应用\n20 拉格朗日点\n20 潮汐问题\n20 理解双星系统的特征\n20 第一宇宙速度的意义及推导\n21 三宇宙速度\n21 二宇宙速度\n20 类比地球求解其他星球的宇宙速度\n20 航天器中的失重现象\n20 计算双星问题中双星的总质量\n26 的线速度、角速度与引力\n20 近地卫星与黄金代换\n16 ｜万有引力定律的内容、推导及适用范围\n21 常量的测定\n21 的计算\n17 不同纬度的重力加速度\n18 计自转，万有引力与地球表面的重力加速度\n17 其他星球表面的重力加速度\n17 在地球上空距离地心r=R+h处的重力加速度g'\n17 天体自转对自身结构及表面g的影响\n17 已知地月/卫系统常识可以求出的物理量\n19 近地表运行周期求密度\n17 根据已知量计算出天体的质量\n17 空壳内及地表下的万有引力\n17 计算中心天体的质量和密度\n17 预言彗星的回归，发现未知天体\n10 牛顿力学局限性与相对论初步｜“同时”的相对性\n24 宇宙起源和演化\n24 广义相对性原理和等效原理\n28 论的几个结论\n24 时间间隔的相对性及其验证\n24 牛顿力学局限性与相对论初步\n24 狭义相对论的两个基本假设\n24 相对论质量\n27 速度变换公式\n24 经典相对性原理\n24 长度的相对性\n10 行星的运动｜天体运动的探索历程\n16 开普勒第一定律\n20 三定律\n20 二定律\n16 行星的运动\n0 交变电流｜交变电流的产生｜中性面及其性质\n13 交变电流的产生\n14 流发电机原理和示意图\n15 电在示波器上的显示\n13 判断线圈转到不同位置的电流方向\n10 概念｜交变电流的概念\n9 ｜交变电流\n5 变压器｜变压器\n12 两端电路的动态分析\n12 原副线圈频率和相位的关系\n13 理与结构\n9 探究变压器电压与匝数的关系\n9 理想变压器两端功率的计算\n16 电压与匝数的关系\n14 原副线圈的电流关系及其推导\n9 电压互感器\n10 流互感器\n9 结合图象计算变压器两端的电表示数\n9 自耦变压器\n5 描述交变电流的物理量｜交变电流在家庭电路及家用电器中的应用\n20 的相位和相位差\n17 流电的u-t图像和i-t图像\n19 频率的意义\n16 从不同位置开始计时交变电流的表达式\n16 其他类型交流电的图像\n16 各物理量改变对正弦交流电的影响\n16 外部条件改变对交变电流峰值的影响\n16 描述交变电流的物理量\n16 有效值的定义、一般交流电的有效值\n19 读取交流电表示数的含义\n16 根据图象判定交流电的峰值和有效值\n18 有效值计算交流电路中的电功、电功率和焦耳热\n18 线圈位置计算交变电流的瞬时值\n16 正弦交流电的I-t图像\n18 式交变电流瞬时值的表达式及其推导\n20 流电的电动势和电流有效值\n16 用电器铭牌上的额定电压与额定功率\n16 线圈转动产生的交变电流的峰值及其表达式\n16 计算氖灯泡/霓虹灯等灯泡的发光时间和次数\n18 线圈转动过程中电动势和电流的平均值\n18 转动过程中通过线圈截面的电量\n5 电感和电容对交变电流的影响｜低频扼流圈与高频扼流圈\n19 含有电感器和电容器的滤波电路\n19 电容器在电子技术中的应用\n22 对交流电的导通和阻碍作用\n22 的容抗\n20 感和电容对交变电流的影响\n21 器在电子技术中的应用\n23 直流电路和交流电路的作用\n22 的感抗\n19 频率改变对交流电路中小灯泡亮度的影响\n5 远距离输电｜升压变压器和降压变压器\n11 影响输电损耗的因素\n11 用户端功率改变判断输电线路中物理量变化\n11 计算用户端用电器的数量\n11 远距离输电\n16 在导线上损失功率的计算\n11 降压变压器原线圈电压的计算\n11 高压输电的原理与优点\n0 传感器｜传感器及其元件｜传感器及其元件\n15 定义及原理\n12 光敏电阻\n12 热敏电阻\n12 金属热电阻\n12 霍尔元件\n7 的应用｜传感器的应用\n11 光传感器\n12 控开关\n11 压（拉）力传感器\n11 温度传感器\n13 报警器\n7 ｜传感器\n0 光学实验｜光学实验｜光学实验\n5 测量玻璃的折射率｜根据侧移量判断折射率大小\n14 测量玻璃的折射率\n14 用插针法测介质折射率的实验步骤和数据处理\n27 目的、原理、器材\n25 注意事项和误差分析\n5 用双缝干涉实验测量光的波长｜杨氏双缝干涉实验的实验步骤和数据处理\n30 目的、原理\n28 注意事项和误差分析\n19 用双缝干涉实验测量光的波长\n2 ｜光学｜光学\n4 的反射与折射｜光的反射与折射\n5 波动性｜光的波动性\n3 透镜成像与常用光学仪器｜透镜成像与常用光学仪器\n1 的偏振｜偏振现象及其解释｜偏振现象及其解释\n7 的应用｜偏振的应用\n5 光的偏振｜光的偏振\n2 干涉｜光的干涉｜光的干涉\n5 双缝干涉｜单色光与白光的双缝干涉图样\n10 双缝干涉\n10 发生双缝干涉的条件\n10 已知光程差和频率判断某点的明暗条纹\n10 干涉条纹间距与波长的关系\n10 改变双缝到光屏距离判断条纹间距的变化\n14 间距判断条纹间距的变化\n10 更换光的颜色判断条纹间距的变化\n5 薄膜干涉｜增透膜与增反膜\n10 检查工件的平整度\n10 薄膜干涉\n14 现象和原理\n2 折射｜光的折射定律｜三棱镜色散\n12 光的折射定律\n18 、折射率\n16 现象、光路的可逆性\n12 根据光的偏折程度比较折射率大小\n14 反射与折射定律画出光路图\n9 ｜光的折射\n5 折射率｜不同色光在同一介质中的波长与波速\n9 了解各色光在真空中的频率和波长\n9 折射率\n12 的波长表达式和速度表达式\n2 直线传播与反射｜光沿直线传播｜光在真空中的传播速度\n18 沿直线传播\n17 用光沿直线传播解释生活中的现象\n11 的反射｜光的反射\n19 定律\n19 现象\n12 直线传播与反射｜光的直线传播与反射\n2 衍射｜光的衍射｜光的衍射\n5 衍射图样｜单缝衍射和小孔衍射图样\n10 泊松亮斑\n10 衍射光栅\n12 图样\n7 条件｜光发生明显衍射的条件\n11 的干涉与衍射的联系\n10 衍射条件\n10 调节单缝的宽度观察条纹变化\n0 全反射｜全反射现象｜全反射光束的能量分析\n13 现象\n15 的光路图\n7 的应用｜光导纤维\n11 全反射棱镜\n14 的应用\n8 条件｜光疏介质和光密介质\n11 全反射的条件\n11 发生全反射的条件、临界角\n11 折射和全反射的综合问题\n11 根据全反射条件判断光能否发生全反射\n13 条件画出全反射的光路图\n7 ｜全反射\n0 分子动理论｜分子热运动｜分子热运动\n17 的基本概念\n12 布朗运动微粒运动的观测记录图象\n16 的定义、现象和解释\n12 影响分子热运动的因素——温度\n14 微粒布朗运动快慢的因素\n14 扩散现象快慢的因素\n12 扩散现象解释分子热运动\n12 气体分子热运动的特点\n14 压强的微观意义\n14 温度的微观意义、气体分子速率分布图像\n12 生活中的扩散现象\n8 的大小｜分子的大小\n14 直径大小的数量级\n12 计算分子的体积\n14 物质的体积\n8 间的相互作用力｜分子存在相互作用力的实例\n18 间存在间隙\n19 的引力、斥力合力与距离的关系图像\n20 相互作用力\n6 物体的内能｜两分子间分子势能和动能随间距变化的变化\n12 内能与机械能的区别\n12 分子动能\n14 势能为负值及其解释\n16 随间距的变化E-r图\n12 物体的内能\n12 理解内能的概念\n12 类比弹簧模型分析两分子势能的变化\n12 通过做功改变系统内能\n14 热传递改变系统内能\n7 质是由大量分子组成的｜物质是由大量分子组成的\n6 阿伏加德罗常数｜物质的量、摩尔质量、分子质量之间的关系\n14 计算物质所含分子个数\n14 阿伏加德罗常数\n21 的物理意义\n0 创新实验｜光学创新实验｜光学创新实验\n5 创新实验｜创新实验\n5 力学创新实验｜力学创新实验\n5 热学创新实验｜热学创新实验\n5 电学创新实验｜电学创新实验\n0 初中衔接知识点｜初中衔接知识点｜初中衔接知识点\n0 力学实验｜利用现代方法验证动量守恒定律｜利用光电门和气垫导轨验证动量守恒定律\n22 现代方法验证动量守恒定律\n22 频闪相机和气垫导轨验证动量守恒定律\n5 力学实验｜力学实验\n5 探究两个互成角度的力的合成规律｜探究两个互成角度的力的合成规律\n21 用其他方法验证力的平行四边形定则\n21 验证力的平行四边形定则的原理和实验步骤\n33 注意事项和误差分析\n7 功与物体速度变化的关系｜探究功与物体速度变化的关系\n30 实验步骤和数据处理\n32 目的、原理、器材\n30 注意事项和误差分析\n7 加速度与物体受力、物体质量的关系｜探究加速度与物体受力、物体质量的关系\n24 验证加速度与力成正比的实验步骤、数据处理与误差分析\n30 质量成反比的实验步骤、数据处理与误差分析\n26 牛顿第二定律实验图像的解读\n34 方法的改进\n7 动能定理｜探究动能定理\n18 的实验步骤和数据处理\n21 目的、原理、器材\n19 注意事项和误差分析\n7 向心力大小与半径、角速度、质量的关系｜探究向心力大小与半径、角速度、质量的关系\n7 平抛运动的特点｜探究平抛运动的特点\n15 研究物体平抛运动实验的步骤和数据处理\n26 注意事项和误差分析\n26 目的、原理、器材\n7 弹簧弹力与形变量的关系｜探究弹力和弹簧伸长量的关系的原理、器材与实验步骤\n33 数据处理与误差分析\n22 簧弹力与形变量的关系\n5 测定匀变速直线运动的加速度｜探究小车速度随时间变化规律的实验器材和原理\n35 步骤\n19 描绘实验的v-t图象并求加速度\n19 测定匀变速直线运动的加速度\n19 用逐差法计算加速度\n19 计算某点的瞬时速度\n6 量做直线运动物体的瞬时速度｜DIS测量速度\n20 光电门测量速度\n20 打点计时器的工作原理\n26 操作步骤\n26 数据处理\n26 种类及构造\n20 测量做直线运动物体的瞬时速度\n20 雷达测速\n20 频闪照相测量速度\n7 动摩擦因数｜利用力的平衡测量动摩擦因数\n15 动能定理测量动摩擦因数\n15 牛顿第二定律测量动摩擦因数\n15 能量守恒定律测量动摩擦因数\n13 测量动摩擦因数\n5 用单摆测量重力加速度的大小｜用单摆测重力加速度的实验步骤和数据处理\n31 目的、原理、器材\n29 注意事项和误差分析\n23 量重力加速度的大小\n6 现代技术测量加速度｜用DIS研究匀变速运动\n17 光电门研究匀变速运动\n17 现代技术测量加速度\n17 频闪相机研究匀变速运动\n8 方法验证动能定理｜用DIS验证动能定理\n18 光电门验证动能定理\n18 现代方法验证动能定理\n6 频闪相机研究平抛运动｜用频闪相机研究平抛运动\n17 计算抛出点坐标\n19 频闪时间间隔和平抛运动水平速度\n5 验证动量守恒定律｜在斜面上验证动量守恒定律\n14 用竖直挡板验证动量守恒定律\n14 验证动量守恒定律\n22 的实验步骤和数据处理\n25 目的、原理、器材\n23 注意事项和误差分析\n7 机械能守恒定律｜验证机械能守恒定律\n24 的实验步骤与数据处理\n27 目的、原理与器材\n25 注意事项和误差分析\n2 ｜力学｜力学\n3 振动与波动｜振动\n11 与波动\n9 波动\n3 物体的平衡｜一般物体的平衡\n9 共点力作用下的物体平衡\n9 几种常见的力\n9 力矩有固定转轴的物体平衡\n9 平衡的稳度\n9 流体静力学\n9 物体的平衡\n6 运动｜刚体的平动与定轴转动\n9 圆周运动\n9 抛体运动\n9 物体的运动\n9 运动学的基础内容\n3 能量与动量｜功能原理与机械能守恒定律\n9 动能与势能\n10 量与动量守恒定律\n9 变质量体系的运动\n9 碰撞\n9 能量与动量\n3 角动量与天体运动｜万有引力定律\n12 刚体动力学\n12 角动量\n15 与天体运动\n3 运动定律｜惯性力\n8 牛顿定律\n8 运动定律\n0 动量及其守恒定律｜冲量｜冲量\n14 的定义、单位和矢量性\n12 利用F-t图像求冲量\n12 求变力的冲量\n13 恒力的冲量\n9 动量及其守恒定律｜动量及其守恒定律\n11 守恒定律的应用｜两物体多次碰撞问题\n19 判断碰撞时系统动量是否守恒\n19 利用动量守恒及能量守恒解决（类）碰撞问题\n25 计算解决简单的碰撞问题\n19 动量守恒定律的应用\n21 ：人船模型\n22 反冲运动的定义\n22 弹簧弹开两端物体的问题\n22 板块/子弹打木块模型\n22 滑块弹簧模型\n24 斜（曲）面模型\n22 火箭的原理\n22 用抛球避免两船碰撞的问题\n22 计算沿绳下滑所需绳子的长度\n19 含有动量守恒的多过程问题\n19 多物体多次碰撞问题\n19 完全弹性碰撞1：动碰静\n25 2：动碰动\n21 非弹性碰撞后速度的计算\n26 的特征\n19 某一方向上的动量守恒\n19 求解爆炸中的能量转化\n19 碰撞后直接粘连问题\n19 非完全弹性碰撞后的速度\n26 的能量损失\n15 ｜动量守恒定律\n22 的内容、应用范围和推导\n20 条件：系统内力远大于外力或作用时间极短\n25 受到的合外力为零\n25 在某一方向不受外力\n16 碰撞中的不变量\n11 定理｜利用动量定理求解其他问题\n21 蹦极类的问题\n14 动量定理\n18 与v-t图象结合的问题\n18 的内容\n14 用动量定理解决流体问题\n20 释缓冲现象\n11 ｜动量\n14 和动能的区别与联系\n14 的定义、单位和矢量性\n12 计算物体的动量及动量的变化\n0 匀变速直线运动｜刹车问题｜判断车与物体是否相撞\n13 刹车问题\n13 计算停车时间和位移\n13 逆向思维求解匀变速直线运动\n8 匀变速直线运动位移与时间的关系｜匀变速直线运动位移与时间的关系\n15 推论｜中间位置的瞬时速度\n20 时刻的瞬时速度\n18 匀变速直线运动推论\n25 的判别\n18 连续相等位移的运动比例规律\n22 时间内的运动比例规律\n15 的研究｜匀变速直线运动的定义与特征\n27 研究\n20 速直线运动\n19 直线运动的条件\n24 概念\n24 特征\n15 速度与位移的关系｜匀变速直线运动速度与位移的关系\n18 时间的关系｜匀变速直线运动速度与时间的关系\n15 ｜匀变速直线运动\n8 直线运动多过程问题｜利用a-t图像解决非匀变速运动\n20 v-t图像解决非匀变速运动\n18 直线运动多过程问题\n18 解决非匀变速直线运动的特殊方法\n8 竖直上抛运动｜竖直上抛运动\n21 的v-t图象\n22 三个基本公式\n22 高度、速度与时间的计算\n15 自由落体和竖直上抛相遇类问题\n8 自由落体运动｜伽利略对自由落体运动的探究\n15 用自由落体运动公式求解频闪照片问题\n15 自由落体运动\n21 平均速度\n21 的三个基本公式\n22 图象\n22 特征\n22 重要推论Δh=gT²\n15 重力加速度及其测定\n8 运动图像｜a-t图像\n13 v-t图象反应的物理量，及图像形状反应的问题\n18 斜率的物理意义、利用v-t图象求加速度\n18 面积的物理意义、利用v-t图象求位移\n13 x-t图像\n13 用v-t图像解决变速运动的问题\n13 运动图像\n13 非常规图像\n8 追及与相遇问题｜匀速物体追变速物体\n16 变速物体追匀速物体\n21 变速物体\n16 接力赛问题\n16 相遇次数问题\n16 追击猎物问题\n17 及与相遇问题\n16 避免相撞类问题\n0 原子核｜原子核的组成｜原子核的组成\n11 理解同位素\n13 核子、电荷数和质量数\n11 用符号表示原子核\n11 计算某原子核中的质子数和中子数\n4 基本粒子｜基本粒子\n9 夸克模型\n9 强子、轻子和媒介子\n4 放射性元素衰变｜α和β、γ三种射线的性质\n13 衰变的特点、本质及其方程的写法\n12 β衰变的特点、本质及其方程的写法\n12 人工放射性同位素\n12 半衰期的概念\n15 相关的计算\n12 发现质子和中子的核反应\n12 天然放射现象的发现过程\n12 威尔逊云室\n12 放射性元素与放射性现象\n17 衰变\n15 同位素的应用\n12 核辐射和安全\n12 根据条件写出核反应方程\n12 气泡室\n12 盖革-米勒计数器\n12 计算发生α衰变和β衰变的次数\n4 核力与结合能｜元素核子平均质量曲线\n13 的比结合能曲线\n11 分析原子核的结合能与比结合能\n11 原子核中质子与中子的比例\n11 核力与结合能\n13 的性质\n11 比较核反应与化学反应的异同\n5 能｜典型的核聚变方程\n7 利用质能方程公式进行计算\n7 受控热核反应\n7 核聚变现象和产生条件\n8 能\n8 裂变现象和产生条件\n10 的应用\n7 计算核反应中的质量亏损\n10 聚变反应中释放的能量\n10 裂变反应中释放的能量\n7 质能方程中的单位换算\n7 铀核的典型裂变方程\n2 结构｜核式结构模型｜α粒子射向原子核的微观分析\n15 散射实验的装置、现象和结果分析\n12 卢瑟福原子核式结构模型\n12 原子与原子核半径的数量级比较\n12 核式结构模型\n5 玻尔的原子模型｜光谱分析及其应用\n13 基态、激发态、跃迁、电离\n13 太阳光谱的特征分析\n13 氢原子能级图\n13 玻尔原子理论的基本假设\n15 理论的局限性\n15 的原子模型\n13 理解巴尔末公式及其应用\n15 氢原子光谱的特点\n13 线状谱和连续谱\n13 计算电子跃迁中释放的光子频率种数\n19 时吸收或释放光子的频率和波长\n5 电子的发现｜发现阴极射线——电子的实验装置\n11 密立根实验测电子的电荷量\n11 枣糕模型\n11 电子的发现\n11 计算电子的比荷\n0 恒定电流｜串联电路和并联电路｜串联电路和并联电路\n15 分压接法的电路设计与应用条件\n15 欧姆定律的内容、表达式及简单应用\n15 灵敏电流计改装成电压表\n24 流表\n15 电流表与电压表的读数\n16 表的校准原理及其电路\n15 线性元件的伏安特性曲线\n15 计算电阻串联或并联时的电压、电流和电阻\n19 混联时的电压、电流和电阻\n15 限流接法的电路设计与应用条件\n15 非线性元件的伏安特性曲线\n5 动态电路分析｜利用局部→整体→局部的方法分析动态电路\n12 动态电路分析\n12 根据串反并同判断电阻电压和电流的变化\n5 含容电路分析｜判断电路中电容器极板的电性\n12 含容电路中有关电荷量及其变化的计算\n16 分析\n13 有电容的电桥问题\n12 计算含容电路的电流和电压\n5 多用电表｜多用电表\n5 家庭电路与安全用电｜家庭电路与安全用电\n5 恒定电流｜恒定电流\n5 故障电路分析｜判断电路中发生故障的元件和原因\n12 故障电路分析\n12 电路发生故障后小灯泡亮度变化问题\n19 电表示数变化问题\n5 焦耳定律｜焦耳定律\n14 的内容和含义\n10 电流生热与电流做功的关系\n5 电功和电功率｜电功和电功率\n18 定义、表达式及简单应用\n12 计算串联和并联电路的电功和电功率\n14 混联电路各电阻的电功和电功率\n6 动势｜判断电源内部带电粒子移动方向和能量转化\n9 常见的电源种类及其电动势\n9 电动势\n10 源、电动势的定义、电动势与电势差的对比\n6 流｜电流\n10 强度的定义及单位\n10 的微观表达式及其应用\n8 等效电流\n6 阻｜光敏电阻和热敏电阻\n8 探究导体电阻大小的因素\n8 电阻\n10 定律的内容及表达式\n10 率与温度的关系\n8 计算导体的电阻率\n8 超导体和半导体\n5 简单逻辑电路｜“与、或、非”门电路的基本功能\n12 判断逻辑电路的信号输出问题\n12 根据设计要求选择门电路\n14 输入输出信号判断门电路的类型\n12 画出逻辑电路的真值表\n12 简单逻辑电路\n5 闭合电路的欧姆定律｜利用电源的U-I图像求解可变电阻的实际功率\n15 由闭合电路欧姆定律计算电源的电动势和内阻\n15 电源的U-I图像\n18 最大输出功率及其条件\n15 计算电源的输出电压、总功率、输出功率、效率\n15 路端电压随负载的变化规律\n15 通过电源外特性曲线得到电动势和内阻\n15 闭合电路欧姆定律的内容和三个公式\n19 的欧姆定律\n5 非纯电阻电路｜其他非纯电阻元件\n12 含有电动机电路综合计算\n12 电动机工作时的能量转化\n15 被卡住时的功率情况\n12 非纯电阻电路\n5 黑箱问题｜黑箱问题\n0 曲线运动｜圆周运动｜光滑斜面上的圆周运动\n10 判断哪些力提供向心力、有关向心力的简单计算\n10 利用传动关系计算机械的移动速度\n10 匀速圆周运动\n10 向心力的定义及与向心加速度的关系\n12 加速度与角速度、周期的关系\n15 的概念、公式与推导\n10 周期、角速度、转速、频率与线速度之间的关系式\n10 圆周运动传动问题\n14 的周期性多解问题\n15 定义和描述\n15 小球向心力突变后的轨迹\n11 锥摆问题\n10 拱桥和凹桥模型\n10 有摩擦的倾斜转盘上的物体\n10 杆球类模型及其临界条件\n10 比较向心加速度的大小\n10 水平转盘上的物体\n10 汽车和自行车在水平面的转弯问题\n10 火车和飞机倾斜转弯模型\n10 物体做离心或向心运动的条件\n10 由轨道半径变化引起的向心力变化\n10 离心运动的应用和防止\n10 线速度的定义和计算公式\n14 方向\n10 绳球类模型及其临界条件\n10 角度的追及问题——时钟\n11 速度的定义和计算式\n10 转速与周期、频率的关系\n13 角速度的单位换算\n10 通过牛顿第二定律求解向心力\n5 平抛运动｜平抛运动\n14 中追及相遇问题\n14 位移的计算\n14 的概念\n14 速度的计算\n10 斜面上的平抛运动\n10 曲面结合的平抛运动\n10 类平抛运动\n10 速度偏转角与位移偏转角\n12 反向延长线的特点\n10 飞机投弹问题\n5 斜抛运动｜斜抛运动\n5 曲线运动的认识｜曲线运动概念和性质\n17 的认识\n18 轨迹和位移\n17 瞬时速度的方向\n13 物体做曲线运动的条件\n15 运动轨迹、速度、受力的相互判断\n13 通过受力判断曲线运动的速度变化\n9 ｜曲线运动\n5 运动的合成与分解｜一个匀速和一个变速运动的合成\n14 两个变速直线运动的合成\n14 互成角度的两个匀速直线运动的合成\n14 合运动与分运动的概念及关系\n14 小船过河模型在其他运动中的应用\n14 斜牵引运动的运动分解\n14 杆连接物体运动的分析\n14 生活中其他的运动分解现象\n14 用相对运动规律处理运动的合成与分解\n14 研究蜡块运动的分解\n14 船速大于水速时最短过河位移问题\n16 小于水速时最短过河位移问题\n14 过河时间最短问题\n14 运动的合成与分解\n0 机械振动与机械波｜机械振动与机械波｜机械振动与机械波\n13 ｜从弹簧振子认识简谐运动的特征\n14 共振曲线及其应用\n16 现象产生的条件及特点\n18 的利用和防止\n14 分析单摆运动过程中速度、加速度和位移的变化\n14 单摆做简谐运动的模型及成立条件\n16 周期公式的简单应用\n16 在不同星球上的周期\n17 有竖直加速度情况下的周期\n16 的回复力\n17 振动图像及其表达式\n16 运动的对称性\n14 周期性外力作用下物体的振动频率\n14 弹簧振子在一个周期内运动的定性规律\n18 运动时能量的转化\n14 影响单摆周期的因素、单摆周期公式\n16 弹簧振子周期的物理量、周期公式\n14 机械振动\n18 与力学的综合问题\n14 根据振动图象判断振子的运动状态和受力情况\n14 等效单摆及其摆长的计算\n14 简谐运动x-t的图象及其信息读取\n18 图像对应的表达式\n18 的回复力\n19 对称性\n19 振幅、周期、频率\n14 计算弹簧振子在某段时间内的路程和位移\n14 调节钟摆的快慢\n14 阻尼振动的定义及特点\n19 振幅和能量的变化\n11 波｜产生机械波的条件、生活中的波动现象\n13 传播方向的多解问题\n13 判断波源初始振动的方向\n13 多普勒效应\n13 惠更斯原理的内容\n13 振动图像与波形图的结合\n13 描述机械波的物理量及决定因素\n13 机械振动和机械波的关系\n15 波\n16 中质点振动的特点\n16 相关物理量的计算\n13 根据条件描绘某横波的波形曲线\n15 波的图象判断质点在某时刻的位移、速度和加速度方向\n13 横波和纵波\n13 求周期的多解问题\n14 波速的多解问题\n15 长的多解问题\n13 波发生稳定干涉的条件\n14 在经过小孔和绕过障碍物时的衍射图样\n14 形图中某质点的速度方向与传播方向的关系\n16 的物理意义及信息读取\n14 的叠加原理\n15 干涉图样、判断干涉加强和减弱区\n15 衍射概念及产生明显衍射的条件\n14 长、频率和波速的关系\n14 面与波线的概念\n13 球面波与平面波\n13 生活中常见的波的干涉现象\n21 衍射现象\n13 用惠更斯原理解释波的反射和折射\n13 超声波和次声波的应用\n21 频率范围\n13 通过绳波理解波产生的过程\n2 能及其守恒定律｜功率｜功率\n15 推导式\n15 的定义和物理意义\n13 平均功率与瞬时功率的计算\n13 机械的额定功率和实际功率\n14 车以恒定加速度启动的过程及v-t图像\n16 额定功率启动的过程及v-t图像\n15 的额定功率、阻力与最大速度\n13 求解机车启动时变力做功问题\n13 起重机牵引物体类问题\n11 能关系｜功是能量转化的过程和量度\n16 能关系\n15 常见力做功与相应的能量转化\n11 ｜判断某个力是否做功，做何种功\n12 力的方向与位移方向有夹角时的做功\n12 功率法\n13 的定义、计算式和物理意义\n12 图像法求功\n12 多个力做的总功\n12 平均力法\n12 弹力（非弹簧）做功的计算\n13 簧弹力做功的计算\n12 微元法求功\n12 摩擦力做功的计算\n12 机械功\n12 等值法\n12 重力做功计算\n10 动能和动能定理｜利用动能定理求机车启动位移的问题\n25 解其他问题（运动时间、力等）\n18 动能和动能定理\n20 定理的表述及其推导过程\n20 的定义和表达式\n18 应用动能定理求变力的功\n24 解多段过程问题\n18 汽车的制动距离问题\n18 物体动能的比较\n18 用动能定理求解外力做功和初末速度\n23 解决物体在传送带运动问题\n18 计算物体动能的改变量\n10 势能｜势能\n13 弹性势能的定义和影响因素\n18 表达式\n14 簧弹力做功与弹性势能的变化\n13 重力做功与重力势能的关系\n15 势能的定义和公式\n13 零势能面对重力势能定义的影响\n10 机械能及其守恒定律｜机械能及其守恒定律\n13 守恒定律｜判断系统机械能是否守恒\n18 利用机械能守恒定律解决简单问题\n18 动能和势能的相互转化\n18 弹簧类问题机械能转化的问题\n18 机械能与曲线运动结合问题\n21 守恒定律\n25 的表述及条件\n21 的组成\n18 用杆连接的系统机械能守恒问题\n19 细绳连接的系统机械能守恒问题\n18 计算物体的机械能\n18 铁链下滑问题\n10 能源与可持续发展｜利用能量守恒解决实际问题\n19 能源与可持续发展\n21 的使用\n20 量守恒定律与传送带结合\n26 曲线运动结合\n25 和板块问题结合\n25 的内容表述\n26 简单应用\n21 的多种形式\n0 气体、固体和液体｜固体｜各向异性\n12 固体\n12 晶体和非晶体\n14 的微观结构\n9 气体、固体和液体｜气体、固体和液体\n11 ｜应用查理定律解决实际问题\n14 波意耳定律解决实际问题\n14 理想气体状态方程处理实际问题\n14 盖吕萨克定律解决实际问题\n12 气体\n14 的状态参量\n14 等压变化的图象\n15 容变化的图象\n15 温变化的图象\n12 理想气体\n16 的状态方程及各物理量的含义\n13 解查理定理\n14 玻意耳定律\n14 盖吕萨克定理\n9 液体｜毛细现象\n12 浸润和不浸润\n12 液体\n14 的微观结构\n15 表面张力\n13 晶\n9 温度和温标｜温度和温标\n15 热力学温标及其与摄氏温标的换算关系\n18 第零定律：热平衡定律\n9 物态变化｜汽化与液化过程的能量转化\n14 熔化与凝固过程的能量转化\n14 物态变化\n18 的基本类型\n9 饱和汽和饱和汽压｜了解饱和汽和饱和汽压\n18 相对湿度\n18 饱和汽和饱和汽压\n0 波粒二象性｜光电效应｜光子能量的公式\n12 电子的最大初速度\n13 效应\n15 方程的函数图象\n15 现象及其解释\n15 的极限频率\n16 瞬时性\n11 影响光电流大小的因素\n11 爱因斯坦光子说的内容及其对光电效应的解释\n16 电效应方程\n11 用不同色光照射光电管能否发生光电效应\n11 遏止电压的本质及其决定因素\n11 饱和电流的本质及其决定因素\n6 康普顿效应｜光压\n13 子的动量及其公式\n12 康普顿效应\n17 的现象及其解释\n6 波粒二象性｜波粒二象性\n6 物质的波粒二象性｜从概率波角度说明电磁波的波粒二象性\n15 光的波粒二象性\n15 实物粒子的波动性\n15 德布罗意波的公式\n15 根据不确定关系计算动量不确定性变化\n15 概率波的概念\n15 物质的波粒二象性\n15 用概率波观点解释干涉图样的形成\n15 电子束衍射和衍射图样\n15 经典物理中的确定性与微观物理学中的不确定性\n6 能量的量子化｜根据公式计算能量子ε的值\n13 热辐射、黑体和黑体辐射\n13 理解量子化与能量子\n13 能量的量子化\n13 黑体辐射的实验规律\n0 激光｜激光的原理和产生条件｜激光的原理和产生条件\n6 特点及其应用｜激光的特点及其应用\n5 ｜激光\n0 热力学定律｜热力学第一定律｜判断系统吸放热、做功情况和内能变化情况\n14 热力学第一定律\n15 机、制冷机\n14 理解热力学第一定律的表述和表达式\n14 计算系统内能改变、吸放热及做功\n10 三定律｜热力学第三定律\n21 的内容\n14 绝对零度\n10 二定律｜热力学第二定律\n21 两种表述\n21 的微观意义\n14 熵和熵增加原理\n14 第二类永动机违背了热力学第二定律\n6 能源与可持续发展｜新能源开发\n15 能源与环境\n7 量守恒定律（热学背景）｜第一类永动机对于热力学第一定律的违反\n19 能量守恒定律在科技中的应用\n25 的内容\n25 （热学背景）\n1 学实验｜探究等温情况下一定质量气体压强与体积的关系｜探究等温情况下一定质量气体压强与体积的关系\n5 热学实验｜热学实验\n5 用油膜法估测油酸分子的大小｜油膜法测分子直径的原理和实验方法\n28 实验步骤和数据处理\n28 误差分析\n19 用油膜法估测油酸分子的大小\n2 ｜分子动理论｜分子动理论\n3 固体、液体的性质｜固体、液体的性质\n3 气体的性质｜气体的性质\n3 热力学定律｜热力学定律\n4 学｜热学\n3 相变热传递｜相变热传递\n0 牛顿运动定律｜力学单位制｜力学单位制\n13 单位制及量纲\n13 国际单位制中的导出单位\n18 的7个基本单位\n19 基本物理量\n13 用基本单位推导物理量单位\n14 量纲法解物理问题\n7 牛顿第一定律｜伽利略的理想斜面实验\n14 惯性\n14 牛顿第一定律\n20 的理解\n10 三定律｜牛顿第三定律\n10 二定律｜利用牛顿第二定律分析动态过程\n14 牛顿第二定律\n20 求瞬时突变问题\n20 的内容和表达式\n21 同向性\n21 简单应用\n9 运动定律的应用｜加速度不同的连接体问题\n17 受变化外力的板块问题\n18 恒定外力的板块问题\n17 含有悬挂小球的连接体问题\n19 斜面的连接体问题分析\n17 整体法与隔离法解连接体问题\n17 斜面模型中的临界条件的问题\n17 没有其他外力的板块问题\n17 牛顿定律与直线运动-复杂过程\n27 简单过程\n19 运动定律与图像结合\n23 的应用\n17 物体在传送带上的划痕长度问题\n20 光滑斜面滑动\n20 其他外力作用下在斜面上运动\n20 粗糙斜面上滑动\n18 块在传送带上运动的最小时间\n20 倾斜的传送带上运动分析\n20 水平传送带上运动分析\n17 等时圆模型\n17 细绳或弹簧相连的连接体问题\n17 质点系牛顿第二定律\n13 ｜牛顿运动定律\n7 超重与失重｜利用F-t图象计算升降机的位移\n13 完全失重\n13 根据超重或失重判断物体的运动状态\n13 电梯中的超重和失重现象分析\n13 超重与失重\n15 和失重的概念\n0 物理学史｜物理学史｜物理学史\n2 实验基础｜常用仪器的使用与读数｜刻度尺的使用与读数\n18 常用仪器的使用与读数\n18 游标卡尺的使用与读数\n18 秒表的使用与读数\n18 螺旋测微器的读数\n7 物理实验基础｜物理实验基础\n7 误差和有效数字｜有效数字\n15 系统误差和偶然误差\n15 误差和有效数字\n2 方法｜估算法｜估算法\n5 假设法｜假设法\n5 图像法｜图像法\n5 归纳法｜归纳法\n5 微元法｜微元法\n5 控制变量法｜控制变量法\n5 放大法｜放大法\n5 整体隔离法｜整体隔离法\n5 极限法｜极限法\n5 比值定义法｜比值定义法\n5 物理方法｜物理方法\n5 理想模型法｜理想模型法\n5 等效法｜等效法\n5 类比法｜类比法\n5 转换法｜转换法\n5 逆向思维法｜逆向思维法\n0 狭义相对论｜基本原理与洛伦兹变换｜基本原理与洛伦兹变换\n6 狭义相对论｜狭义相对论\n6 相对论动力学｜相对论动力学\n9 的运动学效应｜相对论的运动学效应\n0 电学实验｜伏安法测量未知电阻｜伏安法测量未知电阻\n5 利用传感器制作简单的自动控制装置｜利用传感器制作简单的自动控制装置\n5 半偏法测量电表内阻｜半偏法测灵敏电流计内阻的电路设计和实验步骤和误差分析\n19 电压表内阻的电路设计、实验步骤和误差分析\n20 表内阻的实验目的、原理、器材\n19 量电表内阻\n15 电表内阻的校准\n5 探究变压器原、副线圈电压与匝数的关系｜探究变压器原、副线圈电压与匝数的关系\n7 影响感应电流方向的因素｜探究影响感应电流方向的因素\n5 描绘小灯泡的伏安特性曲线｜伏安特性曲线在求用电器实际功率时的应用\n18 描绘小灯泡伏安特性曲线的实验步骤和数据处理\n30 注意事项和误差分析\n23 的伏安特性曲线\n18 测绘小灯泡的伏安特性曲线的实验目的、原理、器材\n18 由伏安特性曲线推测其他关系\n5 测量电源的电动势和内阻｜测量电源电动势和内阻的实验原理、器材、实验电路\n30 步骤和数据处理\n28 注意事项和误差分析\n21 的电动势和内阻\n17 用电压表和电阻箱测量电源的电动势和内阻\n19 流表和电阻箱测量电源的电动势和内阻\n8 阻丝的电阻率｜利用改装的电表充当电流（电压）表\n15 测量电阻丝电阻率的实验原理和器材\n26 电路、实验步骤和注意事项\n24 数据处理方法\n20 的电阻率\n15 滑动变阻器的分压接法与限流接法\n15 电流表的内接与外接及相应的误差分析\n15 补偿法消除系统误差\n5 特殊方法测电阻｜利用双伏法测量电阻\n16 安法测量电阻\n13 特殊方法测电阻\n13 用电阻箱替代电阻测量阻值\n13 电桥法测电阻问题\n5 用多用电表测量电学中的物理量｜使用多用电表测量二极管的正反向电阻\n20 多用电表欧姆挡的测量原理和内部电路\n24 测电阻的方法、操作步骤、注意事项和读数\n24 的结构和使用方法\n24 直流电流、电压表的读数\n20 用多用电表测量电学中的物理量\n5 电学实验｜电学实验\n5 观察电容器充、放电现象｜观察电容器充、放电现象\n1 磁学｜电场｜库伦定律 电场强度\n7 电偶极子 电介质\n8 势\n8 场\n8 容器\n5 磁学｜电磁学\n6 感应与交流电｜交流电\n13 电磁感应与交流电\n15 振荡和电磁波\n13 磁感应与交流电 电磁感应\n5 路｜物质的导电性\n7 电表电桥补偿电路\n8 路\n9 中的基本物理量\n9 的基本规律\n7 网络电路的简化\n4 磁场｜电流的磁场\n7 磁场\n9 对电流的作用\n10 运动电荷的作用\n9 应用的常见模型\n2 感应｜感应电流方向的判断｜判断导体切割磁感线中的电流方向\n15 右手定则的灵活应用\n20 表述\n15 增反减同\n16 缩减扩\n15 感应电流方向的判断\n15 来拒去留\n15 楞次定律的表述\n19 重要结论的推广应用\n5 法拉第电磁感应定律的应用｜作用的导体棒在导轨上运动的电动势、安培力、电流、路端电压\n18 判断线框进出磁场区域的a-t图象\n18 双杆在不等宽导轨上运动问题\n21 等宽导轨上运动问题\n18 导体棒在不受拉力时运动的位移与速度的关系\n21 进出磁场区域的加速度变化\n18 描绘线框两点间电势差的U-t图象\n22 进出磁场区域的I-t图象\n18 根据I-t图象判断导体棒的运动情况\n18 求导体棒运动时间、或某力作用时间或者某个恒力大小\n24 过程中通过其截面的电量\n19 线框进出磁场时电阻上生热\n26 通过导体截面的电量\n18 法拉第电磁感应定律的应用\n18 线框进出磁场产生的等效电路相关计算（E、I、F、U、P）\n18 计算导轨切割磁感线电路中产生的热量\n14 ｜含有导体棒切割磁感线的电路\n15 导体棒平动切割磁感线产生的动生电动势\n18 转动切割磁感线产生的动生电动势\n15 已知磁感应强度随时间的变化的关系式求电动势\n15 感生电动势与动生电动势并存\n20 产生的环形电场对小球的加速作用\n15 法拉第电磁感应定律\n24 的表述和表达式\n15 由B-t图象计算感生电动势的大小\n15 磁通量的变化量与变化率\n15 线圈穿过磁场边界的电路\n5 电磁感应现象｜在地磁场作用下的摇绳发电\n12 导体棒切割磁感线产生感应电流\n12 开关闭合断开的瞬间线圈电流变化\n12 弹簧线圈收缩产生感应电流\n12 感应电流产生条件的总结\n12 插入拔出铁芯电流表指针变化\n12 电磁感应现象\n16 的发现过程\n12 磁铁靠近或远离线圈时产生感应电流\n12 线圈在进出磁场时产生电流\n12 调节滑动变阻器分析电流表变化\n9 ｜电磁感应\n5 自感和涡流｜互感\n11 分析含自感线圈的电路小灯泡能否闪亮的原因\n11 含自感线圈的电路闭合及断开后电流的变化及其图像\n11 安检警报器结构和原理\n11 导体框在方向交替变化的运动磁场中的运动情况及能量转化\n11 日光灯镇流器的原理和作用\n11 根据公式计算自感电动势\n11 涡流的原理、应用与防止\n11 电磁灶的结构和原理\n13 阻尼与电磁驱动的理解\n13 驱动原理的其他应用\n11 磁场主动运动时的驱动力和变化趋势\n11 线圈的自感系数及其决定因素\n11 自感和涡流\n14 自感电动势\n2 波｜电磁波的产生与应用｜振荡回路\n14 电磁场理论与电磁波的发现\n16 波与信息化社会\n17 的产生与应用\n18 发射和接收\n7 谱｜X射线的特性及作用\n9 γ射线的特性及作用\n9 了解光谱和太阳光谱\n11 太阳辐射\n9 可见光的特性及作用\n9 无线电波的特性及作用\n9 电磁波的波长和频率的关系\n13 能量\n12 谱\n9 紫外线的特性及作用\n9 红外线的特性及作用\n7 ｜电磁波\n0 相互作用｜共点力的平衡｜共点力的平衡\n12 分析物体受到几个力作用\n12 刚体平衡条件及其应用\n12 利用平衡推论求力\n12 动态平衡问题\n12 含有活动杆的共点力平衡问题\n12 平衡状态的定义及条件\n12 整体法与隔离法结合处理物体平衡问题\n12 斜面上物体受力平衡的问题\n12 正交分解法解共点力平衡\n12 物体间发生相对滑动问题\n12 用三角形法则解决平衡问题\n13 相似三角形解决平衡问题\n12 直接合成法解决三力平衡问题\n12 绳子无节点受力分析\n14 有节点受力分析\n12 自锁问题\n12 计算绳子承受最大拉力的问题\n5 力的分解｜力的分解\n14 及应用\n12 合成和分解的动态和极值问题\n10 正交分解法\n7 合成｜三角形法则及多边形法则\n10 两个力成特殊角时的合力的计算\n10 力的合成\n12 平行四边形定则及应用\n10 合力与分力的定义及关系\n12 的取值范围\n6 ｜力\n8 的概念\n7 自然界的四种基本相互作用\n5 弹力｜F-x图象问题\n8 判断是否存在弹力\n8 弹力\n10 定义及产生条件\n10 的方向\n9 性形变和塑性形变\n9 簧弹力作用下的多解问题\n10 的串联与并联\n10 秤的读数问题\n10 长度与劲度系数的关系\n8 求弹力大小\n8 胡克定律及其应用\n5 摩擦力｜判断是否存在静摩擦力及其方向\n9 复杂受力情况下计算静摩擦力的大小\n9 多个接触面叠加时的滑动摩擦力\n9 摩擦力\n9 日常生活或生产中利用摩擦的事例\n9 最大静摩擦力\n15 与滑动摩擦力的关系\n9 滑动摩擦力的产生条件与影响因素\n15 大小与方向\n9 静摩擦力概念及产生条件\n5 相互作用｜相互作用\n5 重力｜判断物体重心的移动\n8 找物体重心的方法\n8 重力\n10 的概念、大小和方向\n0 磁场｜安培力｜两根通电导线之间的作用力方向\n7 判断通电直导线在磁场中的运动趋势\n7 安培力\n10 的计算式及简单应用\n7 左手定则的内容及简单应用\n7 斜轨道上的导体棒受力分析\n7 电磁炮\n7 直流电动机\n7 磁力矩\n8 电式电流表\n7 计算安培力的冲量\n9 非直导线的安培力大小\n7 通电导线在磁场中的作用力方向\n3 带电粒子在复合场中的运动｜三维质谱仪\n16 回旋加速器中电场变化的周期和磁感应强度的关系\n21 的原理\n22 综合计算\n16 基于加速电场的质谱仪\n18 速度选择器的质谱仪\n16 带电粒子在交变磁场中的运动\n21 叠加场中做匀速圆周运动\n26 旋进运动\n26 直线运动\n25 含动量问题\n25 的一般曲线运动\n26 变速圆周运动\n21 复合场中的运动\n21 组合场中含动量问题\n16 电磁流量计的原理\n22 相关计算\n17 视显像管的工作原理\n16 磁流体发电机的原理\n23 相关计算\n16 粒子在回旋加速器中的最大动能\n26 运动时间\n19 电场和磁场中的往复运动\n18 由电场进入磁场\n19 磁场进入电场\n16 速度选择器\n16 霍尔元件的应用\n18 效应的原理\n21 相关计算\n8 磁场中的运动｜临界状态的不唯一形成多解\n15 带电微粒（计重力）在磁场中的运动\n17 粒子在匀强磁场中的圆周运动：半径与周期公式\n20 弧形边界磁场中运动\n20 直导线周围的运动\n21 边界磁场中运动\n20 磁场中做圆周运动的相关计算\n23 的运动\n19 电性不确定形成的多解\n15 根据粒子运动确定磁场区域的范围\n15 磁场方向的不确定形成的多解\n3 洛伦兹力｜推导洛伦兹力与安培力的关系\n8 洛伦兹力\n12 的公式及简单计算\n13 方向\n8 电子束的磁偏转\n3 磁现象和磁场｜分析磁感线与电场线的异同点\n10 匀强磁场\n10 地磁场及其磁感线分布\n10 奥斯特实验与安培定则\n10 安培分子电流假说的内容\n10 条形磁铁和蹄形磁铁\n10 环形电流和通电螺线管周围的磁场\n10 用安培分子电流假说解释磁现象\n10 由小磁针的偏转判断磁场的分布\n10 直线电流周围的磁场\n10 磁感应强度的定义和物理意义\n16 矢量性与叠加\n12 线与小磁针的偏转\n13 的概念与特征\n11 现象、磁性和磁极、磁性材料\n13 和磁场\n11 通量的定义、公式、单位和物理意义\n10 计算磁感应强度的大小\n13 通量的变化量\n16 大小\n0 运动的描述｜位移｜位移\n11 的定义、路程与位移\n9 坐标的确定及坐标的变化量\n11 系建立\n9 标量与矢量及其物理意义\n9 矢量的计算法则\n9 路程和位移的计算\n6 加速度｜利用图像分析加速度\n10 加速度\n13 的定义、表达式、单位及物理意义\n14 方向与速度变化的关系\n14 计算\n10 速度、速度变化与加速度的关系\n17 量和加速度的区别\n6 参考系｜参考系\n10 同一运动在不同参考系中的描述\n10 已知参考系判断物体运动情况\n12 物体运动情况判断参考系\n6 时间｜时刻和时间间隔的关系\n10 间\n11 、时刻的定义\n9 用坐标轴表示时刻与时间\n6 机械运动｜机械运动\n6 质点｜质点\n6 运动的描述｜运动的描述\n6 速度｜平均速度\n9 瞬时速度\n9 计算物体运动的速率\n9 速度\n11 的概念、物理意义及其矢量性\n12 表达式、单位及换算\n10 率的概念、平均速率与瞬时速率\n0 近代物理｜光的粒子性｜光的粒子性\n5 原子核｜原子核\n7 结构｜原子结构\n5 粒子｜粒子\n5 近代物理｜近代物理\n0 静电场｜带电粒子在电场中的运动｜在匀强电场中做非平抛曲线运动\n16 带电物体（计重力）在匀强电场中的一般运动\n32 圆周运动\n32 直线运动\n26 电场中的平衡问题\n26 非匀强电场中的一般运动\n33 直线运动\n18 粒子在匀强电场中做类抛体运动的相关计算\n26 的直线运动\n21 周期性变化电场中的直线运动\n26 的电场运动（初速度垂直电场）\n21 电场中的运动\n20 离开匀强电场时方向的反向延长线经过极板中点\n16 根据示波器原理推断荧光屏上图象\n16 示波器的原理、用途与相关操作\n20 相关计算\n4 库仑定律｜利用动量守恒分析两带电小球的运动情况\n9 多个点电荷间库仑力合成\n9 带电小球的平衡问题\n9 库仑力下的曲线运动\n11 定律\n13 与万有引力定律的类比\n13 表达式和简单计算\n11 的实验——静电力常量\n9 点电荷模型及库仑定律的适用范围\n9 计算不能当做点电荷的带电球之间的作用力\n9 静电力作用下的加速度问题\n4 电场力的性质｜不等量点电荷或多个点电荷周围的电场分布规律\n11 割补法求电场强度\n11 匀强电场\n15 的电场线分布\n11 同种等量点电荷电场线分布\n11 异种等量点电荷电场线分布\n11 根据电场线的疏密比较电场强弱\n11 正负电荷的电场线分布\n11 点电荷与均匀球体（球壳）周围的场强\n11 电场力的性质\n13 强度的叠加法则\n16 定义和单位\n13 的概念\n13 线定义及其性质\n11 等量同种电荷连线中垂线和连线上的电场强度分布图像\n13 异种电荷连线中垂线和连线上的电场强度分布图像\n6 能的性质｜不等量点电荷周围的电势分布\n11 判断非匀强电场中等距的两点电势差大小\n11 利用功能关系计算电场力做的功及电势能的变化\n11 匀强电场中电势差与电场强度的关系\n18 的计算\n11 带电体周围的电势分布\n13 粒子在其他非匀强电场中的运动\n16 点电荷电场中的运动\n16 电场中的电势能\n11 微观粒子的电势能单位——电子伏特（eV）\n11 根据定义式计算电势差的大小\n13 带电粒子的运动轨迹判断其运动、受力、电势高低和能量转化情况\n24 电场方向或等势面的电势高低\n11 点电荷周围电势的表达式与多个电荷的叠加\n16 的等势面\n11 用电势图像计算两点间的电势差\n11 电势与电势差的关系\n13 变化与电场线分布的关系\n13 图像的物理意义\n13 差的单位和物理意义\n15 概念和定义式\n13 的概念、定义式、单位和物理意义\n13 能图象分析\n14 的概念及其相对性\n12 场强度与电势的关系\n13 能的性质\n11 等势面与电场的关系\n12 量同种电荷周围电势的分布\n17 连线中垂线和连线上的电势分布图像\n13 异种电荷周围电势的分布\n17 连线中垂线和连线上的电势分布图像\n11 计算匀强电场中两点的电势差\n13 带电粒子穿越不同等势面时电场力做功和能量变化\n11 零电势的选取与电势高低的判断\n11 静电力做功与电势差的关系\n16 的特点\n5 容器与电容｜两个电容器相连时的电荷分布\n11 利用电容定义式计算两极板的电势差和电量\n14 流表测量电容器的电容\n11 平板电容器中的电场强度\n16 电容的决定式\n12 行板电容器\n17 中某一点的电势\n11 改变极板间距，正对面积、填充物等，判断电容的变化\n11 电介质对电容器电容的影响\n12 容器与电容\n15 验电器组合的动态分析\n14 两极间电势差一定时，Q、E随电容器的变化\n14 内部的电势随极板移动的变化\n14 构造、用途及其分类\n14 电荷量一定时，U、E随电容器的变化\n14 的Q-U图象\n15 储能\n15 充放电过程及其特点\n15 额定电压与击穿电压\n13 改变时电荷的移动\n13 的概念、定义式、单位和物理意义\n5 荷和静电现象｜元电荷与比荷\n12 判断物体带电的电性\n12 导体上电荷的分布、尖端放电\n14 处于静电平衡状态时内外电场及电荷的分布规律\n12 带电与导电\n12 感应起电与验电器\n12 接触起电\n12 摩擦起电\n12 比较静电平衡后不同位置电势的高低\n12 法拉第圆筒与静电加速器\n12 电现象及其本质\n13 荷和静电现象\n13 量、电荷守恒定律\n12 金属壳内部电荷的电场被屏蔽\n14 外壳屏蔽外电场\n12 静电屏蔽原理的应用\n14 感应现象、等势体\n14 的利用和防止\n4 静电场｜静电场",
  "数学": "0 三角函数｜三角函数综合｜三角函数不等式的解法\n16 值域的求法\n16 单调性\n16 周期性\n16 对称性\n16 综合\n12 利用图像与性质求三角函数的参数\n5 余弦函数｜余弦函数图像与性质\n5 正切函数｜正切函数图像与性质\n6 弦函数｜正弦函数图像与性质\n7 型函数｜三角函数图像变换\n11 正弦型函数图像与性质\n2 ｜三角恒等式公式运用｜切割化弦\n13 正余弦和差积关系\n13 目标角配凑\n13 齐次化切\n8 ｜万能公式\n9 二倍角公式\n9 半角公式与降幂公式\n9 同角三角比\n9 和差角公式\n9 积化和差与和差化积公式\n9 诱导公式\n9 辅助角公式\n5 比｜三角函数线\n7 任意角的三角比定义\n7 反三角比\n7 已知三角比求角度\n3 任意角及其度量｜扇形弧长公式\n13 面积公式\n11 角度制与弧度制\n12 的定义\n13 集合表示\n3 解三角形｜三角形形状判断\n11 解的个数\n11 面积公式\n8 余弦定理\n8 正弦定理\n8 解三角形的应用\n8 边角互化\n0 函数的概念、性质及应用｜任意存在性问题｜单变量不等式恒成立问题\n26 恰成立问题\n26 能成立问题\n20 多变量不等式恒成立能成立问题\n20 方程有解问题\n12 函数性质进阶｜函数的周期性\n22 奇偶性与单调性综合\n22 对称性\n25 与周期性综合\n14 新定义｜函数新定义的综合应用\n18 高斯函数的图像与性质\n23 定义\n14 的值域｜二次函数值域的求法\n18 函数值域与最值的概念\n20 最值的求法\n18 分式型函数值域的求法\n19 类讨论法求含参函数值域\n18 复合函数值域的求法\n18 数形结合法求函数值域\n18 根式型函数值域的求法\n15 单调性｜函数单调性的判定\n25 定义\n25 性质\n15 图像｜函数的图像变换\n18 分式函数的图像\n19 段函数的图像\n18 双曲线型函数的图像\n18 含参函数的图像\n18 常见基本初等函数图像\n18 绝对值函数的图像\n15 奇偶性｜函数奇偶性的判定\n25 定义\n25 性质\n15 定义域｜函数定义域的求法\n19 复合函数定义域的求法\n15 概念｜函数的概念\n21 表示方法\n15 解析式｜函数解析式的求法\n15 零点｜二分法的定义及应用\n18 函数的零点个数问题\n20 零点、方程的根与不等式解集的关系\n22 的定义\n18 零点存在定理\n14 进阶｜函数综合应用\n17 分段函数的解题策略\n17 复合函数的解题策略\n17 抽象函数的解题策略\n12 反函数｜反函数的定义及存在条件\n20 性质\n20 求法\n0 圆锥曲线｜双曲线中的三角形｜双曲线的焦点三角形面积公式\n8 的性质｜双曲线的焦半径公式\n16 第一定义\n17 三定义\n17 二定义\n9 方程｜双曲线的标准方程\n16 渐近线方程\n9 概念｜双曲线的几何特征\n16 定义与图像\n16 渐近线\n5 圆与圆｜两圆公共弦方程求法\n9 距离法判断圆与圆位置关系\n6 的方程｜圆的一般方程\n12 参数方程\n12 标准方程\n7 概念｜四点共圆的充要条件\n10 圆周角定理与圆心角定理\n11 的定义\n6 锥曲线中的三角形｜利用点到直线距离公式及弦长公式求圆锥曲线中三角形面积\n17 顶角求圆锥曲线中焦点三角形面积\n9 综合｜圆锥曲线中的向量问题\n18 新定义大题\n21 小题\n16 的统一定义\n12 解析几何中的不对称韦达法\n18 取值范围与最值问题\n18 坐标转换\n18 定值问题\n19 比点差法\n19 点问题\n18 点差法\n18 设点法\n19 线韦达法\n5 抛物线的性质｜抛物线的第一定义\n17 二定义\n9 方程｜抛物线的准线方程\n16 参数方程\n16 标准方程\n9 概念｜抛物线的准线\n16 几何特征\n16 定义与图像\n5 曲线与方程｜参数法求曲线与方程\n11 圆锥曲线的参数方程\n11 定义法求曲线与方程\n11 曲线与方程的关系\n11 极坐标\n11 直接法求曲线与方程\n11 相关点法求曲线与方程\n5 椭圆中的三角形｜椭圆焦点三角形的面积公式\n20 面积公式的推导过程\n17 弦三角形的周长公式\n7 的性质｜椭圆的焦半径公式\n14 第一定义\n15 三定义\n15 二定义\n8 方程｜椭圆的参数方程\n14 标准方程\n8 概念｜椭圆的几何特征\n14 定义与图像\n5 点与圆｜圆上动点与定点的距离问题\n9 距离法判断点与圆位置关系\n5 直线与双曲线｜判别式法解决直线与双曲线公共点个数问题\n12 图像法解决直线与双曲线公共点个数问题\n8 圆锥曲线｜判别式法解决直线与圆锥曲线交点个数问题\n13 图像法解决直线与圆锥曲线交点个数问题\n13 直线与圆锥曲线的弦长公式\n9 ｜判别式法判断直线与圆位置关系\n14 求圆的切线方程\n10 垂径定理求圆的弦长\n10 弦长公式求圆的弦长\n10 距离法判断直线与圆位置关系\n13 求圆的切线方程\n10 配凑法求圆的切线方程\n8 抛物线｜判别式法解决直线与抛物线相交问题\n12 图像法解决直线与抛物线相交问题\n8 椭圆｜判别式法判断直线与椭圆位置关系\n11 图像法判断直线与椭圆位置关系\n0 复数｜复数方程｜复系数一元二次方程\n8 实系数一元二次方程\n5 的三角形式｜复数乘除的几何意义\n13 的三角形式\n6 几何意义｜复数的几何意义\n6 概念｜复数的概念\n6 模｜复数的模\n6 运算｜复数的四则运算\n12 开方运算\n12 运算法则\n3 特殊复数｜特殊复数\n0 导数及其应用｜导数与函数｜导数与函数的单调性\n19 周期性\n19 图像\n19 奇偶性\n19 对称性\n19 最值\n19 极值\n21 点\n19 零点\n9 的几何意义｜切线个数与切点个数判断问题\n15 导数与切线\n17 中的切线正交问题\n17 的“在”型切线求法\n19 过”型切线求法\n18 公切线问题\n10 概念｜导数的概念\n16 瞬时变化率与平均变化率\n10 运算｜利用两边取对数求函数的导数\n13 复合函数导数的求法\n13 导数的四则运算\n13 常用函数的导函数\n9 综合｜导数应用题\n14 的压轴大题\n15 综合大题\n9 进阶｜同构法解决导数问题\n12 导数与任意存在性问题\n15 函数的凹凸性与多阶导\n15 多变量问题\n14 的逆运算\n12 极值点偏移\n12 构造法解决导数问题\n12 比值换元\n0 幂、指数与对数｜幂指对运算｜对数的定义\n16 运算常用公式\n18 法则\n14 幂指运算\n14 指对互化\n16 方程的解法\n14 换底公式\n1 函数、指数函数与对数函数｜对数函数｜对数不等式的解法\n21 函数的不等式恒成立问题\n24 图像\n24 复合函数\n26 方程、不等式\n24 定义\n24 性质\n14 幂函数｜幂不等式的解法\n19 函数的图像\n22 复合函数\n24 方程、不等式\n22 定义\n22 性质\n14 指数函数｜指数不等式的解法\n21 函数的图像\n24 复合函数\n26 方程、不等式\n24 定义\n24 性质\n0 平面向量｜向量与平面几何｜三角形“四心”的向量表示\n13 向量中的奔驰定理\n17 隐圆问题\n7 数量积进阶｜分解法解决向量数量积\n13 定义法解决向量数量积\n13 建系法解决向量数量积\n13 投影法解决向量数量积\n13 极化恒等式解决向量数量积\n10 ｜向量垂直的充要条件\n13 数量积的几何意义\n17 定义\n13 模的应用\n13 的夹角\n7 的坐标｜向量的坐标运算\n11 平面向量的坐标表示\n8 概念｜向量的概念\n14 模\n8 线性运算｜向量a+tb模型\n15 中的定比分点\n17 等和线\n15 基本定理\n15 平行与三点共线\n15 的合成与分解\n16 线性运算\n13 平面斜坐标系\n7 综合｜向量综合\n2 直角坐标系中的直线｜两直线关系｜两直线交点坐标\n21 位置关系的判定\n19 相交直线的到角公式\n24 夹角公式\n12 直线方程｜直线倾斜角与斜率的关系\n19 的一般式方程\n20 两点式方程\n20 倾斜角\n20 参数方程\n20 截距式方程\n20 斜截式方程\n21 率\n22 、倾斜角、法向量、方向向量换算\n20 方向向量\n20 法向量\n20 点斜式方程\n21 方向式方程\n21 法式方程\n19 系方程\n14 综合｜坐标系中关于点、线对称问题\n17 直线中的定点问题\n17 距离和差最值问题的解法\n12 距离公式｜两平行直线距离公式\n18 点间距离公式\n17 弦长公式\n17 点到直线距离公式\n0 成对数据的统计分析｜成对数据的统计分析｜2×2列联表独立性检验\n20 一元线性回归分析\n20 成对数据的相关性分析\n20 样本点中心的应用\n20 相关系数\n0 数列｜数列求和｜数列倒序相加法求和\n10 公式法求和\n10 分组求和\n10 裂项相消法求和\n10 错位相减法求和\n6 通项｜数列不动点法求通项\n11 公式法求通项\n11 奇偶讨论法求通项\n11 待定系数法求通项\n11 数学归纳法求通项\n11 构造法求通项\n11 特征方程法求通项\n11 累乘法求通项\n12 加法求通项\n11 观察法求通项\n5 的函数性｜数列的函数性\n13 单调性\n13 周期性\n13 最值\n6 概念｜数列的Sn与an的关系\n12 概念\n12 递推公式概念\n12 通项公式概念\n5 综合｜数列应用题\n10 的任意存在性问题\n11 新定义问题\n10 综合大题\n9 论相关问题\n8 斐波那契数列\n4 学归纳法｜数学归纳法\n3 等差数列｜等差数列的中项性质\n13 函数性\n13 定义\n13 性质\n13 求和公式\n13 递推公式\n13 通项公式\n4 比数列｜无穷等比数列各项的和\n18 存在条件\n8 等比数列的中项性质\n13 函数性\n13 定义\n13 性质\n13 求和公式\n13 递推公式\n13 通项公式\n0 概率初步（续）｜常用分布｜二项分布的定义与性质\n13 公式法解决正态分布问题\n13 几何分布的定义与性质\n13 图像面积法解决正态分布问题\n13 查表法解决正态分布问题\n13 标准正态分布的定义与性质\n13 正态分布的定义与性质\n13 超几何分布的定义与性质\n8 条件概率及相关公式｜全概率公式\n18 条件概率\n18 贝叶斯公式\n8 随机变量的分布与特征｜随机变量均值和方差的求法及性质\n23 的分布列\n26 特征\n24 概念\n4 ｜概率初步｜事件交、并、补的概率运算\n10 互斥事件的概念\n10 古典概型概率计算公式\n14 的概念\n10 对立事件的概念\n10 独立事件的概念\n10 随机现象与样本空间的概念\n0 空间向量及其应用｜空间向量的应用｜空间向量判定平行与垂直\n21 求解二面角\n23 异面直线所成角\n27 距离\n23 点到平面距离\n23 线面角\n14 概念｜空间中平面的表示\n20 直线的表示\n19 向量的共面判定\n22 分解定理\n22 坐标表示\n24 运算\n22 概念\n2 直线与平面｜空间中的距离｜异面直线距离的求法\n15 点面距离的求法\n15 线面、面面距离的求法\n10 平面与平面｜二面角的定义\n20 求法\n16 垂面法找二面角\n16 定义法找二面角\n16 平面与平面垂直的判定\n24 定义\n24 性质\n21 平行的判定\n24 定义\n24 性质\n16 投影面积法求二面角\n16 空间平面与平面间的位置关系\n10 点线面｜用集合的语言表述空间点、线、面的关系\n14 立体几何中的四个公理与三个推论\n20 基础证明方法\n14 简单几何体截面的画法\n10 直线与平面｜三垂线定理\n16 定义法找线面角\n16 最小角定理\n16 正方体中与对角线垂直的面\n16 直线与平面垂直的判定\n24 定义\n24 性质\n21 平行的判定\n24 定义\n24 性质\n21 所成角的定义\n25 求法\n16 空间直线与平面的位置关系\n16 等体积法求线面角\n13 直线｜异面直线夹角的求法\n20 的判定\n21 定义\n16 空间直线与直线的位置关系\n16 长方体中的棱与对角线的位置关系\n8 立体几何综合｜立体几何中的动点问题\n21 最值问题\n0 等式与不等式｜不等式的性质｜不等式的性质\n18 证明\n14 线性规划相关问题\n11 解法｜分式不等式的解法\n14 无理不等式的解法\n14 绝对值不等式的解法\n14 高次不等式的解法\n10 进阶｜不等式综合运用\n13 多元多次基本不等式\n13 排序不等式\n13 柯西不等式\n13 琴生不等式\n7 二次不等式｜一元二次不等式的解法\n13 二次方程、二次函数和二次不等式之间的关系\n13 含参一元二次不等式\n9 函数｜二次函数的值域\n17 定义与性质\n12 含参二次函数的值域\n9 方程根的分布｜二次函数图像法解一元二次方程根的分布\n16 因式分解法解一元二次方程根的分布\n16 求根公式法解一元二次方程根的分布\n16 韦达定理法解一元二次方程根的分布\n7 基本不等式｜三角不等式\n13 双曲线型函数\n13 均值不等式\n18 中的1的妙用\n20 因式分解\n20 整体代换\n18 应用\n18 链\n13 多元均值不等式\n13 绝对值函数\n18 的最值\n13 耐克函数的最值\n7 等式的性质｜方程的解集\n13 等式的性质\n13 韦达定理\n0 简单几何体｜柱体｜圆柱的体积\n12 概念\n12 表面积\n9 棱柱的体积\n12 概念\n12 表面积\n6 球｜球的体积\n10 概念\n10 表面积\n6 简单几何体综合｜常见几何体的体积\n20 外接球、内切球、棱切球问题\n20 翻折、旋转问题\n20 表面展开问题\n22 积\n14 祖暅原理\n6 锥体｜圆锥的体积\n12 概念\n12 表面积\n9 棱锥的体积\n12 概念\n12 表面积\n0 统计｜统计初步｜分层抽样的总体方差公式\n8 总体与样本\n8 抽样方法\n8 统计中的数据与分析\n10 估计\n10 图表\n8 频率与概率的区别\n0 计数原理｜二项式定理｜二项展开式中特定项的求法\n16 的通项公式\n16 系数的性质\n13 式定理的概念与公式\n16 综合\n11 余数问题\n11 多项式定理\n11 赋值法解决二项式定理问题\n5 排列组合策略｜合理分类分步策略\n12 多排环排问题一排化策略\n12 定序去重策略\n12 差异分组\n12 捆绑法解决相邻问题\n12 插空法解决不相邻问题\n12 无差异分组\n12 正难则反策略\n12 特殊优先策略\n12 重排求幂策略\n12 隔板法解决分配问题\n9 综合｜排列组合压轴题\n7 ｜排列数的公式\n12 定义\n10 计数问题\n5 组合｜组合数的公式\n12 定义\n12 性质\n10 计数问题\n5 计数原理｜加法原理与乘法原理\n0 集合与逻辑｜命题与条件｜充分条件、必要条件的判断\n12 反证法\n12 命题、条件与结论的概念\n14 与条件的常用否定形式\n12 子集与推出关系\n12 逆否命题与等价命题\n6 逻辑进阶｜全称命题与特称命题\n6 集合的关系｜集合与集合间的关系\n9 概念｜元素与集合关系\n12 区间开闭的判断\n12 数集、点集的区分\n12 集合中元素的性质\n14 的概念\n15 表示方法\n9 运算｜集合的交集运算\n15 并集运算\n15 补集运算\n14 运算的二级结论\n8 进阶｜子集个数问题\n11 集合新定义解题策略",
  "化学": "0 以铝土矿为原料的工业生产｜以铝土矿为原料的工业生产｜以铝土矿为原料的工业生产\n0 其它金属元素｜主族金属｜其它主族金属及其化合物\n7 过渡金属｜其它过渡金属及其化合物\n0 分子结构与性质｜共价分子的空间结构｜价层电子对互斥理论\n18 判断简单分子或离子的构型\n18 杂化轨道理论\n18 等电子原理\n18 键角大小比较\n8 分子结构与物质的性质｜“手性分子”在生命科学等方面的应用\n19 分子结构对化学性质的影响\n21 间作用力\n25 对物质的性质的影响\n19 化学键和分子间作用力的区别\n19 含有氢键的物质\n19 手性\n21 分子的判断\n21 碳的判断\n19 极性分子和非极性分子\n19 氢键\n21 对物质性质的影响\n19 相似相溶原理及其应用\n19 范德华力\n8 配位化合物和超分子｜分子光谱分析\n18 超分子和超分子化学\n18 配位化合物的概念\n20 键\n19 合物的应用\n22 结构和性质\n0 化学反应的方向、限度和速率｜化学反应的方向｜复合判据\n22 焓判据\n22 熵判据\n22 自发反应\n24 过程\n18 速率｜化学反应速率图像\n27 的影响因素\n28 概念\n28 计算\n21 基元反应与反应历程\n21 有效碰撞理论与活化能\n16 平衡｜勒夏特列原理\n19 化学反应速率与化学平衡图象\n21 平衡常数的影响因素及应用\n26 概念及表达式\n26 计算\n23 状态的判断\n23 的概念\n24 移动\n19 可逆反应\n19 浓度商\n19 等效平衡\n19 转化率\n5 热效应｜化学反应与能量变化｜化学反应中的能量转化\n21 能与热能的相互转化\n19 反应热和焓变\n19 吸热反应和放热反应\n19 常见的能量转化形式\n19 物质三态变化中的能量变化\n21 溶解过程中的能量变化\n9 反应热的测量和计算｜中和热\n22 的测定\n19 反应热的大小比较\n19 热化学方程式的书写\n26 概念\n26 正误判断\n19 盖斯定律及相关计算\n9 燃料的合理利用｜化学与能源\n18 石燃料\n17 新能源\n17 燃料的充分燃烧\n18 烧热\n2 实验基本操作｜化学仪器的洗涤和干燥｜化学仪器的洗涤和干燥\n11 实验安全及事故处理｜化学实验安全及事故处理\n13 操作的先后顺序｜化学实验操作的先后顺序\n11 试剂的分类｜化学试剂的分类\n9 实验室常见废液的处理方法｜实验室常见废液的处理方法\n11 装置的拆装｜实验装置的拆装\n13 综合｜实验装置综合\n9 常见危险化学品的分类及标志｜常见危险化学品的分类及标志\n9 指示剂的使用｜指示剂的使用\n9 物质的溶解｜物质的溶解\n9 药品的存放与取用｜药品的存放与取用\n9 装置的气密性检查｜装置的气密性检查\n9 试纸的使用｜试纸的使用\n9 连接仪器装置｜连接仪器装置\n2 常用计量｜元素质量分数的计算｜元素质量分数的计算\n7 化学方程式的有关计算｜化学方程式的有关计算\n7 摩尔质量｜摩尔质量的概念\n17 相关计算\n7 根据化合价正确书写化学式(分子式)｜根据化合价正确书写化学式(分子式)\n10 学式判断化合价｜根据化学式判断化合价\n7 气体摩尔体积｜决定物质体积大小的微观因素\n14 气体摩尔体积的概念\n21 相关计算\n7 物质分子中的原子个数计算｜物质分子中的原子个数计算\n9 的量及其单位｜物质的量的单位--摩尔\n21 含义\n21 相关计算\n11 浓度｜溶液的混合\n17 稀释和浓缩\n14 物质的量浓度与溶质质量分数的相互换算\n20 的含义\n21 相关计算\n11 的相关计算｜物质的量的相关计算\n9 结构中的化学键数目计算｜物质结构中的化学键数目计算\n7 相对分子质量及其计算｜相对分子质量及其计算\n9 原子质量及其计算｜相对原子质量及其计算\n7 离子方程式的有关计算｜离子方程式的有关计算\n7 质量守恒定律｜质量守恒定律\n7 阿伏加德罗定律｜混合气体平均摩尔质量的计算\n15 阿伏加德罗定律及推论\n12 常数｜阿伏加德罗常数的含义\n23 相关计算\n2 用语｜分子式｜分子式\n5 化合价｜化合价\n6 学式｜化学式\n5 原子结构示意图｜原子结构示意图\n5 常见元素的名称、符号、离子符号｜常见元素的名称、符号、离子符号\n5 最简式(实验式)｜最简式(实验式)\n5 有机化合物的立体结构式｜有机化合物的立体结构式\n5 球棍模型与空间填充模型｜球棍模型与空间填充模型\n5 电子式、化学式或化学符号及名称的综合应用｜电子式、化学式或化学符号及名称的综合应用\n8 ｜电子式\n7 排布式｜电子排布式\n5 结构式｜结构式\n7 简式｜结构简式\n5 轨道表示式｜轨道表示式\n2 科学特点｜化学反应的基本原理｜化学反应的基本原理\n12 本质｜化学反应的本质\n12 能量变化规律｜化学反应的能量变化规律\n9 史｜化学史\n9 学科的主要研究对象｜化学学科的主要研究对象\n9 的主要特点与意义｜化学的主要特点与意义\n10 发展趋势｜化学的发展趋势\n7 物理变化与化学变化｜物理变化与化学变化\n8 质的组成、结构和性质的关系｜物质的组成、结构和性质的关系\n7 绿色化学｜绿色化学\n2 键｜共价键｜共价化合物\n10 键的形成及共价键的主要类型\n12 方向性和饱和性\n12 概念\n8 极性键和非极性键\n8 用电子式表示简单的离子化合物和共价化合物的形成\n8 键能、键长、键角及其应用\n4 化学键的分类｜化学键的分类\n8 概念｜化学键的概念\n4 离子键｜离子化合物\n13 的结构特征与性质\n10 键的形成\n12 概念\n0 卤代烃｜卤代烃的同分异构体｜卤代烃的同分异构体\n8 定义和分类｜卤代烃的定义和分类\n8 性质｜卤代烃的性质\n8 检验｜卤代烃的检验\n4 溴乙烷的结构和性质｜溴乙烷的结构和性质\n1 族元素｜卤素化合物｜卤化氢的实验室制法\n12 素化合物的性质\n13 离子的检验\n7 单质｜卤素单质的保存和用途\n15 化学性质\n15 物理性质\n5 拟卤素和卤素互化物｜拟卤素和卤素互化物的性质\n0 原子结构与性质｜元素周期表与元素周期律｜元素周期律和元素周期表的综合应用\n24 表的应用\n26 结构（族、周期和分区）\n20 化合价递变规律\n20 原子结构与元素周期律的关系\n27 的性质\n20 同一主族内元素结构及性质规律\n22 周期内元素结构及性质规律\n20 微粒半径大小的比较\n20 电离能\n21 负性\n20 金属性\n20 非金属性\n8 原子核外电子的排布｜原子光谱\n20 核外电子排布\n24 的能层分布\n26 级分布\n25 跃迁及应用\n25 运动状态\n20 轨道\n18 氢原子光谱形成原理及玻尔原子结构模型\n18 泡利不相容原理\n18 洪特规则\n18 电子云\n18 能量最低原理（构造原理）\n10 的构成结构｜10电子微粒\n17 8电子微粒\n16 元素\n16 原子及其构成\n18 团\n18 序数\n18 结构的探索历程\n16 同位素\n17 素异形体\n16 核电荷数\n17 素\n16 质子数、中子数、核外电子数及其相互联系\n17 量数\n19 与质子数、中子数之间的相互关系\n1 料预处理｜原料预处理｜原料预处理\n0 合成氨工业｜合成氨工业｜合成氨工业\n0 定量实验｜气体摩尔体积的测定｜气体摩尔体积的测定\n5 滴定｜中和滴定图像\n8 氧化还原滴定\n8 沉淀滴定\n8 配位滴定\n8 酸碱中和滴定实验\n5 配制一定物质的量浓度的溶液｜配制一定物质的量浓度的溶液\n5 重量法｜晶体中结晶水含量的测定\n9 重量法\n0 常用仪器及基本操作｜常用仪器及基本操作｜常用仪器及基本操作\n1 见气体的制备与收集｜尾气的处理｜尾气的处理\n11 常见气体制备原理及装置选择｜常见气体制备原理及装置选择\n11 排气量气装置｜排气量气装置\n11 气体的净化和干燥｜气体的净化和干燥\n14 收集｜气体的收集\n0 探究性实验｜化学实验探究｜化学反应机理的探究\n13 物质制备的探究\n15 性质的探究\n15 成分的探究\n13 身边化学问题的探究\n10 方案的设计与评价｜实验方案设计\n23 评价\n0 晶体结构与性质｜共价晶体｜共价晶体的性质\n18 结构\n8 分子晶体｜分子晶体的性质\n18 结构\n8 晶体｜不同晶体的性质变化\n16 结构微粒及微粒间作用力的区别\n11 原子坐标\n11 均摊法\n11 晶体X射线衍射分析\n13 与非晶体\n13 密度计算\n13 熔沸点的比较\n13 的特性\n12 胞\n11 混合型晶体\n11 空间利用率的计算\n11 过渡型晶体\n8 离子晶体｜离子晶体的性质\n18 结构\n8 金属晶体｜金属晶体的结构\n15 键与金属的性质\n0 有机化合物的合成与研究｜合成路线设计与优化｜官能团的保护\n12 有机合成初步｜官能团的引入\n23 转化\n19 有机合成\n19 碳骨架的构建\n12 研究有机化合物的一般方法｜有机化合物的分离与提纯\n31 检验\n27 物的元素分析\n25 核磁共振波谱法\n25 红外光谱法\n25 质谱法\n12 逆合成分析法｜逆合成分析法\n0 核心反应｜核心反应｜反应条件的控制\n10 陌生方程式的书写\n0 氧化还原反应｜单线桥和双线桥｜单线桥和双线桥\n7 氧化性和还原性强弱的判断｜氧化性和还原性强弱的判断\n9 还原反应和四种基本反应类型的关系｜氧化还原反应和四种基本反应类型的关系\n13 方程式的书写和配平｜氧化还原反应方程式的书写和配平\n13 的概念｜氧化还原反应相关概念\n14 规律｜氧化还原反应的规律\n14 计算｜氧化还原反应的计算\n7 生产和生活中常见的氧化还原反应｜生产和生活中常见的氧化还原反应\n7 重要的氧化剂和还原剂｜重要的氧化剂和还原剂\n0 氮及其化合物｜亚硝酸盐｜亚硝酸盐的性质\n7 其它含氮化合物｜其它含氮化合物的性质\n7 化肥｜常见化肥及其使用\n7 氨气｜喷泉实验\n10 氨气的化学性质\n13 实验室制法\n13 物理性质和用途\n7 氮气｜固氮\n10 氮气的性质和用途\n8 的氧化物｜一氧化氮和二氧化氮的性质\n13 氮氧化物的相关计算\n7 硝酸盐｜硝酸盐的性质\n9 ｜硝酸的化学性质\n13 物理性质和用途\n7 硫循环和氮循环｜光化学烟雾\n15 氮循环\n15 硫循环\n15 酸雨\n7 铵盐｜铵根离子的检验\n11 盐的性质\n0 氯及其化合物｜其它含氯化合物｜其它含氯化合物的性质\n7 次氯酸盐｜次氯酸盐的性质和用途\n10 ｜次氯酸的保存和用途\n15 性质\n7 氯化氢｜氯化氢的性质\n12 离子的检验\n11 盐酸的性质\n8 气｜氯气的保存和用途\n13 化学性质\n13 实验室制法\n13 物理性质\n11 水的成分和性质\n1 碱工业｜氯碱工业｜氯碱工业\n0 水溶液中的离子反应与平衡｜弱电解质的电离平衡｜弱电解质在水溶液中的电离平衡\n23 电离平衡和电导率图像\n27 常数及影响因素\n29 的应用\n27 的影响因素\n13 水的电离和溶液的酸碱性｜pH的应用\n28 相关计算\n25 水的电离平衡及影响因素\n31 图像\n27 离子积常数\n25 测定溶液pH的方法\n25 溶液的酸碱性与pH\n13 盐类水解｜水解常数\n18 盐类水解方程式的书写\n22 的原理\n23 应用\n23 影响因素\n13 离子浓度大小比较｜三大守恒\n22 其它图像\n22 分布系数图像\n22 离子浓度的大小比较\n13 配位平衡｜配位平衡的概念及应用\n23 计算\n13 难溶电解质的沉淀溶解平衡｜沉淀溶解平衡图像\n32 的定义及特征\n33 影响因素\n28 的溶解和生成\n29 转化\n26 溶度积常数的定义及表达式\n32 计算\n26 离子积\n0 海水提溴和海带提碘｜海带提碘｜海带提碘\n11 水提溴｜海水提溴\n3 镁｜海水提镁｜海水提镁\n0 烃的含氧衍生物｜油脂｜油脂的定义和分类\n14 结构、性质与应用\n8 羧酸｜乙酸的结构和性质\n11 甲酸的性质\n11 羧酸的同分异构体\n14 命名\n14 定义和分类\n14 性质\n8 酚｜苯酚的检验\n13 结构和性质\n8 酯和酰胺｜乙酸乙酯的结构和性质\n13 胺的结构、性质与应用\n13 酯的同分异构体\n15 命名\n15 定义和分类\n15 性质\n13 酰胺的结构、性质与应用\n8 醇｜乙醇的结构和性质\n10 醇的同分异构体\n12 命名\n12 定义和分类\n12 性质\n8 醛和酮｜丙酮的结构和性质\n12 乙醛的结构和性质\n12 甲醛的性质\n12 酮的性质\n12 醛、酮的同分异构体\n16 命名\n16 定义和分类\n13 基的检验\n13 的性质\n0 物质的分离、提纯和检验｜其它分离方法｜其它分离方法\n12 加热分解｜加热分解\n12 升华｜升华\n12 常见正离子的检验｜常见正离子的检验\n14 气体的检验｜常见气体的检验\n14 负离子的检验｜常见负离子的检验\n12 洗气｜洗气\n12 渗析｜渗析\n12 物质分离、提纯的实验方案设计｜物质分离、提纯的实验方案设计\n16 和提纯的方法和基本操作综合应用｜物质分离和提纯的方法和基本操作综合应用\n14 的检验和鉴别的基本方法选择及应用｜物质的检验和鉴别的基本方法选择及应用\n21 实验方案设计｜物质的检验和鉴别的实验方案设计\n12 盐析｜盐析\n12 离子交换｜离子交换\n12 粗盐提纯｜粗盐提纯\n12 萃取和分液｜萃取和分液\n12 蒸发和结晶、重结晶｜蒸发和结晶、重结晶\n13 馏与分馏｜蒸馏与分馏\n12 过滤｜过滤\n4 类｜交叉分类法｜交叉分类法\n6 分散系｜分散剂\n12 系的概念及分类\n12 质\n10 常见分散系的比较\n6 单质和化合物｜单质和化合物\n6 无机物与有机物的概念｜无机物与有机物的概念\n6 树状分类法｜树状分类法\n6 混合物和纯净物｜混合物和纯净物\n6 溶液｜溶液的概念\n12 组成\n10 解度\n10 质的质量分数\n9 配制一定溶质质量分数的溶液\n9 饱和溶液\n6 胶体｜丁达尔现象\n9 布朗运动\n9 胶体的制备\n12 定义及分类\n12 应用\n12 渗析\n12 电泳\n12 聚沉\n6 酸、碱、盐、氧化物的概念及转化关系｜酸、碱、盐、氧化物的概念及转化关系\n6 金属和非金属｜金属和非金属\n0 生物大分子与合成高分子｜合成聚合物的方法｜加聚反应\n21 缩聚反应\n14 高分子材料｜塑料、橡胶、合成纤维和功能高分子\n12 核酸｜核酸的结构、种类和功能\n12 氨基酸与蛋白质｜氨基酸的检验\n24 结构和性质\n20 蛋白质的结构和性质\n12 糖类｜常见糖类的结构和性质\n15 糖类的定义和分类\n18 来源和用途\n12 聚合物的结构与性质｜聚合物的结构与性质\n0 电化学｜原电池和化学电源｜一次电池\n13 化学电源新型电池\n13 原电池正、负极的确定\n16 电极方程式书写\n16 的组成及工作原理\n13 常见的二次电池\n13 根据原电池原理确定金属活动性的强弱\n13 燃料电池\n13 铅酸蓄电池\n4 电解池｜原电池与电解池的比较\n8 放电顺序\n8 构成电解池的条件与电极名称的判断\n8 电解原理的应用\n10 池中电子的流动方向\n11 电极方程式的书写\n11 的含义及工作原理\n10 质溶液的电解规律\n4 金属的电化学腐蚀与防护｜金属的电化学腐蚀\n22 防护\n0 盐酸工业｜盐酸工业｜盐酸工业\n0 硝酸工业｜硝酸工业｜硝酸工业\n0 硫及其化合物｜三氧化硫｜三氧化硫\n16 的性质\n7 二氧化硫｜二氧化硫\n16 的化学性质\n17 实验室制法\n17 物理性质和用途\n7 亚硫酸盐｜亚硫酸根离子的检验\n15 盐及其性质\n10 ｜亚硫酸的性质\n7 其它含硫化合物｜其它含硫化合物的性质\n7 硫代硫酸钠｜硫代硫酸钠的性质和用途\n8 化氢｜硫化氢的化学性质\n15 实验室制法\n15 物理性质\n9 物｜硫化物的性质\n8 酸盐｜硫酸根离子的检验\n13 盐及其性质\n9 ｜浓硫酸的性质\n10 稀硫酸的性质\n8 ｜硫在自然界中的存在\n10 的化学性质\n11 物理性质和用途\n1 酸工业｜硫酸工业｜硫酸工业\n0 离子反应｜强电解质和弱电解质｜强电解质和弱电解质\n5 电离｜电离方程式\n10 的概念\n6 解质与非电解质｜电解质与非电解质\n8 溶液的导电性｜电解质溶液的导电性\n5 离子共存｜离子共存\n7 方程式｜离子方程式正误的判断\n16 的书写\n0 纯碱工业｜侯氏制碱法｜侯氏制碱法\n5 索尔维制碱法｜索尔维制碱法\n0 脂肪烃｜炔烃｜乙炔的实验室制法\n10 结构和性质\n7 炔烃的同分异构体\n10 命名\n10 性质\n10 概念和通式\n4 烯烃｜D-A反应（双烯合成）\n7 乙烯的实验室制法\n10 结构和性质\n7 共轭二烯烃的性质\n7 烯烃的同分异构体\n10 命名\n10 性质\n10 概念和通式\n4 烷烃｜烷烃的同分异构体\n10 命名\n10 性质\n10 概念和通式\n7 甲烷的实验室制法\n10 结构和性质\n4 环烷烃｜环烷烃的性质\n0 芳香烃｜其它芳香烃｜其它芳香烃的结构和性质\n4 苯的同系物｜苯的同系物的同分异构体\n16 命名\n16 性质\n16 概念和通式\n5 ｜苯的化学性质\n8 结构和物理性质\n0 认识有机化学｜有机化合物的结构｜一定条件下同分异构体的书写\n16 共线共面问题\n16 同系物\n16 官能团\n16 有机化合物中碳原子的成键特点\n21 的分类\n22 同分异构现象\n21 结构的表示方法\n10 学的建立和发展｜有机化学的建立和发展\n9 反应的分类｜有机反应的分类\n0 金属的基本概念及应用｜合金的概念及其重要应用｜合金的概念及其应用\n11 常见金属的活动性顺序及其应用｜常见金属的活动性顺序及其应用\n11 金属的冶炼｜金属的冶炼\n14 通性｜金属的通性\n0 钠及其化合物｜碱金属｜碱金属元素的性质\n7 碳酸钠和碳酸氢钠｜碳酸钠和碳酸氢钠的性质\n7 钠的氧化物｜氧化钠的性质\n13 过氧化钠的性质\n8 ｜钠的保存和用途\n11 化学性质\n11 物理性质\n0 铁及其化合物｜铁三角｜亚铁盐的性质\n13 离子和铁离子的检验\n11 铁三角的相互转化\n12 盐的性质\n8 的氢氧化物｜氢氧化亚铁的制备\n20 性质\n17 铁的性质\n9 氧化物｜铁的氧化物\n8 ｜铁的化学性质\n11 物理性质和用途\n0 铝及其化合物｜氢氧化铝｜氢氧化铝的化学性质\n17 物理性质和用途\n7 氧化铝｜氧化铝的化学性质\n15 物理性质和用途\n7 铝三角｜四羟基合铝酸盐的性质\n11 铝三角的相互转化\n12 盐的性质\n8 ｜铝热反应\n10 的化学性质\n11 物理性质和用途",
  "语文": "0 写作｜现象类作文｜现象类作文\n3 观点类作文｜观点类作文\n3 象喻类作文｜象喻类作文\n0 文学类现代文阅读｜依据作品内容进行联想、想象、推断｜文学类作品依据作品内容进行联想、想象、推断\n9 分析、赏析、评价作品的叙述视角及人称｜分析、赏析、评价文学性作品的叙述视角及人称\n17 小说中的叙述特点｜小说中的叙事安排\n32 手法\n32 节奏\n32 顺序\n32 风格\n11 小说三要素及其作用｜小说中的人物\n25 情节\n25 环境\n13 情节｜小说中的情节构思的技巧\n18 的结局\n11 词句、段在文中的作用｜文学类作品分析句子的作用\n29 标题的作用\n29 段落的作用\n11 选材、组材的特点和作用｜文学类作品分析组材的特点与作用\n30 选材的特点与作用\n9 把握作品的行文线索和思路｜文学类作品把握作品的行文线索和思路\n12 者的情感，分析作品主题的思想内涵｜文学类作品把握作者的情感，分析作品主题的思想内涵\n9 文学常识｜文学类作品中的文学常识\n9 概括作品的主要内容｜文学类作品概括作品的主要内容\n9 综合探究｜探究文学性作品内涵，形成自己的见解\n14 结合文学性作品，对其评论和阐释提出自己的看法\n9 评价作品内容、思想的意义和价值｜评价文学性作品内容、思想的意义和价值\n9 赏析、评价文学性作品塑造的艺术形象｜赏析、评价文学性作品塑造的艺术形象\n11 作品的描写｜文学类作品赏析人物描写\n24 场面描写\n24 环境描写\n14 构思特点｜文学类作品句段在构思中的作用\n24 意象在构思中的作用\n24 标题在构思中的作用\n24 选材、组材的构思\n14 语言的表现力｜文学类作品常见的修辞\n29 句式\n29 字词\n29 表现手法\n26 赏析手法使用的艺术效果\n18 达效果｜文学类作品中语言表达的人称\n33 句式\n33 字词\n33 手法\n33 表达方式\n33 语体\n28 赏析作品的语言的表达效果\n17 语言特点｜文学类作品中赏析作品的叙述视角\n33 语言风格\n30 语言特点中的修辞/表现手法\n36 字词句式\n32 的特点\n1 言传记阅读｜依据语境、内容，进行断句｜依据语境、内容，进行文言传记断句\n7 分析人物说理策略及语用语气｜分析文言传记中的人物说理策略及语用语气\n9 文本塑造的人物形象｜分析文言传记的如何塑造人物形象\n19 概括文言传记的人物形象\n11 的叙事策略｜分析文言传记的的叙事策略\n9 词、句、段在文中的作用｜分析词、句、段在文言传记中的作用\n7 多文本阅读｜整合文本信息，根据要求提出自己的见解\n13 比较不同文言传记作品的异同\n7 文学常识｜文学常识\n8 言实词｜一词多义\n12 古今异义\n12 词类活用\n12 通假字\n9 虚词｜文言传记中的介词\n18 兼词\n18 助词\n18 语气词\n18 连词\n7 理解与现代汉语不同的句式和用法｜文言句式中的主谓倒装\n29 介词结构后置/状语后置\n29 判断句\n29 定语后置\n29 宾语前置\n29 省略句\n29 被动句\n7 用现代汉语翻译句子｜用现代汉语翻译文言传记句子\n7 综合探究｜探究文言传记写作意图\n12 结合文言传记，对其评论和阐释提出自己的看法\n2 散文阅读｜分析作者的情感、写作的意图｜分析文言散文中作者的情感、写作的意图\n9 常见的艺术手法及其作用｜分析文章的写作手法\n24 言散文中常见的艺术手法\n21 赏析文言散文的语言特点\n30 表现力\n31 达效果\n9 文本的行文思路｜分析分析文言散文的行文思路\n12 说理思路｜分析文言散文说理过程\n23 部分与部分的关系\n14 方法｜分析文言散文中的论证方法的作用\n23 的说理方法\n14 特点｜分析文言散文的说理特点\n9 词、句、段在文中的作用｜分析文言散文中词、句、段在文中的作用\n7 多文本阅读｜整合文言散文文本信息，提出自己的见解\n13 比较不同文言散文作品的异同\n7 文学常识｜文言散文中的文学常识\n8 言虚词｜文言散文中的介词\n18 兼词\n18 助词\n18 固定搭配\n18 语气词\n18 连词\n7 概括文本的主要内容｜概括文言散文的主要内容\n7 综合探究｜结合所给材料，按指定角度进行探究\n14 文言散文，对其评论和阐释提出自己的看法\n7 评价古诗文内容、思想的意义和价值｜评价文言散文内容、思想的意义和价值\n0 社科类现代文阅读｜依据语境、内容，排序、补充、判断｜社科文关联词\n29 内容概括\n29 句子排序\n31 还原\n29 词义辨析\n9 分析句、段或全文的语言特点｜社科文语言特点\n12 子在文中的作用｜社科文分析句子在文中的作用\n23 表达效果\n23 论证效果\n25 方法\n11 文本的说理过程｜社科文层次间关系\n22 论证方法\n22 逻辑推理与逻辑谬误\n11 标题在文中的作用｜社科文分析标题在文中的作用\n11 段落在文中的作用｜社科文分析段落在文中的作用\n11 词语在文中的作用｜社科文词语的表达效果\n23 语言特点\n9 反驳或补充解释文本的观点｜社科文分析、评价作者说理或反驳的过程\n27 材料运用\n9 图文转换｜社科文图文转换\n9 常识｜社科文中的常识\n9 把握主要概念的内涵｜社科文把握主要概念的内涵\n9 数据分析｜数据分析\n9 梳理文本的行文思路｜社科文梳理文本的行文思路\n9 理解词语在文中的意思｜社科文指代义\n23 语境义\n9 筛选、整合，概括主要内容｜社科文筛选、整合，概括主要内容\n9 综合探究｜社科文情境写作\n17 用文本中提供的概念、观点、材料、方法探究问题\n9 评价文本内容、观点的意义和价值｜社科文评价文本内容、观点的意义和价值\n9 语言运用｜社科文语言运用\n0 积累运用｜名篇名句｜名篇名句\n5 常识｜常识\n5 整本书阅读｜《乡土中国》\n12 红楼梦》\n5 语言运用规律｜压缩语段/提炼观点\n12 图文转换\n12 字音字形\n12 情境写作\n14 运用\n12 标点符号\n12 病句\n12 综合探究\n12 词语辨析\n12 语言得体\n14 连贯\n12 错别字\n0 诗歌鉴赏｜分析古诗文的主要内容｜把握诗歌中作者的情感，分析作品主题的思想内涵\n7 常见的表现手法及其作用｜分析诗歌常见的表现手法及其作用\n5 按照指定角度赏析构思谋篇｜按照指定角度赏析诗歌的构思谋篇\n5 文学常识｜诗歌中的文学常识\n12 的体裁\n13 题材\n5 概括古诗文的主要内容｜概括古诗文的主要内容\n5 综合探究｜比较不同诗歌的异同\n10 评价他人对诗歌不同的判断或评论\n5 语言风格｜诗歌的语言风格\n5 赏析作品情志抒发的过程｜赏析诗歌情志抒发的过程\n7 古诗文中的意象和意境｜赏析古诗文中的意象和意境\n7 富有表现力的词语和句子｜赏析诗歌富有表现力的词语和句子\n7 诗歌中塑造的艺术形象｜赏析诗歌中塑造的艺术形象",
  "英语": "0 主题｜人与社会｜中国文化\n8 历史、社会与文化\n8 文学、艺术与体育\n8 社会服务与人际沟通\n8 科学与技术\n5 自我｜做人与做事\n8 生活与学习\n6 然｜宇宙探索\n8 灾害防范\n8 环境\n8 自然生态\n0 词汇｜单词辨析｜-ing形容词和-ed形容词辨析\n8 介词辨析\n8 代词辨析\n8 副词词义辨析\n8 动词词义辨析\n8 名词词义辨析\n8 形容词词义辨析\n8 连词辨析\n3 短语辨析｜介词短语辨析\n8 其他短语辨析\n8 动词短语辨析\n8 形容词短语辨析\n0 语法｜主谓一致｜就近原则\n8 意义一致\n8 语法一致\n3 介词｜介词短语\n6 地点介词\n6 方向介词\n7 式介词\n6 时间介词\n3 代词｜不定代词\n6 人称代词\n6 反身代词\n6 指示代词\n6 物主代词\n6 相互代词\n3 冠词｜不定冠词\n6 定冠词\n6 零冠词\n3 副词｜副词位置\n8 分类\n8 的级\n8 辨析\n3 动词｜动词分类\n8 时态\n8 语态\n6 虚拟语气\n3 句子成份｜主语\n8 同位语\n8 定语\n8 宾语\n8 状语\n8 补语\n8 表语\n8 谓语\n6 分｜There be或存在句\n3 名词性从句｜主语从句\n9 同位语从句\n9 宾语从句\n9 表语从句\n5 ｜名词所有格\n8 的句法功能\n9 数\n8 辨析\n3 基本句型｜主系表\n9 谓\n10 双宾\n10 宾\n11 补\n3 定语从句｜介词+关系代词\n8 关系代词用法\n10 副词用法\n8 限制性定语从句\n8 非限制性定语从句\n3 形容词｜-ed/-ing形容词\n7 形容词的位置\n11 级\n10 辨析\n3 情态动词｜can/could\n8 may/might\n9 ust\n8 need/dare\n8 shall/should\n8 will/would\n8 情态动词+have done\n3 数词｜倍数表达\n6 分数/小数/百分数\n6 基数词\n6 序数词\n3 时态｜一般将来时\n8 现在时\n8 过去时\n6 将来完成时\n10 进行时\n8 进行时\n6 现在完成时\n10 进行时\n8 进行时\n6 过去完成时\n10 进行时\n8 将来时\n8 进行时\n3 构词法｜合成法\n7 派生法\n7 转化法\n3 特殊句式｜There be或存在句\n8 倒装\n8 强调句\n8 插入语句式\n8 省略\n3 状语从句｜原因状语从句\n8 地点状语从句\n8 方式状语从句\n8 时间状语从句\n8 条件状语从句\n8 比较状语从句\n8 目的状语从句\n8 结果状语从句\n8 让步状语从句\n3 虚拟语气｜if条件句虚拟\n8 其他虚拟语气\n8 名词性从句虚拟\n3 连词｜从属连词\n6 并列连词\n3 非谓语动词｜with的复合结构\n9 动名词\n10 词不定式\n11 的固定结构\n9 独立主格结构\n9 现在分词\n9 过去分词\n1 篇范围｜体裁分类｜其他\n10 夹叙夹议\n10 应用文\n10 新闻报道\n10 议论文\n10 记叙文\n10 说明文\n0 阅读理解｜主旨大意｜主旨大意\n5 句子功能｜中心句\n10 其他\n10 总结句\n10 支撑句\n10 过渡句\n5 推理判断｜推理判断\n5 细节理解｜细节理解\n5 词句猜测｜词句猜测\n5 语言层次｜词汇线索\n10 语用线索\n11 篇线索"
};


const tagChoices = new Map();
function officialTag(subject,raw,section){
  if(!tagChoices.has(subject)){
    let last="";
    const labels=(EDGE_CHILD_TAGS[subject]||"").split("\n").map(row=>{const i=row.indexOf(" ");last=last.slice(0,Number(row.slice(0,i)))+row.slice(i+1);return last;});
    tagChoices.set(subject,new Set(labels));
  }
  const known=tagChoices.get(subject);
  const candidates=(Array.isArray(raw)?raw:[raw]).map(v=>typeof v==="string"?v:(!v?.tagType||v.tagType==="KNOWLEDGE")?(v?.tagName||v?.name||v?.label):"").filter(v=>typeof v==="string"&&v.trim()).map(v=>v.trim().replace(/\|/g,"｜"));
  for(const v of candidates)if(known.has(v))return {tag:v,tag_pending_review:false};
  for(const v of candidates){const leaf=v.split(/[｜>/]/).at(-1).trim(),matches=[...known].filter(q=>q.endsWith("｜"+leaf));if(matches.length===1)return {tag:matches[0],tag_pending_review:false};}
  return {tag:candidates[0]||section,tag_pending_review:true};
}

function visibleLogs(db) {
  return (db.mp_sync_logs||[]).slice(0,30).map(row=>Object.fromEntries(["at","status","reason_code","detected_month"].filter(k=>k in row).map(k=>[k,row[k]])));
}
async function transact(store,build) {
  for(let attempt=0;attempt<12;attempt++){
    const db=await readFullDb(store);
    if(!db)rejectRequest(503,"教师工作区尚未初始化");
    const result=await build(db);
    if(!result.event)return result.response;
    const rev={event:result.event,updated_at:Date.now()};
    try {await store.setJSON(journalKey(db.version+1),rev,{cacheControl:"no-store",onlyIfNew:true});}
    catch(err){if(err.code!=="PRECONDITION_FAILED")throw err;continue;}
    // The immutable journal is authoritative. Only publish a checkpoint containing every event through its version.
    apply(db,result.event);db.version++;db.updated_at=rev.updated_at;
    if(db.version%8===0)await checkpoint(store,db).catch(()=>{});
    return result.response;
  }
  rejectRequest(409,"同时保存的请求较多，请重新读取后重试","WRITE_CONFLICT");
}
function lookup(db,params,origin){
  const wo=knownId(params.get("workOrderId"),"workOrderId"),no=knownId(params.get("studentNo"),"studentNo"),pid=knownId(params.get("paperId"),"paperId");
  if(!wo&&!no)rejectRequest(400,"请提供工单号或学号");
  const matches=[];
  for(const p of db.papers){
    for(const s of db.students[p.id]||[]){
      if (!s.mp_work_order_id) continue;
      if (pid && ![p.id,p.middle_platform_paper_id,s.mp_paper_id].includes(pid)) continue;
      if(wo && s.mp_work_order_id!==wo)continue;
      if(no && s.student_no!==no)continue;
      matches.push([p,s]);if(matches.length>1)rejectRequest(409,"找到多条记录，请用工单号或试卷筛选","AMBIGUOUS_LOOKUP");
    }
  }
  if(!matches.length)return {ok:true,found:false};
  const [p,s]=matches[0], calc=calcSummary(p,s,db.rules);
  return {ok:true,found:true,paper_id:p.id,student_id:s.id,work_order_id:s.mp_work_order_id,subject:p.subject,paper_name:p.name,current_total:calc.current_total,final_score:calc.final_score,grade:calc.grade,guarantee_eligible:calc.guarantee_eligible,guarantee_status:calc.guarantee_status,report_preview_url:reportUrl(origin,p,s)};
}
export async function onRequest(context) {
  const req=context.request,method=req.method.toUpperCase(),url=new URL(req.url),op=url.searchParams.get("op")||"";
  const origin=setting(context,"JHSS_PUBLIC_BASE_URL") || "";
  try {
    if(setting(context,"JHSS_MP_HMAC_SECRET").length<32)rejectRequest(503,"中台签名密钥未配置");
    checkOrigin(req);
    if(method==="OPTIONS")return jsonResp({ok:true});
    if(method==="GET" && ["","config","lookup"].includes(op)){
      await requireStaff(context);
      const db=await readFullDb(getStrongStore(context));
      if(!db)rejectRequest(503,"教师工作区尚未初始化");
      if(op==="lookup"||(!op&&(url.searchParams.has("workOrderId")||url.searchParams.has("studentNo"))))return jsonResp(lookup(db,url.searchParams,origin));
      return jsonResp({ok:true,config:db.mp_config||defaultConfig(),state_version:db.version,recent_logs:visibleLogs(db)});
    }
    if(method==="PUT" && op==="config"){
      await requireStaff(context,true);verifyWriteOrigin(context);
      const patch=parseBody(await limitedBody(req,65536)), expected=req.headers.get("X-Baofen-Version");
      return jsonResp(await transact(getStrongStore(context),db=>{
        if(expected!=null && Number(expected)!==db.version)rejectRequest(409,"配置已更新，请重新读取");
        const next=patchConfig(db.mp_config||defaultConfig(),patch);
        return {event:{action:"set_mp_config",mp_config:next},response:{ok:true,config:next,state_version:db.version+1}};
      }));
    }
    if(method!=="POST" || !["","batch"].includes(op))return jsonResp({detail:"不支持的请求方式"},405);
    const raw=await limitedBody(req,1000000),auth=await verifyWebhookAuth(context,req,raw),body=parseBody(raw);
    const store=getStrongStore(context);
    const ingest=record=>transact(store,async db=>{
      const r=await buildIngestEvent(db,record,origin);
      if(!r.event && r.response.status==="skipped" && r.response.reason_code!=="STALE_REVISION"){
        const code=r.response.reason_code, work_order_id=r.response.work_order_id, detected_month=r.response.detected_month||null;
        if(!(db.mp_sync_logs||[]).some(x=>x.status==="skipped" && x.reason_code===code && x.work_order_id===work_order_id && x.detected_month===detected_month))
          r.event={action:"mp_log_skip",log_entry:{at:new Date().toISOString(),status:"skipped",reason_code:code,work_order_id,detected_month}};
      }
      return r;
    });
    if(op==="batch" || Array.isArray(body)||Array.isArray(body?.records)){
      const records=Array.isArray(body)?body:body?.records;
      if(!Array.isArray(records)||!records.length||records.length>200)rejectRequest(400,"每批需要 1 至 200 条工单");
      const summary={imported:0,updated:0,duplicate:0,skipped:0,errors:0},results=[];
      for(const item of records){try{const ack=await ingest(item);summary[ack.status]++;results.push(ack);}
        catch(err){summary.errors++;results.push({ok:false,status:"error",reason_code:err.code||"INVALID_RECORD",detail:err.status?err.message:"工单处理失败"});}}
      return jsonResp({ok:true,auth_mode:auth,total:records.length,summary,results});
    }
    return jsonResp({...await ingest(body),auth_mode:auth});
  } catch(err){ return jsonResp({ok:false,reason_code:err.code||undefined,detail:err.status?err.message:"中台同步暂时不可用"},err.status||500); }
}
