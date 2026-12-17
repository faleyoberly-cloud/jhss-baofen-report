// Student records use the same cohort rows as charts and exports.
const studentDirectories = new Map();
const compactStudentLayout = window.matchMedia("(max-width: 768px)");
const directoryFilters = [
  ["all", "全部"], ["close", "相差≤3分"], ["high", "AI偏高"], ["low", "AI偏低"], ["none", "不保分"]
];
let diagnosis = null;
let diagnosisRequest = 0;
let diagnosisReturnFocus = null;

function studentScore(n) {
  return Number(n.toFixed(2)).toString();
}

function renderStudentDirectory(paper, results, scope) {
  let model = studentDirectories.get(scope);
  if (!model || model.paper.id !== paper.id) {
    model = { query: "", grade: "ALL", layout: null, filter: "all", sort: "current_total", direction: -1 };
    studentDirectories.set(scope, model);
  }
  Object.assign(model, { paper, results, scope });
  const grades = STATE.rules[paper.subject]?.has_grade;
  const body = studentDirectoryBody(model);
  const layout = model.layout || (compactStudentLayout.matches ? "cards" : "table");
  return `
    <section class="card student-directory" data-directory="${scope}">
      <div class="directory-heading">
        <h2>${scope === "validation" ? "学生明细" : "全班保分总表"} <span data-directory-count>${model.count} 人</span></h2>
        <div class="directory-modes" role="group" aria-label="名单显示方式">
          <button type="button" data-layout="cards" aria-pressed="${layout === "cards"}">卡片</button><button type="button" data-layout="table" aria-pressed="${layout === "table"}">表格</button>
        </div>
      </div>
      <div class="directory-tools">
        <input type="search" data-directory-query class="input" aria-label="在本卷搜索学生" placeholder="搜索姓名或班型" value="${esc(model.query)}">
        ${grades ? `<select class="input" data-directory-grade aria-label="按等第筛选"><option value="ALL">全部等第</option>${["A","B+","B","B-","不保分"].map(g => `<option ${model.grade === g ? "selected" : ""}>${g}</option>`).join("")}</select>` : ""}
        <button type="button" class="directory-plan" data-plan-batch>批量生成保分报告</button>
        <button type="button" class="directory-entry" data-directory-manual>${scope === "workspace" ? "新增录分" : "进入本卷录分"} ›</button>
      </div>
      <div class="directory-filters" role="group" aria-label="按保分差值筛选">
        ${directoryFilters.map(([key,label]) => `<button type="button" data-diff-filter="${key}" aria-pressed="${model.filter === key}">${label}</button>`).join("")}
      </div>
      <div data-directory-results>${body}</div>
    </section>`;
}

function studentDirectoryBody(model) {
  const { paper, results } = model;
  const kw = model.query.trim().toLowerCase();
  const rows = results.filter(r => {
    const c = r.calc;
    if (kw && ![r.name, r.class_type, r.class_name].some(s => String(s || "").toLowerCase().includes(kw))) return false;
    if (model.grade !== "ALL" && c.grade !== model.grade) return false;
    if (model.filter === "none") return c.guarantee_eligible===false || c.grade === "不保分" || c.contract_status === "不保分";
    if (model.filter === "all") return true;
    if (c.contract_diff == null) return false;
    if (model.filter === "close") return Math.abs(c.contract_diff) <= 3;
    return model.filter === "high" ? c.contract_diff > 0 : c.contract_diff < 0;
  }).sort((a, b) => {
    const x = a.calc[model.sort], y = b.calc[model.sort];
    if (x == null || y == null) return Number(x == null) - Number(y == null);
    return (x - y) * model.direction;
  });
  model.visibleRows = rows;
  model.count = rows.length;
  if (!rows.length) return '<p class="directory-empty" role="status">没有符合条件的学生</p>';
  const oral = paper.subject === "英语" && +paper.full_mark === 140;
  const isSummer = paper.category === "summer";
  const layout = model.layout || (compactStudentLayout.matches ? "cards" : "table");
  const newActualCell = (c) => {
    const { savedOv, effObj } = diagnosisActualMeta(paper, c);
    return savedOv
      ? `<b class="text-brand">${esc(effObj.displayShort)}</b><span class="actual-tag actual-tag-confirmed">已确认</span>`
      : `<span>${esc(effObj.displayShort)}</span><span class="actual-tag actual-tag-ai">默认AI</span>`;
  };
  if (layout === "cards") {
    return `<div class="student-cards">${rows.map(r => {
      const c = r.calc;
      const { savedOv, effObj } = diagnosisActualMeta(paper, c);
      const meta = [`试卷 ${c.current_total}`];
      if (oral) meta.push(`折算口语 +${studentScore(c.listening_bonus)}`);
      meta.push(`新实际 ${effObj.displayShort}${savedOv ? "" : " (默认AI)"}`);
      if (isSummer && c.contract_num != null) meta.push(`原实际 ${c.contract_num}`);
      const badge = c.contract_diff != null || c.contract_raw === "不保分" ? diffPillHtml(c.contract_diff, c.contract_raw)
          : c.grade ? gradeBadgeHtml(c.grade) : "";
      return `<button type="button" class="student-card-row" data-student-id="${esc(r.student_id)}">
        <span class="student-identity"><strong>${esc(r.name)}</strong><small>${esc(r.class_type || r.class_name || "")}</small></span>
        <span class="student-ai">${c.guarantee_eligible===false?"参考分":"AI推荐保分"} <b>${c.final_score}</b>${RulePresets.badge(c)}</span>
        <span class="student-card-meta">${meta.join(" · ")}</span><span class="student-card-badge">${badge}</span>
      </button>`;
    }).join("")}</div>`;
  }
  const grade = STATE.rules[paper.subject]?.has_grade;
  const classView = model.scope === "workspace";
  function sortHeader(key, label) {
    const active = model.sort === key;
    return `<th aria-sort="${active ? (model.direction === 1 ? "ascending" : "descending") : "none"}">
      <button type="button" data-sort="${key}">${label} <span aria-hidden="true">${active ? (model.direction === 1 ? "↑" : "↓") : "↕"}</span></button></th>`;
  }
  const tierTitles = ["①稳拿", "②中档", "③攻坚", "④压轴"];
  return `<div class="table-wrap directory-table" tabindex="0" aria-label="学生明细表，可左右滚动">
    <table class="data-table"><thead><tr>
      <th class="left">学生姓名</th>${sortHeader("current_total","试卷得分")}${sortHeader("final_score","AI推荐保分")}${grade ? "<th>保分等第</th>" : ""}<th>${isSummer ? "新实际保分" : "实际保分"}</th><th>快捷交付</th>${isSummer ? `${sortHeader("contract_num","原实际保分")}${sortHeader("contract_diff","AI偏高/偏低")}` : `${sortHeader("contract_diff","AI偏高/偏低")}`}
      ${oral ? "<th>折算口语</th>" : ""}<th>班型</th><th>序号</th>${classView ? "<th>得分率</th>" : ""}
      <th>卷面提分</th><th>落档区间</th>${tierTitles.map(t => `<th>${t}失分/回收</th>`).join("")}${classView ? "<th>管理</th>" : ""}
    </tr></thead><tbody>${rows.map((r, i) => {
      const c = r.calc;
      const xlsxHref = baofenApiHref(`/api/export/student/${encodeURIComponent(paper.id)}/${encodeURIComponent(r.student_id)}`);
      return `<tr data-student-id="${esc(r.student_id)}"><td class="left"><button type="button" class="directory-student-name">${esc(r.name)}</button></td>
        <td>${c.current_total}</td><td><b class="text-brand">${c.final_score}</b>${RulePresets.badge(c)}</td>${grade ? `<td>${gradeBadgeHtml(c.grade)}</td>` : ""}
        <td class="directory-new-actual">${newActualCell(c)}</td>
        <td class="directory-row-actions directory-deliver">
          <button type="button" class="row-plan-btn" data-record-action="plan">保分报告</button>
          <a class="row-xlsx-btn" href="${xlsxHref}" download title="导出该生逐题记录与汇总分析 Excel">个人表格</a>
        </td>
        ${isSummer ? `<td>${esc(c.contract_raw ?? "—")}</td>` : ""}<td>${diffPillHtml(c.contract_diff, c.contract_raw)}</td>
        ${oral ? `<td>+${studentScore(c.listening_bonus)}</td>` : ""}
        <td>${esc(r.class_type || "—")}</td><td>${i+1}</td>${classView ? `<td>${(c.score_rate * 100).toFixed(0)}%</td>` : ""}
        <td>+${studentScore(c.recovered_score)}</td><td>${esc(c.band_label)}</td>${c.tiers.map(t => `<td>−${t.lost} / +${studentScore(t.recovered)}</td>`).join("")}
        ${classView ? `<td class="directory-row-actions"><button type="button" data-record-action="edit">改分</button>
          <button type="button" data-record-action="delete">删除</button></td>` : ""}
      </tr>`;
    }).join("")}</tbody></table></div>`;
}

