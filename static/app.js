/**
 * 家辉高中私塾 · 高三保分测算系统前端主应用
 */

const STATE = {
  view: "validation", // validation | workspace | papers | rules
  wsTab: "list",      // list | manual | import
  bootstrap: null,
  rules: null,
  defaultRules: null,
  selectedValPaperId: "summer_2026_math", // 暑期回测大盘默认展示数学（语/数/英三科均已接入合同分回测）
  selectedPaperId: "autumn_2026_12_chinese_1", // 工作台默认指向最新12月卷（也可从侧边栏切换任意卷）
  paperCache: {},     // paper_id -> { paper, students, cohort }
  // Sandbox
  sandboxOpen: false,
  sandboxRules: null,
  sandboxResult: null,
  // Manual Entry Draft
  draft: {
    id: null,
    name: "",
    class_type: "领航",
    class_name: "",
    contract_score: "",
    scores: {},
  },
  // Paper Editor
  editQuestions: null,
  tagModalTargetIdx: null,
};

// ---------------------------------------------------------------------------
// Monochrome Hairline SVG Icon Set
// ---------------------------------------------------------------------------
const ICONS = {
  sun: '<circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="6.34" y2="6.34"/><line x1="17.66" y1="17.66" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22" y2="12"/><line x1="6.34" y1="17.66" x2="4.93" y2="19.07"/><line x1="19.07" y1="4.93" x2="17.66" y2="6.34"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
  rotate: '<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
  print: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  table: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/>',
  chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
  trend: '<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  arrowLeft: '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
  play: '<polygon points="5 3 19 12 5 21 5 3"/>',
};

