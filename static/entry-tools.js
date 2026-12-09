// Manual-entry filters and question previews share the draft and official scoring engine.
const ENTRY_TIERS = ["①", "②", "③", "④"];
const entryTagCache = new Map();

function entryTierCounts(questions) {
  return ENTRY_TIERS.map((tier, i) => {
    const count = questions.filter(q => normTier(q.difficulty) === tier).length;
    return count ? `<span class="entry-tier-count tone-${i + 1}" aria-label="${tierShort(tier)} ${count} 题"><i></i>${tier}${count}</span>` : "";
  }).join("");
}

function entryFilterBar() {
  const options = [["all", "全部题"], ...ENTRY_TIERS.map(t => [t, tierShort(t)]), ["blank", "仅看未填"]];
  return `<div class="entry-filters" role="group" aria-label="筛选录分题目" data-filter="all">
    ${options.map(([value, label]) => `<button type="button" data-filter="${value}" aria-pressed="${value === "all"}" onclick="applyEntryFilter(this.dataset.filter)">${label}</button>`).join("")}
  </div><div id="entryFilterEmpty" role="status" hidden></div>`;
}

function applyEntryFilter(value) {
  const bar = document.querySelector(".entry-filters");
  if (!bar) return;
  const old = bar.dataset.filter;
  bar.dataset.filter = value;
  bar.querySelectorAll("button").forEach(button => button.setAttribute("aria-pressed", String(value === button.dataset.filter)));
  let total = 0;
  for (const group of document.querySelectorAll(".entry-group")) {
    let count = 0;
    for (const card of group.querySelectorAll(".q-card")) {
      card.hidden = value !== "all" && (value === "blank" ? card.dataset.entered === "true" && !(card.dataset.precise==="true" && Number(card.dataset.subRemaining)>0) : (card.dataset.subTiers ? !card.dataset.subTiers.includes(value) : card.dataset.tier !== value));
      for(const child of card.querySelectorAll(".sub-entry")){
        const id=child.dataset.childId, score=STATE.draft.scores[id];
        child.hidden=value==="all"?false:value==="blank"?score!=null:child.querySelector(".entry-tier").textContent!==value;
      }
      if (!card.hidden) count++;
    }
    if (old === "all" && value !== "all") group.dataset.wasOpen = String(group.open);
    if (value === "all" && old !== value) group.open = group.dataset.wasOpen === "true";
    else if (value !== "all" && old !== value && count) group.open = true;
    group.hidden = count === 0;
    total += count;
  }
  const empty = document.getElementById("entryFilterEmpty");
  empty.hidden = total > 0;
  if (!total) empty.textContent = value === "blank" ? "本卷已全部录完。" : "本卷没有这一档题目。";
}

async function questionTagPath(subject, label) {
  const key = JSON.stringify([subject, label]);
  if (entryTagCache.has(key)) return entryTagCache.get(key);
  const raw = String(label || "").split(/[｜|]/).map(s => s.trim()).filter(Boolean);
  const normalized = raw.join("｜");
  const params = new URLSearchParams({q: raw.slice(-3).join("｜").slice(0, 60), limit: "100"});
  let tags = window.__OFFLINE_DB__?.tags?.[subject];
  if (!tags && raw.length) {
    const response = await fetch(`/api/tags/${encodeURIComponent(subject)}?${params}`);
    if (!response.ok) return { parts: raw, official: false };
    tags = (await response.json()).items;
  }
  const target = (tags || []).find(tag => tag.label === normalized || [tag.l1, tag.l2, tag.l3, tag.l4].join("｜") === normalized);
  const path = target ? { parts: [target.l1, target.l2, target.l3, target.l4].filter(Boolean), official: true } : { parts: raw, official: false };
  entryTagCache.set(key, path);
  return path;
}

function showQuestionPreview(button) {
  const dialog = document.getElementById("questionPreview");
  const cards = document.querySelectorAll(".entry-group:not([hidden]) .q-card:not([hidden])");
  dialog.questionIds = Array.from(cards, card => card.dataset.id);
  dialog.questionIndex = dialog.questionIds.indexOf(button.closest(".q-card").dataset.id);
  if (dialog.questionIndex < 0) return;
  renderQuestionPreview(dialog);
  dialog.showModal();
}

