const SplitQuestions = (()=>{
  const levels=["①","②","③","④"];
  let activePaper,expanded=new Set();
  const val=n=>Number(Number(n||0).toFixed(4)),kids=q=>q.sub_questions||[],valid=v=>v!==undefined&&v!==null&&String(v).trim()!==""&&Number.isFinite(Number(v));
  function chips(q){
    return `<span class="split-chips">${levels.map((t,i)=>{const total=(kids(q).length?kids(q):[q]).filter(x=>x.difficulty===t).reduce((s,x)=>s+Number(x.score),0);return total?`<span class="tier-badge tier-${i+1}">${t} ${val(total)}分</span>`:"";}).join("")}</span>`;
  }
  function choices(q,i,j){
    return `<div class="tier-switch" role="group" aria-label="第 ${esc(q.exam_qno||q.qno)} 题难度">${levels.map((t,k)=>`<button type="button" data-split-act="tier" data-t="${t}" data-i="${i}" data-j="${j}" class="tier-sw-btn ${q.difficulty===t?"active-"+(k+1):""}" aria-pressed="${q.difficulty===t}">${t}</button>`).join("")}</div>`;
  }
  const button=(label,action,i,j="")=>`<button type="button" class="btn btn-xs" data-split-act="${action}" data-i="${i}" data-j="${j}">${label}</button>`;
  function rows(q,i,j){
    return `<div class="split-edit-row" data-child="${j}"><div class="split-edit-main"><strong>第 ${esc(q.exam_qno||q.qno)} 题</strong>${choices(q,i,j)}
      <label>分值 <input type="number" min="0" step=".01" value="${Number(q.score)}" data-split-score data-i="${i}" data-j="${j}"></label></div>
      <div class="split-edit-tag"><span>${esc(q.tag||"待选考点")}</span>${button("换标签","tag",i,j)}${button("题干与答案","text",i,j)}${j>=0?button("删除","remove",i,j):""}</div></div>`;
  }
  function rangeTools(i,children){
    return `<div class="split-bulk"><div>本大题全设 ${levels.map(t=>`<button type="button" data-split-act="all-tier" data-i="${i}" data-t="${t}">${t}</button>`).join("")}</div>
      <details><summary>按题号段设档</summary><div class="split-range"><label>起始<select data-first>${children.map((c,j)=>`<option value="${j}">${esc(c.qno)}</option>`).join("")}</select></label><label>结束<select data-last>${children.map((c,j)=>`<option value="${j}" ${j===children.length-1?"selected":""}>${esc(c.qno)}</option>`).join("")}</select></label><label>难度<select data-tval>${levels.map(t=>`<option>${t}</option>`).join("")}</select></label>${button("应用","range",i)}</div></details></div>`;
  }
  function editor(paper,questions){
    if(activePaper!==paper.id){activePaper=paper.id;expanded=new Set();}
    return `<div class="split-editor">${questions.map((q,i)=>{
      const children=kids(q),open=expanded.has(q.id);
      return `<section class="split-parent"><div class="split-parent-head"><button type="button" data-split-act="toggle" data-i="${i}" aria-expanded="${open}"><strong>${esc(q.section||q.module||"大题")} <small>第 ${esc(q.exam_qno||q.qno)} 题</small></strong><span>${q.score} 分 · ${children.length?`${children.length} 小题`:"独立计分"}</span></button>${chips(q)}
      ${button(children.length?`${open?"收起":"展开"} ${children.length} 小题设置`:"拆分为小题",children.length?"toggle":"split",i)}</div>
      ${open?`<div class="split-parent-body">${children.length?`${rangeTools(i,children)}${children.map((x,j)=>rows(x,i,j)).join("")}<div class="split-ed-actions">${button("+ 新增小题","add",i)}${button("合并回单大题","merge",i)}${button("编辑大题题文","text",i,-1)}</div>`:rows(q,i,-1)}</div>`:""}</section>`;
    }).join("")}</div>`;
  }
  function repaint(i){
    const old=document.scrollingElement.scrollTop;renderPaperEditorView();document.scrollingElement.scrollTop=old;
  }
  function childId(q){
    return q.id+"_s"+Array.from(crypto.getRandomValues(new Uint32Array(3)),n=>n.toString(16).padStart(8,"0")).join("");
  }
  function newChild(q,qno,score,index){return {id:childId(q),index:index+1,qno:String(qno),score,difficulty:q.difficulty,tag:q.tag,stem:"",answer:""};}
  function recount(q){q.score=val(kids(q).reduce((n,x)=>n+Number(x.score),0));kids(q).forEach((x,j)=>x.index=j+1);}
  function splitDialog(i){
    const q=STATE.editQuestions[i];
    const dlg=document.createElement("dialog");dlg.className="split-dialog";dlg.setAttribute("aria-label","拆分大题");
    const start=Number(String(q.qno).match(/\d+/)?.[0])||1;
    dlg.innerHTML=`<form><h2>拆分为小题</h2><p>${esc(q.section||q.qno)} · 当前 ${q.score} 分</p><label>小题数量<input name="count" type="number" min="1" max="200" value="2" required></label><label>起始题号<input name="start" type="number" min="1" max="10000" value="${start}" required></label><label>默认每题分值<input name="points" type="number" min="0" step=".01" value="${val(q.score/2)}" required></label><p data-sum></p><footer><button type="button" class="btn" data-cancel>取消</button><button class="btn btn-primary">生成小题</button></footer></form>`;
    document.body.append(dlg);
    const form=dlg.querySelector("form"),sum=()=>dlg.querySelector("[data-sum]").textContent=`拆分后大题满分 ${val(form.elements.count.value*form.elements.points.value)} 分`;
    form.oninput=sum;sum();dlg.querySelector("[data-cancel]").onclick=()=>dlg.close();
    dlg.onclose=()=>dlg.remove();form.onsubmit=e=>{e.preventDefault();
      q.sub_questions=Array.from({length:+form.elements.count.value},(_,j)=>newChild(q,+form.elements.start.value+j,+form.elements.points.value,j));recount(q);expanded.add(q.id);dlg.close();repaint(i);
    };dlg.showModal();
  }
  function editAction(el){
    const i=Number(el.dataset.i),j=Number(el.dataset.j),q=STATE.editQuestions[i];if(!q)return;
    const cs=kids(q),x=j<0?q:cs[j],act=el.dataset.splitAct;
    switch(act){
    case "toggle":if(expanded.has(q.id))expanded.delete(q.id);else expanded.add(q.id);break;
    case "split":return splitDialog(i);
    case "tag":return openTagModal(i,STATE.paperCache[STATE.selectedPaperId].paper.subject,j);
    case "text":return editQuestionText(i,j);
    case "tier":x.difficulty=el.dataset.t;break;
    case "all-tier":cs.forEach(c=>c.difficulty=el.dataset.t);break;
    case "range":{const range=el.closest(".split-range");const from=+range.querySelector("[data-first]").value,to=+range.querySelector("[data-last]").value;if(from>to)return toast("结束题号应在起始题号之后");cs.slice(from,to+1).forEach(c=>c.difficulty=range.querySelector("[data-tval]").value);break;}
    case "add":{let no=Math.max(0,...cs.map(c=>Number(c.qno)||0))+1;cs.push(newChild(q,no,cs.at(-1)?.score||1,cs.length));recount(q);break;}
    case "remove":if(!confirm(`删除第 ${x.qno} 小题并按剩余小题重新合计？`))return;if(cs.length===1){q.sub_questions=[];}else{cs.splice(j,1);recount(q);}break;
    case "merge":if(!confirm("合并后保留大题满分，已精录的成绩将按大题合计保存。确定合并？"))return;q.sub_questions=[];break;
    default:return;
    }
    repaint(i);
  }
  function parentForCard(card){return STATE.paperCache[STATE.selectedPaperId].paper.questions.find(q=>q.id===card.dataset.id);}
  function exact(q){return kids(q).some(c=>valid(STATE.draft.scores[c.id]));}
  function subtotal(q){return val(kids(q).reduce((n,c)=>n+(valid(STATE.draft.scores[c.id])?Math.min(Number(c.score),Math.max(0,Number(STATE.draft.scores[c.id]))):0),0));}
  function childEntry(c){
    return `<div class="sub-entry tone-${levels.indexOf(c.difficulty)+1}" data-child-id="${esc(c.id)}"><div><label for="qin_${esc(c.id)}">第 ${esc(c.qno)} 题 <small>/ ${c.score}</small></label><span class="entry-tier">${esc(c.difficulty)}</span><button type="button" class="question-detail" data-sub-preview>详情</button></div><div><input type="text" inputmode="decimal" enterkeyhint="next" autocomplete="off" class="sub-entry-input num" id="qin_${esc(c.id)}" data-id="${esc(c.id)}" data-full="${c.score}" value="${esc(STATE.draft.scores[c.id]??"")}" placeholder="—" aria-label="第 ${esc(c.qno)} 题得分" onfocus="this.select()"><span>${[[1,"满"],[.5,"半"],[0,"0分"]].map(([f,s])=>`<button type="button" data-sub-fraction="${f}" aria-label="第 ${esc(c.qno)} 题${s}">${s}</button>`).join("")}</span></div></div>`;
  }
  function entry(q){
    const cs=kids(q);if(!cs.length)return "";
    return `${chips(q)}<details class="split-entry"><summary>展开小题逐题录分（${cs.length} 题）</summary><div class="split-entry-tools">${cs.every(c=>Number(c.score)<=2)?'<button type="button" class="btn btn-sm" data-sub-full>一键全对（仅标错题）</button>':""}<button type="button" class="btn btn-xs" data-sub-parent ${exact(q)?"":"hidden"}>改为大题快录</button></div><p>填入任一小题后按小题合计，未填小题计 0 分。</p><div class="sub-entry-grid">${cs.map(childEntry).join("")}</div></details>`;
  }
  function refresh(card,q){
    const precise=exact(q),scores=STATE.draft.scores;
    if(precise)scores[q.id]=subtotal(q);
    const parent=card.querySelector(".q-score-input");parent.readOnly=precise;if(precise||document.activeElement!==parent)parent.value=scores[q.id]??"";parent.title=precise?"当前由小题合计。可在小题区切回大题快录。":"";
    card.querySelectorAll(".q-qbtn").forEach(b=>b.disabled=precise);
    card.querySelector("[data-sub-parent]").hidden=!precise;
    card.dataset.subRemaining=String(kids(q).filter(c=>!valid(scores[c.id])).length);
    card.dataset.precise=String(precise);
    card.querySelectorAll(".sub-entry").forEach(row=>{
      const id=row.dataset.childId,input=row.querySelector("input"),v=scores[id];
      if(input!==document.activeElement && !input.validity.customError)input.value=v??"";
      row.querySelectorAll("[data-sub-fraction]").forEach(b=>b.setAttribute("aria-pressed",String(valid(v)&&val(Number(b.dataset.subFraction)*Number(input.dataset.full))===v)));
    });
  }
  function setChild(input,commit=false){
    const card=input.closest(".q-card"),q=parentForCard(card),s=STATE.draft.scores;
    normalizeEntryScore(input);
    const value=input.value.trim();
    input.setCustomValidity(value && (!valid(value)||+value<0||+value>+input.dataset.full)?"请核对小题满分":"");
    if(input.validity.customError){if(commit)input.reportValidity();return;}
    if(input.value.trim()===""){delete s[input.dataset.id];if(!exact(q))delete s[q.id];}
    else if(valid(input.value))s[input.dataset.id]=val(Math.max(0,Math.min(+input.dataset.full,Number(input.value))));
    else if(!commit)return;
    if(commit)input.value=s[input.dataset.id]??"";
    refresh(card,q);updateEntryGroup(card.closest(".entry-group"));refreshLiveDraftPanel();
  }
  function quickChild(el,fraction){
    const input=el.closest(".sub-entry").querySelector("input");input.value=val(+input.dataset.full*fraction);setChild(input,true);
  }
  document.addEventListener("click",event=>{
    const b=event.target.closest("[data-split-act],[data-sub-full],[data-sub-parent],[data-sub-fraction],[data-sub-preview]");if(!b)return;
    if(b.dataset.splitAct)return editAction(b);
    const card=b.closest(".q-card"),q=parentForCard(card);
    if(b.hasAttribute("data-sub-preview")){
      const d=document.getElementById("questionPreview");d.questionIds=Array.from(card.querySelectorAll(".sub-entry:not([hidden])"),el=>el.dataset.childId);d.questionIndex=d.questionIds.indexOf(b.closest(".sub-entry").dataset.childId);renderQuestionPreview(d);d.showModal();return;
    }
    if(b.hasAttribute("data-sub-fraction"))return quickChild(b,Number(b.dataset.subFraction));
    if(b.hasAttribute("data-sub-full"))kids(q).forEach(c=>STATE.draft.scores[c.id]=Number(c.score));
    if(b.hasAttribute("data-sub-parent")){if(!confirm("改为大题快录并保留当前合计分？本大题的逐小题录分会清除。"))return;kids(q).forEach(c=>delete STATE.draft.scores[c.id]);}
    refresh(card,q);updateEntryGroup(card.closest(".entry-group"));refreshLiveDraftPanel();
  });
  document.addEventListener("change",event=>{const el=event.target;if(el.hasAttribute("data-split-score")){const q=STATE.editQuestions[+el.dataset.i],j=+el.dataset.j,x=j<0?q:kids(q)[j];if(el.value===""||!el.validity.valid){el.value=x.score;return;}x.score=val(el.value);if(j>=0)recount(q);repaint(+el.dataset.i);}});
  document.addEventListener("input",e=>{if(e.target.matches(".sub-entry-input"))setChild(e.target);});
  document.addEventListener("focusout",e=>{if(e.target.matches(".sub-entry-input")){
    const input=e.target;
    if(input.validity.customError)input.reportValidity();
    else input.value=STATE.draft.scores[input.dataset.id]??"";
  }});
  document.addEventListener("keydown",event=>{
    const input=event.target;
    if(!input.matches(".sub-entry-input") || event.isComposing || stepScore(event,input))return;
    if(event.key.toLowerCase()==="f" && !event.ctrlKey && !event.metaKey && !event.altKey){
      event.preventDefault();quickChild(input,1);input.select();
    }
  });
  return {editor,entry,refresh,setChild,kids,exact};
})();