function ico(name, size = 14) {
  const path = ICONS[name] || "";
  return `<svg class="svg-ico" style="width:${size}px;height:${size}px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
}

// ---------------------------------------------------------------------------
// Theme Management (Light / Dark)
// ---------------------------------------------------------------------------
function getCurrentTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function applyTheme(theme) {
  const next = theme === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem("jiahui_theme", next);
  } catch (e) {}
  syncThemeToggleBtn();
}

function toggleTheme() {
  applyTheme(getCurrentTheme() === "dark" ? "light" : "dark");
}

function syncThemeToggleBtn() {
  const iconEl = document.getElementById("themeToggleIcon");
  const labelEl = document.getElementById("themeToggleLabel");
  if (!iconEl || !labelEl) return;
  const isDark = getCurrentTheme() === "dark";
  iconEl.innerHTML = isDark ? ico("sun", 14) : ico("moon", 14);
  labelEl.textContent = isDark ? "浅色" : "深色";
}

// ---------------------------------------------------------------------------
// Utility & Local Real-time Calculation Mirror (100% synced with engine.py)
// ---------------------------------------------------------------------------
function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g,"&#39;");
}

function toast(msg, typeOrDuration = "info", duration = 3200) {
  const el = document.getElementById("toast");
  if (!el) return;
  const openDialogs = document.querySelectorAll("dialog[open]");
  const host = openDialogs.length ? openDialogs[openDialogs.length - 1] : document.body;
  if (el.parentElement !== host) host.appendChild(el);
  let type = "info", ms = duration;
  if (typeof typeOrDuration === "number") {
    ms = typeOrDuration;
    type = /失败|错误|无法|不正确|不足|超限|无效|不能为空/.test(msg) ? "error" : /已保存|成功|完成|已切换|已复制|已删除|已更新|解锁|更改/.test(msg) ? "success" : /锁定|请先|提示|注意/.test(msg) ? "warn" : "info";
  } else {
    type = typeOrDuration || "info";
  }
  const icons = { success: "✓", error: "✕", warn: "!", info: "i" };
  el.dataset.tone = type;
  el.innerHTML = `<i class="toast-ico" aria-hidden="true">${icons[type] || "i"}</i><span>${esc(msg)}</span>`;
  el.classList.add("show");
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.remove("show"), ms);
}

function normTier(value) {
  return ScoreEngine.normalizeTier(value);
}

function tierClass(t) {
  const map = { "①": "tier-1", "②": "tier-2", "③": "tier-3", "④": "tier-4" };
  return map[normTier(t)] || "tier-2";
}

function tierShort(t) {
  const map = { "①": "① 稳拿分", "②": "② 中档提分", "③": "③ 攻坚", "④": "④ 压轴" };
  return map[normTier(t)] || "② 中档提分";
}

function gradeBadgeHtml(g) {
  if (!g) return `<span class="text-muted">—</span>`;
  const clsMap = { A: "grade-A", "B+": "grade-Bp", B: "grade-B", "B-": "grade-Bm", "不保分": "grade-NO" };
  return `<span class="grade-badge ${clsMap[g] || ""}">${esc(g)}</span>`;
}

function diffPillHtml(diff, raw) {
  if (diff === null || diff === undefined) {
    if (raw === "不保分") return `<span class="grade-badge grade-NO">不保分</span>`;
    return `<span class="text-muted">—</span>`;
  }
  const ad = Math.abs(diff);
  const cls = ad <= 3 ? "diff-ok" : ad <= 5 ? "diff-mid" : "diff-far";
  const label = diff === 0 ? "一致" : diff > 0 ? `偏高 +${diff}` : `偏低 ${diff}`;
  return `<span class="diff-pill ${cls} num">${label}</span>`;
}

function formatBiasPlain(bias) {
  if (bias === null || bias === undefined) return "—";
  if (Math.abs(bias) < 0.35) return "基本持平";
  return bias > 0 ? `偏高 +${bias.toFixed(1)} 分` : `偏低 ${bias.toFixed(1)} 分`;
}

function calcLocal(paper, scoresMap, rules, contractScore) {
  return ScoreEngine.calculateStudent(paper, scoresMap, rules || STATE.rules, contractScore, STATE.bootstrap.difficulty_levels);
}

// ---------------------------------------------------------------------------
// API Fetching
// ---------------------------------------------------------------------------
async function fetchBootstrap(preserveSelection = false) {
  const res = await fetch("/api/bootstrap");
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.detail || "加载系统数据失败");
  }
  const data = await res.json();
  const previousVersion = STATE.bootstrap?.state_version;
  if (previousVersion > data.state_version) return;
  if (previousVersion !== data.state_version) STATE.sandboxResult = null;
  if (STATE.rules && JSON.stringify(STATE.rules) !== JSON.stringify(data.rules)) {
    STATE.sandboxResult = null;
    STATE.sandboxOpen = false;
    STATE.sandboxRules = null;
  }
  STATE.bootstrap = data;
  STATE.rules = data.rules;
  STATE.defaultRules = data.default_rules;
  if (!preserveSelection && !data.papers.some((p) => p.id === STATE.selectedPaperId) && data.papers.length) {
    STATE.selectedPaperId = data.papers[0].id;
    resetDraftForPaper(STATE.selectedPaperId);
  }
  renderSidebarPapers();
}

async function ensurePaperLoaded(paperId, force = false, retry = true) {
  const version = window.baofenStateVersion?.() ?? STATE.bootstrap?.state_version;
  const cached = STATE.paperCache[paperId];
  if (!force && cached && cached.state_version === version) return cached;
  const res = await fetch(`/api/papers/${encodeURIComponent(paperId)}`);
  if (!res.ok) throw new Error("加载试卷失败");
  const data = await res.json();
  const currentVersion = window.baofenStateVersion?.() ?? STATE.bootstrap?.state_version;
  if (retry && data.state_version < currentVersion) return ensurePaperLoaded(paperId, true, false);
  if (STATE.paperCache[paperId]?.state_version > data.state_version) return STATE.paperCache[paperId];
  STATE.paperCache[paperId] = data;
  return data;
}

// ---------------------------------------------------------------------------
// Navigation, Simple One-Click Home Back Button, Mobile Drawer & Sidebar
// ---------------------------------------------------------------------------
function setSidebarState(open) {
  const sidebar = document.getElementById("appSidebar");
  const small = matchMedia("(max-width: 900px)").matches;
  const expanded = small && open;
  const trigger = document.getElementById("mobileMenuBtn");
  const restoreFocus = !expanded && sidebar.contains(document.activeElement) && small;
  sidebar.classList.toggle("mobile-open",expanded);
  sidebar.inert = small && !expanded;
  document.getElementById("mobileSidebarBackdrop").classList.toggle("open",expanded);
  document.body.classList.toggle("mobile-drawer-open",expanded);
  document.querySelector(".main-wrap").inert = expanded;
  document.getElementById("mobileBottomNav").inert = expanded;
  trigger.setAttribute("aria-expanded",String(expanded));
  if (restoreFocus) trigger.focus();
  if (expanded) sidebar.querySelector(".mobile-sidebar-close").focus();
}

function openMobileSidebar(){ setSidebarState(true); }

function closeMobileSidebar(){ setSidebarState(false); }

function syncBackButton() {
  const btn = document.getElementById("globalBackBtn");
  const lbl = document.getElementById("globalBackLabel");
  if (!btn) return;
  const isHome = STATE.view === "validation";
  btn.disabled = isHome;
  btn.classList.toggle("is-home", isHome);
  if (lbl) lbl.textContent = isHome ? "当前首页" : "返回首页";
  btn.title = isHome ? "当前已在暑期回测大盘首页" : "点击直接返回首页大盘";
}

async function goBack() {
  closeMobileSidebar();
  const drawer = document.getElementById("studentDrawer");
  if (drawer && drawer.classList.contains("open")) {
    closeStudentDrawer();
  }
  if (STATE.view !== "validation") {
    STATE.view = "validation";
    syncNavHighlight();
    renderSidebarPapers();
    renderCurrentView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

function switchWsTab(nextTab) {
  if (STATE.wsTab === nextTab) return;
  STATE.wsTab = nextTab;
  if (nextTab === "manual" && !Object.keys(STATE.draft.scores).length) {
    resetDraftForPaper(STATE.selectedPaperId);
  }
  renderWorkspaceView();
  syncBackButton();
}

function renderSidebarPapers() {
  const box = document.getElementById("sidebarPapers");
  if (!STATE.bootstrap || !box) return;
  const papers = STATE.bootstrap.papers;
  const query = document.getElementById("paperSearch").value.trim().toLowerCase();
  document.getElementById("navPaperCountPill").textContent = `${papers.length} 套`;
  const groups = [["custom", "教研自定义卷"], ["autumn", "12月秋季卷"], ["summer", "暑期回测卷"]];
  box.innerHTML = groups.map(([category, label]) => {
    const group = papers.filter(p => (p.built_in ? p.category : "custom") === category && [p.name,p.subject,p.term,label].join(" ").toLowerCase().includes(query));
    if (!group.length) return "";
    return `<div class="sidebar-group-title"><span>${label}</span><span>${group.length}</span></div>
      <div class="paper-group">${group.map(p => {
        const active = p.id === (STATE.view === "validation" ? STATE.selectedValPaperId : STATE.selectedPaperId);
        const name = p.name.replace(/^2026\.12秋季保分卷·/, "").replace(/^高三(.+)2026暑期期末$/, "$1期末");
        return `<button class="quick-paper-item${active ? " active" : ""}" title="${esc(p.name)}" data-paper="${esc(p.id)}">
          <span>${esc(name)}</span><small>${p.student_count ? `${p.student_count} 人` : ""}</small></button>`;
      }).join("")}</div>`;
  }).join("") || '<div class="rail-empty">没有匹配的试卷</div>';
  box.onclick = event => {
    const paper = event.target.closest("[data-paper]");
    if (paper) quickOpenPaper(paper.dataset.paper);
  };
}

function syncSidebarActive() {
  const box = document.getElementById("sidebarPapers");
  if (!box) return;
  const activeId = STATE.view === "validation" ? STATE.selectedValPaperId : STATE.selectedPaperId;
  box.querySelectorAll("[data-paper]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.paper === activeId);
  });
}

async function quickOpenPaper(paperId) {
  closeMobileSidebar();
  const p = STATE.bootstrap.papers.find((x) => x.id === paperId);
  if (!p) return;
  if (STATE.view === "validation" && p.category === "summer") {
    STATE.selectedValPaperId = paperId;
    STATE.sandboxResult = null;
    syncSidebarActive();
    renderCurrentView();
  } else {
    STATE.selectedPaperId = paperId;
    if (STATE.view === "validation" || STATE.view === "rules") {
      STATE.view = "workspace";
      STATE.wsTab = p.student_count > 0 ? "list" : "manual";
    }
    await ensurePaperLoaded(paperId);
    if (STATE.selectedPaperId !== paperId) return;
    resetDraftForPaper(paperId);
    if (STATE.view === "papers") {
      beginQuestionEdit(STATE.paperCache[paperId].paper);
    }
    syncNavHighlight();
    syncSidebarActive();
    renderCurrentView();
    window.scrollTo(0, 0);
  }
}

function syncNavHighlight() {
  document.querySelectorAll("#mainNav .nav-item").forEach((el) => {
    el.classList.toggle("active", el.dataset.view === STATE.view);
  });
  document.querySelectorAll("#mobileBottomNav .mnav-btn").forEach((el) => {
    el.classList.toggle("active", el.dataset.view === STATE.view);
  });
}

async function switchView(view) {
  closeMobileSidebar();
  STATE.view = view;
  syncNavHighlight();
  syncSidebarActive();
  if (view === "workspace" || view === "papers") {
    await ensurePaperLoaded(STATE.selectedPaperId);
    if (STATE.view !== view) return;
    if (view === "papers") {
      beginQuestionEdit(STATE.paperCache[STATE.selectedPaperId].paper);
    }
  }
  renderCurrentView();
  window.scrollTo(0, 0);
}

function showActionSheet(title, html) {
  const sheet = document.getElementById("actionSheet");
  document.getElementById("sheetTitle").textContent = title;
  document.getElementById("sheetContent").innerHTML = html;
  if (!sheet.open) sheet.showModal();
  sheet.onclick = event => {
    if (event.target === sheet || event.target.closest("a, [data-dismiss-sheet]")) sheet.close();
  };
}

function pageActions() {
  const paper = encodeURIComponent(STATE.selectedPaperId);
  const cc = {label:"导出 CC/CR 对比表", icon:"download", href:"/api/export/cc-cr"};
  const summer = {label:"导出完整验证表", icon:"table", href:"/api/export/summer-validation"};
  const add = {label:"导入 / 更新保分试卷", icon:"plus", action:"openNewPaperModal()"};
  const template = {label:"下载录分模板", icon:"file", href:`/api/export/paper/${paper}?mode=import-template`};
  const cohort = {label:"导出本卷保分表", icon:"download", href:`/api/export/paper/${paper}?mode=cohort`};
  if (STATE.view === "workspace") return [cohort, template, add];
  if (STATE.view === "papers") return [add, {label:"导出空白分析表", icon:"download", href:`/api/export/paper/${paper}?mode=template`}];
  if (STATE.view === "rules") return [cc, summer, {label:"恢复默认校准系数", icon:"rotate", action:"resetOfficialRules()"}];
  return [cc, summer, add];
}

function actionButton(item, className) {
  const label = `${ico(item.icon,16)}<span>${item.label}</span>`;
  return item.href ? `<a class="${className}" href="${esc(baofenApiHref(item.href))}" download>${label}</a>` :
    `<button class="${className}" data-dismiss-sheet onclick="document.getElementById('actionSheet').close();${item.action}">${label}</button>`;
}

function openActionMenu() {
  const actions = pageActions();
  if (typeof window.resetOfflineData === "function") {
    actions.push({label:document.getElementById("offlineResetBtn").textContent, icon:"rotate", action:"resetOfflineData()"});
  }
  const directory=document.querySelector("[data-directory]");
  const planAction={label:"批量生成保分报告",icon:"file",action:"document.querySelector('[data-plan-batch]').click()"};
  const exports=actions.filter(a=>a.href),other=actions.filter(a=>!a.href);
  showActionSheet("导出与更多操作", `<div class="sheet-list">${directory?`<small class="studio-menu-label">高端教学规划交付</small>${actionButton(planAction,"sheet-row")}`:""}<small class="studio-menu-label">Excel 教务数据表</small>${exports.map(a=>actionButton(a,"sheet-row")).join("")}<small class="studio-menu-label">更多操作</small>${other.map(a=>actionButton(a,"sheet-row")).join("")}</div>`);
}

function beginQuestionEdit(paper) {
  STATE.editBase = paper.questions;
  STATE.editQuestions = structuredClone(paper.questions);
}

// A pull may update the database, but must never replace an editor's DOM.
function editingSharedView() {
  return Boolean(document.querySelector("dialog[open], #tagModal.open, #ruleSavedBadge.is-dirty, #mainContent :is(input,textarea,select):focus, #mainContent [aria-busy=true]") ||
    // Keep the selected sheet, mode and completed upload receipt intact while polling.
    STATE.view==="workspace" && (STATE.wsTab==="manual" || STATE.wsTab==="import") ||
    STATE.view==="papers" && JSON.stringify(STATE.editQuestions)!==JSON.stringify(STATE.editBase) ||
    STATE.view==="rules" && [...document.querySelectorAll("#mainContent input")].some(x=>x.type==="checkbox"?x.checked!==x.defaultChecked:x.value!==x.defaultValue) ||
    STATE.sandboxOpen || document.getElementById("impFileInput")?.files?.length);
}
window.baofenEditing=editingSharedView;
async function refreshSharedViews() {
  window.baofenRefreshPending=true;
  if (editingSharedView()) return false;
  window.baofenRefreshPending=false;
  const id = STATE.selectedPaperId, view = STATE.view;
  const inputOpen = document.querySelector("#mainContent dialog[open], #tagModal.open") ||
    [...document.querySelectorAll("#mainContent input[type=number]:focus, #mainContent input[type=file]")].some(el =>
      el.type === "file" ? el.files?.length : el.value !== el.defaultValue);
  const editingQuestions = view === "papers" && JSON.stringify(STATE.editQuestions) !== JSON.stringify(STATE.editBase);
  const manual = view === "workspace" && STATE.wsTab === "manual";
  const editingStudent = manual && JSON.stringify(STATE.draft) !== STATE.draftBaseline;
  const preserve = Boolean(inputOpen || editingQuestions || editingStudent);
  await fetchBootstrap(preserve);
  if (editingSharedView()) {window.baofenRefreshPending=true;return false;}
  const deletedDraft = view === STATE.view && id === STATE.selectedPaperId && preserve &&
    !STATE.bootstrap.papers.some(p => p.id === id);
  if (deletedDraft) {
    toast("这张试卷已被删除，当前输入已保留。请复制需要的内容后切换试卷");
  } else if (["workspace", "papers"].includes(STATE.view)) {
    const selected = STATE.selectedPaperId, currentView = STATE.view;
    const latest = await ensurePaperLoaded(selected, true);
    if (editingSharedView()) {window.baofenRefreshPending=true;return false;}
    if (selected === STATE.selectedPaperId && currentView === STATE.view) {
      if (currentView === "papers" && !preserve) beginQuestionEdit(latest.paper);
      if (manual && !preserve && STATE.draft.id) {
        const row = latest.students.find(s => s.id === STATE.draft.id);
        resetDraftForPaper(selected, row);
      } else if (manual && !preserve) STATE.draftQuestions = latest.paper.questions;
      if (!inputOpen && !editingStudent) renderCurrentView();
    }
  } else if (!inputOpen) renderCurrentView();
  const open = diagnosis;
  if (open) {
    const exists = STATE.bootstrap.papers.some(p => p.id === open.paper.id);
    const data = exists ? await ensurePaperLoaded(open.paper.id) : null;
    if (diagnosis === open) {
      const row = data?.cohort.results.find(r => r.student_id === open.row.student_id);
      if (row) {
        const inner = document.getElementById("studentDrawerInner");
        const editingActual = inner?.querySelector("#diagnosisActualInput") && (
          document.activeElement === inner.querySelector("#diagnosisActualInput") ||
          inner.querySelector("#diagnosisActualConfirmBtn")?.disabled ||
          document.querySelector("dialog[open]")
        );
        diagnosis = {paper: data.paper, row, sandbox: false};
        if (inner && !editingActual) {
          const position = inner.scrollTop;
          inner.innerHTML = diagnosisReport(diagnosis);
          inner.scrollTop = position;
        }
      } else closeStudentDrawer();
    }
  }
  await window.PlanStudio?.refresh?.();
  return !deletedDraft;
}

async function refreshSharedState() {
  if (typeof window.syncFromCloud === "function") return window.syncFromCloud(true);
  try {
    if (await refreshSharedViews()) toast("已读取本机最新数据");
  } catch (err) { toast(err.message); }
}

function renderCurrentView() {
  syncBackButton();
  const views = {
    validation: ["暑期回测", renderValidationView],
    workspace: ["保分录分", renderWorkspaceView],
    papers: ["试卷细目", renderPaperEditorView],
    rules: ["回收规则与导出", renderRulesView],
  };
  const [title, render] = views[STATE.view];
  document.getElementById("topbarTitle").textContent = title;
  document.getElementById("topbarSubtitle").textContent = "";
  document.getElementById("topbarActions").innerHTML = actionButton(pageActions()[0], "btn btn-primary");
  document.body.dataset.view = STATE.view;
  render();
}

function openValidationNotes() {
  const v = currentValidation();
  const c = v.contract_summary;
  const english = v.subject === "英语" && v.full_mark === 140;
  const paragraphs = c ? [
    `本卷共 ${v.student_count} 人录分，其中 ${c.matched_count} 人有可比较的实际目标。${c.no_guarantee_count ? `另有 ${c.no_guarantee_count} 人的实际目标标为“不保分”。` : ""}`,
    `AI保分与实际保分平均相差 ${c.mae} 分，整体${formatBiasPlain(c.bias)}。${(100*c.within_3_rate).toFixed(1)}% 的学生相差 3 分以内，${(100*c.within_5_rate).toFixed(1)}% 相差 5 分以内。`,
    "图中每个圆点代表一名学生。虚线上方表示 AI保分偏高，下方表示 AI保分偏低。轻点圆点可查看个人诊断。"
  ] : [`本卷已录 ${v.student_count} 人，试卷均分 ${v.avg_current}，AI保分均分 ${v.avg_final}。目前还没有可作数值比较的实际目标。`, "图中每个圆点表示一名学生的试卷得分和 AI保分。导入实际保分后，即可查看两者相差多少。"];
  if (english) paragraphs.push("英语卷面满分 140 分。折算口语＝卷面得分 ÷ 140 × 10，最终 AI保分上限为 150 分。");
  showActionSheet(`${v.subject} · 验证说明`, paragraphs.map(p=>`<p class="sheet-prose">${esc(p)}</p>`).join(""));
}

function currentValidation() {
  const vals = STATE.bootstrap.summer_validation;
  const v = vals.find(item=>item.id === STATE.selectedValPaperId) || vals[0];
  return v && STATE.sandboxResult?.paper_id === v.id ? {...v, ...STATE.sandboxResult} : v;
}

async function enterScores(paperId) {
  const p = await ensurePaperLoaded(paperId);
  if (!p) return;
  STATE.selectedPaperId = paperId;
  STATE.view = "workspace";
  STATE.wsTab = "manual";
  resetDraftForPaper(paperId);
  closeMobileSidebar();
  syncNavHighlight();
  renderSidebarPapers();
  renderCurrentView();
  window.scrollTo(0,0);
}

function openAutumnPicker() {
  const papers = STATE.bootstrap.papers.filter(p => p.built_in && p.category === "autumn");
  showActionSheet("12月秋季保分卷",`<div class="sheet-list">${papers.map(p=>`<button class="sheet-row" data-paper="${esc(p.id)}" data-dismiss-sheet>${ico("file",16)} ${esc(p.name.replace(/^2026\.12秋季保分卷·/,""))}</button>`).join("")}</div>`);
  document.querySelectorAll("#sheetContent [data-paper]").forEach(btn=>btn.onclick=()=>enterScores(btn.dataset.paper));
}

function renderValidationView() {
  const root = document.getElementById("mainContent");
  const vals = STATE.bootstrap.summer_validation;
  const v = currentValidation();
  if (!v) { root.textContent="暂无暑期回测试卷"; return; }
  STATE.selectedValPaperId = v.id;
  const cs = v.contract_summary;
  const subjects = ["语文","数学","英语","物理","化学"];
  const autumn = STATE.bootstrap.papers.filter(p=>p.built_in && p.category==="autumn");
  const matched = Boolean(cs);
  const numbers = [
    ["试卷均分", v.avg_current, "分"],
    ["AI推荐保分均分", v.avg_final, "分"],
    matched ? ["相差5分以内占比", (cs.within_5_rate*100).toFixed(1), "%"] : ["平均提分", v.avg_gain, "分"]
  ];
  const summary = matched ? `平均相差 ${cs.mae} 分 · 整体${formatBiasPlain(cs.bias)}` : `已录 ${v.student_count} 人 · 暂缺实际保分`;
  const segmented = subjects.map(subj=>{
    const p = subj === v.subject ? v : vals.find(x=>x.subject===subj);
    return `<button type="button" data-val-paper="${esc(p?.id || "")}" aria-pressed="${subj===v.subject}" ${p?"":"disabled"}>${subj}</button>`;
  }).join("");
  let distribution;
  if (matched) distribution=renderErrorHistSVG(v.results);
  else {
    const dist = v.grade_distribution && Object.keys(v.grade_distribution).length ? ["A","B+","B","B-","不保分"].map(g=>[g,v.grade_distribution[g]||0]) : Object.entries(v.band_distribution || {});
    distribution = `<div class="home-distribution">${dist.map(([key,n])=>`<div><span>${esc(key)}</span><i><b style="width:${100*n/Math.max(1,v.student_count)}%"></b></i><span>${n} 人</span></div>`).join("")}</div>
    <details class="tier-disclosure"><summary>试卷四档分值</summary>${Object.entries(v.tier_full || {}).map(([k,n])=>`<p>${tierShort(k)} <b>${n} 分</b></p>`).join("")}</details>`;
  }
  const activeSandbox = STATE.sandboxResult?.paper_id === v.id;
  root.innerHTML = `
    <section class="overview" aria-label="暑期保分验证">
      <div class="overview-heading"><div><p class="term-label">2026 暑期 · ${v.student_count} 人次</p>
        <h2>保分验证</h2></div>
        <div class="subject-switch" role="group" aria-label="选择回测学科" style="--subject-index:${subjects.indexOf(v.subject)}"><i class="seg-slider" aria-hidden="true"></i>${segmented}</div>
      </div>
      <div class="score-overview">${numbers.map(([label,value,unit])=>`<div><span>${label}</span><strong>${value}<small>${unit}</small></strong></div>`).join("")}</div>
      <div class="overview-note"><span><i></i>${summary}</span><button onclick="openValidationNotes()">查看验证说明 ›</button></div>
    </section>
    ${STATE.sandboxOpen ? renderSandboxPanel(v.subject,v.id) : ""}
    <div class="overview-charts">
      <section class="card"><div class="chart-heading"><div><h3>${matched?"AI保分与实际保分":"试卷得分与AI保分"}</h3>
      <p>${esc(v.subject)} · ${matched?`${cs.matched_count} 位有实际目标的学生`:`${v.student_count} 位学生`} ${activeSandbox?" · 沙盒试算":""}</p></div>
      <button class="subtle-button" onclick="toggleSandbox()">${ico("sliders",14)}${STATE.sandboxOpen?"收起沙盒":"调参"}</button></div>
      <div class="chart-box">${matched?renderContractScatterSVG(v.results,v.final_full_mark||v.full_mark,v.subject):renderScoreGainScatterSVG(v.results,v.full_mark,v.subject,activeSandbox && STATE.sandboxRules ? STATE.sandboxRules : STATE.rules)}</div></section>
      <section class="card"><div class="chart-heading"><div><h3>${matched?"AI保分偏高 / 偏低":"保分分布"}</h3><p>${matched?"按与实际目标的分差统计人数":`卷面满分 ${v.full_mark} 分`}</p></div>${matched?"":`<button class="subtle-button" onclick="jumpToImportContract(STATE.selectedValPaperId)">导入实际保分</button>`}</div>${distribution}</section>
    </div>
    <section class="autumn-shortcuts"><button class="autumn-title" onclick="openAutumnPicker()">${ico("file",17)} <span>12月秋季保分卷</span> <small>${autumn.length} 套可录分 ›</small></button>
      <div>${["语文","数学","物理","化学"].map(s=>{const p=autumn.find(p=>p.subject===s);return p?`<button data-enter-scores="${esc(p.id)}">${s}</button>`:"";}).join("")}<button class="add-autumn" onclick="openNewPaperModal()">导入新保分卷</button></div>
    </section>
    ${renderStudentDirectory(v, v.results, "validation")}`;
  root.querySelector(".subject-switch").onclick = event=>{
    const btn = event.target.closest("[data-val-paper]");
    if (!btn || !btn.dataset.valPaper || btn.dataset.valPaper===v.id) return;
    const oldIndex = subjects.indexOf(v.subject);
    selectValidationSubject(btn.dataset.valPaper);
    const next = root.querySelector(".subject-switch");
    const active = next.querySelector('[aria-pressed="true"]');
    active.focus({preventScroll:true});
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches && active.animate) {
      const newIndex = subjects.indexOf(active.textContent);
      next.querySelector(".seg-slider")?.animate([{transform:`translateX(${oldIndex * 100}%)`},{transform:`translateX(${newIndex * 100}%)`}],{duration:210,easing:"ease-out"});
    }
  };
  root.querySelectorAll("[data-enter-scores]").forEach(b=>b.onclick=()=>enterScores(b.dataset.enterScores));
}

function selectValidationSubject(paperId) {
  STATE.selectedValPaperId = paperId;
  STATE.sandboxResult = null;
  STATE.sandboxOpen = false;
  renderSidebarPapers();
  renderValidationView();
}

function toggleSandbox() {
  STATE.sandboxOpen = !STATE.sandboxOpen;
  if (STATE.sandboxOpen) {
    STATE.sandboxRules = JSON.parse(JSON.stringify(STATE.rules));
  } else {
    STATE.sandboxResult = null;
  }
  renderValidationView();
}

function renderSandboxPanel(subject, paperId) {
  const sRule = (STATE.sandboxRules || STATE.rules)[subject];
  return `
    <div class="sandbox-panel">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
        <div>
          <div style="font-weight:700;color:var(--amber);font-size:14px;display:flex;align-items:center;gap:6px;">${ico("sliders", 14)} ${esc(subject)} · 回收比例调参沙盒</div>
          <div class="text-sub" style="font-size:12px;margin-top:2px;">选择预设即可比较本卷结果。手调比例后点“沙盒实时重算”，确认后可应用为正式规则。</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-sm btn-primary" onclick="runSandbox('${paperId}')">${ico("play", 12)} 沙盒实时重算</button>
          <button class="btn btn-sm btn-emerald" onclick="applySandboxAsOfficial('${paperId}')">${ico("check", 13)} 应用为正式规则</button>
        </div>
      </div>
      ${RulePresets.selector("sandbox",STATE.sandboxRules || STATE.rules,subject)}
      <div class="sandbox-grid">
        ${sRule.bands
          .map(
            (b, bi) => `
          <div class="sandbox-band-card">
            <div class="sandbox-band-title">区间：${esc(b.label)}</div>
            ${["①", "②", "③", "④"]
              .map(
                (c) => `
              <div class="sandbox-rate-row">
                <span class="tier-badge ${tierClass(c)}">${c}档比例</span>
                <input type="number" step="0.01" min="0" max="1" value="${b.rates[c]}" onchange="updateSandboxRate('${subject}',${bi},'${c}',this.value)" />
              </div>`
              )
              .join("")}
          </div>`
          )
          .join("")}
      </div>
    </div>
  `;
}

function updateSandboxRate(subject, bandIdx, tier, val) {
  const num = Math.max(0, Math.min(1, parseFloat(val) || 0));
  STATE.sandboxRules[subject].bands[bandIdx].rates[tier] = num;
  const choices=document.querySelector('[data-rule-scope="sandbox"]');
  if(choices)choices.outerHTML=RulePresets.selector("sandbox",STATE.sandboxRules,subject);
}

async function runSandbox(paperId) {
  const requestRules=JSON.stringify(STATE.sandboxRules);
  const res = await fetch("/api/sandbox/evaluate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rules: STATE.sandboxRules, paper_id: paperId }),
  });
  if (!res.ok) return toast("沙盒试算失败");
  const result=await res.json();
  if(!STATE.sandboxOpen || STATE.view!=="validation" || STATE.selectedValPaperId!==paperId || requestRules!==JSON.stringify(STATE.sandboxRules))return;
  STATE.sandboxResult=result;
  toast("沙盒重算完成，图表与明细已同步更新");
  renderValidationView();
}

async function applySandboxAsOfficial(paperId) {
  if (RulePresets.isLocked()) {
    toast("当前已开启组长锁定，请前往「回收规则与导出」由管理员解锁后再保存", "warn");
    return;
  }
  if (!STATE.sandboxRules || STATE.sandboxApplying) return;
  STATE.sandboxApplying = true;
  const unlock = lockControls('button[onclick*="applySandboxAsOfficial"]', "应用中…");
  try {
    const res = await Management.ruleRequest("/api/rules", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(STATE.sandboxRules),
    });
    if (!res.ok) return toast((await res.json().catch(() => ({}))).detail || "保存规则失败", "error");
    STATE.sandboxResult = null;
    STATE.sandboxOpen = false;
    STATE.sandboxRules = null;
    STATE.paperCache = {};
    STATE.lastRuleSavedAt = new Date().toLocaleTimeString("zh-CN", { hour12: false });
    STATE.lastRuleSavedMsg = "沙盒调参已应用为正式规则";
    await fetchBootstrap();
    toast("已将新回收比例保存为正式规则并重算全部数据", "success");
    if (STATE.view === "validation") renderValidationView();
  } catch (err) {
    toast(err.message || "应用失败，请检查同步状态后重试", "error");
  } finally {
    STATE.sandboxApplying = false;
    unlock();
  }
}

async function jumpToImportContract(paperId) {
  STATE.selectedPaperId = paperId;
  STATE.view = "workspace";
  STATE.wsTab = "import";
  await ensurePaperLoaded(paperId);
  syncNavHighlight();
  renderSidebarPapers();
  renderCurrentView();
}

// ===========================================================================
// VIEW 2: 保分测算与录分工作台
// ===========================================================================
function resetDraftForPaper(paperId, existingStudent = null) {
  const cached = STATE.paperCache[paperId];
  const scores = {};
  if (cached && existingStudent) {
    cached.paper.questions.forEach((q, index) => {
      const source = existingStudent.scores || {};
      for(const child of q.sub_questions||[]){
        const n=source[child.id];
        if(n!=null && String(n).trim()!=="" && Number.isFinite(Number(n)))scores[child.id]=Math.min(child.score,Math.max(0,Number(n)));
      }
      const value = ScoreEngine.rawQuestionScore(q, index, source);
      if ((q.sub_questions||[]).some(c=>scores[c.id]!=null) || (value !== undefined && value !== "")) scores[q.id] = ScoreEngine.questionScore(q, index, source);
    });
  }
  if (existingStudent) {
    STATE.draft = {
      id: existingStudent.id,
      name: existingStudent.name,
      class_type: existingStudent.class_type || "",
      class_name: existingStudent.class_name || "",
      contract_score: existingStudent.contract_score ?? "",
      scores,
    };
  } else {
    STATE.draft = {
      id: null,
      name: "",
      class_type: "领航",
      class_name: "",
      contract_score: "",
      scores,
    };
  }
  STATE.draftBaseline = JSON.stringify(STATE.draft);
  STATE.draftSource = existingStudent;
  STATE.draftQuestions = cached?.paper.questions;
}

const PaperPicker = (()=>{
  const order = ["语文","数学","英语","物理","化学"];
  const last = new Map();
  function remember(paper) { last.set(paper.subject,paper.id); }
  function list(subject) {
    return STATE.bootstrap.papers.filter(p=>p.subject===subject).sort((a,b)=>{
      const priority=p=>p.id.startsWith("summer_")?2:p.id.startsWith("autumn_")?1:0;
      return priority(a)-priority(b);
    });
  }
  function subjects(active) {
    return `<div class="picker-subjects" role="group" aria-label="按学科选卷">${order.map((s,i)=>{
      const count=list(s).length;
      return `<button type="button" data-pick-subject="${s}" aria-pressed="${s===active}" ${count?"":"disabled"}><i class="subject-dot dot-${i}"></i>${s}<small>${count}</small></button>`;
    }).join("")}</div>`;
  }
  function cards(subject) {
    return list(subject).map(p=>{
      const summer=p.id.startsWith("summer_"), autumn=p.id.startsWith("autumn_");
      const name=summer?`暑期${p.subject}期末`:p.name.replace(/^2026\.12秋季保分卷·/,"");
      const selected=p.id===STATE.selectedPaperId;
      return `<button type="button" class="picker-card" data-select-paper="${esc(p.id)}" aria-pressed="${selected}">
        <span class="paper-season">${summer?"暑期回测":autumn?"12月保分":"自定义卷"} ${selected?ico("check",14):""}</span>
        <strong>${esc(name)}</strong><small>${p.question_count} 题 · ${p.full_mark} 分 · 已录 ${p.student_count} 人</small></button>`;
    }).join("");
  }
  function sheet(subject) {
    showActionSheet("选择试卷",`<div data-picker-mobile>${subjects(subject)}<div class="picker-cards">${cards(subject)}</div>
      <button type="button" class="btn btn-primary" data-picker-import>${ico("plus",15)} 导入 / 更新保分试卷</button></div>`);
  }
  function openMobile() {
    sheet(STATE.bootstrap.papers.find(p=>p.id===STATE.selectedPaperId)?.subject||"物理");
  }
  document.addEventListener("click", async event=>{
    const root=event.target.closest(".paper-workbench,[data-picker-mobile]");
    if (!root) return;
    const subject=event.target.closest("[data-pick-subject]")?.dataset.pickSubject;
    const mobile=root.hasAttribute("data-picker-mobile");
    if (event.target.closest("[data-picker-import]")) {
      root.closest("dialog")?.close();
      return openNewPaperModal();
    }
    if (subject && mobile) return sheet(subject);
    let id=event.target.closest("[data-select-paper]")?.dataset.selectPaper;
    if (subject) {
      const options=list(subject);
      id=options.find(p=>last.get(subject)===p.id)?.id||options[0]?.id;
    }
    if (!id) return;
    if (mobile) root.closest("dialog")?.close();
    if (id===STATE.selectedPaperId) return;
    try { await (STATE.view==="papers"?selectEditorPaper:selectWorkspacePaper)(id); }
    catch (e) { toast(e.message); }
  });
  return {remember,subjects,cards,openMobile};
})();

function renderPaperPickerBar(onPickFnName) {
  const papers = STATE.bootstrap.papers;
  const current = papers.find(p=>p.id===STATE.selectedPaperId);
  if (!current) return "";
  PaperPicker.remember(current);
  return `<section class="paper-workbench" aria-label="选择试卷" data-picker-view="${onPickFnName === "selectEditorPaper" ? "papers" : "workspace"}">
    <div class="picker-desktop">
      <div class="picker-heading"><div><span class="picker-caption">试卷库</span><h2>选择测评试卷</h2></div>
      <button class="btn btn-primary" type="button" onclick="openNewPaperModal()">${ico("plus",15)} 导入 / 更新保分试卷</button></div>
      ${PaperPicker.subjects(current.subject)}
      <div class="picker-cards">${PaperPicker.cards(current.subject)}</div>
    </div>
    <button class="picker-mobile" type="button" onclick="PaperPicker.openMobile()">${ico("file",18)}
      <span><small>当前试卷</small><b>${esc(current.name)}</b></span><i aria-hidden="true">⌄</i></button></section>`;
}

async function selectWorkspacePaper(paperId) {
  STATE.selectedPaperId = paperId;
  await ensurePaperLoaded(paperId);
  if (STATE.selectedPaperId !== paperId) return;
  resetDraftForPaper(paperId);
  renderSidebarPapers();
  renderCurrentView();
}

function renderWorkspaceView() {
  const root = document.getElementById("mainContent");
  const data = STATE.paperCache[STATE.selectedPaperId];
  if (!data) return;
  const { paper, cohort } = data;

  let bodyHtml = "";
  if (STATE.wsTab === "list") {
    bodyHtml = renderWsListTab(paper, cohort);
  } else if (STATE.wsTab === "manual") {
    bodyHtml = renderWsManualTab(paper);
  } else {
    bodyHtml = renderWsImportTab(paper);
  }

  root.innerHTML = `
    ${renderPaperPickerBar("selectWorkspacePaper")}

    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:14px;">
      <div class="subtabs workspace-tabs" style="margin-bottom:0;">
        <button class="subtab ${STATE.wsTab === "list" ? "active" : ""}" onclick="switchWsTab('list')">${ico("table", 13)} 全班总表 (${cohort.student_count})</button>
        <button class="subtab ${STATE.wsTab === "manual" ? "active" : ""}" onclick="switchWsTab('manual')">${ico("edit", 13)} 逐题录分</button>
        <button class="subtab ${STATE.wsTab === "import" ? "active" : ""}" onclick="switchWsTab('import')">${ico("upload", 13)} 批量导入</button>
      </div>
      <div class="text-sub" style="font-size:12.5px;">
        学科：<b style="color:var(--text-main);">${esc(paper.subject)}</b> · 满分 <b style="color:var(--text-main);">${paper.full_mark}</b> · 共 <b style="color:var(--text-main);">${paper.questions.length}</b> 计分项 ·
        <span class="inline-link" onclick="switchView('papers')">查看或编辑题目标签 →</span>
      </div>
    </div>

    ${bodyHtml}
  `;

  if (STATE.wsTab === "manual") {
    refreshLiveDraftPanel();
  }
}

function renderWsListTab(paper, cohort) {
  if (!cohort.results.length) {
    return `
      <div class="card" style="text-align:center;padding:52px 24px;">
        <div class="dropzone-icon" style="margin-bottom:12px;">${ico("file", 20)}</div>
        <h3 style="font-size:16.5px;margin-bottom:8px;">《${esc(paper.name)}》已就绪，暂未录入学生成绩</h3>
        <p class="text-muted" style="font-size:13px;max-width:520px;margin:0 auto 20px;line-height:1.65;">
          本试卷共 ${paper.questions.length} 道计分小题（满分 ${paper.full_mark} 分），已完成官方四级知识点与①②③④难度档标注。您可以手动录入单名学生小分实时试算，或下载本卷模板批量导入全班成绩。
        </p>
        <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
          <button class="btn btn-primary" onclick="switchWsTab('manual')">${ico("edit", 13)} 逐题录分</button>
          <button class="btn btn-amber" onclick="switchWsTab('import')">${ico("upload", 13)} 上传 Excel 批量导入</button>
          <a class="btn" href="${baofenApiHref(`/api/export/paper/${encodeURIComponent(paper.id)}?mode=import-template`)}" download>${ico("download", 13)} 下载导入模板</a>
        </div>
      </div>
    `;
  }

  return `
    <div class="cohort-metrics">
      ${[["实测学生", cohort.student_count, "人"], ["卷面均分", cohort.avg_current, "分"],
        ["平均回收", cohort.avg_recovered, "分"], ["AI保分均分", cohort.avg_final, "分"]]
        .map(([label, value, unit]) => `<div><span>${label}</span><b>${value}<small>${unit}</small></b></div>`).join("")}
    </div>
    ${renderStudentDirectory(paper, cohort.results, "workspace")}
  `;
}

function renderWsManualTab(paper) {
  const groups = new Map();
  for (const q of paper.questions) {
    const section = q.section || q.module || "综合";
    if (!groups.has(section)) groups.set(section, []);
    groups.get(section).push(q);
  }
  const mobile = matchMedia("(max-width: 768px)").matches;
  const draft = STATE.draft;
  return `
    <div class="entry-layout">
      <div>
        <section class="card entry-meta">
          <div class="entry-heading">
            <h2>${draft.id ? "编辑学生小分" : "学生信息"}</h2>
            <details class="entry-presets"><summary>快捷填分</summary><div>
              <button type="button" onclick="fillDraftPreset('full')">全卷满分</button>
              <button type="button" onclick="fillDraftPreset('demo')">示例分数</button>
              <button type="button" onclick="fillDraftPreset('zero')">全部填零</button>
            </div></details>
          </div>
          <div class="student-meta-grid">
            <div class="field"><label for="draftName">学员姓名</label><input class="input" id="draftName" onkeydown="startScoreEntry(event)" placeholder="必填" value="${esc(draft.name)}" oninput="STATE.draft.name=this.value" /></div>
            <div class="field"><label for="draftClassType">班型</label>
              <select class="input" id="draftClassType" onchange="STATE.draft.class_type=this.value">
                ${["卓越", "领航", "腾飞", "乘风", "修远", "非在读", ""].map(ct => `<option value="${ct}" ${ct === draft.class_type ? "selected" : ""}>${ct || "其他"}</option>`).join("")}
              </select>
            </div>
            <div class="field"><label for="draftClassName">所在班级</label><input class="input" id="draftClassName" onkeydown="startScoreEntry(event)" placeholder="选填" value="${esc(draft.class_name)}" oninput="STATE.draft.class_name=this.value" /></div>
            <div class="field"><label for="draftContract">实际保分目标</label><input class="input" id="draftContract" onkeydown="startScoreEntry(event)" placeholder="选填" value="${esc(draft.contract_score)}" oninput="STATE.draft.contract_score=this.value;refreshLiveDraftPanel()" /></div>
          </div>
        </section>
        <div class="entry-group-heading"><h2>逐题录分</h2><span><span class="entry-key-hint">点题卡录分 · 空格填 0 · 方向键移格 · 回车下一题 · F 满分　</span>空题按 0 分测算</span></div>
        ${entryFilterBar()}
        ${Array.from(groups, ([section, qs], index) => {
          const full = qs.reduce((sum, q) => sum + Number(q.score), 0);
          return `<details class="section-block entry-group" data-full="${full}" ${!mobile || index === 0 ? "open" : ""}>
            <summary class="section-block-hdr"><strong>${esc(section)}</strong><span class="entry-group-meta"><span class="entry-tier-counts">${entryTierCounts(qs.flatMap(q=>q.sub_questions?.length?q.sub_questions:[q]))}</span><span class="entry-progress num"></span></span></summary>
            <div class="q-grid" onmousedown="focusScoreCard(event)" onclick="focusScoreCard(event)">${qs.map(q => {
              const value = draft.scores[q.id] ?? "";
              return `<div class="q-card tone-${ENTRY_TIERS.indexOf(normTier(q.difficulty)) + 1}" data-tier="${normTier(q.difficulty)}" data-sub-tiers="${(q.sub_questions||[]).map(c=>c.difficulty).join("")}" data-id="${esc(q.id)}">
                <div class="q-card-top"><label class="q-no" for="qin_${esc(q.id)}">第 ${esc(q.exam_qno||q.qno)} 题 <small>/ ${Number(q.score)} 分</small></label>
                  <span class="entry-tools"><span class="entry-tier">${q.sub_questions?.length?"按小题分档":tierShort(q.difficulty)}</span><button type="button" class="question-detail" onclick="showQuestionPreview(this)" aria-label="第 ${esc(q.qno)} 题详情" aria-haspopup="dialog"><svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.25" aria-hidden="true"><path d="M2 3.5c2-.8 4-.5 6 .8 2-1.3 4-1.6 6-.8v9c-2-.7-4-.4-6 .8-2-1.2-4-1.5-6-.8zM8 4.3v8.8"/></svg><span>详情</span></button></span></div>
                <div class="q-tag-text" title="${esc(q.tag)}">${esc(q.tag)}</div>
                <div class="q-input-row">
                  <input class="q-score-input num" type="text" inputmode="decimal" enterkeyhint="next" autocomplete="off" id="qin_${esc(q.id)}" data-id="${esc(q.id)}" data-full="${Number(q.score)}" value="${esc(value)}" placeholder="—" onfocus="this.select()" onkeydown="onDraftKey(event,this)" oninput="onDraftScoreChange(this)" onblur="commitDraftScore(this,event.relatedTarget)" />
                  <div class="q-quick-btns" aria-label="快捷打分">${[[q.score, "满"], [Number(q.score) / 2, "半"], [0, "0"]].map(([v, label]) => `<button type="button" class="q-qbtn" data-score="${Number(v)}" onclick="setDraftQ(this)" aria-label="第 ${esc(q.qno)} 题得 ${Number(v)} 分">${label}</button>`).join("")}</div>
                </div>
                ${SplitQuestions.entry(q)}
              </div>`;
            }).join("")}</div>
          </details>`;
        }).join("")}
      </div>
      <aside class="entry-sticky" id="liveDraftPanel" aria-label="实时保分测算"></aside>
      <div class="entry-live-pill">
        <button type="button" class="entry-live-values" id="entryLiveValues" aria-label="查看实时保分四档拆解" aria-haspopup="dialog" onclick="openEntrySheet()"></button>
        <button type="button" class="entry-live-save" onclick="saveDraftStudent(false)">保存</button>
      </div>
      ${questionPreviewDialog()}
      <dialog id="entrySheet" class="entry-sheet" aria-labelledby="entrySheetTitle" onclick="if(event.target===this)this.close()">
        <div class="entry-sheet-body"><header><h2 id="entrySheetTitle">实时保分拆解</h2><button type="button" autofocus onclick="this.closest('dialog').close()">完成</button></header><div id="entrySheetResult"></div></div>
      </dialog>
    </div>`;
}

function updateEntryGroup(group) {
  const inputs = Array.from(group.querySelectorAll(".q-score-input"));
  let count = 0, total = 0;
  for (const input of inputs) {
    const card=input.closest(".q-card");
    if(card.querySelector(".split-entry")){const q=STATE.paperCache[STATE.selectedPaperId].paper.questions.find(q=>q.id===input.dataset.id);SplitQuestions.refresh(card,q);}
    const value = STATE.draft.scores[input.dataset.id];
    const entered = value !== undefined;
    if (entered) {
      count++;
      total += value;
    }
    input.closest(".q-card").dataset.entered = String(entered);
    input.closest(".q-card").querySelectorAll(".q-qbtn").forEach(button => {
      button.setAttribute("aria-pressed", String(entered && Number(button.dataset.score) === value));
    });
  }
  group.querySelector(".entry-progress").textContent = `${count}/${inputs.length} 题 · ${Number(total.toFixed(6))}/${group.dataset.full} 分`;
  group.dataset.complete = String(count === inputs.length);
}

let _livePanelRaf = 0;
function scheduleLiveDraftPanel() {
  if (_livePanelRaf) return;
  _livePanelRaf = requestAnimationFrame(() => {
    _livePanelRaf = 0;
    refreshLiveDraftPanel();
  });
}

function updateSingleEntryCard(input, group) {
  const card = input.closest(".q-card");
  if (card) {
    if (card.querySelector(".split-entry")) {
      const q = STATE.paperCache[STATE.selectedPaperId]?.paper?.questions.find(q => q.id === input.dataset.id);
      if (q) SplitQuestions.refresh(card, q);
    }
    const value = STATE.draft.scores[input.dataset.id];
    const entered = value !== undefined;
    card.dataset.entered = String(entered);
    card.querySelectorAll(".q-qbtn").forEach(button => {
      button.setAttribute("aria-pressed", String(entered && Number(button.dataset.score) === value));
    });
  }
  // Fast progress counter update without touching sibling cards
  const inputs = group.querySelectorAll(".q-score-input");
  let count = 0, total = 0;
  for (let i = 0; i < inputs.length; i++) {
    const v = STATE.draft.scores[inputs[i].dataset.id];
    if (v !== undefined) { count++; total += v; }
  }
  const prog = group.querySelector(".entry-progress");
  if (prog) prog.textContent = `${count}/${inputs.length} 题 · ${Number(total.toFixed(6))}/${group.dataset.full} 分`;
  group.dataset.complete = String(count === inputs.length);
}

// Keep the current group open until focus moves to the intended field.
// Otherwise a blur can collapse the group before a click reaches its card.
function focusScoreCard(event) {
  if (event.button !== 0 || event.defaultPrevented) return;
  const target = event.target;
  if (target.closest("button, a, summary, select, textarea, input:not([readonly]), [contenteditable]")) return;
  const card = target.closest(".sub-entry, .q-card");
  if (!card) return;
  if (event.type === "mousedown") {
    event.preventDefault();
    return;
  }
  let input = card.querySelector(".q-score-input, .sub-entry-input");
  if (input?.readOnly) {
    const split = card.querySelector(".split-entry");
    if (!split) return;
    split.open = true;
    const children = [...split.querySelectorAll(".sub-entry:not([hidden]) .sub-entry-input:not(:disabled)")];
    input = children.find(el => !el.value.trim()) || children[0];
  }
  if (!input || input.disabled) return;
  event.preventDefault();
  input.focus();
  input.select();
}

function normalizeEntryScore(input) {
  const raw = input.value.trim();
  // Leave partial decimals like "0." alone while typing.
  if (raw && Number.isFinite(+raw) && +raw > +input.dataset.full) input.value = input.dataset.full;
}

function stepScore(event,input) {
  if (event.isComposing || event.keyCode === 229 || event.metaKey || event.ctrlKey) return false;
  if (event.altKey) {
    const split=input.closest(".q-card").querySelector(".split-entry");
    if (event.key !== "ArrowDown" || !split || !input.matches(".q-score-input")) return false;
    event.preventDefault();
    split.open=true;
    split.querySelector(".sub-entry:not([hidden]) input")?.focus();
    return true;
  }
  const key = event.key;
  if (key === " " || key === "Spacebar") {
    event.preventDefault();
    if (!input.readOnly && !event.repeat) {
      input.value = "0";
      input.dispatchEvent(new Event("input", {bubbles:true}));
      input.select();
    }
    return true;
  }
  if (!["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Enter"].includes(key)) return false;
  event.preventDefault();
  if (input.validity.customError) { input.reportValidity(); return true; }
  const backward = key === "ArrowLeft" || key === "ArrowUp" || (key === "Enter" && event.shiftKey);
  const vertical = key === "ArrowUp" || key === "ArrowDown";
  const layout = input.closest(".entry-layout");
  const fromChild = input.matches(".sub-entry-input");
  const precise = fromChild || (!input.closest(".q-card").querySelector(".split-entry") && layout.dataset.childWalk === "true");
  layout.dataset.childWalk = String(precise);
  const fields = [];
  for (const card of layout.querySelectorAll(".entry-group:not([hidden]) .q-card:not([hidden])")) {
    const parent = card.querySelector(".q-score-input");
    const split = card.querySelector(".split-entry");
    const detailed = split && (split.open || parent.readOnly || (precise && parent.value === ""));
    if (parent === input || (!parent.readOnly && !detailed)) fields.push(parent);
    if (detailed) fields.push(...split.querySelectorAll(".sub-entry:not([hidden]) .sub-entry-input:not(:disabled)"));
  }
  const pos = fields.indexOf(input);
  if (pos < 0) return true;
  const direction = backward ? -1 : 1;
  let next = fields[pos + direction];
  if (vertical) {
    // Use rendered rows, not a fixed desktop column count. Cross section
    // boundaries in question order, including still collapsed sections.
    const grid = input.closest(".sub-entry-grid,.q-grid");
    const cell = el => el.closest(".sub-entry,.q-card").getBoundingClientRect();
    const start = cell(input);
    let rowY, distance = Infinity;
    for (let i=pos+direction; fields[i]; i+=direction) {
      const candidate = fields[i];
      if (candidate.closest(".sub-entry-grid,.q-grid") !== grid) break;
      const box = cell(candidate);
      if (!box.width || Math.abs(box.top-start.top)<2) continue;
      if (rowY !== undefined && Math.abs(rowY-box.top)>2) break;
      rowY = box.top;
      const diff = Math.abs(box.left-start.left);
      if (diff < distance) { distance=diff; next=candidate; }
    }
    if (rowY === undefined) {
      let i=pos+direction;
      while (fields[i] && fields[i].closest(".sub-entry-grid,.q-grid")===grid) i+=direction;
      next=fields[i];
    }
  }
  if (next) {
    next.closest(".entry-group").open = true;
    const split = next.closest(".split-entry");
    if (split) split.open = true;
    next.focus({preventScroll:true});
    next.select();
    next.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
  } else if (key === "Enter" && !backward) {
    if (_livePanelRaf) { cancelAnimationFrame(_livePanelRaf); _livePanelRaf=0; refreshLiveDraftPanel(); }
    const selector = matchMedia("(max-width: 768px)").matches ? ".entry-live-save" : '#liveDraftPanel button[onclick="saveDraftStudent(false)"]';
    layout.querySelector(selector)?.focus();
  }
  return true;
}


function startScoreEntry(event) {
  if (event.key !== "Enter" || event.isComposing || event.keyCode === 229) return;
  const layout = event.target.closest(".entry-layout");
  const card = layout.querySelector(".entry-group:not([hidden]) .q-card:not([hidden])");
  if (!card) return;
  event.preventDefault();
  card.closest(".entry-group").open=true;
  const input=card.querySelector(".q-score-input");
  if (input.readOnly) {
    card.querySelector(".split-entry").open=true;
    card.querySelector(".sub-entry:not([hidden]) input")?.focus();
  } else input.focus();
}

function onDraftScoreChange(input) {
  const group = input.closest(".entry-group");
  if(input.readOnly)return;
  const { id, full } = input.dataset;
  normalizeEntryScore(input);
  const raw = input.value.trim();
  input.setCustomValidity(raw && (!Number.isFinite(+raw)||+raw<0||+raw>Number(full)) ? "请填写 0 到 "+full+" 之间的分数" : "");
  if (!input.validity.valid) return;
  if (!raw) {
    delete STATE.draft.scores[id];
  } else {
    const number = Number(raw);
    if (!Number.isFinite(number)) return;
    STATE.draft.scores[id] = number;
  }
  const wasComplete = group.dataset.complete === "true";
  updateSingleEntryCard(input, group);
  if (!wasComplete && group.dataset.complete === "true") group.dataset.justCompleted = "true";
  if (group.dataset.complete !== "true") delete group.dataset.justCompleted;
  scheduleLiveDraftPanel();
}

function commitDraftScore(input, nextFocus) {
  if (nextFocus?.classList.contains("q-qbtn") && input.closest(".q-card").contains(nextFocus)) return;
  const group = input.closest(".entry-group");
  if (input.validity.customError) {input.reportValidity();return;}
  input.value = STATE.draft.scores[input.dataset.id] ?? "";
  if (group.dataset.justCompleted && !group.contains(nextFocus) && !group.querySelector(".split-entry")) {
    delete group.dataset.justCompleted;
    group.open = false;
    const next = group.nextElementSibling;
    if (next?.matches(".entry-group") && !next.hidden && next.dataset.complete !== "true") next.open = true;
  }
  if (document.querySelector(".entry-filters")?.dataset.filter === "blank") applyEntryFilter("blank");
}

function onDraftKey(event, input) {
  if (stepScore(event,input) || input.readOnly || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key.toLowerCase() === "f") {
    event.preventDefault();
    input.value = input.dataset.full;
    onDraftScoreChange(input);
    input.select();
  }
}

function setDraftQ(button) {
  const input = button.closest(".q-card").querySelector(".q-score-input");
  input.value = button.dataset.score;
  onDraftScoreChange(input);
  commitDraftScore(input);
}

function fillDraftPreset(kind) {
  const paper = STATE.paperCache[STATE.selectedPaperId].paper;
  for (const q of paper.questions) {
    let v = 0;
    if (kind === "full") v = q.score;
    else if (kind === "zero") v = 0;
    else if (kind === "demo") {
      const tc = normTier(q.difficulty);
      const prob = tc === "①" ? 0.85 : tc === "②" ? 0.65 : tc === "③" ? 0.35 : 0.2;
      if (q.score <= 5) {
        v = Math.random() < prob ? q.score : Math.random() < 0.25 ? Math.floor(q.score / 2) : 0;
      } else {
        v = Math.round(q.score * (prob + (Math.random() * 0.2 - 0.1)));
      }
      v = Math.max(0, Math.min(q.score, v));
    }
    (q.sub_questions||[]).forEach(c=>delete STATE.draft.scores[c.id]);
    STATE.draft.scores[q.id] = v;
    const inp = document.getElementById(`qin_${q.id}`);
    if (inp) inp.value = v;
  }
  document.querySelector(".entry-presets")?.removeAttribute("open");
  document.querySelectorAll(".entry-group").forEach(group => {
    updateEntryGroup(group);
    delete group.dataset.justCompleted;
    group.open = false;
  });
  applyEntryFilter(document.querySelector(".entry-filters").dataset.filter);
  if (kind === "demo" && !STATE.draft.name) {
    STATE.draft.name = "示例测试生";
    const nm = document.getElementById("draftName");
    if (nm) nm.value = STATE.draft.name;
  }
  refreshLiveDraftPanel();
}

function refreshLiveDraftPanel() {
  const panel = document.getElementById("liveDraftPanel");
  const data = STATE.paperCache[STATE.selectedPaperId];
  if (!panel || !data) return;
  const paper = data.paper;
  const c = calcLocal(paper, STATE.draft.scores, STATE.rules, STATE.draft.contract_score);

  document.querySelectorAll(".entry-group:not([data-complete])").forEach(updateEntryGroup);
  const summary = document.getElementById("entryLiveValues");
  summary.innerHTML = `<span>卷面 <b>${c.current_total}</b></span><span aria-hidden="true">→</span><span>${c.guarantee_eligible===false?"参考分":"推荐保分"} <b>${c.final_score}</b></span>${RulePresets.badge(c)||(c.grade ? gradeBadgeHtml(c.grade) : "")}`;
  summary.setAttribute("aria-label", `卷面 ${c.current_total} 分，AI推荐保分 ${c.final_score} 分${c.grade || ""}${c.guarantee_eligible===false?"，建议不保分":""}，查看四档拆解`);
  panel.innerHTML = `
    <div class="live-result-card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <span style="font-size:12px;color:var(--live-sub);font-weight:600;">实时保分测算</span>
        <span style="font-size:11.5px;background:rgba(255,255,255,0.1);padding:2px 8px;border-radius:4px;">区间：${esc(c.band_label)}</span>
      </div>

      <div class="live-score-row">
        <div>
          <div style="font-size:11.5px;color:var(--live-sub);margin-bottom:4px;">${c.guarantee_eligible===false?"参考测算分":"AI推荐保分目标"}${c.listening_bonus > 0 ? "（含折算口语）" : ""}</div>
          <div style="display:flex;align-items:baseline;gap:9px;">
            <span class="live-big-num num">${c.final_score}</span>
            <span style="font-size:13.5px;color:var(--live-sub);">/ ${c.final_full_mark || c.full_mark}</span>
            ${c.grade ? gradeBadgeHtml(c.grade) : ""}
          </div>
        </div>
        <div class="live-mini-stat num">
          <div>试卷得分：<b>${c.current_total}</b></div>
          <div style="color:var(--live-gold);margin-top:2px;">卷面提分：<b>+${c.recovered_score.toFixed(2)}</b></div>
          ${c.listening_bonus > 0 ? `<div style="color:var(--live-accent);margin-top:2px;">折算口语：<b>+${c.listening_bonus.toFixed(2)}</b></div>` : ""}
          ${c.contract_num !== null ? `<div style="margin-top:2px;">比实际保分：<b>${c.contract_diff === 0 ? "一致" : c.contract_diff > 0 ? `偏高+${c.contract_diff}` : `偏低${c.contract_diff}`}</b></div>` : ""}
        </div>
      </div>

      ${RulePresets.note(c)}
      <div style="font-size:11px;color:var(--live-sub);margin-bottom:5px;display:grid;grid-template-columns:60px 1fr 52px 58px;gap:8px;">
        <span>难度档</span><span>失分 / 满分</span><span style="text-align:right;">比例</span><span style="text-align:right;">可回收</span>
      </div>
      ${c.tiers
        .map(
          (t) => `
        <div class="live-tier-row num">
          <span><b>${t.code}档</b></span>
          <span style="color:var(--live-text);">失 ${t.lost.toFixed(1)} / ${t.full}</span>
          <span style="text-align:right;color:var(--live-sub);">${(t.rate * 100).toFixed(0)}%</span>
          <span style="text-align:right;font-weight:700;color:var(--live-accent);">+${t.recovered.toFixed(2)}</span>
        </div>`
        )
        .join("")}

      <div style="margin-top:14px;display:flex;flex-direction:column;gap:8px;">
        <button class="btn entry-plan-primary" onclick="saveDraftStudent('plan')">${ico("file", 14)} 保存并生成保分报告</button>
        <button class="btn btn-live-ghost" style="width:100%;padding:9px;" onclick="saveDraftStudent(false)">${ico("save", 13)} 保存该生至本卷保分表</button>
        <button class="btn btn-live-ghost" style="width:100%;" onclick="saveDraftStudent(true)">${ico("download", 13)} 保存并导出个人表格 (.xlsx)</button>
      </div>
    </div>

    ${
      c.weak_points.length
        ? `
      <div class="card" style="margin-top:14px;padding:14px 16px;">
        <div style="font-size:13px;font-weight:700;margin-bottom:8px;display:flex;align-items:center;gap:6px;">${ico("target", 14)} 优先提分抓取点（Top ${c.weak_points.length}）</div>
        ${c.weak_points
          .map(
            (w) => `
          <div class="weak-row">
            <div style="min-width:0;">
              <span class="tier-badge ${tierClass(w.difficulty)}" style="padding:1px 5px;font-size:10.5px;">${w.difficulty}</span>
              <b>${esc(Syllabus.questionRefs([w]))}</b>
              <div class="text-muted" style="font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px;">${esc(w.score_mode==="weighted_parent"?w.section:w.tag)}</div>
            </div>
            <div class="num" style="text-align:right;white-space:nowrap;">
              <div class="text-danger">失${w.lost}</div>
              <div class="text-emerald" style="font-weight:700;">+${w.recoverable.toFixed(1)}</div>
            </div>
          </div>`
          )
          .join("")}
      </div>`
        : ""
    }
  `;
}

// On iOS the software keyboard can cover layout-fixed controls.
function positionEntryPill() {
  const viewport = window.visualViewport;
  const pill = document.querySelector(".entry-live-pill");
  if (!pill || !viewport) return;
  const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
  pill.style.setProperty("--entry-keyboard-inset", `${inset}px`);
}
window.visualViewport?.addEventListener("resize", positionEntryPill);
window.visualViewport?.addEventListener("scroll", positionEntryPill);

function openEntrySheet() {
  const dialog = document.getElementById("entrySheet");
  document.getElementById("entrySheetResult").innerHTML = document.getElementById("liveDraftPanel").innerHTML;
  dialog.showModal();
}

const draftAttempts=new WeakMap();
function lockControls(selector,label) {
  const buttons=[...document.querySelectorAll(selector)].filter(b=>!b.disabled);
  const saved=buttons.map(b=>b.innerHTML);
  for(const b of buttons){b.disabled=true;b.setAttribute("aria-busy","true");b.textContent=label;}
  return ()=>buttons.forEach((b,i)=>{b.disabled=false;b.removeAttribute("aria-busy");b.innerHTML=saved[i];});
}
async function saveDraftStudent(afterSave) {
  const invalid=[...document.querySelectorAll(".q-card input")].find(el=>el.validity.customError);
  if(invalid){invalid.closest("details")?.setAttribute("open","");invalid.reportValidity();toast("请先修正超出范围的小题分数");return;}
  const name = (STATE.draft.name || "").trim();
  if (!name) {
    toast("请先填写学员姓名");
    document.getElementById("entrySheet")?.close();
    document.getElementById("draftName")?.focus();
    return;
  }
  const draft = STATE.draft;
  if (draft.saving) return;
  const paperId = STATE.selectedPaperId;
  const fingerprint=JSON.stringify(draft);
  const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,"0")).join("");
  const prior=draftAttempts.get(draft);
  const attempt={fingerprint,pending_id:prior?.pending_id||paperId+"_m"+token(),request_id:prior?.fingerprint===fingerprint?prior.request_id:token()};
  draftAttempts.set(draft,attempt);
  const payload = JSON.stringify({...draft,pending_id:attempt.pending_id,request_id:attempt.request_id,score_schema:2,base_student:STATE.draftSource,base_questions:STATE.draftQuestions});
  draft.saving = true;
  const unlock=lockControls('button[onclick*="saveDraftStudent"]',"保存中…");
  document.querySelector("#scoreRetry")?.remove();
  try {
    const res = await fetch(`/api/papers/${encodeURIComponent(paperId)}/students`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: payload,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "保存失败");
    const changed=JSON.stringify({...draft,saving:undefined})!==fingerprint;
    draft.id = data.student.id;
    if(STATE.draft===draft)STATE.draftSource=data.student;
    if(changed){toast("已保存上次提交的分数，新输入仍在，请再次保存");return;}
    await ensurePaperLoaded(paperId, true);
    await fetchBootstrap();
    toast(`已保存「${name}」，保分目标 ${data.calc.final_score} 分${data.calc.grade ? `（${data.calc.grade}）` : ""}`);
    if (afterSave === true) {
      const url = `/api/export/student/${encodeURIComponent(paperId)}/${encodeURIComponent(data.student.id)}`;
      if (typeof window.__offlineHandleExport === "function") window.__offlineHandleExport(url);
      else window.location.href = baofenApiHref(url);
    }
    if (STATE.draft === draft && STATE.view === "workspace" && STATE.selectedPaperId === paperId) {
      STATE.wsTab = "list";
      resetDraftForPaper(paperId);
      renderWorkspaceView();
      if (afterSave === "plan") await window.PlanStudio.open(paperId, data.student.id,true);
    }
  } catch (err) {
    toast(err.message || "保存失败，请重试");
    if (STATE.draft===draft) {
      const retry=document.createElement("button");
      retry.type="button";retry.id="scoreRetry";retry.className="btn btn-primary";
      retry.textContent="录分已保留，点击重试";
      retry.onclick=()=>saveDraftStudent(afterSave);
      const anchor=[...document.querySelectorAll('button[onclick*="saveDraftStudent"]')].find(b=>b.getClientRects().length);
      anchor?.before(retry);
    }
  } finally {
    unlock();
    delete draft.saving;
  }
}

async function editExistingStudent(paperId, studentId) {
  const data = await ensurePaperLoaded(paperId);
  const stu = data.students.find((s) => s.id === studentId);
  if (!stu) return;
  resetDraftForPaper(paperId, stu);
  STATE.wsTab = "manual";
  renderWorkspaceView();
  syncBackButton();
}

const deletingStudents=new Set();
async function deleteStudent(paperId,studentId,name) {
  if(deletingStudents.has(studentId))return;
  deletingStudents.add(studentId);
  const unlock=lockControls('[data-record-action="delete"]',"删除中…");
  try {await removeConfirmedStudent(paperId,studentId,name);}
  finally {unlock();deletingStudents.delete(studentId);}
}
async function removeConfirmedStudent(paperId, studentId, name) {
  if (!confirm(`确定要删除学生「${name}」的成绩记录吗？`)) return;
  const res = await fetch(`/api/papers/${encodeURIComponent(paperId)}/students/${encodeURIComponent(studentId)}`, {
    method:"DELETE",body:JSON.stringify({base_student:STATE.paperCache[paperId]?.students.find(s=>s.id===studentId)}),
  });
  if (!res.ok) return toast((await res.json()).detail||"删除失败");
  await ensurePaperLoaded(paperId, true);
  await fetchBootstrap();
  toast(`已删除「${name}」`);
  renderWorkspaceView();
}

function renderWsImportTab(paper) {
  return `
    <div class="grid-2-equal">
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">${ico("upload", 15)} 上传学生小分 Excel（批量测算）</div>
            <div class="card-sub">支持直接上传教务《高三学生成绩分学科汇总.xlsx》或本卷标准模板</div>
          </div>
        </div>

        <div class="grid-2-equal import-fields" style="gap:10px;margin-bottom:14px;">
          <div class="field">
            <label>导入模式</label>
            <select class="input" id="impMode">
              <option value="append">追加导入（自动跳过完全重复学生）</option>
              <option value="replace" ${window.baofenRole==="teacher"?"disabled":""}>覆盖当前全班后重新导入（仅组长）</option>
              <option value="contract_only">仅按姓名补录“合同/期望分数”列（保留现有小分）</option>
            </select>
          </div>
          <div class="field">
            <label>指定工作表名称（留空自动匹配“${esc(paper.subject)}”）</label>
            <input class="input" id="impSheet" placeholder="留空自动识别同名Sheet或首表" />
          </div>
        </div>

        <div class="dropzone" id="excelDropzone" onclick="document.getElementById('impFileInput').click()" ondragover="event.preventDefault();this.classList.add('dragover')" ondragleave="this.classList.remove('dragover')" ondrop="handleExcelDrop(event)">
          <div class="dropzone-icon">${ico("upload", 20)}</div>
          <div style="font-size:14.5px;font-weight:700;">点击选择或拖拽 .xlsx 文件到此处</div>
          <div class="text-muted" style="font-size:12.5px;margin-top:6px;">
            系统会自动识别姓名、班型、期望/合同分及「第1题~第${paper.questions.length}题」各小题分数
          </div>
          <input type="file" id="impFileInput" accept=".xlsx" style="display:none;" onchange="uploadStudentExcel(this.files[0])" />
        </div>

        <div id="importResultBox" style="margin-top:14px;"></div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">${ico("file", 15)} 标准模板与导入说明</div>
            <div class="card-sub">适配暑期汇总表与 12 月新卷全班录分场景</div>
          </div>
        </div>

        <div class="info-panel">
          <div><b>1. 兼容教务汇总表：</b>直接上传多学科汇总表（如《高三学生成绩分学科汇总.xlsx》），系统自动定位 <b>${esc(paper.subject)}</b> 工作表、剔除期中行并去重重复批次。</div>
          <div style="margin-top:8px;"><b>2. 12 月保分卷快速录入：</b>点击下方按钮下载本卷专属标准导入模板（已预置全部 ${paper.questions.length} 道小题列与满分对照表），填完拖回左侧即可批量算出全班保分目标与等第。</div>
          <div style="margin-top:8px;"><b>3. 补录历史合同分比对：</b>若已有物理/数学/化学的历史合同分名单（含“姓名”和“期望分数/合同分数”两列），选择「仅按姓名补录合同分」上传即可在大盘查看误差统计。</div>
        </div>

        <div style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap;">
          <a class="btn btn-primary" href="${baofenApiHref(`/api/export/paper/${encodeURIComponent(paper.id)}?mode=import-template`)}" download>${ico("download", 13)} 下载本卷批量导入模板</a>
          <a class="btn" href="${baofenApiHref(`/api/export/paper/${encodeURIComponent(paper.id)}?mode=template`)}" download>${ico("download", 13)} 下载空白逐题公式表</a>
        </div>
      </div>
    </div>
  `;
}

function handleExcelDrop(evt) {
  evt.preventDefault();
  document.getElementById("excelDropzone")?.classList.remove("dragover");
  const file = evt.dataTransfer?.files?.[0];
  if (file) uploadStudentExcel(file);
}

let importingScores=false;
async function uploadStudentExcel(file) {
  if(importingScores||!file)return;
  if(document.querySelector("#impMode")?.value==="replace" && !confirm("替换会删除本卷现有全部学生，确认已核对名单？"))return;
  importingScores=true;
  const input=document.querySelector("#impFileInput"),zone=document.querySelector("#excelDropzone");
  const label=document.createElement("strong");label.textContent="正在导入…";
  if(input)input.disabled=true;
  zone?.prepend(label);
  try{await importStudentFile(file);}catch(e){toast(e.message,"error");}
  finally{if(input){input.disabled=false;input.value="";}label.remove();importingScores=false;}
}
async function importStudentFile(file) {
  if (!file) return;
  const paperId = STATE.selectedPaperId;
  const mode = document.getElementById("impMode")?.value || "append";
  const sheetName = document.getElementById("impSheet")?.value || "";
  const box = document.getElementById("importResultBox");
  if (box) box.innerHTML = `<div class="status-banner is-info">正在解析并批量测算《${esc(file.name)}》…</div>`;

  const fd = new FormData();
  fd.append("file", file);
  fd.append("mode", mode);
  fd.append("sheet_name", sheetName);
  fd.append("skip_midterm", "true");

  const res = await fetch(`/api/papers/${encodeURIComponent(paperId)}/import-excel`, {
    method: "POST",
    body: fd,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (box) box.innerHTML = `<div class="status-banner is-error">导入失败：${esc(data.detail || "文件格式错误")}</div>`;
    return;
  }

  await ensurePaperLoaded(paperId, true);
  await fetchBootstrap();
  toast(`导入完成，成功处理 ${data.imported} 名学生`);

  if (box) {
    box.innerHTML = `
      <div class="status-banner is-success">
        <div style="font-weight:700;margin-bottom:4px;">导入完成，已同步生成全班保分测算</div>
        <div>读取工作表：<b>${esc(data.sheet)}</b> · 成功导入/更新：<b>${data.imported} 人</b> · 匹配小题列：<b>${data.matched_q_cols}/${data.total_q_cols || data.matched_q_cols}</b>${data.skipped_dup ? ` · 自动去重：${data.skipped_dup}行` : ""}${data.skipped_midterm ? ` · 跳过期中：${data.skipped_midterm}行` : ""}</div>
        <div style="margin-top:10px;display:flex;gap:8px;">
          <button class="btn btn-sm btn-primary" onclick="STATE.wsTab='list';renderWorkspaceView()">查看全班保分总表</button>
          <a class="btn btn-sm btn-emerald" href="${baofenApiHref(`/api/export/paper/${encodeURIComponent(paperId)}?mode=cohort`)}" download>${ico("download", 13)} 导出保分表</a>
        </div>
      </div>
    `;
  }
}

// ===========================================================================
// VIEW 3: 试卷细目与官方四级标签管理
// ===========================================================================
async function selectEditorPaper(paperId) {
  STATE.selectedPaperId = paperId;
  await ensurePaperLoaded(paperId);
  if (STATE.selectedPaperId !== paperId || STATE.view !== "papers") return;
  beginQuestionEdit(STATE.paperCache[paperId].paper);
  renderSidebarPapers();
  renderCurrentView();
}

function renderPaperEditorView() {
  const root = document.getElementById("mainContent");
  const data = STATE.paperCache[STATE.selectedPaperId];
  if (!data) return;
  const paper = data.paper;
  const qs = STATE.editQuestions || paper.questions;
  const sumScore = qs.reduce((acc, x) => acc + (Number(x.score) || 0), 0);
  const tierSums = { "①": 0, "②": 0, "③": 0, "④": 0 };
  qs.flatMap(q=>q.sub_questions?.length?q.sub_questions:[q]).forEach((q) => (tierSums[normTier(q.difficulty)] += Number(q.score) || 0));

  root.innerHTML = `
    ${renderPaperPickerBar("selectEditorPaper")}

    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">${ico("file", 15)} ${esc(paper.name)} · 逐题细目与难度档配置（共 ${qs.length} 题，合计 ${sumScore} 分）</div>
          <div class="card-sub" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:5px;">
            <span>四档分值：</span>
            <span class="tier-badge tier-1">①稳拿 ${tierSums["①"]}分</span>
            <span class="tier-badge tier-2">②中档 ${tierSums["②"]}分</span>
            <span class="tier-badge tier-3">③攻坚 ${tierSums["③"]}分</span>
            <span class="tier-badge tier-4">④压轴 ${tierSums["④"]}分</span>
            <span>点击①②③④调整难度档，点击“换标签”检索官方四级标签库</span>
          </div>
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-sm" onclick="beginQuestionEdit(STATE.paperCache['${paper.id}'].paper);renderPaperEditorView()">${ico("rotate", 13)} 撤销修改</button>
          <button class="btn btn-sm btn-primary" onclick="savePaperQuestions()">${ico("save", 13)} 保存并重算</button>
        </div>
      </div>

      ${paper.subject==="英语" || qs.some(q=>q.sub_questions?.length)?SplitQuestions.editor(paper,qs):`<div class="table-wrap" style="max-height:600px;overflow-y:auto;">
        <table class="data-table">
          <thead>
            <tr>
              <th>序号</th>
              <th>原题号</th>
              <th class="left">分区 / 板块</th>
              <th>分值</th>
              <th>难度档</th>
              <th class="left">官方四级知识点标签</th>
              <th class="left">题干要点 / 参考答案</th>
            </tr>
          </thead>
          <tbody>
            ${qs
              .map((q, idx) => {
                const tc = normTier(q.difficulty);
                return `
                <tr>
                  <td class="num text-muted">${idx + 1}</td>
                  <td style="font-weight:700;">${esc(q.qno)}</td>
                  <td class="left" style="font-size:12.5px;max-width:170px;">${esc(q.section)}</td>
                  <td>
                    <input type="number" step="0.5" min="0" value="${q.score}" class="input num" style="width:66px;padding:4px 6px;text-align:center;font-weight:700;" onchange="STATE.editQuestions[${idx}].score=parseFloat(this.value)||0;renderPaperEditorView()" />
                  </td>
                  <td>
                    <div class="tier-switch">
                      ${["①", "②", "③", "④"]
                        .map(
                          (c, ci) =>
                            `<button type="button" class="tier-sw-btn ${tc === c ? "active-" + (ci + 1) : ""}" onclick="STATE.editQuestions[${idx}].difficulty='${c}';renderPaperEditorView()">${c}</button>`
                        )
                        .join("")}
                    </div>
                  </td>
                  <td class="left" style="max-width:300px;">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                      <span style="font-size:12px;">${esc(q.tag)}</span>
                      <button class="btn btn-xs" onclick="openTagModal(${idx},'${esc(paper.subject)}')">换标签</button>
                    </div>
                  </td>
                  <td class="left text-sub" style="font-size:12px;max-width:260px;">
                    <div>${esc(q.stem || "暂未录入题干")}</div>
                    <div class="text-emerald" style="font-size:11.5px;margin-top:2px;">答：${esc(q.answer || "—")}</div>
                    <button type="button" class="question-edit-text" onclick="editQuestionText(${idx})">编辑题干与答案</button> <button type="button" class="question-edit-text" data-split-act="split" data-i="${idx}">拆分为小题</button>
                  </td>
                </tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </div>`}
    </div>
    ${questionEditorDialog()}
  `;
}

let savingQuestions=false;
async function savePaperQuestions(){
  if(savingQuestions)return;
  savingQuestions=true;
  const unlock=lockControls('button[onclick*="savePaperQuestions"]',"保存中…");
  try{await persistPaperQuestions();}finally{unlock();savingQuestions=false;}
}
async function persistPaperQuestions() {
  const paperId = STATE.selectedPaperId;
  const res = await fetch(`/api/papers/${encodeURIComponent(paperId)}/questions`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ questions: STATE.editQuestions, base_questions: STATE.editBase }),
  });
  if (!res.ok) return toast((await res.json().catch(()=>({}))).detail || "保存试卷细目失败");
  await ensurePaperLoaded(paperId, true);
  await fetchBootstrap();
  toast("试卷细目已保存，全班保分目标已重算");
  if(STATE.view==="papers" && STATE.selectedPaperId===paperId) {
    beginQuestionEdit(STATE.paperCache[paperId].paper);
    renderPaperEditorView();
  }
}