function refreshStudentDirectory(root) {
  if (!root) return;
  const model = studentDirectories.get(root.dataset.directory);
  root.querySelector("[data-directory-results]").innerHTML = studentDirectoryBody(model);
  root.querySelector("[data-directory-count]").textContent = `${model.count} 人`;
  const layout = model.layout || (compactStudentLayout.matches ? "cards" : "table");
  root.querySelectorAll("[data-layout]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.layout === layout)));
}

let _dirSearchTimer = 0;
let _dirComposing = false;
document.addEventListener("compositionstart", event => {
  if (event.target.matches?.("[data-directory-query]")) _dirComposing = true;
});
document.addEventListener("compositionend", event => {
  if (!event.target.matches?.("[data-directory-query]")) return;
  _dirComposing = false;
  const root = event.target.closest("[data-directory]");
  const model = studentDirectories.get(root?.dataset.directory);
  if (!model) return;
  model.query = event.target.value;
  refreshStudentDirectory(root);
});

document.addEventListener("input", event => {
  if (!event.target.matches("[data-directory-query], [data-directory-grade]")) return;
  const root = event.target.closest("[data-directory]");
  const model = studentDirectories.get(root.dataset.directory);
  if (event.target.hasAttribute("data-directory-query")) {
    model.query = event.target.value;
    if (_dirComposing) return;
    clearTimeout(_dirSearchTimer);
    _dirSearchTimer = setTimeout(() => refreshStudentDirectory(root), 55);
  } else {
    model.grade = event.target.value;
    refreshStudentDirectory(root);
  }
});

compactStudentLayout.addEventListener("change", () => {
  document.querySelectorAll("[data-directory]").forEach(refreshStudentDirectory);
});

document.addEventListener("click", async event => {
  const root = event.target.closest("[data-directory]");
  if (!root) return;
  const model = studentDirectories.get(root.dataset.directory);
  const paperId = model.paper.id;
  if(event.target.closest("[data-plan-batch]")){if(!model.visibleRows.length)return toast("当前筛选结果没有学生");await PlanStudio.openBatch(paperId,model.visibleRows);return;}
  const filterButton = event.target.closest("[data-diff-filter]");
  if (filterButton) {
    model.filter = filterButton.dataset.diffFilter;
    root.querySelectorAll("[data-diff-filter]").forEach(b => b.setAttribute("aria-pressed", String(b === filterButton)));
    refreshStudentDirectory(root);
    return;
  }
  const sortButton = event.target.closest("[data-sort]");
  if (sortButton) {
    const key = sortButton.dataset.sort;
    model.direction = model.sort === key ? -model.direction : -1;
    model.sort = key;
    const oldScroll = root.querySelector(".directory-table").scrollLeft;
    refreshStudentDirectory(root);
    root.querySelector(".directory-table").scrollLeft = oldScroll;
    root.querySelector(`[data-sort="${key}"]`).focus({preventScroll:true});
    return;
  }
  const layout = event.target.closest("[data-layout]");
  if (layout) {
    model.layout = layout.dataset.layout;
    refreshStudentDirectory(root);
    return;
  }
  if (event.target.closest("[data-directory-manual]")) {
    STATE.selectedPaperId = paperId;
    await ensurePaperLoaded(paperId);
    resetDraftForPaper(paperId);
    STATE.wsTab = "manual";
    await switchView("workspace");
    return;
  }
  const target = event.target.closest("[data-student-id]");
  if (!target || event.target.closest("a")) return;
  const id = target.dataset.studentId;
  const row = model.results.find(r => r.student_id === id);
  if (!row) return;
  const action = event.target.closest("[data-record-action]")?.dataset.recordAction;
  if (action === "plan") return PlanStudio.open(paperId, id);
  if (action === "edit") return editExistingStudent(paperId, id);
  if (action === "delete") return deleteStudent(paperId, id, row.name);
  openStudentDrawer(paperId, id, row);
});

function trapDiagnosisFocus(event) {
  if (!diagnosis || document.querySelector("dialog[open]")) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeStudentDrawer();
    return;
  }
  if (event.key !== "Tab") return;
  const controls = Array.from(document.querySelectorAll("#studentDrawerInner :is(button,a,input,select,summary,[tabindex='0'])"))
    .filter(el => el.getClientRects().length && !el.disabled);
  if (!controls.length) return;
  const first = controls[0], last = controls[controls.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault(); last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault(); first.focus();
  }
}
document.addEventListener("keydown", trapDiagnosisFocus);

