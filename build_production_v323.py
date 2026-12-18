"""Only build from the pinned V3.22 export. Never read a private JSON seed or contact storage."""
import base64, hashlib, json, os, re, subprocess, tempfile, zipfile
from pathlib import Path
from security.sync import sync

ROOT=Path(__file__).resolve().parent
UPLOAD=ROOT.parent/'国内托管上传包'
BASE=UPLOAD/'jhss-baofen_V3.22.zip'
PIN='18ae0580b09fbbc4f721eb1c91677164b5bb2b86205633329f37c1c627049428'
OUT=UPLOAD/'jhss-baofen_V3.23.zip'
def read(f):return (ROOT/f).read_text()
def sha(b):return hashlib.sha256(b).hexdigest()
def compact(obj):return json.dumps(obj,ensure_ascii=False,separators=(',',':'))
def script_hash(s):return "'sha256-"+base64.b64encode(hashlib.sha256(s.encode()).digest()).decode()+"'"

# Convert known markup handlers into compiled callbacks. All parameters remain data, never executable strings.
def compile_events(shell,app):
    handlers=[]
    events=set()
    def convert(match):
        event,code=match.groups()
        events.add(event)
        attrs=[]
        def argument(m):
            expression=m[1]
            assert expression in {"paper.id","paperId","subject","idx","c","s","subj","bi","esc(paper.subject)","item.action"},expression
            ref=f'data-arg-{event}-{len(attrs)}'
            attrs.append(ref+'="${esc('+expression+')}"')
            return ('+' if expression in {'idx','bi'} else '')+'this.getAttribute("'+ref+'")'
        action=re.sub(r"'?\$\{([^}]+)\}'?",argument,code)
        if '${item.action}' in code:
            action=action.split(';')[0]+""";
            const choice=this.getAttribute('data-arg-click-0');
            if(choice==='openNewPaperModal()')openNewPaperModal();
            if(choice==='resetOfficialRules()')resetOfficialRules();
            if(choice==='resetOfflineData()')resetOfflineData();
            if(choice==="document.querySelector('[data-plan-batch]').click()")document.querySelector('[data-plan-batch]')?.click();"""
        handlers.append('function(event){'+action+'}')
        label=code if '${' not in code else code.split('(')[0].split('[')[0]
        return ' data-on'+event+'="'+label+'" data-call-'+event+'="'+str(len(handlers)-1)+'" '+' '.join(attrs)
    pattern=r'\son(click|change|blur|focus|input|keydown|mousedown|submit|dragover|dragleave|drop)="([^"]*)"'
    shell,app=[re.sub(pattern,convert,s) for s in [shell,app]]
    assert not re.search(r'\son[a-z]+\s*=\s*"',shell+app)
    app=app.replace('[onclick','[data-onclick')
    dispatcher=""";(()=>{
    const handlers=[%s];
    for(const event of %s)document.addEventListener(event,e=>{
      for (const el of e.composedPath()) {
        const id=el.getAttribute?.("data-call-"+event);
        if(id!=null && /^\\d+$/.test(id) && handlers[+id]?.call(el,e)===false)e.preventDefault();
        if(e.cancelBubble || !e.bubbles)break;
      }
    },event==="blur"||event==="focus");
    })();"""%(',\n'.join(handlers),compact(sorted(events)))
    return shell,app+dispatcher