// Tag Picker Modal
let _tagModalSubject = "物理";
async function openTagModal(qIdx, subject, childIndex=-1) {
  STATE.tagModalChild=childIndex;
  STATE.tagModalTargetIdx = qIdx;
  _tagModalSubject = subject;
  document.getElementById("tagModalSub").textContent = `当前学科：${subject}（严格检索官方四级标签库）`;
  document.getElementById("tagSearchInput").value = "";
  document.getElementById("tagModal").classList.add("open");
  await onTagSearchInput();
  document.getElementById("tagSearchInput").focus();
}

function closeTagModal() {
  document.getElementById("tagModal").classList.remove("open");
}

async function onTagSearchInput() {
  const kw = document.getElementById("tagSearchInput").value || "";
  const res = await fetch(`/api/tags/${encodeURIComponent(_tagModalSubject)}?q=${encodeURIComponent(kw)}&limit=50`);
  const data = await res.json();
  if(kw!==document.getElementById("tagSearchInput").value)return;
  const list = document.getElementById("tagOptionList");
  list.onclick=e=>{const b=e.target.closest("[data-tag-value]");if(b)pickTag(b.dataset.tagValue);};
  if (!data.items.length) {
    list.innerHTML = `<div class="text-muted" style="padding:20px;text-align:center;font-size:13px;">未找到包含该关键词的官方标签</div>`;
    return;
  }
  list.innerHTML = data.items
    .map(
      (t) => `
      <button type="button" class="tag-option" data-tag-value="${esc(t.label)}">
        <span class="tag-l1-pill">${esc(t.l1)}</span>
        <b>${esc(t.label)}</b>
      </button>`
    )
    .join("");
}

