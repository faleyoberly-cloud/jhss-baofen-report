/* 家长 H5 收取单份、定期失效的授权快照；教师工作台使用同一白名单发送。 */
const ShareView = (() => {
  const h = value => String(value ?? "").replace(/[&<>"']/g,
    c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const tokenPattern = /^jh[0-9a-f]{32}$/;
  const colorPattern = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
  const text = value => typeof value === "string" ? value.slice(0, 1200) : "";
  const fraction = value => Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const map = (list, fn, limit=80) => Array.isArray(list) ? list.slice(0,limit).filter(item => item && typeof item === "object" && !Array.isArray(item)).map(fn) : [];
  const words = list => Array.isArray(list) ? list.slice(0,16).map(text).filter(Boolean) : [];
  const fields = (item, keys) => Object.fromEntries(keys.map(key => [key,text(item[key])]));
  const color = value => colorPattern.test(value) ? value : "#725491";

  function publicSnapshot(plan) {
    const subjects = map(plan?.subjects, s => {
      const topic = t => ({...fields(t,["name","level","subHint"]),pct:fraction(t.pct),color:color(t.color),weakPoints:words(t.weakPoints)});
      return {
        ...fields(s,["subject","target_short","target_display","teacher","radar_title"]),
        current_total:Number.isFinite(s.current_total) ? s.current_total : 0,
        full_mark:Number.isFinite(s.full_mark) ? s.full_mark : 0,
        is_grade_subject:s.is_grade_subject === true, target_eligible:s.target_eligible === true,
        abilities:map(s.abilities,d=>({...fields(d,["name","short","level","comment"]),color:color(d.color),
          tested:d.tested === true,score100:fraction(d.score100),weakLeaves:words(d.weakLeaves)}),10),
        knowledge_topics:map(s.knowledge_topics,topic), sections:map(s.sections,topic),
        weak_items:map(s.weak_items,w=>({...fields(w,["priority","topic","section","path","cause","fix","lessonHint","examTag"]),
          badgeTone:["p1","p2","p3"].includes(w.badgeTone) ? w.badgeTone : ""}),8),
        diagnosis_cards:map(s.diagnosis_cards,d=>fields(d,["title","text"]),12),
        stages:map(s.stages,st=>({...fields(st,["season","range","name","modules","goal","habit"]),focus:words(st.focus)}),24)
      };
    },5);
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

  async function createAndShowModal(payload) {
    let shareUrl, expires = "";
    try {
      payload = publicSnapshot(payload);
      const res = await fetch(new URL("./api/share-plan", location.href).href, {
        method:"POST", credentials:"same-origin", cache:"no-store",
        headers:{"Content-Type":"application/json"}, body:JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw Error(res.status===401 || res.status===403 ? "请在已授权的教师工作台重新登录。" : "生成家长链接失败，请稍后重试。");
      if (!tokenPattern.test(data.id) || typeof data.url!=="string" || !data.url) throw Error("服务未返回有效家长链接。");
      const url=new URL(data.url, location.href);
      if (!(url.protocol==="https:" || (url.protocol==="http:" && url.origin===location.origin)) || url.username || url.password ||
          !/\/share(?:\.html)?$/.test(url.pathname) || url.searchParams.get("share")!==data.id) throw Error("家长链接地址无效。");
      shareUrl=url.href;
      if (typeof data.expires_at==="string") expires=data.expires_at.slice(0,10);
    } catch (err) {
      if (typeof toast === "function") toast(err.message || "生成家长链接失败", "error");
      return;
    }

    const subjSummary = payload.subjects.map((s) => `${s.subject}（${s.target_display}）`).join("、");
    const wxText = `${payload.student_name}家长您好，这是孩子本次测评的专属《家辉高中私塾保分报告》（${subjSummary}），手机直接点开即可查看推荐保分目标、薄弱能力项分析与老师建议：\n${shareUrl}`;
    const qrSvg = typeof QrCode !== "undefined" ? QrCode.toSVG(shareUrl, 160) : "";

    const dlg = document.createElement("dialog");
    dlg.className = "share-modal";
    dlg.setAttribute("aria-label", "家长专属保分诊断链接");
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

  function renderParentPage(plan) {
    let activeIdx = 0;
    const logoDark = new URL("./static/logo-dark.png",location.href).href;
    let root = document.getElementById("parentShareRoot");
    if (!root) {
      root = document.createElement("div");
      root.id = "parentShareRoot";
      document.body.appendChild(root);
    }
    document.title = `${plan.student_name} · 家辉高中私塾专属保分报告`;

    function draw() {
      const s = plan.subjects[activeIdx] || plan.subjects[0];
      const radarHtml = typeof PlanPrint !== "undefined" && PlanPrint.radarSVG ? PlanPrint.radarSVG(s.abilities || []) : "";
      const hasKnowledgeTree = Array.isArray(s.knowledge_topics) && s.knowledge_topics.length > 0;
      const allTopics = hasKnowledgeTree ? s.knowledge_topics : (s.sections || []);
      let shownTopics = allTopics, passedChips = [];
      if (allTopics.length > 8) {
        const weakT = allTopics.filter((t) => (t.pct ?? 0) < 88);
        const passT = allTopics.filter((t) => (t.pct ?? 0) >= 88);
        const keepPass = passT.length ? Math.min(2, Math.max(1, 8 - weakT.length)) : 0;
        shownTopics = [...weakT, ...passT.slice(0, keepPass)];
        passedChips = passT.slice(keepPass);
      }
      const dimCount = (s.abilities || []).length;
      const radarHeading = s.radar_title || (dimCount ? `${s.subject || "学科"}${dimCount === 6 ? "六维" : dimCount === 5 ? "五维" : dimCount + "维"}核心素养画像` : "多维学科能力画像");
      const diagCards = Array.isArray(s.diagnosis_cards) ? s.diagnosis_cards : [];
      const customNote = (plan.note || "").trim();

      root.innerHTML = `<main class="ps-wrap">
        <header class="ps-hero">
          <div class="ps-brand-row">
            <img src="${h(logoDark)}" alt="家辉高中私塾" />
            <span class="ps-archive-tag">家辉私享档案</span>
          </div>
          <div class="ps-student-title">
            <h1>${h(plan.student_name)} 同学</h1>
            <p>${h(s.subject)}专属保分报告 · ${h(plan.date || plan.created_at || "")}</p>
          </div>
          ${plan.subjects.length > 1 ? `<div class="ps-subj-tabs" role="tablist">${plan.subjects.map((item, idx) => `<button type="button" data-ps-idx="${idx}" aria-pressed="${idx === activeIdx}">${h(item.subject)} · ${h(item.target_short)}</button>`).join("")}</div>` : ""}
        </header>

        <div class="ps-body">
          <section class="ps-card ps-target-card">
            <div class="ps-kpi-grid">
              <div class="ps-kpi">
                <span>本次测评卷面</span>
                <strong>${h(s.current_total)}<small style="display:inline;font-size:13px;"> / ${h(s.full_mark)}</small></strong>
                <small>${h(s.subject)}学科诊断</small>
              </div>
              <div class="ps-kpi is-gold">
                <span>${s.target_eligible ? "推荐保分目标" : "现阶段学习定位"}</span>
                <strong>${h(s.target_display)}</strong>
                <small>${s.is_grade_subject ? "上海等级考保分目标等第" : "结合上海高考真题难度校准"}</small>
              </div>
            </div>
          </section>

          <section class="ps-card">
            <div class="ps-card-head"><h2>${h(radarHeading)}</h2><small>${dimCount ? `${dimCount} 维上海新高考素养` : "一眼看懂强弱项"}</small></div>
            ${radarHtml ? `<div class="ps-radar-wrap">${radarHtml}</div>` : ""}
            <div class="ps-dim-list">
              ${(s.abilities || []).map((d) => {
                const lvl = d.level === "基本稳固" ? "努力提升" : (d.level === "已过关" ? "" : (d.level || ""));
                return `<div class="ps-dim-item ${d.tested === false ? "is-untested" : ""}">
                <div class="ps-dim-top"><b>${h(d.name)}</b>${lvl ? `<span class="ps-dim-badge" style="background:${h(d.color)};">${h(lvl)}</span>` : ""}</div>
                <div>${h(d.comment)}</div>
                ${d.weakLeaves?.length ? `<div class="ps-dim-leaves"><span>薄弱细目</span>${d.weakLeaves.map((lf) => `<em>${h(lf)}</em>`).join("")}</div>` : ""}
              </div>`;
              }).join("")}
            </div>
          </section>

          <section class="ps-card">
            <div class="ps-card-head"><h2>${hasKnowledgeTree ? "知识体系专题掌握图谱" : "各知识板块掌握度"}</h2><small>${hasKnowledgeTree ? `共考查 ${allTopics.length} 个二级专题` : "按卷面板块评估"}</small></div>
            <div class="ps-sec-list">
              ${shownTopics.map((sec) => {
                const lvl = sec.level === "基本稳固" ? "努力提升" : (sec.level === "已过关" ? "" : (sec.level || ""));
                return `<div class="ps-sec-row">
                <div class="ps-sec-row-top"><b>${h(sec.name)}</b>${lvl ? `<span style="color:${h(sec.color)};font-weight:700;font-size:12px;">${h(lvl)}</span>` : ""}</div>
                <div class="ps-sec-bar"><i style="width:${Math.max(8, sec.pct || 0)}%;background:${h(sec.color)};"></i></div>
                ${sec.subHint ? `<div class="ps-sec-sub ${sec.weakPoints?.length ? "has-weak" : ""}">${h(sec.subHint)}</div>` : ""}
              </div>`;
              }).join("")}
            </div>
            ${passedChips.length ? `<div class="ps-passed-box">
              <div class="ps-passed-title">✓ 其余 ${passedChips.length} 个已过关知识专题</div>
              <div class="ps-passed-chips">${passedChips.map((t) => `<span>${h(t.name)}</span>`).join("")}</div>
            </div>` : ""}
          </section>

          <section class="ps-card">
            <div class="ps-card-head"><h2>错题知识点深度溯源与突破处方</h2></div>
            <div class="ps-weak-list">
              ${(s.weak_items || []).slice(0, 4).map((w) => `<article class="ps-weak-item ${h(w.badgeTone)}">
                <div class="ps-weak-top">
                  <span class="ps-weak-pill">${h(w.priority)}</span>
                  <b>${h(w.topic)}</b>
                  ${w.examTag ? `<span class="ps-weak-exam">${h(w.examTag)}</span>` : `<small>${h(w.section)}</small>`}
                </div>
                <div class="ps-weak-path">知识定位：${h(w.path || w.section)}</div>
                <p><strong>错因剖析：</strong>${h(w.cause)}。</p>
                <p><strong>提分做法：</strong>${h(w.fix)}。</p>
                <p class="ps-weak-lesson">▸ 对应保分课程：${h(w.lessonHint)}</p>
              </article>`).join("") || `<p style="font-size:13px;color:#625470;">本次卷面各知识专题发挥稳健，下阶段重点聚焦高难压轴变式与考场限时训练。</p>`}
            </div>
          </section>

          ${diagCards.length ? `<section class="ps-card">
            <div class="ps-card-head"><h2>深度诊断与考情解读</h2></div>
            <div class="ps-diag-list">
              ${diagCards.map((d) => `<div class="ps-diag-item"><b>${h(d.title)}</b><p>${h(d.text)}</p></div>`).join("")}
            </div>
          </section>` : ""}

          ${(s.stages || []).length ? `<section class="ps-card">
            <div class="ps-card-head"><h2>阶段课程安排</h2></div>
            <div class="ps-stage-list">
              ${s.stages.map((st) => `<div class="ps-stage-item">
                <small>${h(st.season || "")} · ${h(st.range || "")}</small>
                <strong>${h(st.modules || st.name || "")}</strong>
                <p>${h(st.goal || "")}</p>
                ${Array.isArray(st.focus) && st.focus.length
                  ? `<div class="ps-stage-focus"><span>${h(plan.student_name)}重点跟进：</span><b>${st.focus.map((f) => h(f)).join("；")}</b></div>`
                  : (st.habit ? `<div class="ps-stage-habit"><span>阶段跟进建议：</span>${h(st.habit)}</div>` : "")}
              </div>`).join("")}
            </div>
            <p class="ps-syllabus-note">注：以上为参考课纲，私塾小班实际授课时，主讲老师会根据本班学生的实际学情与模考节奏灵活调整教学进度与侧重。</p>
          </section>` : ""}

          ${customNote ? `<section class="ps-card">
            <div class="ps-card-head"><h2>老师补充建议</h2></div>
            <div class="ps-summary-box" style="margin-top:0;">${h(customNote)}</div>
          </section>` : ""}

          <div class="ps-sign-card">
            <span>主讲：${h(s.teacher)}</span>
            <span>规划顾问：${h(plan.advisor || "家辉规划团队")}</span>
          </div>
        </div>

        <footer class="ps-bottom-bar">
          <div class="ps-bottom-inner">
            <span>家辉高中私塾 · 专属保分档案</span>
            <button type="button" class="ps-print-btn" data-ps-download>下载 PDF 报告</button>
          </div>
        </footer>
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
      if (!tokenPattern.test(id || "")) throw Error("链接已失效，请联系老师重新生成。");
      const endpoint=new URL("./api/share-plan",location.href);
      endpoint.searchParams.set("id",id);
      const res = await fetch(endpoint, {cache:"no-store", credentials:"omit", referrerPolicy:"no-referrer"});
      if (res.status===404 || res.status===410) throw Error("链接已失效，请联系老师重新生成。");
      const data=await res.json().catch(()=>({}));
      if (!res.ok || !data.ok || !data.plan) throw Error("报告暂时无法读取，请稍后重试。");
      renderParentPage(publicSnapshot(data.plan));
    } catch (err) {
      root.innerHTML = `<div class="ps-wrap"><div class="ps-empty"><h2>报告加载失败</h2><p>${h(err.message || "链接已失效，请联系规划老师重新发送")}</p></div></div>`;
    }
    return true;
  }

  return { isShareRoute, bootIfShareRoute, createAndShowModal, renderParentPage, publicSnapshot };
})();