function stepQuestionPreview(delta) {
  const dialog = document.getElementById("questionPreview");
  const next = dialog.questionIndex + delta;
  if (next < 0 || next >= dialog.questionIds.length) return;
  dialog.questionIndex = next;
  renderQuestionPreview(dialog);
}

function previewKeydown(event) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return;
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    stepQuestionPreview(event.key === "ArrowLeft" ? -1 : 1);
  }
}

function renderQuestionPreview(dialog) {
  const paper = STATE.paperCache[STATE.selectedPaperId].paper;
  const index = dialog.questionIndex;
  const id=dialog.questionIds[index];
  const parent=paper.questions.find(q=>q.id===id || q.sub_questions?.some(c=>c.id===id));
  const child=parent?.sub_questions?.find(c=>c.id===id);
  const q=child?{...child,section:parent.section}:parent;
  if (!q) return;
  const view = dialog.querySelector(".preview-content");
  dialog.querySelector(".preview-prev").disabled = index === 0;
  dialog.querySelector(".preview-next").disabled = index === dialog.questionIds.length - 1;
  dialog.querySelector(".preview-position").textContent = `${index + 1} / ${dialog.questionIds.length}`;
  const stem = [q.detail, q.full_stem, q.stem].find(text => String(text ?? "").trim());
  view.innerHTML = `<header class="preview-question-heading"><div><p>${esc(q.section || q.module || "综合")} · 满分 ${Number(q.score)} 分</p><h2 id="previewTitle">第 ${esc(q.exam_qno||q.qno)} 题</h2></div>
    <span class="entry-tier tone-${ENTRY_TIERS.indexOf(normTier(q.difficulty)) + 1}">${q.sub_questions?.length?"按小题分档":tierShort(q.difficulty)}</span></header>
    <section class="preview-stem"><h3>题目要点</h3><p>${esc(stem || "暂未录入原题文本，可在试卷细目页补充。")}</p></section>
    <details class="preview-answer" open><summary>参考答案 / 评分提示</summary><p>${esc(q.answer || "暂未录入参考答案，可在试卷细目页补充。")}</p></details>
    <section class="preview-tags"><h3>知识点路径</h3><ol></ol></section>
    <section class="preview-contribution" aria-label="本题保分贡献" aria-live="polite"></section>`;
  const tags = view.querySelector(".preview-tags");
  const showPath = ({parts, official}) => {
    tags.querySelector("h3").textContent = official ? "官方四级知识点" : "知识点路径";
    tags.querySelector("ol").innerHTML = (parts.length ? parts : ["待补充"]).map(part => `<li>${esc(part)}</li>`).join("");
  };
  showPath({parts: String(q.tag || "").split(/[｜|]/).filter(Boolean)});
  questionTagPath(paper.subject, q.tag).then(showPath).catch(() => {});
  refreshPreviewContribution(dialog);
  view.scrollTop = 0;
}

function refreshPreviewContribution(dialog) {
  const paper = STATE.paperCache[STATE.selectedPaperId].paper;
  const id = dialog.questionIds[dialog.questionIndex];
  const model = calcLocal(paper, STATE.draft.scores, STATE.rules, STATE.draft.contract_score);
  let item = model.parent_questions?.find(q=>q.id===id) || model.questions.find(q=>q.id===id);
  const parent=paper.questions.find(q=>q.sub_questions?.some(c=>c.id===id));
  const child=parent?.sub_questions.find(q=>q.id===id);
  const estimated=child && !SplitQuestions.exact(parent) && STATE.draft.scores[parent.id]!=null;
  if(!item && child){
    const rate=model.tiers.find(t=>t.code===child.difficulty)?.rate||0;
    const earned=estimated && parent.score ? child.score*STATE.draft.scores[parent.id]/parent.score : 0;
    item={full:child.score,earned,recovery_rate:rate,recoverable:(child.score-earned)*rate};
  }
  if(!item)return;
  const locked=Boolean(!child && paper.questions.find(q=>q.id===id)?.sub_questions?.some(c=>STATE.draft.scores[c.id]!=null));
  const entered = STATE.draft.scores[id] !== undefined;
  dialog.querySelector(".preview-contribution").innerHTML = `
    <div><small>当前回收率</small><b>${Number((item.recovery_rate * 100).toFixed(2))}%</b></div>
    <div><small>本题实得</small><b>${entered ? item.earned : estimated?"未逐题录分":"未填"} <small>/ ${item.full} 分</small></b></div>
    <div><small>${estimated?"依大题分摊估计":"预计可回收"}</small><b>+${Number(item.recoverable.toFixed(3))} <small>分</small></b></div>`;
  for (const button of dialog.querySelectorAll("[data-fraction]")) {
    button.disabled=locked;button.title=locked?"当前由小题合计，切回快录后可编辑":"";
    button.setAttribute("aria-pressed", String(entered && item.earned === item.full * Number(button.dataset.fraction)));
  }
}