function pickTag(label) {
  if (STATE.tagModalTargetIdx !== null && STATE.editQuestions) {
    const parent=STATE.editQuestions[STATE.tagModalTargetIdx];
    const target=STATE.tagModalChild>=0?parent.sub_questions[STATE.tagModalChild]:parent;
    target.tag=label;
    renderPaperEditorView();
  }
  closeTagModal();
  toast("已更新知识点标签（点击上方“保存并重算”生效）");
}

// ===========================================================================
// VIEW 4: 回收规则与报表导出中心
// ===========================================================================
function renderRulesView() {
  const root = document.getElementById("mainContent");
  const subjects = ["语文", "数学", "英语", "物理", "化学"];
  const locked = window.baofenRole==="teacher" || RulePresets.isLocked();
  const savedHint = STATE.lastRuleSavedAt
    ? `<span class="rule-saved-badge" id="ruleSavedBadge">✓ 已保存生效 · ${esc(STATE.lastRuleSavedAt)}</span>`
    : `<span class="rule-saved-badge" id="ruleSavedBadge" hidden></span>`;

  root.innerHTML = `
    <div class="card calibrated-rule-table" style="margin-bottom:18px;">
      <div class="card-header">
        <div>
          <div class="card-title">${ico("sliders", 15)} 《五科成绩区间与回收比例对照表》（分学科独立配置）</div>
          <div class="card-sub">每个学科可独立选择「推荐系数」「二模系数」或「自定义」；英语折算口语 = 卷面 ÷ 140 × 10（总满分 150）</div>
        </div>
        <div class="rule-header-actions">
          <label class="leader-lock-toggle ${locked ? "is-locked" : ""}" title="${locked ? "已由组长锁定，管理员可取消锁定" : "勾选后锁定自定义系数与等第线，防止误修改"}">
            <input type="checkbox" id="leaderLockCheckbox" ${locked ? "checked" : ""} onchange="RulePresets.toggleLeaderLock(this.checked)" />
            <span>${locked ? "🔒 组长已锁定（点此解锁）" : "🔓 组长锁定"}</span>
          </label>
          ${savedHint}
          <button id="saveRulesBtn" class="btn btn-sm btn-primary" onclick="saveRulesFromTable()" ${locked ? "disabled" : ""}>${ico("save", 13)} 确定并保存更改</button>
        </div>
      </div>

      ${window.baofenRole==="teacher" ? `<div class="leader-lock-banner">教师可以查看规则和试算。保存修改及管理试卷请使用组长账号。</div>` : locked ? `<div class="leader-lock-banner" role="status">🔒 当前已开启<b>组长锁定</b>，自定义回收比例、分学科切换及物化等第线处于保护状态。请由管理员取消锁定后修改。</div>` : ""}
      ${RulePresets.selector("official", STATE.rules)}
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th style="min-width:136px;">学科与系数方案</th>
              <th>满分</th>
              <th>当前总分落档区间</th>
              <th><span class="tier-badge tier-1">① 稳拿分比例</span></th>
              <th><span class="tier-badge tier-2">② 中档提分比例</span></th>
              <th><span class="tier-badge tier-3">③ 攻坚比例</span></th>
              <th><span class="tier-badge tier-4">④ 压轴比例</span></th>
            </tr>
          </thead>
          <tbody>
            ${subjects
              .map((s) => {
                const sr = STATE.rules[s];
                return sr.bands
                  .map(
                    (b, bi) => `
                  <tr>
                    ${bi === 0 ? `<td rowspan="${sr.bands.length}" class="cell-subj">
                      <div class="cell-subj-name">${s}</div>
                      ${RulePresets.subjectSelector("official", s, STATE.rules, locked)}
                      ${sr.min_guarantee_score != null ? `<small class="rule-threshold">卷面 ≤ ${sr.min_guarantee_score} 建议不保分</small>` : ""}
                    </td><td rowspan="${sr.bands.length}" class="cell-subj num" style="font-weight:600;">${sr.full_mark}</td>` : ""}
                    <td class="num" style="font-weight:600;">${esc(b.label)}</td>
                    ${["①", "②", "③", "④"]
                      .map(
                        (c) => `
                      <td>
                        <input type="number" step="0.01" min="0" max="1" class="input num" style="width:74px;padding:4px 6px;text-align:center;font-weight:700;" value="${b.rates[c]}" data-rate-subject="${s}" data-band="${bi}" data-tier="${c}" ${locked ? "disabled" : ""} oninput="markRulesDirty('${s}')" required />
                      </td>`
                      )
                      .join("")}
                  </tr>`
                  )
                  .join("");
              })
              .join("")}
          </tbody>
        </table>
      </div>

      <div class="grid-2-equal" style="margin-top:16px;margin-bottom:0;gap:14px;">
        <div class="info-panel grade-config-panel" style="padding:14px 16px;font-size:12.5px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
            <b>物理 / 化学保分等第分数线（可自由调整，点上方「确定并保存更改」生效）</b>
          </div>
          ${["物理", "化学"].map((subj) => {
            const gs = STATE.rules[subj]?.grades || STATE.bootstrap.default_rules[subj].grades;
            const bm = gs.find(g => g.grade === "B-").min;
            return `<div class="grade-line-row" data-grade-subject="${subj}">
              <strong class="grade-line-subj">${subj}</strong>
              ${["A", "B+", "B", "B-"].map((g, gi) => `
                <label class="grade-line-item">
                  ${gradeBadgeHtml(g)}
                  <span>≥</span>
                  <input type="number" min="1" max="100" step="1" class="input num grade-min-input" value="${gs[gi]?.min ?? ""}" data-grade-subj="${subj}" data-grade-idx="${gi}" ${locked ? "disabled" : ""} oninput="onGradeLineInput('${subj}')" />
                </label>`).join("")}
              <span class="grade-line-floor" id="gradeFloor_${subj}">≤ ${bm - 1} 分 ${gradeBadgeHtml("不保分")}</span>
            </div>`;
          }).join("")}
        </div>
        <div class="info-panel" style="padding:14px 16px;font-size:12.5px;">
          <b>公式与使用说明：</b>
          <div style="margin-top:4px;">1. 五科可<b>分学科独立选择</b>「推荐 / 二模 / 自定义」系数，修改某科不会影响其他学科的保分结果。</div>
          <div>2. <b>英语折算口语：</b>英语卷面满分 140，折算口语＝卷面得分÷140×10，AI推荐保分＝ROUND(卷面＋回收分＋折算口语, 0)，上限 150。</div>
          <div>3. <b>物理 / 化学保等第：</b>家长版保分报告与手机链接仅展示对应等第（如保 A / 保 B+），不泄露内部推算公式。</div>
          <div>4. 导出 Excel 后，单生表格与全班汇总均写入动态公式，自动读取最新系数与等第线。</div>
        </div>
      </div>
    </div>

    <section class="card rule-calibration-note"><h2>校准说明</h2><p>语文默认沿用原四档，支持教研按需微调。数学和英语依据暑期签约实测与上海春秋考难度梯度校准（英语同步适配 76 小题精细结构）。物理和化学结合内部测试卷较上海等级考偏难 8~10 分的题目实测数据及保 A 风控线校准，物理推荐 B- 线为 73 分，化学为 65 分。</p><p>暑期、12 月、寒春及后续新增试卷均可分学科独立选用推荐系数、二模系数或自定义系数；开启「组长锁定」后，仅组长可解锁并修改规则。</p></section>
    ${Management.panel()}
    ${PaperImports.syllabusPanel()}
    <div class="card">
      <div class="card-header">
        <div>
          <div class="card-title">${ico("download", 15)} 报表导出中心（全部 ${STATE.bootstrap.papers.length} 套试卷）</div>
          <div class="card-sub">一键生成含动态公式的标准 .xlsx 文件，含 CC/CR 专用 6 列对比表</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <a class="btn btn-primary" href="${baofenApiHref(`/api/export/cc-cr`)}" download>${ico("download", 13)} CC/CR 端口导出 (6列)</a>
          <a class="btn btn-emerald" href="${baofenApiHref(`/api/export/summer-validation`)}" download>${ico("download", 13)} 导出《暑期五科验证总表.xlsx》</a>
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th class="left">试卷名称</th>
              <th>卷期</th>
              <th>学科</th>
              <th>题量 / 满分</th>
              <th>已录入学生</th>
              <th>导出 Excel</th>
            </tr>
          </thead>
          <tbody>
            ${STATE.bootstrap.papers
              .map(
                (p) => `
              <tr>
                <td class="left" style="font-weight:700;">${esc(p.name)}</td>
                <td class="text-sub" style="font-size:12px;">${esc(p.term)}</td>
                <td><b>${esc(p.subject)}</b></td>
                <td class="num">${p.question_count}题 / ${p.full_mark}分</td>
                <td class="num"><b>${p.student_count}</b> 人</td>
                <td>
                  <div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;">
                    <a class="btn btn-xs btn-emerald" href="${baofenApiHref(`/api/export/paper/${encodeURIComponent(p.id)}?mode=cohort`)}" download>全班保分表</a>
                    <a class="btn btn-xs" href="${baofenApiHref(`/api/export/paper/${encodeURIComponent(p.id)}?mode=template`)}" download>空白公式表</a>
                    <a class="btn btn-xs" href="${baofenApiHref(`/api/export/paper/${encodeURIComponent(p.id)}?mode=import-template`)}" download>批量导入模板</a>
                  </div>
                </td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function markRulesDirty(subject) {
  const badge = document.getElementById("ruleSavedBadge");
  if (badge) {
    badge.hidden = false;
    badge.classList.add("is-dirty");
    badge.textContent = "● 有未保存修改，请点击右侧「确定并保存更改」";
  }
  const box = document.querySelector(`[data-subj-preset-subject="${subject}"]`);
  if (box) {
    box.querySelectorAll("[data-subj-mode]").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.subjMode === "custom"));
    });
  }
}