function formatActualLabel(paper, rawVal) {
  if (rawVal === null || rawVal === undefined || String(rawVal).trim() === "") return "未录入";
  const text = String(rawVal).trim();
  if (text === "不保分" || text === "暂不保分") return "不保分";
  if (STATE.rules?.[paper.subject]?.has_grade && ["A", "B+", "B", "B-"].includes(text)) return `保 ${text}`;
  return Number.isFinite(Number(text)) ? `${text} 分` : text;
}

function diagnosisActualMeta(paper, c) {
  const isGradeSubj = Boolean(STATE.rules?.[paper.subject]?.has_grade);
  const aiObj = typeof ExpertCopy !== "undefined" ? ExpertCopy.effectiveTarget(paper, c, null) : {
    isGradeSubj,
    aiShort: isGradeSubj ? (c.grade || "不保分") : (c.guarantee_eligible === false ? "不保分" : `${c.final_score} 分`),
    aiRawValue: isGradeSubj ? (c.grade || "不保分") : (c.guarantee_eligible === false ? "不保分" : Number(c.final_score)),
  };
  const savedOv = typeof ExpertCopy !== "undefined" && ExpertCopy.actualTargetOverride
    ? ExpertCopy.actualTargetOverride(paper, c)
    : null;
  const effObj = typeof ExpertCopy !== "undefined" ? ExpertCopy.effectiveTarget(paper, c, savedOv) : aiObj;
  const defaultInput = savedOv ? String(savedOv.value) : String(aiObj.aiRawValue);
  return { isGradeSubj, aiObj, savedOv, effObj, defaultInput };
}

function isActualDifferentFromAi(isGradeSubj, rawText, aiRawValue) {
  const s = String(rawText ?? "").trim();
  if (isGradeSubj) return s !== String(aiRawValue);
  const isNo = s === "不保分" || s === "暂不保分" || s === "0";
  const aiNo = String(aiRawValue) === "不保分";
  if (isNo !== aiNo) return true;
  if (isNo && aiNo) return false;
  const n = Number(s);
  return !Number.isFinite(n) || Math.abs(n - Number(aiRawValue)) > 1e-6;
}

function onDiagnosisActualInputChange() {
  if (!diagnosis || diagnosis.sandbox) return;
  const inp = document.getElementById("diagnosisActualInput");
  const btn = document.getElementById("diagnosisActualConfirmBtn");
  const hint = document.getElementById("diagnosisActualHint");
  if (!inp || !btn || !hint) return;
  const { isGradeSubj, aiObj } = diagnosisActualMeta(diagnosis.paper, diagnosis.row.calc);
  const changed = isActualDifferentFromAi(isGradeSubj, inp.value, aiObj.aiRawValue);
  btn.textContent = changed ? "确认修改实际保分" : "确认实际保分";
  btn.classList.toggle("is-modified", changed);
  hint.textContent = changed
    ? `已偏离 AI 推荐（${aiObj.aiShort}），点击确认将弹出「已与组长确认」核准框，确认后同步为实际保分及家长报告目标。`
    : `当前与 AI 推荐（${aiObj.aiShort}）一致，点击右侧大按钮直接确认为实际保分，家长报告将同步显示此分数。`;
}

function setDiagnosisActualNoGuarantee() {
  const inp = document.getElementById("diagnosisActualInput");
  if (!inp) return;
  inp.value = "不保分";
  onDiagnosisActualInputChange();
  inp.focus();
}

