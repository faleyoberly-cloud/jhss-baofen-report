window.PlanStudio = (() => {
  const subjectOrder = ["语文", "数学", "英语", "物理", "化学"];
  const grades = ["高三", "高二", "高一"], tiers = ["卓越", "领航", "腾飞", "乘风"];
  const gradeOptions = ["A", "B+", "B", "B-", "不保分"];
  let session = null, dialog, assetsPromise;
  const h = esc;
  const labelDate = () => new Date().toLocaleDateString("sv-SE");

  async function embeddedLogo(theme) {
    const src = document.querySelector(`.brand-box .logo-for-${theme}`).src;
    if (/^data:image\/png;base64,[a-z0-9+/=]+$/i.test(src)) return src;
    if(new URL(src,location.href).origin!==location.origin)throw Error("品牌图像来源无效");
    const response = await fetch(src);
    if (!response.ok) throw Error("品牌图像读取失败");
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  }

  function assets() {
    if (!assetsPromise) assetsPromise = (async () => {
      let css = "";
      for (const sheet of document.styleSheets) {
        const rules = Array.from(sheet.cssRules);
        if (rules.some((r) => r.selectorText === ".jh-book")) {
          css = rules.map((r) => r.cssText).join("\n");
          break;
        }
      }
      if (!css) throw Error("保分报告样式读取失败");
      const [light, dark] = await Promise.all([embeddedLogo("light"), embeddedLogo("dark")]);
      return { css, light, dark };
    })().catch((e) => { assetsPromise = null; throw e; });
    return assetsPromise;
  }

  function confirmTargetOverride(subject, aiText, nextText) {
    return new Promise((resolve) => {
      const dlg = document.createElement("dialog");
      dlg.className = "management-dialog leader-confirm-dialog";
      dlg.setAttribute("aria-label", "确认更改保分目标");
      dlg.innerHTML = `<form>
        <h2 class="card-title">确认更改报告保分目标</h2>
        <div class="override-summary">
          <div><span>调整学科</span><b>${h(subject)}</b></div>
          <div><span>AI推荐保分</span><b>${h(aiText)}</b></div>
          <div><span>调整后目标</span><b class="text-brand">${h(nextText)}</b></div>
        </div>
        <p class="text-sub" style="font-size:13px;line-height:1.6;margin:10px 0;">调整对外保分目标涉及签约承诺，请务必确认本次更改已经与学科组长沟通并核准。</p>
        <label class="leader-check-row">
          <input type="checkbox" id="leaderConfirmCheck" />
          <span>我确认该保分目标调整<b>已经和组长确认完毕</b></span>
        </label>
        <div class="management-actions" style="margin-top:14px;">
          <button type="button" class="btn" data-cancel>取消</button>
          <button type="submit" class="btn btn-primary" id="leaderConfirmSubmit" disabled>已与组长确认，应用更改</button>
        </div>
      </form>`;
      const check = dlg.querySelector("#leaderConfirmCheck");
      const submit = dlg.querySelector("#leaderConfirmSubmit");
      let ok = false;
      check.onchange = () => { submit.disabled = !check.checked; };
      dlg.querySelector("form").onsubmit = (e) => {
        e.preventDefault();
        if (!check.checked) return;
        ok = true;
        dlg.close();
      };
      dlg.querySelector("[data-cancel]").onclick = () => dlg.close();
      dlg.onclose = () => { dlg.remove(); resolve(ok); };
      document.body.append(dlg);
      dlg.showModal();
    });
  }

  function modal() {
    if (dialog) return dialog;
    dialog = document.createElement("dialog");
    dialog.id = "planStudio";
    dialog.setAttribute("aria-labelledby", "studioHeading");
    dialog.innerHTML = `<header class="studio-head">
      <div><small>家辉高中私塾</small><h2 id="studioHeading">定制保分报告</h2></div>
      <div class="studio-edition-switch" role="group" aria-label="切换报告版本">
        <button type="button" data-edition="parent" aria-pressed="true">家长版（防反推）</button>
        <button type="button" data-edition="teacher" aria-pressed="false">教师讲评版（含小分）</button>
      </div>
      <div class="studio-mobile-tabs">
        <button type="button" data-action="config" aria-pressed="true">配置</button>
        <button type="button" data-action="preview" aria-pressed="false">预览</button>
      </div>
      <button type="button" data-action="close" class="btn">完成</button>
    </header>
    <div class="studio-main">
      <form class="studio-controls" onsubmit="return false"></form>
      <div class="studio-proof"><iframe title="保分报告 A4 预览"></iframe></div>
    </div>
    <footer class="studio-actions">
      <span role="status"></span>
      <button type="button" class="btn btn-share-link" data-action="share">${location.protocol === "file:" ? "下载离线家长报告" : "生成家长手机链接"}</button>
      <button type="button" class="btn" data-action="download">下载独立 HTML</button>
      <button type="button" class="btn btn-teacher-pdf" data-action="print-teacher">下载教师讲评版 PDF</button>
      <button type="button" class="btn btn-primary" data-action="print-parent">下载家长版 PDF</button>
    </footer>`;
    document.body.append(dialog);
    dialog.addEventListener("close", () => { if(dialog.open)return; session = null; dialog.querySelector("iframe").removeAttribute("srcdoc"); });
    dialog.addEventListener("click", handleClick);
    dialog.addEventListener("change", handleChange);
    dialog.addEventListener("input", (e) => {
      if (!session) return;
      if (e.target.dataset.setting) { session.settings[e.target.dataset.setting] = e.target.value; schedulePreview(); }
      if (e.target.dataset.teacher) { const item = previewPerson()?.configs[e.target.dataset.teacher]; if (item) { item.teacher = e.target.value; schedulePreview(); } }
      if (e.target.dataset.overrideInput) {
        const subj = e.target.dataset.overrideInput;
        const cfg = previewPerson()?.configs[subj];
        if (cfg) cfg.draftOverride = e.target.value;
      }
    });
    return dialog;
  }

  function status(message) { dialog.querySelector('[role="status"]').textContent = message; }
  function enable(ready) { for (const b of dialog.querySelectorAll(".studio-actions button")) b.disabled = !ready; }

  function recordDate(p, previousDate) {
    const date = p.exam_date || p.created_at;
    if (date && Number.isFinite(Date.parse(date))) return Date.parse(date);
    const text = [p.term, p.name, p.id].join(" "), year = +(text.match(/20\d\d/) || [0])[0];
    if (!year) return previousDate + 1;
    const month = +(text.match(/(?:^|\D)(1[0-2]|0?[1-9])\s*月/) || [])[1] || (/秋|autumn/.test(text) ? 11 : /暑|夏|summer/.test(text) ? 8 : /春/.test(text) ? 4 : 1);
    return Date.UTC(year, month - 1);
  }

  function validTiers(subject, grade) {
    return tiers.filter((tier) => {
      const entries = STATE.bootstrap.syllabuses.filter((t) => t.subject === subject && t.grade === grade && t.tier === tier);
      return entries.some((t) => t.term.includes("寒")) && entries.some((t) => t.term.includes("春"));
    });
  }

  function defaults(records, sourceId, pin) {
    const source = records.find((r) => r.paper.id === sourceId && r.row.student_id === pin);
    const selected = source || records[0], grade = grades.find((g) => validTiers(selected.paper.subject, g).length);
    if (!grade) throw Error(`缺少${selected.paper.subject}寒春成对大纲`);
    const available = validTiers(selected.paper.subject, grade), hint = Syllabus.recommendTier(selected.row);
    const isGradeSubj = Boolean(STATE.rules?.[selected.paper.subject]?.has_grade);
    const savedOv = ExpertCopy.actualTargetOverride ? ExpertCopy.actualTargetOverride(selected.paper, selected.row.calc) : null;
    const initVal = savedOv
      ? String(savedOv.value)
      : (isGradeSubj ? (selected.row.calc.grade || "不保分") : (selected.row.calc.guarantee_eligible === false ? "不保分" : String(selected.row.calc.final_score)));
    return { records, record: selected, grade, tier: available.includes(hint) ? hint : available[0], teacher: "", override: savedOv, draftOverride: initVal };
  }

  async function start(paperId, ids, batch, options = {}, prior = null) {
    const d = modal();
    const pane = prior ? d.dataset.pane : "config";
    d.dataset.pane = pane;
    d.querySelectorAll(".studio-mobile-tabs button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.action === pane)));
    if (!d.open) d.showModal();
    const controls = d.querySelector(".studio-controls"), scroll = controls.scrollTop;
    const proofScroll = prior ? d.querySelector("iframe").contentWindow?.scrollY || 0 : 0;
    const edition = prior?.edition || "parent";
    d.querySelectorAll("[data-edition]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.edition === edition)));
    const mpCtx = window.__MP_CONTEXT__ || {};
    const s = session = {
      batch, paperId, ids, options, edition,
      people: [], preview: 0, selected: new Set(),
      settings: prior?.settings || { advisor: mpCtx.advisorName || "", goal: "", note: "", date: labelDate() },
      allSubjects: prior?.allSubjects || false,
    };
    controls.innerHTML = "<p>正在匹配测评记录与保分教学大纲…</p>";
    enable(false);
    status("正在读取");
    d.querySelector(".studio-actions [data-action=download]").textContent = batch ? "打包 HTML ZIP" : "下载独立 HTML";
    const shareButton=d.querySelector(".studio-actions [data-action=share]");
    shareButton.hidden=batch && location.protocol==="file:";
    if(location.protocol!=="file:")shareButton.textContent=batch?"批量生成家长链接":"生成家长手机链接";
    try {
      const [source, brand] = await Promise.all([ensurePaperLoaded(paperId), assets()]);
      const rows = new Map(source.cohort.results.map(row => [row.student_id, row]));
      const sourceRecords = new Map(source.students.map(stu => [stu.id, stu]));
      const account = stu => String(stu?.student_no || "").trim();
      const sourceCounts = new Map();
      for (const stu of source.students) {
        const number = account(stu);
        sourceCounts.set(number, (sourceCounts.get(number) || 0) + 1);
      }
      const requestedNumbers = new Set(ids.map(id => account(sourceRecords.get(id)))
        .filter(n => n && sourceCounts.get(n) === 1));
      // 工单深链仅使用已认证工单指向的测评；手动跨卷合订至少需要稳定且没有歧义的学号。
      const others = !options.strictIdentity && requestedNumbers.size
        ? await Promise.all(STATE.bootstrap.papers.filter(p => p.student_count && p.id !== paperId)
          .map(p => ensurePaperLoaded(p.id)))
        : [];
      if (s !== session) return;
      s.brand = brand;
      const related = new Map();
      for (const [order, data] of others.entries()) {
        const byNumber = new Map();
        for (const stu of data.students) {
          const number = account(stu);
          if (requestedNumbers.has(number)) {
            byNumber.set(number, byNumber.has(number) ? null : stu);
          }
        }
        const otherRows = new Map(data.cohort.results.map(row => [row.student_id, row]));
        for (const [number, stu] of byNumber) {
          const row = stu && otherRows.get(stu.id);
          if (!row) continue;
          if (!related.has(number)) related.set(number, []);
          related.get(number).push({paper:data.paper, row, date:recordDate(data.paper, 0), order});
        }
      }
      for (const id of ids) {
        const row = rows.get(id);
        if (!row) continue;
        const groups = {[source.paper.subject]: [{paper:source.paper, row, date:recordDate(source.paper, 0), order:-1}]};
        const number = account(sourceRecords.get(id));
        if (requestedNumbers.has(number)) {
          for (const rec of related.get(number) || []) {
            if (rec.row.name.trim() === row.name.trim()) (groups[rec.paper.subject] ||= []).push(rec);
          }
        }
        const configs = {};
        for (const subject of subjectOrder.filter(k => groups[k])) {
          const sorted = groups[subject].sort((a,b) => b.date - a.date || b.order - a.order);
          const pinCurrent = batch || options.preferCurrent || options.strictIdentity;
          configs[subject] = defaults(sorted, pinCurrent ? source.paper.id : null, id);
        }
        s.people.push({ id, name: row.name, configs, subject: source.paper.subject, chosen: new Set([source.paper.subject]) });
        s.selected.add(id);
      }
      if (!s.people.length) throw Error("当前筛选结果没有可生成保分报告的学生");
      if (prior?.people.length) {
        s.selected.clear();
        for (const person of s.people) {
          const old = prior.people.find((v) => v.id === person.id);
          if (!old) continue;
          if (prior.selected.has(person.id)) s.selected.add(person.id);
          person.chosen = new Set(Object.keys(person.configs).filter((k) => (batch && s.allSubjects) || old.chosen.has(k)));
          if (!person.chosen.size) person.chosen.add(person.subject);
          for (const [k, cfg] of Object.entries(person.configs)) {
            const prev = old.configs[k];
            if (!prev) continue;
            cfg.teacher = prev.teacher;
            cfg.override = prev.override || null;
            cfg.draftOverride = prev.draftOverride ?? cfg.draftOverride;
            cfg.record = cfg.records.find((r) => r.paper.id === prev.record.paper.id && r.row.student_id === prev.record.row.student_id) || cfg.record;
            if (validTiers(k, prev.grade).includes(prev.tier)) { cfg.grade = prev.grade; cfg.tier = prev.tier; }
          }
        }
        s.preview = Math.max(0, s.people.findIndex((v) => v.id === prior.people[prior.preview]?.id));
      }
      render();
      if (prior) {
        controls.scrollTop = scroll;
        const frame = d.querySelector("iframe");
        frame.addEventListener("load", () => frame.contentWindow.scrollTo(0, proofScroll), { once: true });
      }
      updatePreview();
    } catch (e) {
      if (session === s) { status(e.message); controls.textContent = e.message; enable(false); }
    }
  }

  const previewPerson = () => session?.people[session.preview];
  function options(values, current) { return values.map((t) => `<option${current === t ? " selected" : ""}>${h(t)}</option>`).join(""); }

  function render() {
    const s = session, p = previewPerson(), subjects = Object.keys(p.configs);
    const selected = s.selected.size;
    dialog.querySelector(".studio-controls").innerHTML = `${s.batch ? `<fieldset><legend>本次交付学生 · ${selected} / ${s.people.length}</legend>
      <div class="studio-inline"><button type="button" data-action="all">全选当前筛选结果</button><button type="button" data-action="none">清空</button></div>
      <div class="studio-roster">${s.people.map((v, i) => `<label><input type="checkbox" data-person="${i}" ${s.selected.has(v.id) ? "checked" : ""}>${h(v.name)}</label>`).join("")}</div>
      <label>预览与单独调整<select data-preview>${s.people.map((v, i) => `<option value="${i}" ${s.preview === i ? "selected" : ""}>${h(v.name)}</option>`).join("")}</select></label>
      <label>批量科目范围<select data-scope><option value="current">仅当前卷单科</option><option value="all" ${s.allSubjects ? "selected" : ""}>各生全部已考科目</option></select></label>
    </fieldset>` : ""}
      <div class="studio-banner">
        <b>${h(p.name)} · ${subjects.length} 科测评</b>
        <p>${s.edition === "parent" ? "家长版为一张 A4 正反两面，包含学科分析雷达图、提分处方与详细课程安排。" : "当前预览<b>教师讲评版</b>：含逐题小分表、四档回收拆解与高频错题原题讲评要点，供内部备课。"}</p>
        ${!s.batch && subjects.length > 1 ? `<div class="studio-inline"><button type="button" data-action="single">仅当前科目</button><button type="button" data-action="multi">选择全部已考科目</button></div>` : ""}
      </div>
      ${subjects.map((k) => {
        const cfg = p.configs[k], chosen = p.chosen.has(k);
        const rec = cfg.record, tgt = ExpertCopy.effectiveTarget(rec.paper, rec.row.calc, cfg.override);
        const curDraft = cfg.draftOverride != null ? String(cfg.draftOverride) : String(tgt.rawValue);
        const targetEditor = tgt.isGradeSubj
          ? `<select data-override-input="${h(k)}">${gradeOptions.map((g) => `<option value="${g}" ${curDraft === g ? "selected" : ""}>${g === "不保分" ? "暂不保分（先夯基）" : "保 " + g}</option>`).join("")}</select>`
          : `<input type="text" inputmode="decimal" data-override-input="${h(k)}" value="${h(curDraft)}" placeholder="目标分或 不保分" />`;
        return `<fieldset>
          <legend>${s.batch ? h(k) : `<label><input type="checkbox" data-subject="${h(k)}" ${chosen ? "checked" : ""}> ${h(k)}</label>`}</legend>
          ${chosen ? `
            <label>测评卷次<select data-record="${k}">${cfg.records.map((r, i) => `<option value="${i}" ${r === cfg.record ? "selected" : ""}>${h(r.paper.name)} · ${h(r.row.class_type || "未填班型")} · ${h(r.row.calc.current_total)} 分</option>`).join("")}</select></label>
            <div class="studio-target-box">
              <div class="studio-target-ai"><span>AI推荐保分：</span><b>${h(tgt.aiShort)}</b>${tgt.isAdjusted ? `<em class="studio-override-tag">✓ 实际保分已确认：${h(tgt.displayMain)}</em>` : tgt.hasOverride ? `<em class="studio-override-tag">✓ 已确认采用 AI 推荐</em>` : ""}</div>
              <div class="studio-target-row">
                <label style="flex:1;margin:0;">实际保分目标${targetEditor}</label>
                <button type="button" class="btn btn-xs btn-primary studio-confirm-btn" data-confirm-override="${h(k)}">确认保分</button>
                ${tgt.isAdjusted ? `<button type="button" class="btn btn-xs" data-reset-override="${h(k)}">恢复推荐</button>` : ""}
              </div>
            </div>
            <div class="studio-pair"><label>学段<select data-grade="${k}">${options(grades.filter((g) => validTiers(k, g).length), cfg.grade)}</select></label><label>推荐班型<select data-tier="${k}">${options(validTiers(k, cfg.grade), cfg.tier)}</select></label></div>
            <label>授课老师<input data-teacher="${k}" maxlength="30" value="${h(cfg.teacher)}" placeholder="填写主讲老师姓名"></label>
          ` : `<small>未选入本册</small>`}
        </fieldset>`;
      }).join("")}
      <fieldset>
        <legend>${s.batch ? "批量保分报告设置" : "落款与老师补充建议"}</legend>
        <div class="studio-pair"><label>规划顾问<input maxlength="30" data-setting="advisor" value="${h(s.settings.advisor)}" placeholder="如：王老师"></label><label>日期<input type="date" data-setting="date" value="${h(s.settings.date)}"></label></div>
        <label>老师补充建议（选填，填写后显示在反面报告与手机链接底部）<textarea data-setting="note" maxlength="400" placeholder="留空则不显示额外寄语框；如需针对性补充可填写">${h(s.settings.note)}</textarea></label>
      </fieldset>`;
    enable(selected > 0);
  }

  function chosenSubjectsFor(p) {
    return Object.entries(p.configs).filter(([k]) => p.chosen.has(k)).map(([, cfg]) => {
      const { paper, row } = cfg.record, { grade, tier, teacher, override } = cfg;
      return { paper, row, grade, tier, teacher, override, plan: Syllabus.makePlan(STATE.bootstrap.syllabuses, paper, row, { grade, tier }) };
    });
  }

  function book(p, offset = 0, edition = session.edition) {
    return PlanPrint.pages(chosenSubjectsFor(p), session.settings, session.brand, offset, edition);
  }

  function updatePreview() {
    const s = session, p = previewPerson();
    if (!p) return;
    try {
      const pages = book(p, 0, s.edition);
      const edLabel = s.edition === "teacher" ? "教师讲评版" : "家长版";
      s.previewHTML = PlanPrint.documentHTML(pages, `${p.name} · 家辉保分报告（${edLabel}）`, s.brand);
      dialog.querySelector("iframe").srcdoc = s.previewHTML;
      status(`${s.batch ? `已选 ${s.selected.size} 人 · ` : ""}${p.name} · ${edLabel} ${pages.length} 页`);
      enable(s.selected.size > 0);
    } catch (e) { s.previewHTML = ""; enable(false); status(e.message); }
  }

  let timer;
  function schedulePreview() { clearTimeout(timer); timer = setTimeout(updatePreview, 250); }

  function handleChange(e) {
    if (!session) return;
    const el = e.target, ds = el.dataset, p = previewPerson(), s = session;
    if ("person" in ds) { const id = s.people[Number(ds.person)].id; if (el.checked) s.selected.add(id); else s.selected.delete(id); }
    else if ("preview" in ds) s.preview = Number(el.value);
    else if ("scope" in ds) {
      s.allSubjects = el.value === "all";
      for (const v of s.people) {
        v.chosen = new Set(s.allSubjects ? Object.keys(v.configs) : [v.subject]);
        const cfg = v.configs[v.subject];
        const pinned = cfg.records.find((r) => r.paper.id === s.paperId && r.row.student_id === v.id);
        cfg.record = s.allSubjects ? cfg.records[0] : pinned || cfg.record;
        const hint = Syllabus.recommendTier(cfg.record.row);
        if (validTiers(v.subject, cfg.grade).includes(hint)) cfg.tier = hint;
      }
    }
    else if (ds.subject) { if (el.checked) p.chosen.add(ds.subject); else if (p.chosen.size > 1) p.chosen.delete(ds.subject); else { el.checked = true; status("请保留至少一个科目"); return; } }
    else if (ds.record) {
      const c = p.configs[ds.record];
      c.record = c.records[Number(el.value)];
      const isG = Boolean(STATE.rules?.[ds.record]?.has_grade);
      const savedOv = ExpertCopy.actualTargetOverride ? ExpertCopy.actualTargetOverride(c.record.paper, c.record.row.calc) : null;
      c.override = savedOv;
      c.draftOverride = savedOv ? String(savedOv.value) : (isG ? (c.record.row.calc.grade || "不保分") : (c.record.row.calc.guarantee_eligible === false ? "不保分" : String(c.record.row.calc.final_score)));
      const ts = validTiers(ds.record, c.grade), hint = Syllabus.recommendTier(c.record.row);
      c.tier = ts.includes(hint) ? hint : ts[0];
    }
    else if (ds.grade) { const c = p.configs[ds.grade]; c.grade = el.value; const ts = validTiers(ds.grade, c.grade); if (!ts.includes(c.tier)) c.tier = ts[0]; }
    else if (ds.tier) p.configs[ds.tier].tier = el.value;
    else if (ds.overrideInput) { p.configs[ds.overrideInput].draftOverride = el.value; return; }
    else return;
    render();
    updatePreview();
  }

  function save(blob, name) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }

  const safeName = (s) => String(s).replace(/(?:\+?86[ -]?)?1[3-9](?:[ -]?\d){9}/g,"已隐藏").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_");

  function printDocument(html) {
    const frame = document.createElement("iframe");
    frame.title = "打印保分报告";
    frame.className = "studio-print-frame";
    frame.onload = async () => {
      await frame.contentDocument.fonts?.ready;
      frame.contentWindow.addEventListener("afterprint", () => frame.remove(), { once: true });
      frame.contentWindow.focus();
      frame.contentWindow.print();
    };
    frame.srcdoc = html;
    dialog.append(frame);
  }

  const busy=new WeakSet();
  async function handleClick(e) {
    const button=e.target.closest(".studio-actions button,[data-confirm-override]");
    if (!button) return runClick(e);
    if (busy.has(button)) return;
    busy.add(button);
    const label=button.innerHTML;
    button.disabled=true;button.textContent="处理中…";
    try {await runClick({target:button});}
    finally {
      setTimeout(()=>{busy.delete(button);button.innerHTML=label;button.disabled=!session?.selected.size;},button.dataset.action==="share"?0:400);
    }
  }
  async function runClick(e) {
    const edBtn = e.target.closest("[data-edition]");
    if (edBtn && session) {
      session.edition = edBtn.dataset.edition;
      dialog.querySelectorAll("[data-edition]").forEach((b) => b.setAttribute("aria-pressed", String(b === edBtn)));
      render();
      updatePreview();
      return;
    }
    const ovSubj = e.target.closest("[data-confirm-override]")?.dataset.confirmOverride;
    if (ovSubj && session) {
      const p = previewPerson(), cfg = p?.configs[ovSubj];
      if (!cfg) return;
      const isG = Boolean(STATE.rules?.[ovSubj]?.has_grade);
      const rawVal = String(cfg.draftOverride ?? "").trim();
      const maxM = cfg.record.row.calc.final_full_mark || 150;
      let parsedVal;
      if (isG) {
        if (!gradeOptions.includes(rawVal)) return toast("请选择有效的保分等第", "error");
        parsedVal = rawVal;
      } else if (rawVal === "不保分" || rawVal === "暂不保分") {
        parsedVal = "不保分";
      } else {
        const num = Number(rawVal);
        if (!rawVal || !Number.isFinite(num) || num < 0 || num > maxM) return toast(`请输入 0 至 ${maxM} 之间的有效目标分数，或填「不保分」`, "error");
        parsedVal = num === 0 ? "不保分" : num;
      }
      const aiObj = ExpertCopy.effectiveTarget(cfg.record.paper, cfg.record.row.calc, null);
      const changed = isG
        ? parsedVal !== aiObj.aiRawValue
        : (parsedVal === "不保分") !== (aiObj.aiRawValue === "不保分") || (parsedVal !== "不保分" && Math.abs(Number(parsedVal) - Number(aiObj.aiRawValue)) > 1e-6);
      const nextText = isG
        ? (parsedVal === "不保分" ? "暂不保分" : `保 ${parsedVal}`)
        : (parsedVal === "不保分" ? "暂不保分" : `${parsedVal} 分`);
      if (changed) {
        const ok = await confirmTargetOverride(ovSubj, aiObj.aiShort, nextText);
        if (!ok) return;
      }
      if (typeof saveStudentActualContract === "function") {
        const updatedRow = await saveStudentActualContract(cfg.record.paper.id, cfg.record.row.student_id, parsedVal);
        if (updatedRow) cfg.record.row = updatedRow;
      }
      cfg.override = { value: parsedVal, confirmed: true, fromActual: true, confirmedAt: new Date().toLocaleTimeString("zh-CN", { hour12: false }) };
      cfg.draftOverride = String(parsedVal);
      render();
      updatePreview();
      toast(changed ? `【${ovSubj}】实际保分已改为「${nextText}」（已与组长确认并同步云端）` : `【${ovSubj}】已确认实际保分为 AI 推荐「${nextText}」`, "success");
      return;
    }
    const rstSubj = e.target.closest("[data-reset-override]")?.dataset.resetOverride;
    if (rstSubj && session) {
      const p = previewPerson(), cfg = p?.configs[rstSubj];
      if (!cfg) return;
      const aiObj = ExpertCopy.effectiveTarget(cfg.record.paper, cfg.record.row.calc, null);
      if (typeof saveStudentActualContract === "function") {
        const updatedRow = await saveStudentActualContract(cfg.record.paper.id, cfg.record.row.student_id, aiObj.aiRawValue);
        if (updatedRow) cfg.record.row = updatedRow;
      }
      cfg.override = { value: aiObj.aiRawValue, confirmed: true, fromActual: true };
      cfg.draftOverride = String(aiObj.aiRawValue);
      render();
      updatePreview();
      toast(`【${rstSubj}】实际保分已恢复为 AI 推荐目标「${aiObj.aiShort}」`, "success");
      return;
    }

    const cmd = e.target.closest("[data-action]")?.dataset.action;
    if (!cmd) return;
    if (cmd === "preview" || cmd === "config") {
      dialog.dataset.pane = cmd;
      dialog.querySelectorAll(".studio-mobile-tabs button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.action === cmd)));
      return;
    }
    if (cmd === "close") { dialog.close(); return; }
    const s = session, p = previewPerson();
    if (!p) return;
    if (cmd === "all" || cmd === "none") { s.selected = new Set(cmd === "all" ? s.people.map((v) => v.id) : []); render(); updatePreview(); return; }
    if (cmd === "multi" || cmd === "single") { p.chosen = new Set(cmd === "multi" ? Object.keys(p.configs) : [p.subject]); render(); updatePreview(); return; }

    try {
      if (!s.selected.size) return;
      if (cmd === "share") {
        if (location.protocol === "file:") {
          const html = PlanPrint.documentHTML(book(p, 0, "parent"), p.name + " · 家长保分报告", s.brand);
          save(new Blob([html], {type:"text/html;charset=utf-8"}), safeName(p.name) + "_家长保分报告.html");
          status("已下载当前学生的独立家长版 HTML。网络 H5 链接需在已授权的在线工作台生成。");
          toast("已下载当前学生的家长报告", "success");
          return;
        }
        if(s.batch){
          const selected=s.people.filter(v=>s.selected.has(v.id));
          const rows=[{cells:["学生","学科","有效期至","专属链接（仅单独发送给对应家长）"]}];
          enable(false);
          const started=Date.now();
          try{
            for(const person of selected){
              if(s!==session)break;
              if(rows.length>1 && (rows.length-1)%60===0)await new Promise(r=>setTimeout(r,61000));
              if(s!==session)break;
              status("正在生成 "+rows.length+" / "+selected.length);
              const subjects=chosenSubjectsFor(person);
              const overrides=Object.fromEntries(Object.entries(person.configs).map(([k,v])=>[k,v.override]));
              const payload=ExpertCopy.buildParentSharePayload(person,subjects,s.settings,overrides);
              const {shareUrl,expires}=await ShareView.createLink(payload,()=>s===session);
              rows.push({cells:[person.name,subjects.map(x=>x.paper.subject).join("、"),expires,shareUrl]});
            }
          }finally{
            if(rows.length>1 && !document.documentElement.classList.contains("staff-locked")){
              save(WorkbookTools.buildXlsxBlob([{name:"专属链接",widths:[20,24,18,90],rows}]),"家长链接_仅供教师分发_"+started+".xlsx");
            }
            if(s===session)enable(true);
          }
          status("已生成 "+(rows.length-1)+" 份链接。请逐条发送，勿转发整张表。");
          return;
        }
        const chosen = chosenSubjectsFor(p);
        const overrides = Object.fromEntries(Object.entries(p.configs).map(([k, cfg]) => [k, cfg.override]));
        const payload = ExpertCopy.buildParentSharePayload(p, chosen, s.settings, overrides);
        await ShareView.createAndShowModal(payload);
        return;
      }
      if (cmd === "print-parent" || cmd === "print-teacher") {
        const ed = cmd === "print-teacher" ? "teacher" : "parent";
        const edName = ed === "teacher" ? "教师讲评版" : "家长版";
        const selectedPeople = s.people.filter((v) => s.selected.has(v.id));
        const all = [];
        for (const v of selectedPeople) all.push(...book(v, all.length, ed));
        const title = s.batch
          ? `家辉高中私塾 · 批量保分报告（${edName}）`
          : `${p.name} · 家辉保分报告（${edName}）`;
        const filename = s.batch
          ? `家辉高中私塾_批量保分报告_${edName}_${s.settings.date || labelDate()}.pdf`
          : `${safeName(p.name)}_家辉保分报告_${edName}.pdf`;
        const docHtml = PlanPrint.documentHTML(all, title, s.brand);
        enable(false);
        status(`正在生成${edName} PDF（共 ${all.length} 页）…`);
        try {
          await PdfExport.downloadPlanHtmlAsPdf(docHtml, s.brand.css, filename, (cur, total) => {
            status(`正在生成${edName} PDF（${cur}/${total} 页）…`);
          });
          status(`已下载 ${filename}（${all.length} 页）`);
          toast(`已直接下载「${filename}」`, "success");
        } catch (pdfErr) {
          console.warn("PDF direct export fallback:", pdfErr);
          printDocument(docHtml);
          toast(`当前浏览器受限，已为您切换打印另存 PDF 窗口`, "info");
        } finally {
          enable(s.selected.size > 0);
        }
        return;
      }
      if (cmd !== "download") return;
      const ed = s.edition, edName = ed === "teacher" ? "教师讲评版" : "家长版";
      if (!s.batch) {
        const html = PlanPrint.documentHTML(book(p, 0, ed), `${p.name} · 家辉保分报告（${edName}）`, s.brand);
        save(new Blob([html], { type: "text/html;charset=utf-8" }), `${safeName(p.name)}_家辉保分报告_${edName}.html`);
        toast(`已下载「${p.name}」${edName}保分报告`, "success");
        return;
      }
      const files = [], links = [], used = new Set();
      for (const v of s.people.filter((v) => s.selected.has(v.id))) {
        const pages = book(v, 0, ed), base = safeName(v.name), suffix = `_家辉保分报告_${edName}.html`;
        let name = base + suffix, i = 1;
        while (used.has(name)) name = `${base}_${++i}${suffix}`;
        used.add(name);
        files.push({ name, data: PlanPrint.documentHTML(pages, `${v.name} · 家辉保分报告（${edName}）`, s.brand) });
        links.push(`<li><a href="${h(encodeURIComponent(name))}">${h(safeName(v.name))} · ${h([...v.chosen].join("、"))} · ${pages.length} 页</a></li>`);
      }
      files.push({ name: "批量保分报告目录总览.html", data: `<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>批量保分报告目录</title><body style="max-width:44rem;margin:3rem auto;padding:1rem;color:#38234e;font:16px/2 system-ui"><h1>家辉高中私塾 · 保分报告目录（${edName}）</h1><p>${h(s.settings.date)}　共 ${files.length} 份</p><ol>${links.join("")}</ol></body></html>` });
      save(WorkbookTools.makeZip(files), `家辉高中私塾_批量保分报告_${edName}_${s.settings.date || labelDate()}.zip`);
      status(`已打包 ${files.length - 1} 份${edName}保分报告`);
      toast(`已打包导出 ${files.length - 1} 份${edName}保分报告 ZIP`, "success");
    } catch (error) {
      status("生成失败 · " + error.message);
      toast("生成失败：" + error.message, "error");
    }
  }

  function refresh() {
    // Keep the report, focus and comments stable until the teacher closes it.
    return false;
  }

  function open(paperId, id, options = {}) {
    const selection = typeof options === "boolean" ? {preferCurrent: options} : (options || {});
    return start(paperId, [id], false, selection);
  }

  return { refresh, open, openBatch: (paperId, rows) => start(paperId, rows.map(r => r.student_id), true), confirmTargetOverride };
})();