function onGradeLineInput(subj) {
  markRulesDirty(subj);
  const bmInput = document.querySelector(`[data-grade-subj="${subj}"][data-grade-idx="3"]`);
  const floorEl = document.getElementById(`gradeFloor_${subj}`);
  if (bmInput && floorEl) {
    const v = parseInt(bmInput.value, 10);
    floorEl.innerHTML = Number.isFinite(v) ? `≤ ${v - 1} 分 ${gradeBadgeHtml("不保分")}` : `不保分`;
  }
}

async function saveRulesFromTable() {
  if (RulePresets.isLocked()) {
    return toast("当前已开启组长锁定，请由管理员取消锁定后修改", "warn");
  }
  const draft = JSON.parse(JSON.stringify(STATE.rules));
  for (const input of document.querySelectorAll("[data-rate-subject]")) {
    const rate = input.valueAsNumber;
    if (!Number.isFinite(rate) || rate < 0 || rate > 1) {
      input.focus();
      return toast("回收比例须在 0 至 1 之间", "error");
    }
    draft[input.dataset.rateSubject].bands[Number(input.dataset.band)].rates[input.dataset.tier] = rate;
  }
  for (const subj of ["物理", "化学"]) {
    const inputs = Array.from(document.querySelectorAll(`[data-grade-subj="${subj}"]`));
    if (inputs.length === 4) {
      const mins = inputs.map((el) => Number(el.value));
      if (mins.some((v) => !Number.isFinite(v) || v < 1 || v > 100) || !(mins[0] > mins[1] && mins[1] > mins[2] && mins[2] > mins[3])) {
        inputs[0].focus();
        return toast(`【${subj}】等第分数线须严格递减（A > B+ > B > B- ≥ 1）`, "error");
      }
      draft[subj].grades = [
        { min: mins[0], grade: "A" },
        { min: mins[1], grade: "B+" },
        { min: mins[2], grade: "B" },
        { min: mins[3], grade: "B-" },
        { min: null, grade: "不保分" },
      ];
    }
  }
  const btn = document.getElementById("saveRulesBtn");
  const origHtml = btn ? btn.innerHTML : "";
  if (btn) { btn.disabled = true; btn.innerHTML = "正在保存并重算…"; }
  try {
    const res = await Management.ruleRequest("/api/rules", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || "保存规则失败");
    STATE.paperCache = {};
    STATE.sandboxResult = null;
    STATE.sandboxRules = null;
    STATE.lastRuleSavedAt = new Date().toLocaleTimeString("zh-CN", { hour12: false });
    await fetchBootstrap();
    if (STATE.view === "rules") renderRulesView();
    const savedBtn = document.getElementById("saveRulesBtn");
    if (savedBtn) {
      savedBtn.classList.add("btn-saved-flash");
      savedBtn.innerHTML = `${ico("check", 13)} 保存成功`;
      setTimeout(() => {
        if (savedBtn.isConnected) {
          savedBtn.classList.remove("btn-saved-flash");
          savedBtn.innerHTML = `${ico("save", 13)} 确定并保存更改`;
        }
      }, 2200);
    }
    toast("修改已保存成功！回收比例、物化等第线及全班保分数据均已同步更新", "success");
  } catch (err) {
    if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = origHtml; }
    toast(err.message || "保存规则失败，请重试", "error");
  }
}

