const PlanPrint = (() => {
  const colors = ["#16704d", "#325c99", "#a56b23", "#a34461"];
  const tierNames = ["稳拿分", "中档提分", "攻坚", "压轴"];
  const h = typeof esc === "function" ? esc : value => String(value ?? "").replace(/[&<>"']/g,
    c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const n = (x) => Number(Number(x || 0).toFixed(2)).toString();
  const plus = (v) => (v >= 0 ? "+" : "") + n(v);
  const pct = (x) => Math.round(100 * (x || 0)) + "%";
  const leaf = (x) => String(x || "").split(/[|｜]/).filter(Boolean).at(-1) || "综合应用";
  const clip = (s, max) => {
    const t = String(s || "");
    return t.length > max ? t.slice(0, max - 1) + "…" : t;
  };
  const topicLabelForQ = (subject, q) => {
    if (typeof KnowledgeDiagnosis !== "undefined") {
      const node = KnowledgeDiagnosis.parseTag(subject, q.tag, q.section);
      return q.score_mode === "weighted_parent" ? node.l2 : node.shortLeaf;
    }
    return q.score_mode === "weighted_parent" ? q.section : leaf(q.tag);
  };

  function section(title, aside = "") {
    return `<header class="bp-section"><h3>${h(title)}</h3><small>${h(aside)}</small></header>`;
  }

  function mini(label, value, detail, accent = false) {
    return `<div class="bp-metric ${accent ? "is-accent" : ""}"><span>${h(label)}</span><b>${h(value)}</b><small>${h(detail)}</small></div>`;
  }

  function banner(s, title, subtitle, assets, variant = "", badgeText = "家辉私享档案", showSerial = false) {
    const id = [...`${s.row.name}·${s.paper.id}`].reduce((v, c) => (Math.imul(v, 31) + c.codePointAt(0)) >>> 0, 19).toString(36).toUpperCase();
    const badge = showSerial ? `NO. JHSS-2027-${id} · ${badgeText}` : badgeText;
    return `<header class="bp-cover ${variant}">
      <div class="bp-cover-top"><img src="${assets.dark}" alt="家辉高中私塾"><span>${h(badge)}</span></div>
      <div class="bp-hero"><p>家辉高中私塾　/　${h(s.grade)}定制保分报告</p><h1>${h(s.row.name)}</h1><h2>${h(title)}</h2></div>
      ${subtitle ? `<p class="bp-deck">${h(subtitle)}</p>` : ""}
    </header>`;
  }

  function runner(s, title, assets, tag = "2027 保分报告") {
    return `<div class="bp-runner"><img src="${assets.light}" alt="家辉高中私塾"><span>${h(s.row.name)}　/　${h(s.paper.subject)}　/　${h(tag)}</span></div><h2 class="bp-title">${h(title)}</h2>`;
  }

  // Dynamic N-Axis Subject Core Competency Radar SVG (4, 5, or 6 axes; zero label clipping!)
  function radarSVG(dims) {
    const list = Array.isArray(dims) && dims.length >= 3 ? dims : [];
    if (!list.length) return "";
    const N = list.length;
    const cx = 170, cy = 126, R = 68;
    const angles = list.map((_, i) => -Math.PI / 2 + (i * 2 * Math.PI) / N);
    const pt = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];

    const rings = [0.25, 0.5, 0.75, 1].map((k, idx) => {
      const pts = angles.map((a) => pt(R * k, a).map((v) => v.toFixed(1)).join(",")).join(" ");
      return `<polygon points="${pts}" fill="${idx === 3 ? "rgba(247,244,252,0.45)" : "none"}" stroke="#e3dbe9" stroke-width="${idx === 3 ? "1.15" : "0.9"}"/>`;
    }).join("");

    const axes = angles.map((a) => {
      const [x, y] = pt(R, a);
      return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#e3dbe9" stroke-width="0.95"/>`;
    }).join("");

    const polyPts = list.map((d, i) => {
      const ratio = d.tested === false ? 0.5 : Math.max(0.18, Math.min(1, (d.score100 || 0) / 100));
      return pt(R * ratio, angles[i]).map((v) => v.toFixed(1)).join(",");
    }).join(" ");

    const dots = list.map((d, i) => {
      const ratio = d.tested === false ? 0.5 : Math.max(0.18, Math.min(1, (d.score100 || 0) / 100));
      const [x, y] = pt(R * ratio, angles[i]);
      if (d.tested === false) {
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.2" fill="#fff" stroke="#9990a6" stroke-width="1.7" stroke-dasharray="2,1.4"/>`;
      }
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.2" fill="#5b2d90" stroke="#fff" stroke-width="1.5"/>`;
    }).join("");

    const labels = list.map((d, i) => {
      const a = angles[i];
      const cos = Math.cos(a), sin = Math.sin(a);
      let lx, ly, anchor;
      if (Math.abs(cos) < 0.18) {
        anchor = "middle";
        lx = cx;
        ly = sin < 0 ? cy - R - 11 : cy + R + 17;
      } else if (cos > 0) {
        anchor = "start";
        lx = cx + (R + 12) * cos;
        ly = cy + (R + 14) * sin + 4;
      } else {
        anchor = "end";
        lx = cx + (R + 12) * cos;
        ly = cy + (R + 14) * sin + 4;
      }
      const titleText = d.short || d.name;
      const muted = d.tested === false;
      return `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}" class="bp-radar-lbl" style="fill:${muted ? "#8c8396" : "#2f1b42"}">${h(titleText)}</text>`;
    }).join("");

    return `<svg role="img" aria-label="${N}维学科核心素养雷达图" viewBox="0 0 340 248">
      ${rings}${axes}
      <polygon points="${polyPts}" fill="rgba(91,45,144,0.16)" stroke="#5b2d90" stroke-width="2" stroke-linejoin="round"/>
      ${dots}${labels}
    </svg>`;
  }

  // Knowledge-Tree L2 Topic Mastery Chart for Parent Edition (ZERO small scores / fractions!)
  function parentKnowledgeSVG(knowledgeTopics, maxRows = 7) {
    const sel = typeof KnowledgeDiagnosis !== "undefined"
      ? KnowledgeDiagnosis.selectChartTopics(knowledgeTopics, maxRows)
      : { shown: (knowledgeTopics || []).slice(0, maxRows), otherPassed: [], otherWeak: [] };
    const list = sel.shown;
    const rowH = 36;
    const H = Math.max(126, list.length * rowH + 4);
    const svg = `<svg role="img" aria-label="知识体系二级专题掌握图谱" viewBox="0 0 330 ${H}" style="max-height:68mm">${list.map((t, i) => {
      const y = 13 + i * rowH;
      const rate = Math.max(0, Math.min(1, t.rate ?? (t.pct || 0) / 100));
      const lvlText = t.level === "基本稳固" ? "努力提升" : (t.level === "已过关" ? "" : (t.level || ""));
      return `<g>
        <text x="0" y="${y}" class="bp-kt-name">${h(clip(t.name, 14))}</text>
        ${lvlText ? `<text x="328" y="${y}" text-anchor="end" class="bp-kt-lvl" style="fill:${h(t.color)}">${h(lvlText)}</text>` : ""}
        <rect y="${y + 5}" width="328" height="5.5" rx="2.75" fill="#eeeaf2"/>
        <rect y="${y + 5}" width="${(rate > 0 ? Math.max(10, 328 * rate) : 8).toFixed(1)}" height="5.5" rx="2.75" fill="${h(t.color)}"/>
        <text x="0" y="${y + 22}" class="bp-kt-sub">${h(clip(t.subHint, 29))}</text>
      </g>`;
    }).join("")}</svg>`;

    const notes = [];
    if (sel.otherPassed.length) {
      notes.push(`其余 ${sel.otherPassed.length} 个已过关专题：${sel.otherPassed.slice(0, 5).map((t) => t.name).join("、")}${sel.otherPassed.length > 5 ? "等" : ""}`);
    }
    if (sel.otherWeak.length) {
      notes.push(`另涉待加固专题：${sel.otherWeak.slice(0, 3).map((t) => t.name).join("、")}`);
    }
    return svg + (notes.length ? `<p class="bp-kt-foot">${h(notes.join(" · "))}</p>` : "");
  }

  // Teacher Edition detailed tier bar chart (includes exact lost/rate/recovered)
  function teacherTierSVG(tiers) {
    return `<svg role="img" aria-label="四档实得、失分、回收比例和预计提分" viewBox="0 0 330 205">${tiers.map((t, i) => {
      const y = 16 + i * 48;
      return `<g><text x="1" y="${y}">${h(t.code)} ${tierNames[i]}</text><text x="327" y="${y}" text-anchor="end">${n(t.earned)} / ${n(t.full)}</text><rect x="1" y="${y + 7}" width="326" height="6" rx="3" fill="#eeeaf0"/><rect x="1" y="${y + 7}" width="${326 * (t.full ? t.earned / t.full : 0)}" height="6" rx="3" fill="${colors[i]}"/><text class="bp-svg-small" x="1" y="${y + 29}">失 ${n(t.lost)} 分　·　回收率 ${pct(t.rate)}　·　预计 ${plus(t.recovered)} 分</text></g>`;
    }).join("")}</svg>`;
  }

  // Teacher Edition L2 Knowledge Topic exact score-rate bars (replaces raw exam section bars!)
  function teacherKnowledgeSVG(knowledgeTopics) {
    const sel = typeof KnowledgeDiagnosis !== "undefined"
      ? KnowledgeDiagnosis.selectChartTopics(knowledgeTopics, 8)
      : { shown: (knowledgeTopics || []).slice(0, 8), otherPassed: [], otherWeak: [] };
    const list = sel.shown;
    const H = Math.max(120, list.length * 29 + 6);
    const svg = `<svg role="img" aria-label="各二级知识专题精确得分率" viewBox="0 0 326 ${H}" style="max-height:64mm">${list.map((t, i) => {
      const y = 13 + i * 29;
      const rate = t.full ? t.earned / t.full : 0;
      const barColor = rate < 0.5 ? "#a95741" : rate < 0.78 ? "#b88d4b" : "#5e3682";
      return `<g>
        <text x="0" y="${y}" class="bp-kt-name">${h(clip(t.name, 13))}</text>
        <text x="324" y="${y}" text-anchor="end" style="font-size:11px;font-weight:600;fill:#3b2d4a;">${n(t.earned)}/${n(t.full)} (${pct(rate)})</text>
        <rect y="${y + 5}" width="324" height="5" rx="2.5" fill="#eeeaf0"/>
        <rect y="${y + 5}" width="${(rate > 0 ? Math.max(6, 324 * rate) : 0).toFixed(1)}" height="5" rx="2.5" fill="${barColor}"/>
      </g>`;
    }).join("")}</svg>`;
    const tail = sel.otherPassed.length
      ? `<p class="bp-kt-foot">其余 ${sel.otherPassed.length} 个过关专题：${h(sel.otherPassed.slice(0, 6).map((t) => `${t.name}(${pct(t.rate)})`).join("、"))}${sel.otherPassed.length > 6 ? "等" : ""}</p>`
      : "";
    return svg + tail;
  }

  // =========================================================================
  // EDITION 1: PARENT / STUDENT DUPLEX A4 EDITION (一张 A4 正反两面 · 舒展防反推)
  // =========================================================================
  function parentSinglePages(s, settings, assets) {
    const { row, paper, plan, override } = s, c = row.calc;
    const target = ExpertCopy.effectiveTarget(paper, c, override);
    const analysis = ExpertCopy.analyzeStudent(paper, c, plan);
    const dims = analysis.competencies;
    const weakItems = analysis.weakItems;
    const diagCards = ExpertCopy.buildParentDiagnosisCards(paper, row, target, weakItems, analysis);
    const rTitle = ExpertCopy.radarTitle(paper.subject);

    const targetSub = target.isGradeSubj
      ? (target.eligible ? "上海等级考目标等第" : "建议巩固基础后复测")
      : (target.eligible ? (paper.subject === "英语" && paper.full_mark === 140 ? "满分 150（含折算口语）" : `满分 ${c.final_full_mark} · 上海高考对标`) : "建议巩固基础后复测");

    const untestedCount = dims.filter((d) => !d.tested).length;
    const radarFootParts = [];
    if (analysis.bestDim) radarFootParts.push(`优势素养：${analysis.bestDim.name}`);
    if (analysis.weakDim && analysis.weakDim !== analysis.bestDim) radarFootParts.push(`重点补强：${analysis.weakDim.name}`);
    if (untestedCount) radarFootParts.push("虚线点表示本卷未涉及");

    const customNote = (settings.note || "").trim();
    const insight = (ExpertCopy.EXAM_INSIGHTS && ExpertCopy.EXAM_INSIGHTS[paper.subject]) || ExpertCopy.EXAM_INSIGHTS["数学"];
    const defaultStageHabit = insight?.steps?.length >= 4
      ? `${insight.steps[0]}，${insight.steps[3]}`
      : "紧跟课上母题拆解，按周完成错题变式复盘";

    const stageRowsHtml = (plan.stages || []).map((st) => {
      const nums = String(st.range || "").match(/\d+/g)?.map(Number) || [];
      const fromNo = nums[0] || 1;
      const toNo = nums[1] || fromNo;
      const segLessons = (plan.lessons || []).filter(
        (l) => l.season === st.season && l.number >= fromNo && l.number <= toNo
      );
      const firstTitle = segLessons[0]?.title || st.name || "";
      const lastTitle = segLessons.at(-1)?.title || firstTitle;
      const coreModules = firstTitle && lastTitle && firstTitle !== lastTitle
        ? `${firstTitle} 至 ${lastTitle}`
        : firstTitle;
      const focusEntries = [];
      for (const l of segLessons) {
        if (!l.linked?.length) continue;
        const topic = topicLabelForQ(paper.subject, l.linked[0]);
        focusEntries.push(`<strong>${h(l.label)} · ${h(topic)}</strong>`);
      }
      const focusCell = focusEntries.length
        ? focusEntries.slice(0, 3).join("<br>")
        : `<span class="bp-stage-habit">${h(defaultStageHabit)}</span>`;
      return `<tr>
        <th><b>${h(st.range)}</b><small>${h(st.season)}</small></th>
        <td>${h(coreModules)}</td>
        <td>${h(st.goal || "")}</td>
        <td class="bp-stage-focus">${focusCell}</td>
      </tr>`;
    }).join("");

    // Front side (正面 01/02): Banner + 2 KPIs + Radar & Knowledge Tree + Weak Knowledge Cards
    const frontPage = `<div class="bp-duplex bp-duplex-front">
        <header class="bp-cover bp-cover-duplex">
          <div class="bp-cover-top"><img src="${assets.dark}" alt="家辉高中私塾"><span>家辉私享档案</span></div>
          <div class="bp-hero bp-hero-duplex">
            <p>家辉高中私塾　/　${h(s.grade)}定制保分报告</p>
            <div class="bp-hero-line"><h1>${h(row.name)}</h1><h2>${h(paper.subject)}专属保分报告</h2></div>
          </div>
        </header>
        <div class="bp-metrics bp-two">
          ${mini(settings.scoreLabel || "本次测评卷面", `${n(c.current_total)} 分`, `试卷满分 ${paper.full_mark} 分`)}
          ${mini(target.eligible ? "推荐保分目标" : "现阶段建议", target.displayMain, targetSub, true)}
        </div>
        ${!target.eligible ? '<aside class="bp-risk bp-duplex-risk"><b>温馨建议</b>　当前阶段建议先夯实核心基础专题，完成阶段复测后再正式敲定保分签约目标。</aside>' : ""}
        <div class="bp-chartcols bp-duplex-charts">
          <div class="bp-duplex-radar-col">
            ${section(rTitle, `${dims.length} 维上海新高考素养`)}
            ${radarSVG(dims)}
            <p class="bp-kt-foot">${h(radarFootParts.join(" · "))}</p>
          </div>
          <div>
            ${section("知识体系专题掌握图谱", "按薄弱程度排序 · 附薄弱细目")}
            ${parentKnowledgeSVG(analysis.knowledgeTopics, 7)}
          </div>
        </div>
        ${section("错题知识点深度溯源与突破处方")}
        <div class="bp-weak-grid bp-duplex-weak">${weakItems.slice(0, 4).map((w) => `
          <article class="bp-weak-card bp-${w.badgeTone}">
            <div class="bp-weak-head"><span class="bp-prio">${h(w.priority)}</span><b>${h(w.topic)}</b><small>${h(w.examTag || w.section)}</small></div>
            <div class="bp-weak-path">知识定位：${h(w.path || w.section)}</div>
            <p><strong>错因剖析：</strong>${h(w.cause)}。</p>
            <p><strong>突破动作：</strong>${h(w.fix)}。</p>
          </article>`).join("") || `<p class="bp-kt-foot">本次测评各知识专题完成度均非常出色，下阶段重点聚焦高难压轴变式与考场限时稳态。</p>`}</div>
      </div>`;

    // Back side (反面 02/02): Diagnosis Cards + 4-Col Stage Syllabus Table + Customization Note + Optional Custom Note + Signatures
    const backPage = `<div class="bp-duplex bp-duplex-back">
        <div class="bp-runner bp-duplex-runner"><img src="${assets.light}" alt="家辉高中私塾"><span>${h(row.name)}　/　${h(paper.subject)}　/　专属保分报告</span></div>
        ${section("深度诊断与考情解读")}
        <div class="bp-diagnosis bp-duplex-diag">${diagCards.map((d) => `<div><b>${h(d.title)}</b><p>${h(d.text)}</p></div>`).join("")}</div>
        ${section("阶段课程安排")}
        <table class="bp-stage-table bp-duplex-stage-table">
          <thead><tr><th style="width:16%;">讲次</th><th style="width:21%;">核心模块课题</th><th style="width:37%;">阶段教学目标</th><th style="width:26%;">${h(row.name)}重点跟进</th></tr></thead>
          <tbody>${stageRowsHtml}</tbody>
        </table>
        <p class="bp-syllabus-note">注：以上为参考课纲，私塾小班实际授课时，主讲老师会根据本班学生的实际学情与模考节奏灵活调整教学进度与侧重。</p>
        ${customNote ? `<div class="bp-goal bp-duplex-note"><b>老师补充建议</b><p>${h(customNote)}</p></div>` : ""}
        <div class="bp-duplex-bottom">
          <div class="bp-sign bp-duplex-sign"><span>主讲老师　${h(s.teacher || "家辉高中私塾主讲团队")}</span><span>规划顾问　${h(settings.advisor || "家辉学业规划顾问")}</span><span>日期　${h(settings.date)}</span></div>
        </div>
      </div>`;

    return [
      {
        html: frontPage,
        section: "素养图谱与错因溯源",
        owner: `${row.name} · ${paper.subject}`,
        duplex: true,
      },
      {
        html: backPage,
        section: "深度诊断与课程安排",
        owner: `${row.name} · ${paper.subject}`,
        duplex: true,
      },
    ];
  }

  function parentMultiCover(subjects, settings, assets, offset) {
    const first = subjects[0];
    const flagged = subjects.filter((s) => !ExpertCopy.effectiveTarget(s.paper, s.row.calc, s.override).eligible);
    const ranked = [...subjects].sort((a, b) => b.row.calc.recovered_score - a.row.calc.recovered_score);

    const html = banner(first, "多科联报定制保分报告", "", assets, "combined", "家辉私享档案", false)
      + `${flagged.length ? `<aside class="bp-risk"><b>分层建议</b>　${h(flagged.map((s) => s.paper.subject).join("、"))}当前建议先夯实核心基础，待阶段复测稳步达标后再行签约定标。</aside>` : ""}
        ${section("各学科测评定位与保分目标总览", "物化按上海等级考保等第呈现")}
        <table class="bp-overall">
          <thead><tr><th>学科</th><th>卷面总分</th><th>推荐保分目标</th><th>提分优先级</th></tr></thead>
          <tbody>${subjects.map((s) => {
            const c = s.row.calc;
            const tgt = ExpertCopy.effectiveTarget(s.paper, c, s.override);
            const prioIdx = ranked.indexOf(s);
            const prioLabel = prioIdx === 0 ? "★ 优先抢分" : prioIdx === 1 ? "重点推进" : "稳步巩固";
            return `<tr>
              <th>${h(s.paper.subject)}</th>
              <td>${n(c.current_total)} / ${s.paper.full_mark}</td>
              <td><b class="bp-target-em">${h(tgt.displayMain)}</b></td>
              <td>${prioLabel}</td>
            </tr>`;
          }).join("")}</tbody>
        </table>
        ${section("寒春精力投入建议", "把有限时间花在刀刃上")}
        <div class="bp-allocation">${ranked.map((s, idx) => {
          const share = idx === 0 ? 38 : idx === 1 ? 28 : Math.max(12, Math.round(34 / Math.max(1, ranked.length - 2)));
          return `<div><b>${h(s.paper.subject)}</b><i><em style="width:${Math.min(100, share * 2)}%"></em></i><strong>${idx === 0 ? "核心主攻" : idx === 1 ? "重点强化" : "稳健保温"}</strong></div>`;
        }).join("")}</div>
        <div class="bp-goal"><b>分科详细报告索引</b><p>${subjects.map((s, i) => `${h(s.paper.subject)}　第 ${offset + 2 + i * 2}–${offset + 3 + i * 2} 页`).join("　·　")}</p></div>`;
    return { html, section: "全科总览", owner: first.row.name };
  }

  // =========================================================================
  // EDITION 2: TEACHER INTERNAL REVIEW EDITION (教师讲评版 · 含小分明细与原题)
  // =========================================================================
  function teacherSinglePages(s, settings, assets) {
    const { row, paper, plan, override } = s, c = row.calc;
    const target = ExpertCopy.effectiveTarget(paper, c, override);
    const analysis = ExpertCopy.analyzeStudent(paper, c, plan);
    const oral = paper.subject === "英语" && paper.full_mark === 140;
    const rawMap = new Map();
    for (const parent of paper.questions) {
      rawMap.set(parent.id, parent);
      for (const child of parent.sub_questions || []) rawMap.set(child.id, { ...child, section: parent.section });
    }
    const lostQuestions = c.questions.filter((q) => q.lost > 0).slice().sort((a, b) => b.recoverable - a.recoverable || b.lost - a.lost);
    const lessonByQ = new Map();
    for (const l of plan.lessons) for (const q of l.linked) lessonByQ.set(q.id, `${l.label} ${l.title}`);

    const overrideBanner = target.hasOverride
      ? `<div class="bp-override-bar">★ <b>组长确认目标调整：</b>原 AI 推荐保分 <b>${h(target.aiShort)}</b>${target.isGradeSubj ? `（推算分 ${target.aiNumeric} 分）` : ""} → 经组长确认最终输出为 <b>${h(target.displayMain)}</b>。</div>`
      : "";

    const strongSummary = analysis.strongTopics.slice(0, 3)
      .map((t) => `「${t.name}」(${n(t.earned)}/${n(t.full)}，${pct(t.rate)})`)
      .join("、") || "基础概念题";
    const weakTopicSummary = analysis.weakTopics.slice(0, 2)
      .map((t) => `「${t.name}」(${n(t.earned)}/${n(t.full)}，失 ${n(t.lost)})`)
      .join("、") || "综合压轴题";

    const tp1 = banner(s, `${paper.subject}保分报告 · 教师讲评专版`, `仅供内部教研与 1 对 1 讲评使用 · 严禁直接外发家长`, assets, "teacher-cover", "内部讲评专版 · 含逐题小分", true)
      + `<div class="bp-meta">
          <div><small>学员 / 班型</small>${h(row.name)} · ${h(row.class_type || s.tier)}</div>
          <div><small>测评卷次</small>${h(paper.name)}</div>
          <div><small>落档区间</small>${h(c.band_label)}</div>
          <div><small>主讲 / 日期</small>${h(s.teacher || "待填")} / ${h(settings.date)}</div>
        </div>
        ${overrideBanner}
        <div class="bp-metrics">
          ${mini(settings.scoreLabel || "卷面实得", `${n(c.current_total)} / ${paper.full_mark}`, `得分率 ${pct(c.score_rate)} · 总失分 ${n(c.total_lost)}`)}
          ${mini("AI推荐保分", target.isGradeSubj ? `${c.final_score} 分 (${c.grade})` : `${c.final_score} 分`, oral ? `含折算口语 +${n(c.listening_bonus)}` : `卷面回收 +${n(c.recovered_score)}`)}
          ${mini("最终对外目标", target.displayMain, target.hasOverride ? "已由组长确认微调" : "采用 AI 推荐标准", true)}
          ${mini("历史合同对照", c.contract_raw != null ? String(c.contract_raw) : "未录入", c.contract_diff != null ? `AI 差值 ${plus(c.contract_diff)} 分` : "按现行系数测算")}
        </div>
        <div class="bp-chartcols">
          <div>${section("四档得分与算法回收拆解", "含真实回收率")}${teacherTierSVG(c.tiers)}</div>
          <div>${section("各二级知识专题精确得分率", "按薄弱排序 · 实得/满分")}${teacherKnowledgeSVG(analysis.knowledgeTopics)}</div>
        </div>
        <div class="bp-teacher-competency">
          <div>
            ${section(ExpertCopy.radarTitle(), "对应本卷考查维度")}
            ${radarSVG(analysis.competencies)}
          </div>
          <div>
            ${section("老师 1 对 1 沟通与讲评切入策略", "按知识树精准备课")}
            <div class="bp-diagnosis">
              <div><b>先肯定亮点（稳定心态）</b><p>${h(strongSummary)}掌握扎实，「${h(analysis.bestDim?.name || "优势素养")}」表现稳健。沟通时先表扬这些已过关知识专题，消除孩子抵触感。</p></div>
              <div><b>直指最大提分矿（讲评主攻）</b><p>四档中①稳拿失 ${n(c.tiers[0]?.lost)} 分（可回收 +${n(c.tiers[0]?.recovered)}）、②中档失 ${n(c.tiers[1]?.lost)} 分（可回收 +${n(c.tiers[1]?.recovered)}）；知识树上集中暴露在${h(weakTopicSummary)}，讲评优先死磕第 3 页前 6 道高回收失分题。</p></div>
            </div>
          </div>
        </div>`;

    const qRows = c.questions.map((q) => {
      const cls = q.lost > 0 ? (q.difficulty === "①" ? "tq-p1" : q.difficulty === "②" ? "tq-p2" : "tq-p3") : "tq-ok";
      const parsed = typeof KnowledgeDiagnosis !== "undefined"
        ? KnowledgeDiagnosis.parseTag(paper.subject, q.tag, q.section)
        : { l2: q.section, shortLeaf: leaf(q.tag) };
      return `<tr class="${cls}">
        <td><b>${h(Syllabus.questionRefs([q]))}</b></td>
        <td>${h(q.difficulty)}</td>
        <td>${h(parsed.l2)}</td>
        <td>${h(q.score_mode === "weighted_parent" ? parsed.l2 + "（大题分摊）" : parsed.shortLeaf)}</td>
        <td class="num">${n(q.earned)} / ${n(q.full)}</td>
        <td class="num">${q.lost > 0 ? "-" + n(q.lost) : "0"}</td>
        <td class="num">${q.recoverable > 0 ? "+" + n(q.recoverable) : "0"}</td>
        <td>${h(lessonByQ.get(q.id) || "—")}</td>
      </tr>`;
    }).join("");

    const tp2 = runner(s, "逐题小分明细与知识树可回收表", assets, "教师讲评专版 · 内部数据")
      + `<p class="bp-source">共 ${c.questions.length} 个计分项，其中失分 ${lostQuestions.length} 项（已自动映射至官方四级知识树，彩色行高亮失分项）。</p>
        <table class="bp-stage-table bp-teacher-qtable">
          <thead><tr><th style="width:10%;">题号</th><th style="width:5%;">档</th><th style="width:17%;">二级专题</th><th style="width:24%;">四级知识点</th><th style="width:11%;">实得/满分</th><th style="width:8%;">失分</th><th style="width:9%;">回收分</th><th style="width:16%;">对应课次</th></tr></thead>
          <tbody>${qRows}</tbody>
        </table>`;

    const topStems = lostQuestions.slice(0, 6).map((q) => {
      const raw = rawMap.get(q.id) || {};
      const stemText = String(raw.stem || "（试卷原题未附文字题干）").slice(0, 140);
      const ansText = String(raw.answer || "—").slice(0, 110);
      const advice = ExpertCopy.causeFor(leaf(q.tag), q.section, paper.subject, q.tag);
      const titleNode = q.score_mode === "weighted_parent" ? advice.node.l2 : advice.node.shortLeaf;
      return `<article class="bp-tcard">
        <div class="bp-tcard-head">
          <span>${h(q.difficulty)} ${h(Syllabus.questionRefs([q]))}</span>
          <b>${h(titleNode)}</b>
          <small class="bp-tcard-path">${h(advice.node.parentPath)}${advice.exam ? ` · ${advice.exam}` : ""}</small>
          <em>实得 ${n(q.earned)}/${n(q.full)} · 失 ${n(q.lost)} · 可回收 ${plus(q.recoverable)}</em>
        </div>
        <p class="bp-tcard-stem"><strong>题干摘要：</strong>${h(stemText)}</p>
        <p class="bp-tcard-ans"><strong>参考答案：</strong>${h(ansText)}</p>
        <p class="bp-tcard-tip"><strong>讲评切入：</strong>${h(advice.cause)} → 课上盯紧：${h(advice.fix)}（归属：${h(lessonByQ.get(q.id) || "阶段复盘")}）。</p>
      </article>`;
    }).join("");

    const tp3 = runner(s, "核心失分原题速览与逐讲盯梢清单", assets, "教师讲评专版 · 备课讲义")
      + section("Top 失分题原题、知识树定位与讲评脚本", `按可回收分排序 · 共列 ${Math.min(6, lostQuestions.length)} 题`)
      + `<div class="bp-tcards">${topStems || "<p>本卷全对，无失分原题。</p>"}</div>`
      + section("逐讲原题回炉盯梢表", "课上点名回收原题")
      + `<div class="bp-other-links">${plan.lessons.filter((l) => l.linked.length).map((l) => `<p><b>${h(l.label)} · ${h(l.title)}</b>　${h(Syllabus.questionRefs(l.linked))}（共失 ${n(l.lost)} 分，预计回收 ${plus(l.recoverable)}）</p>`).join("") || "<p>无关联失分讲次。</p>"}</div>`;

    return [tp1, tp2, tp3].map((html, i) => ({
      html,
      section: ["教师讲评总览", "逐题小分明细", "原题讲评与盯梢"][i],
      owner: `${row.name} · ${paper.subject}（教师内部版）`,
    }));
  }

  function pages(subjects, settings, assets, offset = 0, edition = "parent") {
    if (edition === "teacher") {
      return subjects.flatMap((s) => teacherSinglePages(s, settings, assets));
    }
    return [...(subjects.length > 1 ? [parentMultiCover(subjects, settings, assets, offset)] : []), ...subjects.flatMap((s) => parentSinglePages(s, settings, assets))];
  }

  function fitPages() {
    function resize() {
      const book = document.querySelector(".jh-book");
      if (!book) return;
      book.style.zoom = "1";
      const pages = Array.from(document.querySelectorAll(".bp-page"));
      pages.forEach((page) => { const f = page.querySelector(".bp-flow"); if (f) f.style.zoom = "1"; });
      pages.forEach((page) => {
        const flow = page.querySelector(".bp-flow");
        const foot = page.querySelector(".bp-foot");
        if (!flow || !foot) return;
        const room = foot.getBoundingClientRect().top - flow.getBoundingClientRect().top - 10;
        if (room <= 100 || flow.getBoundingClientRect().height <= room) return;
        // Binary search the largest zoom in [0.68, 0.99] that keeps flow cleanly above footer
        let lo = 0.68, hi = 0.99;
        for (let iter = 0; iter < 8; iter++) {
          const mid = (lo + hi) / 2;
          flow.style.zoom = mid.toFixed(4);
          if (flow.getBoundingClientRect().bottom <= foot.getBoundingClientRect().top - 10) lo = mid;
          else hi = mid;
        }
        flow.style.zoom = lo.toFixed(4);
      });
      book.style.zoom = String(Math.min(1, (document.documentElement.clientWidth - 12) / book.offsetWidth));
    }
    resize();
    window.addEventListener("resize", resize, { passive: true });
    document.fonts?.ready.then(resize);
  }

  function documentHTML(pagesList, title, assets) {
    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${h(title)}</title><style>${assets.css}</style></head><body class="plan-output"><main class="jh-book">${pagesList.map((p, i) => `<article class="bp-page${p.duplex ? " bp-page-duplex" : ""}"><div class="bp-flow">${p.html}</div><footer class="bp-foot"><span>家辉高中私塾高三保分</span><span>${h(p.owner)} · ${h(p.section)}　 ${String(i + 1).padStart(2, "0")} / ${String(pagesList.length).padStart(2, "0")}</span></footer></article>`).join("")}</main><script>(${fitPages.toString()})();</` + `script></body></html>`;
  }

  return { pages, documentHTML, radarSVG };
})();