async function saveStudentActualContract(paperId, studentId, nextValue) {
  const data = await ensurePaperLoaded(paperId);
  const student = (data.students || []).find((s) => s.id === studentId);
  if (!student) throw new Error("未找到该学员原始成绩记录，请刷新后重试");
  const isSummer = data.paper?.category === "summer";
  const nextClean = nextValue === "" ? null : nextValue;
  const token = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
  const payload = {
    id: student.id,
    name: student.name,
    class_name: student.class_name || "",
    class_type: student.class_type || "",
    student_no: student.student_no,
    note: student.note,
    scores: student.scores || {},
    // 暑假卷保留历史“原实际保分”用于回测验证，新确认分数写入 confirmed_target
    contract_score: isSummer ? (student.contract_score ?? null) : nextClean,
    confirmed_target: nextClean,
    request_id: token,
    score_schema: 2,
    base_student: student,
    base_questions: data.paper?.questions,
  };
  const res = await fetch(`/api/papers/${encodeURIComponent(paperId)}/students`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const result = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(result.detail || "保存实际保分失败");
  if (result.cohort && STATE.paperCache[paperId]) {
    STATE.paperCache[paperId].cohort = result.cohort;
    if (result.student) {
      const list = STATE.paperCache[paperId].students || [];
      const idx = list.findIndex((s) => s.id === result.student.id);
      if (idx >= 0) list[idx] = result.student;
      else list.push(result.student);
    }
    if (window.baofenStateVersion) STATE.paperCache[paperId].state_version = window.baofenStateVersion();
  }
  const updatedRow = result.cohort?.results?.find((r) => r.student_id === studentId) || null;
  // Sync visible directories without closing the open drawer
  for (const [scope, model] of studentDirectories.entries()) {
    if (model.paper?.id === paperId && result.cohort?.results) {
      model.results = result.cohort.results;
      refreshStudentDirectory(document.querySelector(`[data-directory="${scope}"]`));
    }
  }
  if (diagnosis && !diagnosis.sandbox && diagnosis.paper?.id === paperId && diagnosis.row?.student_id === studentId && updatedRow) {
    diagnosis = { ...diagnosis, row: updatedRow };
    const inner = document.getElementById("studentDrawerInner");
    if (inner && document.getElementById("studentDrawer")?.classList.contains("open")) {
      inner.innerHTML = diagnosisReport(diagnosis);
    }
  }
  return updatedRow;
}

async function confirmDiagnosisActualContract(forceResetToAi = false) {
  if (!diagnosis || diagnosis.sandbox) return;
  const btn = document.getElementById("diagnosisActualConfirmBtn");
  const inp = document.getElementById("diagnosisActualInput");
  if (!btn || btn.disabled) return;
  const { paper, row } = diagnosis;
  const c = row.calc;
  const { isGradeSubj, aiObj } = diagnosisActualMeta(paper, c);
  const gradeOptions = ["A", "B+", "B", "B-", "不保分"];
  const maxM = c.final_full_mark || 150;

  let nextVal;
  if (forceResetToAi) {
    nextVal = aiObj.aiRawValue;
  } else {
    const raw = String(inp?.value ?? "").trim();
    if (isGradeSubj) {
      if (!gradeOptions.includes(raw)) return toast("请选择有效的保分等第", "error");
      nextVal = raw;
    } else if (raw === "不保分" || raw === "暂不保分") {
      nextVal = "不保分";
    } else {
      const num = Number(raw);
      if (!raw || !Number.isFinite(num) || num < 0 || num > maxM) {
        inp?.focus();
        return toast(`请输入 0 至 ${maxM} 之间的有效目标分数，或填「不保分」`, "error");
      }
      nextVal = num === 0 ? "不保分" : num;
    }
  }

  const changed = isActualDifferentFromAi(isGradeSubj, nextVal, aiObj.aiRawValue);
  const nextText = isGradeSubj
    ? (nextVal === "不保分" ? "暂不保分" : `保 ${nextVal}`)
    : (nextVal === "不保分" ? "暂不保分" : `${nextVal} 分`);

  if (changed && typeof PlanStudio?.confirmTargetOverride === "function") {
    const ok = await PlanStudio.confirmTargetOverride(paper.subject, aiObj.aiShort, nextText);
    if (!ok) return;
  }

  const oldText = btn.textContent;
  btn.disabled = true;
  btn.textContent = "保存中…";
  try {
    await saveStudentActualContract(paper.id, row.student_id, nextVal);
    toast(
      changed
        ? `已与组长确认，【${row.name}】实际保分已更新为「${nextText}」，家长报告已同步`
        : `已确认【${row.name}】实际保分为「${nextText}」，家长报告已同步`,
      "success"
    );
  } catch (err) {
    toast(err.message || "保存实际保分失败，请重试", "error");
    if (btn.isConnected) {
      btn.disabled = false;
      btn.textContent = oldText;
    }
  }
}

function diagnosisReport({ paper, row, sandbox }) {
  const c = row.calc;
  const oral = paper.subject === "英语" && paper.full_mark === 140;
  const highestRecovery = Math.max(...c.tiers.map(t => t.recovered), 1);
  const xlsx = baofenApiHref(`/api/export/student/${encodeURIComponent(paper.id)}/${encodeURIComponent(row.student_id)}`);
  const { isGradeSubj, aiObj, savedOv, effObj, defaultInput } = diagnosisActualMeta(paper, c);
  const gradeOptions = ["A", "B+", "B", "B-", "不保分"];
  const actualControl = isGradeSubj
    ? `<select id="diagnosisActualInput" class="input diagnosis-actual-input" onchange="onDiagnosisActualInputChange()">${gradeOptions.map((g) => `<option value="${g}" ${defaultInput === g ? "selected" : ""}>${g === "不保分" ? "暂不保分（先夯基）" : "保 " + g}</option>`).join("")}</select>`
    : `<div class="diagnosis-actual-input-wrap">
        <input id="diagnosisActualInput" type="text" inputmode="decimal" class="input diagnosis-actual-input" value="${esc(defaultInput)}" placeholder="目标分或 不保分" oninput="onDiagnosisActualInputChange()" onkeydown="if(event.key==='Enter'){event.preventDefault();confirmDiagnosisActualContract(false);}" />
        <button type="button" class="diagnosis-noguar-chip" onclick="setDiagnosisActualNoGuarantee()" title="将该生实际保分设为不保分">不保分</button>
      </div>`;
  const actualStatusBadge = savedOv
    ? `<span class="diagnosis-actual-status is-confirmed">✓ 已确认：${esc(effObj.displayShort)}${effObj.isAdjusted ? "（已微调）" : "（采用 AI 推荐）"}</span>`
    : `<span class="diagnosis-actual-status">未确认 · 默认按 AI 推荐导出</span>`;
  const initChanged = isActualDifferentFromAi(isGradeSubj, defaultInput, aiObj.aiRawValue);
  const isSummer = paper.category === "summer";
  const hasLegacyContract = c.contract_raw !== null && c.contract_raw !== undefined && String(c.contract_raw).trim() !== "";
  const actualBoxTitle = isSummer ? "新实际保分确认（默认 AI 推荐 · 同步家长报告）" : "实际保分确认（同步家长报告）";
  const actualContextHtml = isSummer
    ? `<span>新实际保分 <b>${savedOv ? esc(effObj.displayShort) : `${esc(aiObj.aiShort)}（默认 AI）`}</b></span>${hasLegacyContract ? `<span>原实际保分（暑期） <b>${esc(formatActualLabel(paper, c.contract_raw))}</b> ${c.contract_diff != null ? diffPillHtml(c.contract_diff, c.contract_raw) : ""}</span>` : ""}`
    : `<span>实际保分 <b>${savedOv ? esc(effObj.displayShort) : `${esc(aiObj.aiShort)}（默认 AI）`}</b> ${c.contract_diff != null ? diffPillHtml(c.contract_diff, c.contract_raw) : ""}</span>`;
  return `
    <div class="diagnosis-tools no-print">
      <span>个人保分诊断</span>
      <button type="button" class="diagnosis-plan" onclick="PlanStudio.open(diagnosis.paper.id,diagnosis.row.student_id)">生成保分报告</button>
      <a class="diagnosis-xlsx" href="${xlsx}" download>${sandbox ? "导出个人表格" : "导出个人表格 (.xlsx)"}</a>
      <button type="button" data-save-diagnosis onclick="saveDiagnosisPng(this)" aria-label="保存诊断长图 (.png)">保存长图</button>
      <button type="button" data-save-diagnosis-pdf onclick="saveDiagnosisPdf(this)" aria-label="下载诊断报告 (.pdf)">下载 PDF</button>
      <button type="button" class="diagnosis-done" data-diagnosis-done onclick="closeStudentDrawer()">完成</button>
    </div>
    <article class="drawer-body diagnosis-content">
      <header class="diagnosis-heading">
        <img class="drawer-logo-img logo-for-light" src="${document.querySelector(".brand-box .logo-for-light").src}" alt="家辉高中私塾">
        <img class="drawer-logo-img logo-for-dark" src="${document.querySelector(".brand-box .logo-for-dark").src}" alt="家辉高中私塾">
        <h2 id="diagnosisTitle">${esc(row.name)} ${c.grade ? gradeBadgeHtml(c.grade) : ""}</h2>
        <p>${[paper.name, row.class_type, row.class_name !== row.class_type ? row.class_name : ""].filter(Boolean).map(esc).join(" · ")}</p>
        ${sandbox ? '<p class="text-brand">当前显示沙盒试算结果</p>' : ""}
      </header>
      <div class="diagnosis-score">
        <div><span>试卷得分</span><strong>${c.current_total}<small> / ${c.full_mark}</small></strong></div>
        <span class="score-arrow" aria-hidden="true">→</span>
        <div><span>${c.guarantee_eligible===false?"参考测算分":"AI推荐保分目标"}</span><strong>${c.final_score}<small> / ${c.final_full_mark}</small></strong></div>
        <p>预计卷面提分 +${studentScore(c.recovered_score)}${oral ? ` · 折算口语 +${studentScore(c.listening_bonus)}` : ""}</p>
      </div>
      ${sandbox ? "" : `<section class="diagnosis-actual-box no-print" aria-label="实际保分确认">
        <div class="diagnosis-actual-head">
          <strong>${actualBoxTitle}</strong>
          ${actualStatusBadge}
        </div>
        <div class="diagnosis-actual-row">
          <div class="diagnosis-actual-field">
            <label for="diagnosisActualInput">${isGradeSubj ? "更改 / 确认保分等第" : "更改 / 确认保分分数"}</label>
            ${actualControl}
          </div>
          <button type="button" id="diagnosisActualConfirmBtn" class="diagnosis-confirm-big${initChanged ? " is-modified" : ""}" onclick="confirmDiagnosisActualContract(false)">${initChanged ? "确认修改实际保分" : "确认实际保分"}</button>
        </div>
        <div class="diagnosis-actual-foot">
          <p id="diagnosisActualHint">${initChanged ? `已偏离 AI 推荐（${esc(aiObj.aiShort)}），点击确认将弹出「已与组长确认」核准框，确认后同步为实际保分及家长报告目标。` : `当前与 AI 推荐（${esc(aiObj.aiShort)}）一致，点击右侧大按钮直接确认为实际保分，家长报告将同步显示此分数。`}</p>
          ${effObj.isAdjusted ? `<button type="button" class="diagnosis-actual-reset" onclick="confirmDiagnosisActualContract(true)">恢复为 AI 推荐</button>` : ""}
        </div>
      </section>`}
      ${RulePresets.note(c)}
      <div class="diagnosis-context"><span>落档区间 <b>${esc(c.band_label)}</b></span>
        ${actualContextHtml}</div>
      <button type="button" class="diagnosis-locate no-print" onclick="locateDiagnosisStudent()">在名单中定位该生 ›</button>
      <h3>四档提分拆解</h3>
      <div class="diagnosis-tiers">${c.tiers.map(t => `<div class="diagnosis-tier">
        <div><b>${tierShort(t.code)}</b><strong>+${studentScore(t.recovered)} 分</strong></div>
        <div class="diagnosis-track"><i style="width:${t.recovered / highestRecovery * 100}%"></i></div>
        <small>${t.count} 题 · 实得 ${t.earned}/${t.full} · 失分 ${t.lost} · 回收率 ${(t.rate * 100).toFixed(0)}%</small>
      </div>`).join("")}</div>
      ${(() => {
        const topics = typeof KnowledgeDiagnosis !== "undefined" ? KnowledgeDiagnosis.analyzeStudent(paper, c, null).knowledgeTopics : [];
        if (topics.length) {
          return `<h3>知识体系二级专题得分率（按薄弱排序）</h3>
            <div class="diagnosis-sections">${topics.map(t => `<div><span title="${esc(t.subHint || "")}">${esc(t.name)}</span>
              <b>${studentScore(t.earned)} / ${studentScore(t.full)}</b><small>${t.pct}%</small></div>`).join("")}</div>`;
        }
        return `<h3>各板块得分率</h3>
          <div class="diagnosis-sections">${c.sections.map(s => `<div><span>${esc(s.section)}</span>
            <b>${s.earned} / ${s.full}</b><small>${Math.round(s.score_rate * 100)}%</small></div>`).join("")}</div>`;
      })()}
      <h3>优先提分知识点</h3>
      <div class="diagnosis-points">${c.weak_points.length ? c.weak_points.map(w => `<div>
        <p><b>${esc(Syllabus.questionRefs([w]))}</b> · ${w.score_mode==="weighted_parent"?"按内部满分分摊":tierShort(w.difficulty)} · 实得 ${w.earned}/${w.full}</p>
        <div><span>${esc(w.score_mode==="weighted_parent"?w.section:w.tag)}</span><strong>+${studentScore(w.recoverable)} 分</strong></div>
      </div>`).join("") : "<p>全卷满分，没有失分项。</p>"}</div>
    </article>`;
}

async function locateDiagnosisStudent() {
  if (!diagnosis) return;
  const { paper, row } = diagnosis;
  closeStudentDrawer();
  let scope = "workspace";
  if (STATE.view === "validation" && STATE.selectedValPaperId === paper.id) {
    scope = "validation";
  } else if (STATE.view !== "workspace" || STATE.wsTab !== "list" || STATE.selectedPaperId !== paper.id) {
    STATE.selectedPaperId = paper.id;
    STATE.wsTab = "list";
    await switchView("workspace");
  }
  const model = studentDirectories.get(scope);
  const root = document.querySelector(`[data-directory="${scope}"]`);
  if (!model || !root) return;
  const selector = `[data-student-id="${CSS.escape(row.student_id)}"]`;
  if (!root.querySelector(selector)) {
    Object.assign(model, {query:"", grade:"ALL", filter:"all"});
    root.querySelector("[data-directory-query]").value = "";
    const grade = root.querySelector("[data-directory-grade]");
    if (grade) grade.value = "ALL";
    root.querySelectorAll("[data-diff-filter]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.diffFilter === "all")));
    refreshStudentDirectory(root);
  }
  const target = root.querySelector(selector);
  if (!target) return toast("该生记录已更新，请刷新名单");
  root.querySelector(".located-student")?.classList.remove("located-student");
  target.classList.add("located-student");
  (target.matches("button") ? target : target.querySelector("button")).focus({preventScroll:true});
  target.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});
}