async function resetOfficialRules() {
  await RulePresets.apply("default","official");
}

// ===========================================================================
// Student Diagnosis Slide-over Drawer
// ===========================================================================
async function openStudentDrawer(paperId, studentId, listedRow = null) {
  const request = ++diagnosisRequest;
  try {
    const data = await ensurePaperLoaded(paperId);
    if (request !== diagnosisRequest) return;
    const sandbox = Boolean(listedRow && STATE.sandboxResult?.results?.includes(listedRow));
    const row = sandbox ? listedRow : data.cohort.results.find(r => r.student_id === studentId);
    if (!row) return toast("该生记录已更新，请刷新名单");
    if (!diagnosis) diagnosisReturnFocus = document.activeElement;
    diagnosis = {paper: data.paper, row, sandbox};
    const inner = document.getElementById("studentDrawerInner");
    inner.innerHTML = diagnosisReport(diagnosis);
    inner.setAttribute("role", "dialog");
    inner.setAttribute("aria-modal", "true");
    inner.setAttribute("aria-labelledby", "diagnosisTitle");
    document.getElementById("studentDrawer").classList.add("open");
    document.body.classList.add("diagnosis-open");
    document.querySelector(".app-shell").inert = true;
    inner.scrollTop = 0;
    inner.querySelector("[data-diagnosis-done]").focus({ preventScroll: true });
  } catch (err) {
    toast(err.message || "无法读取学生诊断");
  }
}