def build():
    if not __debug__: raise RuntimeError("Do not run in optimized mode")
    sync(check=True)
    assert sha(BASE.read_bytes())==PIN
    with zipfile.ZipFile(BASE) as z:
        original={k:z.read(k).decode() for k in z.namelist()}
    old=original["index.html"]
    seed=json.JSONDecoder().raw_decode(old.split('window.__OFFLINE_DB__ = ',1)[1])[0]
    old_rows=[s for v in seed.pop('students').values() for s in v]
    assert len(old_rows)==236 and len(seed["papers"])==13 and len(seed["syllabuses"])==40
    for k in ('papers','rules','tags','syllabuses'):
        assert seed[k]==json.loads(read('data/'+k+'.json')),k
    cloud=read('edge-functions/api/cloud-state.js')
    presets=json.loads(cloud.split('const EDGE_RULE_PRESETS = ',1)[1].split(';\n',1)[0])
    for k in presets:assert presets[k]==seed.pop(k)
    assert seed.pop("rules")==presets["default_rules"]
    seed["students"]={}
    # Send rule presets only in a signed /auth/me or a successful /auth/login response.
    init='window.__OFFLINE_DB__ = '+compact(seed).replace('<','\\u003c')+';'
    shell=old[:old.index('  <script>\n/* Native XLSX')]
    shell=shell.replace('<html lang="zh-CN">','<html lang="zh-CN" class="staff-locked">')
    # Route early, before the sign-in form can paint inside a WeChat web view.
    shell=shell.replace('var isShare =', '''var familyId=new URLSearchParams(location.search).get("share");
        if(familyId!==null || location.hash.indexOf("#share-data=")===0){
          document.documentElement.classList.add("family-redirect");
          location.replace("/share.html?share="+encodeURIComponent(familyId||"expired"));
          return;
        }
        var isShare =''')
    shell=shell.replace('<head>','<head>\n<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow">')
    shell=shell.replace('</head>','<style>'+read('security/login.css')+'</style></head>')
    shell=shell.replace('<body>','<body>\n'+read('security/login.html'))
    shell=shell.replace('<div class="sidebar-footer">','<div class="sidebar-footer"><button type="button" id="staffLogout">退出登录</button>')
    assert 'id="staffLogout"' in shell and 'id="staffLogin"' in shell
    model=cloud.split('// BEGIN SHARED STATE MODEL\n',1)[1].split('// END SHARED STATE MODEL')[0]
    model=re.sub(r'const previousRecommended = \{.*?\n  \};','const previousRecommended = {};',model,flags=re.S)
    def edge_asset(name):
        text=read("static/"+name)
        if name=="share-view.js":
            text=text.replace(" || /^jh[0-9a-f]{32}$/.test(id)","")
        return text
    js=[]
    for name in re.findall(r'<script src="./static/([\w.-]+)">',read('static/index.html')):
        source=edge_asset(name)
        js.append(source if name!='app.js' else source.replace('document.addEventListener("DOMContentLoaded"', 'document.addEventListener("baofen:ready"'))
        if name=='scoring.js':js.extend([model,read('offline_runtime.js')])
    shell,app=compile_events(shell,'\n;\n'.join(js))
    init_html=shell+'<script>'+init+'</script>\n<script src="/static/login-session.js"></script>\n</body></html>'
    files={"index.html":init_html,"static/workspace-v323.js":app,"share.html":read("static/share.html"),"robots.txt":"User-agent: *\nDisallow: /\n"}
    for name in ['login-session.js','parent-copy.js','plan-print.js','share-view.js','share-boot.js','pdf-export.js','share-view.css','logo-light.png','logo-dark.png']:
        files['static/'+name]=(ROOT/'static'/name).read_bytes() if name.endswith('.png') else edge_asset(name).encode()
    for path in sorted((ROOT/'edge-functions/api').rglob('*.js')):
        key=path.relative_to(ROOT).as_posix()
        source=original.get(key,original['edge-functions/api/cloud-state.js'])
        sdk=source[source.index('const __pagesBlobModule'):source.index('const STORE_NAME')]
        updated=path.read_text()
        assert sdk in updated and 'const STORE_NAME = "jhss-baofen-shared";' in updated
        files[key]=updated
    base_cloud=original['edge-functions/api/cloud-state.js']
    for a,b in [('const HEAD_KEY','async function latestSnapshot'),('if (method === "GET" && !cached && sinceVersion > 0)','  const requestId =')]:
        section=base_cloud[base_cloud.index(a):base_cloud.index(b,base_cloud.index(a))]
        assert section in cloud,a
    assert '&delta=1&ev=1' in app and '30000+Math.random()*5000' in app
    fit=re.search(r'  (function fitPages\(\) \{.*?\n  \})\n',app,re.S)[1]
    hashes=' '.join(script_hash(s) for s in re.findall(r'<script>(.*?)</script>',init_html,re.S)+['('+fit+')();'])
    policy="default-src 'none'; script-src 'self' "+hashes+"; script-src-attr 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; frame-src 'self' blob: about:; base-uri 'none'; object-src 'none'; frame-ancestors 'self'; form-action 'self'"
    headers={'Content-Security-Policy':policy,'Strict-Transport-Security':'max-age=31536000; includeSubDomains','X-Content-Type-Options':'nosniff','X-Frame-Options':'SAMEORIGIN','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()','X-Robots-Tag':'noindex, nofollow'}
    files['edgeone.json']=compact({'headers':[{'source':'/*','headers':[{'key':k,'value':v} for k,v in headers.items()]}]})
    files={k:v.encode() if isinstance(v,str) else v for k,v in files.items()}
    assert json.JSONDecoder().raw_decode(init_html.split('window.__OFFLINE_DB__ = ',1)[1])[0]['students']=={}
    for k,v in files.items():
        if k.endswith('.png'):continue
        text=v.decode()
        assert not re.search(r'''["']jhss["']|<code>jhss|口令[^\n]{0,25}\bjhss\b|JHSS_STAFF_PROXY_SECRET|X-JHSS-Staff-Key|leader_code|JHSS_MP_API_TOKEN|dev_unauthenticated|Access-Control-Allow-Origin["']?\s*:\s*["']\*''',text,re.I),k
        if not k.startswith('edge-functions'):
            assert '"rates":{' not in text
            assert not any(r.get('name') and r['name'] in text for r in old_rows),f'known name in {k}'
            assert not any(r.get('id') and len(str(r['id']))>8 and str(r['id']) in text for r in old_rows),f'known id in {k}'
        if k.endswith('.js'):subprocess.run(['node','--check','--input-type=module'],input=v,check=True)
    print("static OK | 0 student records / 0 known names or long IDs / 0 plaintext legacy passwords / 0 wildcard CORS / 13 papers / 40 syllabuses")
    with tempfile.NamedTemporaryFile(dir=UPLOAD,delete=False) as temp:
        with zipfile.ZipFile(temp,'w') as z:
            for name,v in files.items():z.writestr(zipfile.ZipInfo(name,(2026,12,18,0,0,0)),v,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
    with zipfile.ZipFile(temp.name) as z:
        assert z.testzip() is None and all(z.read(k)==v for k,v in files.items())
    os.replace(temp.name,OUT)
    print(OUT,sha(OUT.read_bytes()),OUT.stat().st_size,'bytes')
if __name__=='__main__':build()
