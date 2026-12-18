/* 家长 H5 收取单份、定期失效的授权快照；教师工作台使用同一白名单发送。 */
const ShareView = (() => {
  const h = value => String(value ?? "").replace(/[&<>"']/g,
    c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const tokenPattern = /^jh[0-9a-f]{32}\.\d{13}\.[a-f0-9]{64}$/;
  // The separate Python gateway issues opaque 128-bit IDs. The Edge build removes this compatibility branch.
  const validId = id => tokenPattern.test(id) || /^jh[0-9a-f]{32}$/.test(id);
  const colorPattern = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
  const text = value => typeof value === "string" ? value.replace(/(?:\+?86[ -]?)?1[3-9](?:[ -]?\d){9}/g,"[已隐藏]").slice(0, 1200) : "";
  // Historical reports retain the original snapshot on the server. Modernize labels at display time.
  const displayText = value => text(value)
    .replaceAll("家校" + "协同配合", "阶段跟进")
    .replaceAll("已" + "过关", "已掌握")
    .replace(/(?:学科素养|核心素养|核心能力)画像/g, "学科分析");
  const displayed = value => h(displayText(value));
  const fraction = value => Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const map = (list, fn, limit=80) => Array.isArray(list) ? list.slice(0,limit).filter(item => item && typeof item === "object" && !Array.isArray(item)).map(fn) : [];
  const words = list => Array.isArray(list) ? list.slice(0,16).map(text).filter(Boolean) : [];
  const fields = (item, keys) => Object.fromEntries(keys.map(key => [key,text(item[key])]));
  const color = value => typeof value==="string" && colorPattern.test(value) ? value : "#725491";

  function publicSnapshot(plan) {
    const subjects = map(plan?.subjects, s => ({
      ...fields(s,["subject","target_short","target_display","teacher"]),
      radar_title: ParentCopy.radarTitle(text(s.subject)),
      current_total:Number.isFinite(s.current_total) ? s.current_total : 0,
      full_mark:Number.isFinite(s.full_mark) ? s.full_mark : 0,
      is_grade_subject:s.is_grade_subject === true, target_eligible:s.target_eligible === true,
      abilities:map(s.abilities,d=>({...fields(d,["name","short","level","comment"]),color:color(d.color),
        tested:d.tested === true,score100:fraction(d.score100),weakLeaves:words(d.weakLeaves)}),10),
      weak_items:map(s.weak_items,w=>({...fields(w,["priority","topic","section","path","cause","fix","lessonHint","examTag"]),
        badgeTone:["p1","p2","p3"].includes(w.badgeTone) ? w.badgeTone : ""}),8),
      stages:map(s.stages,st=>({...fields(st,["season","range","name","modules","goal","habit"]),focus:words(st.focus)}),24)
    }),5);
    if (!text(plan?.student_name) || !subjects.length) throw Error("报告内容不完整，请联系老师重新生成。");
    return {...fields(plan,["student_name","date","advisor","note"]),subjects};
  }
  function isShareRoute() {
    return document.documentElement.hasAttribute("data-parent-shell") || new URLSearchParams(location.search).has("share") || location.hash.startsWith("#share-data=");
  }

  async function copyText(text, btnEl, okLabel = "✓ 已复制") {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    if (btnEl) {
      const old = btnEl.textContent;
      btnEl.textContent = okLabel;
      btnEl.classList.add("btn-saved-flash");
      setTimeout(() => { if (btnEl.isConnected) { btnEl.textContent = old; btnEl.classList.remove("btn-saved-flash"); } }, 2000);
    }
    if (typeof toast === "function") toast(okLabel + "，可直接粘贴发微信给家长", "success");
  }

  async function createLink(payload, retryBatch=false) {
      payload = publicSnapshot(payload);
      const res = await fetch(new URL("./api/share-plan", location.href).href, {
        method:"POST", credentials:"same-origin", cache:"no-store",
        headers:{"Content-Type":"application/json","X-Requested-With":"JHSS-Baofen"}, body:JSON.stringify(payload)
      });
      if(res.status===429 && retryBatch){
        await new Promise(resolve=>setTimeout(resolve,61000));
        if(!retryBatch())throw Error("批量生成已停止");
        return createLink(payload);
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw Error(res.status===401 || res.status===403 ? "请在已授权的教师工作台重新登录。" : "生成家长链接失败，请稍后重试。");
      if (!validId(data.id) || typeof data.url!=="string" || !data.url) throw Error("服务未返回有效家长链接。");
      const url=new URL(data.url, location.href);
      if ((tokenPattern.test(data.id) && url.origin!==location.origin) || !(url.protocol==="https:" || (url.protocol==="http:" && url.origin===location.origin)) || url.username || url.password ||
          !/\/share(?:\.html)?$/.test(url.pathname) || url.searchParams.get("share")!==data.id) throw Error("家长链接地址无效。");
      return {shareUrl:url.href,expires:typeof data.expires_at==="string"?data.expires_at.slice(0,10):""};
  }

  async function createAndShowModal(payload) {
    let shareUrl, expires;
    try {
      ({shareUrl,expires}=await createLink(payload));
    } catch (err) {
      if (typeof toast === "function") toast(err.message || "生成家长链接失败", "error");
      return;
    }

    const subjSummary = payload.subjects.map((s) => `${s.subject}（${s.target_display}）`).join("、");
    const wxText = `${payload.student_name}家长您好，这是孩子本次测评的专属《家辉高中私塾保分报告》（${subjSummary}），打开手机链接即可查看保分目标、提分处方和寒春课程安排。\n${shareUrl}`;
    const qrSvg = typeof QrCode !== "undefined" ? QrCode.toSVG(shareUrl, 160) : "";

    const dlg = document.createElement("dialog");
    dlg.className = "share-modal";
    dlg.setAttribute("aria-label", "家长专属保分链接");
    dlg.innerHTML = `<header class="share-modal-head">
        <h2>家长手机端专属保分链接</h2>
        <button type="button" class="btn btn-sm" data-close>关闭</button>
      </header>
      <div class="share-modal-body">
        <div class="share-qr-box">
          ${qrSvg ? `<div class="share-qr-svg">${qrSvg}</div>` : ""}
          <div class="share-qr-info">
            <h3>${h(payload.student_name)} · ${payload.subjects.map((s) => h(s.subject)).join(" / ")}保分报告</h3>
            <p>${expires ? "链接有效至 "+h(expires)+"，请仅发送给本生家长。" : "请仅发送给本生家长。"}</p>
          </div>
        </div>
        <div>
          <label style="display:block;font-size:12px;font-weight:650;color:var(--text-sub);margin-bottom:5px;">专属直达链接</label>
          <div class="share-url-row">
            <input class="input" type="text" readonly value="${h(shareUrl)}" id="shareUrlInput" />
            <button type="button" class="btn btn-primary btn-sm" data-copy-url>复制链接</button>
          </div>
        </div>
        <div class="share-wx-box">
          <label for="shareWxText">微信发送家长话术（可微调后一键复制）</label>
          <textarea class="input" id="shareWxText">${h(wxText)}</textarea>
        </div>
        <div class="share-modal-actions">
          <a class="btn btn-sm" href="${h(shareUrl)}" target="_blank" rel="noopener">新窗口预览手机端</a>
          <button type="button" class="btn btn-emerald btn-sm" data-copy-wx>一键复制话术发微信</button>
        </div>
      </div>`;

    dlg.addEventListener("click", (e) => {
      if (e.target.closest("[data-close]")) { dlg.close(); return; }
      const urlBtn = e.target.closest("[data-copy-url]");
      if (urlBtn) { copyText(dlg.querySelector("#shareUrlInput").value, urlBtn, "✓ 链接已复制"); return; }
      const wxBtn = e.target.closest("[data-copy-wx]");
      if (wxBtn) { copyText(dlg.querySelector("#shareWxText").value, wxBtn, "✓ 微信话术已复制"); return; }
    });
    dlg.onclose = () => dlg.remove();
    document.body.appendChild(dlg);
    dlg.showModal();
    if (typeof toast === "function") toast("家长专属保分链接已生成，可复制或扫码查看", "success");
  }

  function scoreCards(s) {
    const target = displayText(s.target_display || s.target_short);
    const numeric = target.match(/^(\d+(?:\.\d+)?)\s*分?$/);
    const grade = s.is_grade_subject && target.match(/^(?:保\s*)?([A-E][+−-]?)$/i);
    const value = numeric ? `${h(numeric[1])}<small>分</small>`
      : grade ? `<small>保</small>${h(grade[1])}` : h(target || "待确认");
    const targetNote = !s.target_eligible ? "巩固基础后复测"
      : s.is_grade_subject ? "上海等级考目标等第"
      : s.subject === "英语" && s.full_mark === 140 ? "满分 150（含折算口语）" : "上海高考目标分数";
    return `<section class="ps-card ps-target-card" aria-label="本次测评与保分目标"><div class="ps-kpi-grid">
      <div class="ps-kpi ps-score"><span>本次测评卷面</span>
        <strong>${h(s.current_total)}<small> / ${h(s.full_mark)}</small></strong></div>
      <div class="ps-kpi ps-target${s.target_eligible ? "" : " is-deferred"}"><span>${s.target_eligible ? "推荐保分目标" : "现阶段建议"}</span>
        <strong>${value}</strong><p>${h(targetNote)}</p></div>
    </div></section>`;
  }

  function radarCard(axes, title) {
    const safeAxes = axes.map(d => ({...d, name:displayText(d.name), short:displayText(d.short), color:color(d.color)}));
    const radar = typeof PlanPrint !== "undefined" && PlanPrint.radarSVG ? PlanPrint.radarSVG(safeAxes, {parent:true}) : "";
    const readings = axes.map(d => `<li class="ps-axis-item${d.tested === false ? " is-untested" : ""}" style="--axis-tone:${color(d.color)}">
      <span class="ps-axis-name"><i aria-hidden="true"></i>${displayed(d.name || d.short)}</span>
      <span>${d.tested && d.level ? `<small>${displayed(d.level)}</small>` : ""}${d.tested === false ? "本卷未涉及" : displayed(d.comment || d.level)}</span></li>`).join("");
    return `<section class="ps-card ps-chart-card" data-chart-mode="radar"><div class="ps-card-head"><h2>${h(title)}</h2></div>
      ${radar ? `<div class="ps-radar-wrap">${radar}</div>` : ""}
      ${readings ? `<ul class="ps-axis-list">${readings}</ul>` : `<p class="ps-muted">本卷暂无分维度分析数据。</p>`}</section>`;
  }

  function prescriptionCard(items) {
    const rows = items.slice(0, 3).map((w, i) => `<li class="ps-weak-item"><div class="ps-weak-top">
      <span class="ps-weak-number" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
      <h3>${displayed(w.topic || w.section)}</h3>${w.examTag ? `<span class="ps-exam-tag">${displayed(w.examTag)}</span>` : ""}</div>
      <dl class="ps-weak-detail">${[["症结",w.cause],["突破",w.fix]].filter(([,value])=>value).map(([label,value])=>
        `<div><dt>${label}</dt><dd>${displayed(value)}</dd></div>`).join("")}</dl></li>`).join("");
    return `<section class="ps-card"><div class="ps-card-head"><h2>提分处方</h2></div>${rows ? `<ol class="ps-weak-list">${rows}</ol>` : `<p class="ps-muted">本卷未标注需优先复盘的错题。</p>`}</section>`;
  }

  function stagesCard(s, studentName) {
    if (!s.stages.length) return "";
    const rows = s.stages.map(st => {
      const range = st.range && st.range.startsWith(st.season) ? st.range : [st.season, st.range].filter(Boolean).join(" · ");
      const title = st.name || range || st.modules;
      return `<article class="ps-stage-item">${range && range !== title ? `<div class="ps-stage-meta">${displayed(range)}</div>` : ""}
      ${title ? `<h3>${displayed(title)}</h3>` : ""}${st.modules && st.modules !== title ? `<div class="ps-stage-modules"><b>核心模块课题</b><p>${displayed(st.modules)}</p></div>` : ""}
      ${st.goal ? `<div class="ps-stage-goal"><b>阶段教学目标</b><p>${displayed(st.goal)}</p></div>` : ""}
      ${st.focus.length ? `<div class="ps-stage-focus"><b>${displayed(studentName)}重点跟进</b><ul>${st.focus.map(f=>`<li>${displayed(f)}</li>`).join("")}</ul></div>`
        : st.habit ? `<div class="ps-stage-habit"><b>阶段跟进建议</b><p>${displayed(st.habit)}</p></div>` : ""}</article>`;
    }).join("");
    return `<section class="ps-card"><div class="ps-card-head"><h2>阶段课程安排</h2></div><div class="ps-stage-list">${rows}</div>
      <p class="ps-syllabus-note">以上为参考课纲。私塾小班实际授课时，主讲老师会根据班级学情及模考节奏调整教学进度和侧重。</p></section>`;
  }

  function renderParentPage(source) {
    const plan = publicSnapshot(source);
    let activeIdx = 0;
    const logoDark = new URL("./static/logo-dark.png",location.href).href;
    let root = document.getElementById("parentShareRoot");
    if (!root) {
      root = document.createElement("div");
      root.id = "parentShareRoot";
      document.body.appendChild(root);
    }
    document.title = `${displayText(plan.student_name)} · 家辉高中私塾专属保分报告`;

    function draw() {
      const s = plan.subjects[activeIdx];
      const brief = typeof ParentCopy !== "undefined" ? ParentCopy.brief(s) : {
        axes:s.abilities, weakItems:s.weak_items
      };
      root.innerHTML = `<main class="ps-wrap">
        <header class="ps-hero">
          <div class="ps-hero-top">
            <div class="ps-hero-titles">
              <h1>${displayed(s.subject)}专属保分报告</h1>
              <p class="ps-hero-sub">家辉高中私塾　/　定制保分报告</p>
            </div>
            <img class="ps-hero-logo" src="${h(logoDark)}" alt="家辉高中私塾"/>
          </div>
          <div class="ps-student-row">
            <strong class="ps-student-name">${displayed(plan.student_name)}</strong>
            <span class="ps-student-meta">${plan.date ? `${displayed(plan.date)} · ` : ""}家辉私享档案</span>
          </div>
          ${plan.subjects.length > 1 ? `<nav class="ps-subj-tabs" aria-label="报告学科">${plan.subjects.map((item,i) => `<button type="button" data-ps-idx="${i}" aria-pressed="${i === activeIdx}">${displayed(item.subject)}</button>`).join("")}</nav>` : ""}
        </header>
        <div class="ps-body">
          ${scoreCards(s)}${radarCard(brief.axes, s.radar_title)}${prescriptionCard(brief.weakItems)}${stagesCard(s,plan.student_name)}
          ${plan.note.trim() ? `<section class="ps-card"><div class="ps-card-head"><h2>老师补充建议</h2></div><p class="ps-note">${displayed(plan.note)}</p></section>` : ""}
          <div class="ps-sign-card">${s.teacher ? `<span>主讲老师　${displayed(s.teacher)}</span>` : ""}<span>规划顾问　${displayed(plan.advisor || "家辉规划团队")}</span></div>
        </div>
        <footer class="ps-bottom-bar"><div class="ps-bottom-inner"><span>家辉高中私塾 · 专属保分档案</span>
          <button type="button" class="ps-print-btn" data-ps-download>下载 PDF 报告</button></div></footer>
      </main>`;
      root.querySelectorAll("[data-ps-idx]").forEach((btn) => {
        btn.onclick = () => { activeIdx = Number(btn.dataset.psIdx); draw(); window.scrollTo({ top: 0, behavior: "smooth" }); };
      });
      const dlBtn = root.querySelector("[data-ps-download]");
      if (dlBtn) {
        dlBtn.onclick = async () => {
          if (dlBtn.disabled) return;
          const prevText = dlBtn.textContent;
          dlBtn.disabled = true;
          dlBtn.textContent = "正在生成 PDF…";
          try {
            const fname = `${plan.student_name || "学员"}_${s.subject || ""}保分报告.pdf`;
            await PdfExport.downloadMobileShareAsPdf(root.querySelector(".ps-wrap"), fname);
            dlBtn.textContent = "已下载 PDF ✓";
            setTimeout(() => { dlBtn.textContent = prevText; }, 2200);
          } catch (err) {
            console.warn("Mobile PDF fallback:", err);
            dlBtn.textContent = prevText;
            window.print();
          } finally {
            dlBtn.disabled = false;
          }
        };
      }
    }
    draw();
  }

  async function bootIfShareRoute() {
    if (!isShareRoute()) return false;
    document.body.classList.add("is-parent-share");
    document.documentElement.setAttribute("data-theme", "light");
    const root = document.createElement("div");
    root.id = "parentShareRoot";
    root.innerHTML = `<div class="ps-wrap"><div class="ps-empty"><p>正在加载家辉高中私塾专属保分报告…</p></div></div>`;
    document.body.appendChild(root);
    try {
      const id = new URLSearchParams(location.search).get("share");
      if (!validId(id || "")) throw Error("链接已失效，请联系老师重新生成。");
      const endpoint=new URL("./api/share-plan",location.href);
      endpoint.searchParams.set("id",id);
      const res = await fetch(endpoint, {cache:"default", credentials:"omit", referrerPolicy:"no-referrer"});
      if (res.status===404 || res.status===410) throw Error("链接已失效，请联系老师重新生成。");
      const data=await res.json().catch(()=>({}));
      if (!res.ok || !data.ok || !data.plan) throw Error("报告暂时无法读取，请稍后重试。");
      renderParentPage(data.plan);
    } catch (err) {
      root.innerHTML = `<div class="ps-wrap"><div class="ps-empty"><h2>报告加载失败</h2><p>${h(err.message || "链接已失效，请联系规划老师重新发送")}</p></div></div>`;
    }
    return true;
  }

  return { createLink, isShareRoute, bootIfShareRoute, createAndShowModal, renderParentPage, publicSnapshot };
})();