function closeStudentDrawer() {
  diagnosisRequest++;
  diagnosis = null;
  document.getElementById("studentDrawer").classList.remove("open");
  document.body.classList.remove("diagnosis-open");
  document.querySelector(".app-shell").inert = false;
  if (diagnosisReturnFocus?.isConnected) diagnosisReturnFocus.focus({ preventScroll: true });
  diagnosisReturnFocus = null;
}

// ===========================================================================
// JiaHui Middle-Platform Embed & Deep-Link Report Bridge
// 支持 ?embed=middle-platform 无缝嵌入中台，以及 ?workOrderId=...&action=report 一键直开双面 A4 保分报告
// ===========================================================================
window.__MP_CONTEXT__ = { embed: false, teacherName: "", advisorName: "" };
let middlePlatformReady = false;
let pendingMiddlePlatformReport = null;
let middlePlatformRequest = 0;
const MIDDLE_PLATFORM_ORIGIN = "https://new-admin-teach.jhpy.com";

function initMiddlePlatformBridge() {
  const embed = new URLSearchParams(location.search).get("embed");
  if (embed !== "middle-platform" && embed !== "1") return;
  window.__MP_CONTEXT__.embed = true;
  document.body.classList.add("is-mp-embed");

  window.addEventListener("message", event => {
    if (window.parent === window || event.source !== window.parent) return;
    const sameOrigin = /^https?:$/.test(location.protocol) && event.origin === location.origin;
    if (event.origin !== MIDDLE_PLATFORM_ORIGIN && !sameOrigin) return;
    const data = event.data;
    if (!data || typeof data !== "object" || Array.isArray(data)) return;
    if (data.type === "JH_MP_CONTEXT") {
      for (const key of ["teacherName", "advisorName"]) {
        if (typeof data[key] === "string") window.__MP_CONTEXT__[key] = data[key].trim().slice(0, 40);
      }
      if (data.theme === "light" || data.theme === "dark") applyTheme(data.theme);
    }
    if (data.type === "JH_MP_OPEN_REPORT" && typeof data.workOrderId === "string") {
      if (middlePlatformReady) handleMiddlePlatformDeepLink(data.workOrderId);
      else pendingMiddlePlatformReport = data.workOrderId;
    }
  });
}