function scoreFromPreview(button) {
  const dialog = button.closest("dialog");
  const input = document.getElementById("qin_" + dialog.questionIds[dialog.questionIndex]);
  input.value = Number(input.dataset.full) * Number(button.dataset.fraction);
  if(input.classList.contains("sub-entry-input"))SplitQuestions.setChild(input,true);
  else {onDraftScoreChange(input);commitDraftScore(input);}
  refreshPreviewContribution(dialog);
}

function questionPreviewDialog() {
  return `<dialog id="questionPreview" class="question-preview" aria-labelledby="previewTitle" onkeydown="previewKeydown(event)" onclick="if(event.target===this)this.close()">
    <div class="preview-shell"><header class="preview-toolbar"><div class="preview-pager">
      <button class="preview-prev" type="button" aria-label="上一题" onclick="stepQuestionPreview(-1)">← 上一题</button>
      <span class="preview-position num"></span>
      <button class="preview-next" type="button" aria-label="下一题" onclick="stepQuestionPreview(1)">下一题 →</button>
    </div><button type="button" class="preview-done" autofocus onclick="this.closest('dialog').close()">完成</button></header>
    <div class="preview-content"></div><footer class="preview-footer"><span>快捷打分</span><div>
    ${[[1, "满分"], [.5, "半分"], [0, "0 分"]].map(([fraction, label]) => `<button type="button" data-fraction="${fraction}" onclick="scoreFromPreview(this)">${label}</button>`).join("")}
    </div></footer></div></dialog>`;
}

function editQuestionText(index, childIndex=-1) {
  const dialog = document.getElementById("questionTextEditor");
  const parent=STATE.editQuestions[index];
  const question=childIndex>=0?parent.sub_questions[childIndex]:parent;
  dialog.dataset.childIndex=childIndex;
  dialog.dataset.index = index;
  dialog.querySelector("h2").textContent = `第 ${question.qno} 题 · 题文编辑`;
  dialog.querySelector("[name=stem]").value = question.stem || "";
  dialog.querySelector("[name=answer]").value = question.answer || "";
  dialog.showModal();
}

function commitQuestionText(form) {
  const dialog = form.closest("dialog");
  const parent=STATE.editQuestions[Number(dialog.dataset.index)];
  const question=Number(dialog.dataset.childIndex)>=0?parent.sub_questions[Number(dialog.dataset.childIndex)]:parent;
  question.stem = form.elements.stem.value.trim();
  question.answer = form.elements.answer.value.trim();
  dialog.close();
  renderPaperEditorView();
  toast("题文已暂存，点「保存并重算」写入本卷");
}

function questionEditorDialog() {
  return `<dialog id="questionTextEditor" class="question-preview question-text-editor" aria-labelledby="textEditorTitle" onclick="if(event.target===this)this.close()"><form class="preview-shell" onsubmit="event.preventDefault();commitQuestionText(this)">
    <header class="preview-toolbar"><h2 id="textEditorTitle"></h2><button type="button" onclick="this.closest('dialog').close()">取消</button></header>
    <div class="preview-content"><label>题干要点<textarea class="input" name="stem" rows="5"></textarea></label>
      <label>参考答案 / 评分提示<textarea class="input" name="answer" rows="4"></textarea></label></div>
    <footer class="preview-footer"><button class="btn btn-primary" type="submit">应用修改</button></footer>
  </form></dialog>`;
}