function spotlightMatch(query, label, context) {
  const normalize = s => s.normalize("NFKC").toLowerCase().replace(/[\s·｜|.（）()/_-]+/gu, "");
  const word = normalize(query), title = normalize(label), all = title + normalize(context) + title;
  if (!word) return 0;
  if (word === title) return 5;
  if (title.startsWith(word)) return 4;
  if (title.includes(word)) return 3;
  if (all.includes(word)) return 2;
  let pos = 0;
  for (const char of word) {
    pos = all.indexOf(char, pos);
    if (pos < 0) return -1;
    pos++;
  }
  return 1;
}

async function openSpotlight() {
  if (!STATE.bootstrap) return toast("试卷正在加载");
  const existing = document.getElementById("studentSpotlight");
  if (existing) { existing.querySelector("input").focus(); return; }
  const dialog = document.createElement("dialog");
  dialog.id = "studentSpotlight";
  dialog.className = "student-spotlight";
  dialog.setAttribute("aria-label", "全局搜索");
  dialog.innerHTML = `<div class="spotlight-search">
    <input type="search" role="combobox" aria-label="搜索所有学生和试卷" aria-expanded="true" aria-autocomplete="list" aria-controls="spotlightResults" placeholder="搜索所有学生和试卷" autocomplete="off">
    <button type="button" aria-label="关闭搜索">关闭</button></div>
    <div class="spotlight-list" role="listbox" aria-label="搜索结果" id="spotlightResults"></div><p class="spotlight-status" role="status"></p>`;
  document.body.appendChild(dialog);
  const input = dialog.querySelector("input");
  const list = dialog.querySelector("[role=listbox]");
  const status = dialog.querySelector("[role=status]");
  const snapshot = STATE.bootstrap;
  const paperEntries = snapshot.papers.map(p => ({label:p.name, context:`${p.subject} · ${p.term || (p.category === "summer" ? "暑期" : "秋季")}`, paperId:p.id}));
  const known = new Map(snapshot.summer_validation.map(p => [p.id, p.results]));
  let allStudents = [], matches = [], active = 0, partialFailure = false;
  const pending = snapshot.papers.filter(p => p.student_count && !known.has(p.id));
  let loading = pending.length > 0;
  let submittedQuery = null;
  function buildStudentIndex() {
    allStudents = [];
    for (const p of snapshot.papers) {
      for (const r of known.get(p.id) || []) {
        allStudents.push({label:r.name, context:[p.subject,p.name,r.class_type,r.class_name].filter(Boolean).join(" · "), paperId:p.id, studentId:r.student_id});
      }
    }
  }
  function highlight(index, scroll = true) {
    if (!matches.length) return input.removeAttribute("aria-activedescendant");
    active = Math.max(0, Math.min(matches.length-1,index));
    list.querySelector('[aria-selected="true"]')?.setAttribute("aria-selected","false");
    const selected = list.children[active];
    selected.setAttribute("aria-selected","true");
    input.setAttribute("aria-activedescendant", selected.id);
    if (scroll) {
      if (selected.offsetTop < list.scrollTop) list.scrollTop = selected.offsetTop;
      else if (selected.offsetTop + selected.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = selected.offsetTop + selected.offsetHeight - list.clientHeight;
    }
  }
  function draw() {
    const query = input.value.trim();
    const candidates = query ? [...paperEntries, ...allStudents] : paperEntries;
    matches = candidates.map(entry => [entry,spotlightMatch(query,entry.label,entry.context)])
      .filter(x => x[1] >= 0).sort((a,b) => b[1]-a[1]).map(x=>x[0]);
    list.innerHTML = matches.map((e,i) => `<div role="option" id="spotlightOption${i}" data-result="${i}" aria-selected="false">
      <span class="spotlight-kind">${e.studentId ? "学生" : "试卷"}</span><div><b>${esc(e.label)}</b><small>${esc(e.context)}</small></div></div>`).join("");
    list.scrollTop = 0;
    status.textContent = loading ? "正在加载其他试卷的学生…" : partialFailure ? "部分试卷的学生暂未加载，重新打开可重试" : query ? (matches.length ? `${matches.length} 个匹配结果` : "没有找到学生或试卷") : `${paperEntries.length} 套试卷 · ${allStudents.length} 条学生记录`;
    highlight(0, false);
  }
  async function choose(idx) {
    const entry = matches[idx];
    if (!entry) return;
    dialog.close();
    document.querySelectorAll("dialog[open]").forEach(el => el.close());
    closeTagModal(); closeNewPaperModal();
    if (diagnosis) closeStudentDrawer();
    closeMobileSidebar();
    if (entry.studentId) {
      await openStudentDrawer(entry.paperId,entry.studentId);
    } else {
      await quickOpenPaper(entry.paperId);
    }
  }
  input.oninput = () => {
    submittedQuery = null;
    draw();
  };
  input.onkeydown = e => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "Escape") {
      e.preventDefault();
      submittedQuery = null;
      dialog.close();
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      submittedQuery = null;
      e.preventDefault(); highlight(active + (e.key === "ArrowDown" ? 1 : -1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (loading && input.value.trim()) {
        submittedQuery = input.value;
        status.textContent = "正在查找全部试卷中的匹配结果…";
      } else {
        choose(active);
      }
    }
  };
  list.onclick = e => { const option = e.target.closest("[data-result]"); if(option) choose(+option.dataset.result); };
  dialog.querySelector("button").onclick = () => dialog.close();
  dialog.onclick = e => {
    if (e.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (e.clientX < bounds.left || e.clientX > bounds.right || e.clientY < bounds.top || e.clientY > bounds.bottom) dialog.close();
  };
  dialog.onclose = () => dialog.remove();
  buildStudentIndex();
  draw();
  dialog.showModal();
  input.focus();
  const responses = await Promise.allSettled(pending.map(async p => {
    const data = await ensurePaperLoaded(p.id);
    known.set(p.id,data.cohort.results);
  }));
  if (dialog.open && pending.length) {
    loading = false;
    partialFailure = responses.some(r => r.status === "rejected");
    buildStudentIndex();
    draw();
    if (submittedQuery !== null && submittedQuery === input.value && matches.length) await choose(0);
  }
}

document.addEventListener("keydown", event => {
  if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k") {
    event.preventDefault(); openSpotlight();
  }
});

function priorityKnowledgePoints(calc) {
  const groups = new Map();
  for (const question of calc.questions) {
    if (question.recoverable <= 0) continue;
    const tag = String((question.score_mode==="weighted_parent"?question.section:question.tag)||"未标注知识点");
    const group = groups.get(tag) || {tag, recovery:0, questions:[]};
    group.recovery += question.recoverable;
    group.questions.push(question);
    groups.set(tag,group);
  }
  return Array.from(groups.values()).sort((a,b)=>b.recovery-a.recovery).slice(0,5);
}

async function buildDiagnosisImage(report) {
  const {paper,row,sandbox} = report;
  const c = row.calc;
  const logo = document.querySelector(".brand-box img.logo-for-light");
  await logo.decode();
  const canvas = document.createElement("canvas");
  let ctx = canvas.getContext("2d");
  const width = 540, margin = 28, inner = width - margin * 2;
  const font = (size, weight = 400) => `${weight} ${size}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`;
  function lines(value, maxWidth, size, weight = 400, limit = 6) {
    ctx.font = font(size,weight);
    const out = [];
    let current = "";
    for (const char of String(value).replace(/\s+/g," ")) {
      if (current && ctx.measureText(current + char).width > maxWidth) {
        if (out.length === limit-1) { out.push(current.slice(0,-1) + "…"); return out; }
        out.push(current); current = "";
      }
      current += char;
    }
    if (current || !out.length) out.push(current);
    return out;
  }
  const names = lines(row.name,inner,34,650,3);
  const paperLines = lines([paper.name,row.class_type].filter(Boolean).join(" · "),inner,15,400,3);
  const priorities = priorityKnowledgePoints(c).map(p=>({
    ...p,
    names: lines(p.tag,inner-80,16,550),
    refs: lines(Syllabus.questionRefs(p.questions),inner-80,13,400,2)
  }));
  const scoreTop = 138 + names.length*43 + paperLines.length*21;
  const tierTop = scoreTop + 198, pointsTop = tierTop + 253;
  const height = Math.ceil(pointsTop + 56 + (priorities.length ? priorities.reduce((sum,p)=>sum+30+p.names.length*23+p.refs.length*18,0) : 37) + 62);
  canvas.width = width*2; canvas.height = height*2;
  ctx = canvas.getContext("2d");
  ctx.scale(2,2);
  const ink = "#211c28", muted = "#625e67", brand = "#542589", coral = "#c85434";
  function drawText(value,x,y,size,color=ink,weight=400,align="left") {
    ctx.font=font(size,weight); ctx.fillStyle=color; ctx.textAlign=align; ctx.textBaseline="alphabetic";
    ctx.fillText(String(value),x,y);
  }
  function rect(x,y,w,h,r,color) {
    ctx.fillStyle=color;
    ctx.beginPath(); ctx.roundRect(x,y,w,h,r); ctx.fill();
  }
  ctx.fillStyle="#fff";ctx.fillRect(0,0,width,height);
  ctx.drawImage(logo,margin,25,129,129*logo.naturalHeight/logo.naturalWidth);
  drawText(sandbox?"沙盒试算":"个人保分诊断",width-margin,50,14,muted,500,"right");
  rect(margin,82,29,3,1.5,coral);
  let y = 128;
  names.forEach(n=>{drawText(n,margin,y,34,ink,650);y+=43;});
  y -= 15;
  paperLines.forEach(n=>{drawText(n,margin,y,15,muted);y+=21;});
  rect(margin,scoreTop,inner,159,17,"#f3eef8");
  drawText("试卷得分",margin+20,scoreTop+31,15,muted,500);
  drawText(c.guarantee_eligible===false?"参考测算分 · 建议不保分":"AI保分目标",width/2+35,scoreTop+31,15,brand,550);
  drawText(c.current_total,margin+20,scoreTop+88,46,ink,650);
  drawText("→",width/2-10,scoreTop+81,26,muted,400,"center");
  drawText(c.final_score,width/2+35,scoreTop+88,46,brand,650);
  const oral = paper.subject === "英语" && +paper.full_mark === 140;
  drawText(`预计卷面提分 +${studentScore(c.recovered_score)}${oral?` · 折算口语 +${studentScore(c.listening_bonus)}`:""}`,margin+20,scoreTop+116,14,muted);
  const { savedOv, effObj } = diagnosisActualMeta(paper, c);
  const legacyTxt = paper.category === "summer" && c.contract_raw !== null && c.contract_raw !== "" && c.contract_raw !== undefined ? ` · 原实际 ${c.contract_raw}` : "";
  drawText(lines(`新实际保分 ${effObj.displayShort}${savedOv ? "" : "（默认AI）"}${legacyTxt}${c.grade?` · AI保分等第 ${c.grade}`:""}`,inner-40,14,400,1)[0],margin+20,scoreTop+139,14,muted);
  drawText("四档预计提分",margin,tierTop,22,ink,650);
  const max = Math.max(1,...c.tiers.map(t=>t.recovered));
  c.tiers.forEach((t,i)=>{
    const top = tierTop+34+i*49;
    drawText(tierShort(t.code),margin,top,15,ink,500);
    drawText(`+${studentScore(t.recovered)} 分`,width-margin,top,15,brand,600,"right");
    rect(margin,top+10,inner,7,3.5,"#efedf0");
    if(t.recovered>0) rect(margin,top+10,inner*t.recovered/max,7,3.5,"#825ba4");
  });
  drawText("优先提分知识点",margin,pointsTop,22,ink,650);
  if (priorities.length) drawText(`${priorities.length} 项`,width-margin,pointsTop,14,muted,500,"right");
  y = pointsTop+36;
  priorities.forEach(p=>{
    drawText(`+${studentScore(p.recovery)} 分`,width-margin,y,15,brand,600,"right");
    p.names.forEach(line=>{drawText(line,margin,y,16,ink,550); y+=23;});
    p.refs.forEach(line=>{drawText(line,margin,y,13,muted); y+=18;});
    rect(margin,y+1,inner,1,0,"#efedf0"); y+=30;
  });
  if (!priorities.length) drawText(c.total_lost === 0 ? "全卷满分，没有失分项。" : "当前回收比例下暂无可回收知识点。",margin,y,15,muted);
  drawText("家辉高中私塾 · 高三保分测算",margin,height-28,13,muted);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob ? resolve(blob) : reject(new Error("图片生成失败")), "image/png"));
}