async function handleMiddlePlatformDeepLink(workOrderOverride = null) {
  const workOrderId = workOrderOverride ?? new URLSearchParams(location.search).get("workOrderId");
  if (workOrderId === null) return false;
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(workOrderId)) {
    toast("工单编号格式无效", "warn");
    return false;
  }
  const attempt = ++middlePlatformRequest;
  try {
    const query = new URLSearchParams({workOrderId});
    const res = await fetch(`/api/middle-platform/lookup?${query}`, {cache: "no-store"});
    const data = await res.json().catch(() => ({}));
    if (attempt !== middlePlatformRequest) return false;
    if (!res.ok || !data.found) {
      toast(res.status === 401 || res.status === 403 ? "请从已登录的教研中台打开保分报告" :
        "该工单暂未同步，请检查是否已批阅且符合当前录入规则", "warn", 4200);
      return false;
    }
    const paperId = data.paper_id, studentId = data.student_id;
    if (!STATE.bootstrap.papers.some(p => p.id === paperId)) await fetchBootstrap(true);
    await ensurePaperLoaded(paperId, true);
    if (attempt !== middlePlatformRequest) return false;
    STATE.selectedPaperId = paperId;
    STATE.view = "workspace";
    resetDraftForPaper(paperId);
    renderCurrentView();
    await PlanStudio.open(paperId, studentId, {preferCurrent: true, strictIdentity: true});
    return true;
  } catch {
    if (attempt === middlePlatformRequest) toast("未能打开保分报告，请稍后重试", "warn");
    return false;
  }
}

// ===========================================================================
// App Init
// ---------------------------------------------------------------------------
document.addEventListener("DOMContentLoaded", async () => {
  if (typeof ShareView !== "undefined" && ShareView.isShareRoute()) {
    await ShareView.bootIfShareRoute();
    return;
  }
  initMiddlePlatformBridge();
  syncThemeToggleBtn();
  setSidebarState(false);
  matchMedia("(max-width: 900px)").addEventListener("change", () => setSidebarState(false));
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && document.body.classList.contains("mobile-drawer-open") && !document.querySelector("dialog[open]")) closeMobileSidebar();
  });
  document.querySelectorAll("#mainNav .nav-item").forEach((el) => {
    el.tabIndex = 0;
    el.setAttribute("role","button");
    el.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); el.click(); }
    });
    el.addEventListener("click", () => switchView(el.dataset.view));
  });

  try {
    await fetchBootstrap();
    middlePlatformReady = true;
    const handledDeepLink = await handleMiddlePlatformDeepLink(pendingMiddlePlatformReport);
    pendingMiddlePlatformReport = null;
    if (!handledDeepLink) {
      await ensurePaperLoaded(STATE.selectedPaperId);
      resetDraftForPaper(STATE.selectedPaperId);
      renderCurrentView();
    }
  } catch (err) {
    document.getElementById("mainContent").innerHTML = `<div class="status-banner is-error">初始化失败：${esc(err.message)}</div>`;
  }
});
