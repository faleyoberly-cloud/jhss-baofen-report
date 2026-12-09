/* Shared management controls for the local service and the standalone edition. */
const Management = (() => {
  const custom = p => p.built_in === false;
  const status = () => STATE.bootstrap || {};
  const versionHeader = () => ({"X-Baofen-Version": String(status().state_version)});

  const MP_MONTH_CANDIDATES = ["2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06"];

  function mpPanel(data) {
    const cfg = data.mp_config || {
      enabled: true,
      allowed_months: ["2026-12"],
      strict_month_filter: true,
      auto_create_paper: true,
      product_line_name: "高中私塾",
      grade_name: "高三",
      evaluation_type_name: "阶段考",
    };
    const activeMonths = new Set(cfg.allowed_months || ["2026-12"]);
    const accepting = cfg.enabled && activeMonths.size > 0;
    const allMonths = Array.from(new Set([...MP_MONTH_CANDIDATES, ...activeMonths])).sort();
    const logs = Array.isArray(data.mp_sync_logs) ? data.mp_sync_logs.slice(0, 6) : [];
    return `<section class="card management-panel mp-sync-panel" style="margin-top:14px;">
      <div class="card-header">
        <div>
          <h2 class="card-title">教研中台测评工单自动同步配置</h2>
          <p class="card-sub">中台批改完成后自动推送入库；仅录入符合条件且在开放月份内的工单。</p>
        </div>
        <span class="mp-status-pill ${accepting ? "is-on" : "is-off"}">${accepting ? "自动入库已开启" : "已暂停"}</span>
      </div>
      <div class="mp-gate-strip">
        <span>产品线：<b>高中私塾</b> (350848578677248000)</span>
        <span>考试类型：<b>阶段考</b> (STAGE)</span>
        <span>年级：<b>高三</b> (910000000000000002)</span>
        <span>工单状态：<b>已批阅</b> (COMPLETED)</span>
      </div>
      <div class="management-row mp-months-row">
        <div>
          <strong>开放录入月份</strong>
          <p class="text-sub">勾选允许录入的考试月份。全部取消可暂停各月入库，保存需要中台管理员权限。</p>
          <div class="mp-month-chips" id="mpMonthChips">
            ${allMonths.map(m => `<label class="mp-month-chip ${activeMonths.has(m) ? "is-checked" : ""}">
              <input type="checkbox" value="${esc(m)}" ${activeMonths.has(m) ? "checked" : ""} onchange="this.closest('label').classList.toggle('is-checked', this.checked)" />
              <span>${esc(m)}${m === "2026-12" ? "（12月新卷）" : ""}</span>
            </label>`).join("")}
          </div>
          <div class="mp-custom-month-row">
            <input type="month" id="mpAddMonthInput" class="input" style="max-width:160px;padding:5px 8px;font-size:12.5px;" />
            <button type="button" class="btn btn-sm" onclick="Management.addCustomMonth()">+ 添加其他月份</button>
            <label class="mp-toggle-inline"><input type="checkbox" id="mpEnabledCheck" ${cfg.enabled ? "checked" : ""} /> 启用自动同步</label>
          </div>
        </div>
        <div class="management-actions">
          <button type="button" class="btn btn-primary btn-sm" onclick="Management.saveMpConfig()">保存中台月份配置</button>
        </div>
      </div>
      <div class="mp-log-box">
        <div class="mp-log-head"><strong>最近中台工单同步记录</strong><span class="text-sub">${logs.length ? `近 ${logs.length} 条` : "暂无中台推送记录（技术联调后实时显示）"}</span></div>
        ${logs.length ? `<div class="mp-log-list">${logs.map(l => `<div class="mp-log-item is-${esc(l.status || "skipped")}">
          <span class="mp-log-tag">${l.status === "imported" ? "已入库" : l.status === "updated" ? "已更新" : "已拦截"}</span>
          <b>${esc(l.student_name || "—")}</b>
          <span>${esc(l.paper_name || l.paper_id || "—")}</span>
          <small>${esc(l.detected_month || "")} · ${esc(l.detail || l.reason_code || "")}</small>
          <time>${esc(l.at || "")}</time>
        </div>`).join("")}</div>` : ""}
      </div>
    </section>`;
  }

  function panel() {
    const data = status();
    const papers = (data.papers || []).filter(custom);
    const origin = {cloud: "云端", offline: "本机", server: "本地服务"}[data.storage] || "本机";
    return `<section class="card management-panel">
      <div class="card-header"><h2 class="card-title">教研管理</h2></div>
      <div class="management-row"><div><strong>教研修改口令</strong><p class="text-sub">修改回收比例、删除试卷或恢复备份时验证。</p></div>
        <button type="button" class="btn btn-sm" role="switch" aria-checked="${Boolean(data.protected)}" onclick="Management.toggle()">
          ${data.protected ? "已开启" : "已关闭"}</button></div>
      <div class="management-row"><div><strong>全量数据备份</strong><p class="text-sub">保存试卷、学生和规则。恢复后沿用当前口令设置。</p></div>
        <div class="management-actions"><button class="btn btn-sm" onclick="Management.backup()">导出${origin}备份 (.json)</button>
        <button type="button" class="btn btn-sm" onclick="this.nextElementSibling.click()">从备份恢复</button><input type="file" accept=".json,application/json" hidden onchange="Management.restore(this)"></div></div>
      <div class="management-row"><strong>自定义与中台同步试卷</strong><span class="text-sub">${papers.length} 套</span></div>
      ${papers.map(p => `<div class="management-row"><div>${esc(p.name)}${p.source === "middle_platform" ? ` <span class="badge-mp">中台·${esc(p.sync_month || "12月")}</span>` : ""}<p class="text-sub">${esc(p.subject)} · ${p.student_count} 名学生</p></div>
        <div class="management-actions"><button class="btn btn-sm" data-paper="${esc(p.id)}" onclick="Management.rename(this.dataset.paper)">改名</button>
        <button class="btn btn-sm" data-paper="${esc(p.id)}" onclick="Management.remove(this.dataset.paper)">删除</button></div></div>`).join("")}
      </section>` + mpPanel(data);
  }
  function inputDialog(title, label, value = "", secret = false, repeat = false) {
    return new Promise(resolve => {
      const dlg = document.createElement("dialog");
      dlg.className = "management-dialog";
      dlg.setAttribute("aria-label", title);
      dlg.innerHTML = `<form><h2 class="card-title"></h2><label></label><input class="input" required autofocus>
        ${repeat ? '<label>再次输入新口令</label><input class="input" type="password" required autocomplete="new-password">' : ""}
        <div class="management-actions"><button type="button" class="btn">取消</button><button class="btn btn-primary" type="submit">确认</button></div></form>`;
      const form = dlg.querySelector("form");
      const [first, again] = dlg.querySelectorAll("input");
      form.querySelector("h2").textContent = title;
      form.querySelector("label").textContent = label;
      first.id = "management-input";
      form.querySelector("label").htmlFor = first.id;
      first.type = secret ? "password" : "text";
      first.autocomplete = repeat ? "new-password" : secret ? "current-password" : "off";
      first.value = value;
      if (again) {
        again.id = "management-repeat";
        form.querySelectorAll("label")[1].htmlFor = again.id;
        again.oninput = () => again.setCustomValidity("");
        first.oninput = () => again.setCustomValidity("");
      }
      let result = null;
      form.onsubmit = event => {
        event.preventDefault();
        if (!first.value.trim()) return;
        if (again && again.value !== first.value) {
          again.setCustomValidity("两次输入的口令不同"); again.reportValidity(); return;
        }
        result = first.value;
        dlg.close();
      };
      dlg.querySelector('[type="button"]').onclick = () => dlg.close();
      dlg.onclose = () => { dlg.remove(); resolve(result); };
      document.body.appendChild(dlg);
      dlg.showModal();
      first.focus();
      first.select();
    });
  }
  async function passcodeHeaders() {
    if (!status().protected) return {};
    const pass = await inputDialog("验证教研修改口令", "当前口令", "", true);
    return pass === null ? null : {"X-Baofen-Passcode": encodeURIComponent(pass)};
  }
  async function ruleRequest(url, init) {
    const headers = await passcodeHeaders();
    if (headers === null) return new Response(JSON.stringify({detail: "已取消"}), {status: 400});
    return fetch(url, {...init, headers: {...init.headers, ...headers, ...versionHeader()}});
  }
  async function mutate(url, method, payload, guard = false) {
    try {
      const init = {method, headers: {"Content-Type": "application/json", ...versionHeader()}};
      if (payload) init.body = JSON.stringify(payload);
      const res = guard ? await ruleRequest(url, init) : await fetch(url, init);
      if (!res.ok) throw new Error((await res.json()).detail || "保存失败");
      STATE.paperCache = {};
      STATE.sandboxResult = null;
      STATE.sandboxRules = null;
      await fetchBootstrap();
      renderCurrentView();
      return true;
    } catch (err) { toast(err.message); return false; }
  }
  async function toggle() {
    const enabled = !status().protected;
    const new_passcode = enabled ? await inputDialog("开启教研修改口令", "新口令", "", true, true) : null;
    if (enabled && new_passcode === null) return;
    if (await mutate("/api/management/security", "PUT", {enabled, new_passcode}, true)) toast(enabled ? "教研修改口令已开启" : "教研修改口令已关闭");
  }
  async function rename(id) {
    const p = status().papers.find(p => p.id === id);
    const name = (await inputDialog("试卷改名", "试卷名称", p.name))?.trim();
    if (!name || name === p.name || !confirm("将这套试卷改名为「" + name + "」？")) return;
    if (await mutate("/api/papers/" + encodeURIComponent(id), "PATCH", {name})) toast("试卷名称已更新");
  }
  async function remove(id) {
    const p = status().papers.find(p => p.id === id);
    if (!confirm(`删除「${p.name}」及其 ${p.student_count} 名学生的成绩？此操作无法撤销。`)) return;
    if (await mutate("/api/papers/" + encodeURIComponent(id), "DELETE", null, true)) toast("自定义试卷已删除");
  }
  async function backup() {
    try {
      const res = await fetch("/api/management/backup", {cache: "no-store"});
      if (!res.ok) throw new Error((await res.json()).detail);
      const href = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = href;
      link.download = "家辉高中私塾_全量备份_" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(href), 60000);
    } catch (err) { toast(err.message || "备份导出失败"); }
  }
  async function restore(input) {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    try {
      const b = JSON.parse(await file.text());
      if (b.format !== "jhss-baofen" || b.schema !== 2 || !Array.isArray(b.db?.papers) || !b.db.students) throw new Error("请选择本系统导出的全量 JSON 备份");
      const count = Object.values(b.db.students).reduce((n,list) => n + list.length, 0);
      if (!confirm(`以「${file.name}」中的 ${b.db.papers.length} 套试卷、${count} 条学生记录及规则替换当前全部数据？`)) return;
      if (await mutate("/api/management/restore", "POST", {backup: b, base_version: status().state_version}, true)) toast("备份已恢复");
    } catch (err) { toast(err instanceof SyntaxError ? "文件不是有效的 JSON 备份" : err.message); }
  }
  function addCustomMonth() {
    const input = document.getElementById("mpAddMonthInput");
    const box = document.getElementById("mpMonthChips");
    const val = (input?.value || "").trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(val)) return toast("请先选择要追加的年月（格式 YYYY-MM）", "warn");
    const existing = box?.querySelector(`input[value="${val}"]`);
    if (existing) {
      existing.checked = true;
      existing.closest("label")?.classList.add("is-checked");
      return toast(`${val} 已勾选，请点击右侧「保存中台月份配置」生效`, "info");
    }
    const lbl = document.createElement("label");
    lbl.className = "mp-month-chip is-checked";
    lbl.innerHTML = `<input type="checkbox" value="${esc(val)}" checked onchange="this.closest('label').classList.toggle('is-checked', this.checked)" /><span>${esc(val)}</span>`;
    box?.appendChild(lbl);
    if (input) input.value = "";
    toast(`已添加 ${val}，点击「保存中台月份配置」后生效`, "info");
  }

  async function saveMpConfig() {
    const months = Array.from(document.querySelectorAll("#mpMonthChips input:checked")).map(i => i.value);
    const enabled = Boolean(document.getElementById("mpEnabledCheck")?.checked);
    try {
      const res = await fetch("/api/middle-platform/config", {
        method: "PUT",
        headers: {"Content-Type": "application/json", ...versionHeader()},
        body: JSON.stringify({enabled, allowed_months: months, strict_month_filter: true}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || "保存中台同步配置失败");
      STATE.paperCache = {};
      await fetchBootstrap();
      renderCurrentView();
      toast(`中台同步月份已更新为：${months.join("、") || "暂停全部月份"}`, "success");
    } catch (err) {
      toast(err.message || "保存失败", "error");
    }
  }

  return {panel, ruleRequest, passcodeHeaders, toggle, rename, remove, backup, restore, addCustomMonth, saveMpConfig};
})();