async function saveDiagnosisPdf(button) {
  if (!diagnosis || button.disabled) return;
  const report = diagnosis;
  button.disabled = true;
  const oldText = button.textContent;
  button.textContent = "生成中…";
  try {
    const pngBlob = await buildDiagnosisImage(report);
    const fname = `${report.row.name}_${report.paper.name}_个人保分诊断.pdf`.replace(/[\\/:*?"<>|]/g, "_");
    await PdfExport.downloadPngBlobAsPdf(pngBlob, fname);
    toast(`已下载「${fname}」`, "success");
  } catch (err) {
    toast(err.message || "无法生成诊断 PDF", "error");
  } finally {
    button.disabled = false;
    button.textContent = oldText;
  }
}

async function saveDiagnosisPng(button) {
  if (!diagnosis || button.disabled) return;
  const report = diagnosis;
  button.disabled = true;
  try {
    const blob = await buildDiagnosisImage(report);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.download = `${report.row.name}_${report.paper.name}_个人保分诊断.png`.replace(/[\\/:*?"<>|]/g,"_");
    link.href = url;
    if (/MicroMessenger/i.test(navigator.userAgent) || !("download" in HTMLAnchorElement.prototype)) {
      const preview = document.createElement("dialog");
      preview.className = "diagnosis-preview";
      preview.setAttribute("aria-label","保存诊断长图");
      preview.innerHTML = '<header><span>长按图片保存</span><button type="button">完成</button></header><img alt="个人保分诊断长图">';
      preview.querySelector("img").src = url;
      preview.querySelector("button").onclick = ()=>preview.close();
      preview.onclose = ()=>{preview.remove();URL.revokeObjectURL(url);};
      document.body.appendChild(preview); preview.showModal();
    } else {
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      toast("诊断长图已生成");
    }
  } catch (err) {
    toast(err.message || "无法生成诊断长图");
  } finally { button.disabled = false; }
}
