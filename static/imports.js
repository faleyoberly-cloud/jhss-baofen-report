/* Preview, validate and commit an uploaded workbook against the same state revision. */
const PaperImports = (() => {
  const subjects = ["语文","数学","英语","物理","化学"];
  const terms = ["2026年12月保分卷","2027寒春保分卷","自定义模考卷","暑期回测卷"];
  const marks = {语文:150,数学:150,英语:140,物理:100,化学:100};
  async function download(url, name) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error((await res.json()).detail);
      const href = URL.createObjectURL(await res.blob());
      const a = document.createElement("a"); a.href=href; a.download=name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(()=>URL.revokeObjectURL(href),60000);
    } catch (err) { toast(err.message || "下载失败"); }
  }
  function dialog(id, title) {
    const dlg=document.createElement("dialog");
    dlg.id=id; dlg.className="import-dialog"; dlg.setAttribute("aria-labelledby",id+"Title");
    dlg.innerHTML=`<div class="imp-head"><h2 id="${esc(id)}Title">${esc(title)}</h2><button class="btn btn-sm imp-close" type="button">关闭</button></div><div class="imp-body"></div>`;
    dlg.querySelector(".imp-close").onclick=()=>dlg.close();
    dlg.addEventListener("close",()=>dlg.remove(),{once:true});
    document.body.appendChild(dlg);return dlg;
  }
  const options = list=>list.map(x=>`<option>${esc(x)}</option>`).join("");
  function openPaper() {
    const existing=document.getElementById("newPaperModal"); if(existing?.open) return;
    const dlg=dialog("newPaperModal","导入 / 更新保分试卷");
    const body=dlg.querySelector(".imp-body");
    body.innerHTML=`<div class="imp-segment" role="group" aria-label="导入方式"><button type="button" aria-pressed="true" data-mode="new">导入全新保分卷</button><button type="button" aria-pressed="false" data-mode="update">更新已有保分卷</button></div>
      <div class="imp-grid"><label class="imp-target imp-wide" hidden>选择已有试卷<select id="npTarget" class="select"></select></label>
      <label class="imp-wide">试卷名称<input id="npName" class="input" autocomplete="off" placeholder="例如 2027 寒春物理第一套"></label>
      <label>所属学科<select id="npSubject" class="select">${options(subjects)}</select></label><label>卷期分类<select id="npTerm" class="select">${options(terms)}</select></label></div>
      <div class="imp-file"><label>试卷工作簿<input id="npFile" type="file" accept=".xlsx"></label><button type="button" class="btn btn-sm" id="npTemplate">下载标准模板 (.xlsx)</button></div>
      <div id="npPreview" class="imp-preview" aria-live="polite"></div><div class="imp-foot"><button id="npCommit" class="btn btn-primary" type="button" disabled>确认入库</button></div>`;
    const $=s=>dlg.querySelector(s);
    const target=$("#npTarget"),subject=$("#npSubject"),name=$("#npName"),term=$("#npTerm"),file=$("#npFile"),preview=$("#npPreview"),commit=$("#npCommit");
    const papers=STATE.bootstrap.papers;
    const current=papers.find(p=>p.id===STATE.selectedPaperId)||papers[0];
    let mode="new", parsed=null, token=0, saving=false;
    subject.value=current.subject;
    for (const [group,flag] of [["自定义试卷",false],["内置试卷 · 另存为新版",true]]) {
      const g=document.createElement("optgroup"); g.label=group;
      papers.filter(p=>Boolean(p.built_in)===flag).forEach(p=>g.append(new Option(p.name,p.id)));
      if(g.children.length)target.append(g);
    }
    target.value=current.id;
    const chosen=()=>mode==="new"?null:papers.find(p=>p.id===target.value);
    const syncLabel=()=>{
      const p=chosen(); const shared=STATE.bootstrap.storage==="cloud";
      commit.textContent=p?.built_in?"另存为新版保分卷":p?"确认更新并重算成绩":shared?"确认入库并同步云端":"确认入库";
      commit.disabled=saving||!parsed||!name.value.trim();
    };
    function summary() {
      if (!parsed) return;
      const qs=parsed.questions, total=Math.round(qs.reduce((n,q)=>n+q.score,0)*100)/100;
      const stat=["①","②","③","④"].map((c,i)=>{
        const group=qs.filter(q=>q.difficulty===c);
        return `<span class="tier-badge tier-${i+1}">${c}　${group.length} 题 · ${+group.reduce((x,q)=>x+q.score,0).toFixed(2)} 分</span>`;
      }).join("");
      const p=chosen(),m=parsed.mapping;
      preview.innerHTML=`<h3>导入预览 <span>${qs.length} 题 · ${total} 分</span></h3><div class="imp-tiers">${stat}</div>
        <p>题干列${parsed.has_stem?"已识别":"未提供"} · 答案列${parsed.has_answer?"已识别":"未提供"}</p>
        ${total!==marks[subject.value]?`<p class="imp-note">本卷满分 ${total}，${esc(subject.value)}常用满分为 ${marks[subject.value]}。请核对后确认。</p>`:""}
        ${p?.built_in?'<p class="imp-note">内置试卷将另存为新卷。原卷和原卷学生成绩保留。</p>':p&&m?`<p class="imp-note">原卷有 ${parsed.student_count} 条成绩。原题号匹配 ${m.exact} 题，同序号匹配 ${m.ordinal} 题，新增 ${m.added} 题，移除 ${m.removed} 题。降低满分的题目按新满分截取已得分。${m.collapsed?'其中 '+m.collapsed+' 道父题的满分已改变，原拆分将收拢为父题总分。':''}</p>`:""}
        <div class="imp-sample">${qs.slice(0,5).map(q=>`<div><b>${esc(q.qno)}</b><span>${esc(q.stem||q.tag)}</span><small>${esc(q.difficulty)} · ${q.score} 分</small></div>`).join("")}</div>`;
    }
    function retryPreview(error) {
      preview.textContent=error.message || "读取失败";
      if (!file.files.length) return;
      const retry=document.createElement("button");
      retry.className="btn btn-sm";retry.type="button";retry.textContent="重新预览";retry.onclick=inspect;
      preview.append(" ",retry);
    }
    async function inspect() {
      const run=++token; parsed=null; syncLabel(); preview.textContent="";
      if (!file.files[0])return;
      preview.textContent="正在读取试卷…";
      const data=new FormData();data.append("file",file.files[0]);if(chosen())data.append("target_id",target.value);
      try {
        const r=await fetch("/api/papers/preview-import",{method:"POST",body:data});const obj=await r.json();
        if(run!==token||!dlg.open)return;
        if(!r.ok)throw new Error(obj.detail||"读表失败");
        parsed=obj; summary();syncLabel();
      }catch(err){if(run===token)retryPreview(err)}
    }
    function selectTarget() {
      const p=chosen();subject.disabled=Boolean(p);$(".imp-target").hidden=!p;
      if(p) {subject.value=p.subject;name.value=p.name+(p.built_in?" · 新版":"");term.value=terms.includes(p.term)?p.term:p.category==="summer"?terms[3]:terms[0]}
      inspect();
    }
    body.querySelectorAll("[data-mode]").forEach(btn=>btn.onclick=()=>{
      mode=btn.dataset.mode; body.querySelectorAll("[data-mode]").forEach(x=>x.setAttribute("aria-pressed",String(x===btn)));
      if(mode==="new")name.value=""; selectTarget();
    });
    target.onchange=selectTarget;subject.onchange=summary;name.oninput=syncLabel;file.onchange=()=>{if(!name.value.trim()&&file.files[0])name.value=file.files[0].name.replace(/\.xlsx$/i,"");inspect()};
    $("#npTemplate").onclick=()=>download("/api/export/paper-import-template?subject="+encodeURIComponent(subject.value),subject.value+"_标准保分卷导入模板.xlsx");
    commit.onclick=async()=>{
      if(!parsed||saving||!file.files[0])return;
      const p=chosen(), actualMode=p?.built_in?"copy":mode;
      if(p && actualMode==="update" && (parsed.student_count || parsed.mapping?.collapsed) && !confirm("按预览中的题号映射更新这套试卷，并重算 "+parsed.student_count+" 名学生的成绩？"))return;
      saving=true;syncLabel();commit.textContent="正在导入…";
      const fd=new FormData();const cat=term.value===terms[3]?"summer":"autumn";
      for(const [k,v] of Object.entries({file:file.files[0],name:name.value.trim(),subject:subject.value,term:term.value,category:cat,mode:actualMode,target_id:p?.id||"",base_version:parsed.state_version}))fd.append(k,v);
      try{
        const res=await fetch("/api/papers/import-paper-excel",{method:"POST",body:fd}), result=await res.json();
        if(!res.ok) throw new Error(result.detail||"导入失败");
        dlg.close();STATE.paperCache={};await fetchBootstrap();STATE.selectedPaperId=result.paper.id;
        STATE.view="workspace";STATE.wsTab="manual";await ensurePaperLoaded(result.paper.id,true);resetDraftForPaper(result.paper.id);
        syncNavHighlight();renderSidebarPapers();renderCurrentView();toast(actualMode==="update"?"试卷与学生成绩已更新":"新试卷已入库");
      }catch(err){parsed=null;retryPreview(err)}
      finally{saving=false;syncLabel()}
    };
    dlg.showModal();name.focus();
  }
  function syllabusPanel() {
    const all=STATE.bootstrap.syllabuses || [];
    return `<section class="card imp-library"><div class="card-header"><h2 class="card-title">2027 寒春教学大纲库</h2>
      <button type="button" class="btn btn-sm btn-primary" onclick="PaperImports.openSyllabus()">导入 / 更新学科大纲</button></div>
      ${subjects.map(subject=>{
        const items=all.filter(s=>s.subject===subject), grades=[...new Set(items.map(s=>s.grade))].sort((a,b)=>["高一","高二","高三"].indexOf(a)-["高一","高二","高三"].indexOf(b));
        const official=items.filter(s=>s.source==="official_excel").length;
        const src=official===0?"教研预置":official===items.length?"官方 Excel":"官方 "+official+" 套 · 其余教研预置";
        return `<div class="imp-lib-row"><b>${subject}</b><div><span>${esc(grades.join("、"))} · ${new Set(items.map(s=>s.tier)).size} 个班型 · ${items.reduce((n,s)=>n+s.lessons.length,0)} 讲</span><small>${src}</small></div>
          <button class="btn btn-sm" type="button" onclick="PaperImports.viewSyllabus('${subject}')">查看课次</button></div>`;
      }).join("")}</section>`;
  }
  function viewSyllabus(subject) {
    const dlg=dialog("syllabusView",subject+"寒春大纲");
    const body=dlg.querySelector(".imp-body");
    const items=(STATE.bootstrap.syllabuses||[]).filter(s=>s.subject===subject);
    body.innerHTML=`<label class="imp-picker">学段、班型与学期<select class="select"></select></label><div class="imp-course"></div>`;
    const sel=body.querySelector("select");
    items.forEach((s,i)=>sel.append(new Option([s.grade,s.tier,s.term].join(" · "),String(i))));
    const preferred=items.findIndex(x=>x.grade==="高三"&&x.tier==="领航"&&x.term==="2027 寒");
    if(preferred>=0)sel.value=String(preferred);
    const display=()=>{
      const s=items[Number(sel.value)];
      body.querySelector(".imp-course").innerHTML=s?`<p class="text-sub">${esc(s.title)} · ${s.source==="official_excel"?"官方 Excel":"教研预置"}</p>
        ${s.lessons.map(l=>`<details><summary><b>${esc(l.label)}</b> ${esc(l.title)}</summary><p>${l.goals.map(esc).join("<br>")}</p>
        ${l.textbook?`<p class="text-sub">${esc(l.textbook)}</p>`:""}</details>`).join("")}`:"暂无该科大纲";
    };
    sel.onchange=display;display();dlg.showModal();
  }
  function openSyllabus() {
    const dlg=dialog("syllabusImport","导入 / 更新学科寒春大纲");
    const body=dlg.querySelector(".imp-body");
    body.innerHTML=`<div class="imp-file"><label>模板学科<select class="select">${options(subjects)}</select></label>
      <button type="button" class="btn btn-sm" data-template>下载标准空白模板 (.xlsx)</button></div>
      <label class="imp-picker">官方教学大纲工作簿<input type="file" accept=".xlsx"></label>
      <div class="imp-preview" aria-live="polite"></div><div class="imp-foot"><button type="button" class="btn btn-primary" data-save disabled>确认更新大纲</button></div>`;
    const subject=body.querySelector("select"), input=body.querySelector("input"), preview=body.querySelector(".imp-preview"),save=body.querySelector("[data-save]");
    subject.value="物理";
    body.querySelector("[data-template]").onclick=()=>download("/api/export/syllabus-template?subject="+encodeURIComponent(subject.value),subject.value+"_寒春教学大纲模板.xlsx");
    let token=0, result=null;
    input.onchange=async()=>{
      const version=++token; result=null;save.disabled=true;preview.textContent="";
      if(!input.files[0])return;
      preview.textContent="正在读取全部工作表…";
      try{
        const fd=new FormData();fd.append("file",input.files[0]);
        const res=await fetch("/api/syllabuses/preview",{method:"POST",body:fd}), data=await res.json();
        if(version!==token||!dlg.open)return;
        if(!res.ok)throw new Error(data.detail||"预览失败");
        result=data;const items=data.syllabuses;
        preview.innerHTML=`<h3>识别到 ${items.length} 份大纲 · 共 ${items.reduce((n,s)=>n+s.lessons.length,0)} 讲</h3><p>仅更新以下学科、学段、班型和学期的组合。</p>
        <div class="imp-course">${items.map(s=>`<details><summary>${esc([s.subject,s.grade,s.tier,s.term].join(" · "))}　${s.lessons.length} 讲</summary>
        <p>${s.lessons.map(l=>esc(l.label+"　"+l.title)).join("<br>")}</p></details>`).join("")}</div>`;save.disabled=false;
      }catch(err){if(version===token)preview.textContent=err.message}
    };
    save.onclick=async()=>{
      if(!result)return;
      save.disabled=true;
      try{
        const res=await fetch("/api/syllabuses",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({syllabuses:result.syllabuses,base_version:result.state_version})});
        const data=await res.json();if(!res.ok)throw new Error(data.detail||"大纲保存失败");
        dlg.close();await fetchBootstrap();renderCurrentView();toast("已更新 "+data.updated+" 份寒春大纲");
      }catch(err){preview.textContent=err.message;const retry=document.createElement("button");retry.className="btn btn-sm";retry.textContent="重新预览";retry.onclick=()=>input.onchange();preview.append(retry)}
    };
    dlg.showModal();
  }
  return {openPaper,download,syllabusPanel,viewSyllabus,openSyllabus};
})();
function openNewPaperModal(){PaperImports.openPaper()}
