/**
 * 家辉私塾高三保分测算系统 · EdgeOne Makers 云端多老师共享同步接口
 * 路由: /api/share-plan（教师生成与家长读取限时报告）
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
const MAX_AGE_MS=30*86400000;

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
// END EDGE ACCESS CHECKS

function getStrongStore(context) {
  if (context && context.env) {
    globalThis.__EO_CTX_ENV__ = context.env;
  }
  return getStore({ name: STORE_NAME, consistency: "strong" });
}

// 家辉私塾 · 家长手机端专属保分诊断链接接口 (/api/share-plan)
// 存储于同一个 EdgeOne Blob 存储桶 (jhss-baofen-shared) 的 shares/<id>.json 路径下。
// 仅保存脱敏后的家长展示数据，绝不存储小题得分明细与算法系数。

function cleanText(value,limit=600) { return typeof value==="string"?value.replace(/(?:\+?86[ -]?)?1[3-9](?:[ -]?\d){9}/g,"[已隐藏]").replace(/[<>\x00-\x08]/g,"").trim().slice(0,limit):""; }
function shareView(body) {
  if (!body || typeof body !== "object" || !cleanText(body.student_name,40) || !Array.isArray(body.subjects) || !body.subjects.length || body.subjects.length>5) {
    rejectRequest(400,"缺少有效的家长报告内容");
  }
  const list=(v,n=16)=>Array.isArray(v)?v.slice(0,n):[];
  const strings=(v,n)=>list(v,n).filter(x=>typeof x==="string").map(x=>cleanText(x,180));
  const fields=(obj,keys)=>Object.fromEntries(keys.map(k=>[k,cleanText(obj?.[k])]));
  const mark=v=>Number.isFinite(v)?Math.max(0,Math.min(1000,v)):0;
  const pct=v=>Math.min(100,mark(v));
  const color=v=>typeof v==="string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)?v:"#582498";
  const rows=(v,map,n=16)=>list(v,n).filter(x=>x && typeof x==="object" && !Array.isArray(x)).map(map);
  const subjects=rows(body.subjects,s=>{
    if (!["语文","数学","英语","物理","化学"].includes(s.subject)) rejectRequest(400,"报告学科无效");
    return {...fields(s,["subject","target_short","target_display","teacher","radar_title"]),target_eligible:s.target_eligible===true,
      is_grade_subject:s.is_grade_subject===true,current_total:mark(s.current_total),full_mark:mark(s.full_mark),
      abilities:rows(s.abilities,x=>({...fields(x,["name","short","level","comment"]),score100:pct(x.score100),tested:x.tested===true,color:color(x.color),weakLeaves:strings(x.weakLeaves,16)}),10),
      weak_items:rows(s.weak_items,x=>({...fields(x,["topic","section","path","cause","fix","lessonHint","examTag"]),priority:Number.isSafeInteger(x.priority)?x.priority:cleanText(x.priority,80),badgeTone:["p1","p2","p3"].includes(x.badgeTone)?x.badgeTone:""}),8),
      stages:rows(s.stages,x=>({...fields(x,["season","range","name","modules","goal","habit"]),focus:strings(x.focus,16)}),24)};
  },5);
  if(new Set(subjects.map(s=>s.subject)).size!==subjects.length)rejectRequest(400,"一份报告每科只能出现一次");
  if(subjects.length!==body.subjects.length)rejectRequest(400,"报告学科格式无效");
  const name=Array.from(cleanText(body.student_name,40));
  if(!name.length)rejectRequest(400,"请核对学员姓名");
  return {student_name:name[0]+"同学",date:cleanText(body.date,24),advisor:cleanText(body.advisor,48),note:cleanText(body.note,600),subjects};
}
function configuredSharePage(context) {
  const base=setting(context,"JHSS_SHARE_BASE_URL");
  if(base && ![SITE,SITE+"/",SITE+"/share.html"].includes(base))rejectRequest(503,"分享页面须为本站");
  return "./share.html";
}
async function verifyShare(ctx,id){
  const m=/^jh[a-f0-9]{32}\.(\d{13})\.([a-f0-9]{64})$/.exec(id);
  if(!m)rejectRequest(/^jh[0-9a-z_-]{4,32}$/i.test(id)?410:400,"请联系老师重新分享");
  if(!await timingSafeEqual(signingKey(ctx),utf8.encode("family:"+id.slice(0,-65)),m[2]))rejectRequest(403,"分享无效");
  if(+m[1]<=Date.now() || +m[1]>Date.now()+MAX_AGE_MS)rejectRequest(410,"分享已过期");
  return +m[1];
}
async function receiptHash(value) {
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,"0")).join("");
}
export async function onRequest(context) {
  const req=context.request, method=req.method.toUpperCase();
  try {
    if(method==="OPTIONS")return jsonResp({ok:true});
    if (method==="GET") {
      const params=new URL(req.url).searchParams;
      if(params.getAll("id").length!==1)rejectRequest(400,"分享编号无效");
      const id=params.get("id");
      const signedExpiry=await verifyShare(context,id);
      if((req.headers.get("accept")||"").includes("text/html")){
        return new Response(null,{status:302,headers:{...policyHeaders,"Location":SITE+"/share.html?share="+id,"Cache-Control":"no-store"}});
      }
      const plan=await getStrongStore(context).get("shares/"+id+".json",{type:"json",consistency:"strong"});
      if (!plan) return jsonResp({detail:"分享不存在"},404);
      const created=Date.parse(plan.created_at),expiry=Date.parse(plan.expires_at),now=Date.now();
      if (plan.id!==id || plan.version!==3 || signedExpiry!==expiry || !(created<=now && now<expiry && expiry<=created+MAX_AGE_MS)) return jsonResp({detail:"分享已到期，请联系老师重新分享"},410);
      const maxAge=Math.min(300, Math.floor((expiry-now)/1000));
      return jsonResp({ok:true,plan:shareView(plan)},200,{"Cache-Control":"private, max-age="+maxAge,"Vary":"Accept, Origin"});
    }
    if (method!=="POST") return jsonResp({detail:"不支持的请求方式"},405);
    const staff=await requireStaff(context);
    verifyWriteOrigin(context);
    const body=parseBody(await limitedBody(req,120*1024));
    if(body?.action==="revoke" && typeof body.id==="string" && typeof body.receipt==="string"){
      await verifyShare(context,body.id);
      const store=getStrongStore(context),key="shares/"+body.id+".json",opts={type:"json",consistency:"strong"};
      const prior=await store.get(key,opts);
      if(!prior || prior.receipt_hash!==await receiptHash(body.receipt))return jsonResp({ok:false},403);
      await store.delete(key);
      return jsonResp({ok:true,removed:(await store.get(key,opts))===null});
    }
    const clean=shareView(body), now=Date.now();
    const receipt=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("");
    clean.receipt_hash=await receiptHash(receipt);
    const page=configuredSharePage(context);
    const commit=await limitState(context,"share",staff.sid);
    await commit(false);
    const store=getStrongStore(context), created_at=new Date(now).toISOString(), expires_at=new Date(now+MAX_AGE_MS).toISOString();
    for (let i=0;i<3;i++) {
      const prefix="jh"+randomHex(16)+"."+(now+MAX_AGE_MS);
      const id=prefix+"."+await sign(context,"family:"+prefix);
      const snapshot={...clean,id,version:3,created_at,expires_at};
      if(utf8.encode(JSON.stringify(snapshot)).length>120*1024)rejectRequest(413,"请精简报告内容");
      try { await store.setJSON("shares/"+id+".json",snapshot,{cacheControl:"no-store",onlyIfNew:true}); }
      catch(err){if(err.code==="PRECONDITION_FAILED")continue;throw err;}
      const url=page+"?share="+id;
      return jsonResp({ok:true,id,url,expires_at,receipt});
    }
    rejectRequest(503,"暂时无法生成分享");
  } catch(err){return jsonResp({ok:false,detail:err.status?err.message:"分享服务暂时不可用"},err.status||500);}
}
