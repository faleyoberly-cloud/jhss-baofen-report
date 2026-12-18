const RulePresets = (() => {
  const options = [
    { id: "default", label: "推荐系数", full: "保分通用校准系数", detail: "按暑期签约结果校准" },
    { id: "ermo", label: "二模系数", full: "二模卷参考系数", detail: "2025 二模原参数" },
  ];
  let pending = false;

  function original(id) {
    return id === "default" ? STATE.bootstrap?.default_rules : STATE.bootstrap?.ermo_reference_rules;
  }

  function same(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]));
  }

  function subjectTemplate(id, subject) {
    return original(id)?.[subject] || null;
  }

  function subjectMatches(rule, template, keepGrades = false) {
    if (!rule || !template) return false;
    return (keepGrades || !template.has_grade || same(rule.grades, template.grades)) && same(rule.bands, template.bands) && (rule.min_guarantee_score ?? null) === (template.min_guarantee_score ?? null);
  }

  function subjectMode(subject, rules) {
    const sr = rules?.[subject];
    if (!sr) return "custom";
    if (subjectMatches(sr, subjectTemplate("default", subject))) return "default";
    if (subjectMatches(sr, subjectTemplate("ermo", subject), true)) return "ermo";
    return "custom";
  }

  function isLocked() {
    return (typeof window!=="undefined" && window.baofenRole==="teacher") || Boolean(STATE.bootstrap?.leader_locked);
  }

  async function toggleLeaderLock(wantLocked) {
    if (pending) return;
    pending = true;
    try {
      const res = await fetch("/api/rules/lock", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-Baofen-Version": String(STATE.bootstrap.state_version) },
        body: JSON.stringify({ locked: wantLocked }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || "锁定状态更新失败");
      await fetchBootstrap();
      pending = false;
      if (STATE.view === "rules") renderRulesView();
      toast(wantLocked ? "已开启组长锁定：组长解锁后方可修改系数与等第线" : "组长解锁成功，现在可以修改各科系数与等第线", "success");
    } catch (e) {
      pending = false;
      toast(e.message || "操作失败", "error");
      if (STATE.view === "rules") renderRulesView();
    } finally {
      pending = false;
    }
  }

  function subjectSelector(scope, subject, rules, locked = false) {
    const mode = subjectMode(subject, rules);
    const dis = pending || (scope === "official" && locked) ? "disabled" : "";
    return `<div class="subj-preset-pills" data-subj-preset-scope="${scope}" data-subj-preset-subject="${esc(subject)}" role="group" aria-label="${esc(subject)}系数模式">
      <button type="button" data-subj-mode="default" aria-pressed="${mode === "default"}" ${dis}>推荐</button>
      <button type="button" data-subj-mode="ermo" aria-pressed="${mode === "ermo"}" ${dis}>二模</button>
      <button type="button" data-subj-mode="custom" aria-pressed="${mode === "custom"}" ${dis}>自定义</button>
    </div>`;
  }

  function selector(scope, rules, subjectFilter = null) {
    const subjects = subjectFilter ? [subjectFilter] : ["语文", "数学", "英语", "物理", "化学"];
    const allDefault = subjects.every(s => subjectMatches(rules?.[s], subjectTemplate("default", s)));
    const allErmo = subjects.every(s => subjectMatches(rules?.[s], subjectTemplate("ermo", s), true));
    const active = allDefault ? "default" : allErmo ? "ermo" : null;
    const locked = scope === "official" && isLocked();
    const statusText = subjectFilter
      ? (active ? options.find((o) => o.id === active).full : "自定义系数")
      : (active ? `五科统一：${options.find((o) => o.id === active).full}` : "分学科独立配置中");
    const dis = pending || locked ? "disabled" : "";
    return `<section class="rule-picker" data-rule-scope="${scope}" ${subjectFilter ? `data-rule-subject="${esc(subjectFilter)}"` : ""} aria-label="${scope === "sandbox" ? "沙盒试算预设" : "快捷预设切换"}">
      <div class="rule-picker-heading">
        <strong>${scope === "sandbox" ? `${esc(subjectFilter || "")}沙盒预设` : "快捷预设（也可在下表按单科独立切换）"}</strong>
        <span class="rule-status-chip ${active ? "" : "is-custom"}">${esc(statusText)}</span>
      </div>
      <div class="rule-options">${options.map((o) => `<button type="button" data-rule-preset="${o.id}" aria-pressed="${active === o.id}" ${dis}><b>${subjectFilter ? o.full : `五科一键 · ${o.full}`}</b><small>${o.detail}</small></button>`).join("")}</div>
    </section>`;
  }

  async function applySubject(subject, mode, scope) {
    if (pending) return;
    if (scope === "official" && isLocked()) {
      toast("当前已开启组长锁定，请由管理员取消锁定后修改", "warn");
      return;
    }
    if (mode === "custom") {
      if (scope === "official") {
        const firstInput = document.querySelector(`[data-rate-subject="${subject}"]`);
        if (firstInput) { firstInput.focus(); firstInput.select(); }
        toast(`已定位到【${subject}】自定义区间，修改数值后点击右上角「保存规则修改」生效`, "info");
      }
      return;
    }
    const tpl = subjectTemplate(mode, subject);
    if (!tpl) return toast("预设未加载，请刷新后重试", "error");
    const base = scope === "sandbox" ? (STATE.sandboxRules || STATE.rules) : STATE.rules;
    const nextRules = structuredClone(base);
    const keepGrades = mode === "ermo" && nextRules[subject]?.has_grade && Array.isArray(nextRules[subject]?.grades) ? structuredClone(nextRules[subject].grades) : null;
    nextRules[subject] = structuredClone(tpl);
    if (keepGrades) nextRules[subject].grades = keepGrades;
    await commitRules(nextRules, scope, `【${subject}】已切换为${mode === "default" ? "推荐系数" : "二模系数"}`);
  }

  async function apply(id, scope, subjectFilter = null) {
    if (pending) return;
    if (scope === "official" && isLocked()) {
      toast("当前已开启组长锁定，请由管理员取消锁定后修改", "warn");
      return;
    }
    if (subjectFilter) return applySubject(subjectFilter, id, scope);
    const template = original(id);
    if (!template) return toast("预设未加载，请刷新后重试", "error");
    const nextRules = structuredClone(template);
    if (id === "ermo") {
      const base = scope === "sandbox" ? (STATE.sandboxRules || STATE.rules) : STATE.rules;
      for (const s of ["物理", "化学"]) {
        if (base?.[s]?.grades) nextRules[s].grades = structuredClone(base[s].grades);
      }
    }
    const label = options.find((o) => o.id === id)?.full || "所选预设";
    await commitRules(nextRules, scope, `五科正式规则已切换为${label}`);
  }

  async function commitRules(rules, scope, successMsg) {
    pending = true;
    document.querySelectorAll("[data-rule-preset],[data-subj-mode]").forEach((b) => (b.disabled = true));
    try {
      if (scope === "sandbox") {
        STATE.sandboxRules = rules;
        await runSandbox(STATE.selectedValPaperId);
        toast(`沙盒试算已更新：${successMsg}`, "success");
      } else {
        const res = await Management.ruleRequest("/api/rules", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(rules),
        });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || "保存规则失败");
        STATE.paperCache = {};
        STATE.sandboxResult = null;
        STATE.sandboxRules = null;
        STATE.lastRuleSavedAt = new Date().toLocaleTimeString("zh-CN", { hour12: false });
        STATE.lastRuleSavedMsg = successMsg;
        await fetchBootstrap();
        if (STATE.view === "rules") renderRulesView();
        else renderCurrentView();
        toast(`${successMsg}，全班保分数据已同步重算`, "success");
      }
    } catch (e) {
      toast(e.message || "规则切换失败", "error");
    } finally {
      pending = false;
      if (STATE.view === "rules") renderRulesView();
      // runSandbox renders while pending is true. Release its new controls, too.
      if (STATE.view === "validation" && STATE.sandboxOpen) {
        document.querySelectorAll('[data-rule-scope="sandbox"] [data-rule-preset]').forEach(b => b.disabled = false);
      }
    }
  }

  function badge(calc) {
    return calc.guarantee_eligible === false ? '<span class="guarantee-advice">建议不保分</span>' : "";
  }

  function note(calc) {
    return calc.guarantee_eligible === false
      ? `<div class="guarantee-note">${badge(calc)}<span>当前分数暂未达到保分准入线，建议先按保分报告巩固基础，复测后再评估签约。</span></div>`
      : "";
  }

  document.addEventListener("click", (event) => {
    const subjBtn = event.target.closest("[data-subj-mode]");
    if (subjBtn && !subjBtn.disabled) {
      const box = subjBtn.closest("[data-subj-preset-scope]");
      applySubject(box.dataset.subjPresetSubject, subjBtn.dataset.subjMode, box.dataset.subjPresetScope);
      return;
    }
    const button = event.target.closest("[data-rule-preset]");
    if (button && !button.disabled) {
      const picker = button.closest("[data-rule-scope]");
      apply(button.dataset.rulePreset, picker.dataset.ruleScope, picker.dataset.ruleSubject || null);
    }
  });

  return { selector, subjectSelector, subjectMode, isLocked, toggleLeaderLock, apply, applySubject, badge, note };
})();
