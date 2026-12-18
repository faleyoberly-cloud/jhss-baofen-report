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
  function section(title, aside = "") {
    return `<header class="bp-section"><h3>${h(title)}</h3><small>${h(aside)}</small></header>`;
  }

  function mini(label, value, detail, accent = false) {
    return `<div class="bp-metric ${accent ? "is-accent" : ""}"><span>${h(label)}</span><b>${h(value)}</b><small>${h(detail)}</small></div>`;
  }

  function banner(s, title, subtitle, assets, variant = "", badgeText = "家辉私享档案", showSerial = false) {
    const id = [...`${s.row.name}·${s.paper.id}`].reduce((v, c) => (Math.imul(v, 31) + c.codePointAt(0)) >>> 0, 19).toString(36).toUpperCase();
    const badge = showSerial ? `NO. JHSS-2027-${id} · ${badgeText}` : badgeText;
    const meta = [badge, subtitle].filter(Boolean).join(" · ");
    return `<header class="bp-cover ${variant}">
      <div class="bp-cover-top">
        <div class="bp-cover-titles">
          <h1>${h(title)}</h1>
          <p class="bp-cover-sub">家辉高中私塾　/　${h(s.grade)}定制保分报告</p>
        </div>
        <img class="bp-cover-logo" src="${assets.dark}" alt="家辉高中私塾">
      </div>
      <div class="bp-cover-student-row">
        <strong class="bp-cover-student">${h(s.row.name)}</strong>
        ${meta ? `<span class="bp-cover-meta">${h(meta)}</span>` : ""}
      </div>
    </header>`;
  }

  function runner(s, title, assets, tag = "2027 保分报告") {
    return `<div class="bp-runner"><img src="${assets.light}" alt="家辉高中私塾"><span>${h(s.row.name)}　/　${h(s.paper.subject)}　/　${h(tag)}</span></div><h2 class="bp-title">${h(title)}</h2>`;
  }

  function radarSVG(dims, { parent = false } = {}) {
    const list = Array.isArray(dims) && dims.length >= 3 ? dims : [];
    if (!list.length) return "";
    const N = list.length;
    const cx = 170, cy = 126, R = parent ? 82 : 68;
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

    const points = list.map((d, i) => {
      if (parent && d.tested === false) return null;
      const ratio = d.tested === false ? 0.5 : Math.max(parent ? 0 : 0.18, Math.min(1, (d.score100 || 0) / 100));
      return pt(R * ratio, angles[i]).map((v) => v.toFixed(1));
    });
    const outline = points.every(Boolean)
      ? `<polygon points="${points.map(point => point.join(",")).join(" ")}" fill="rgba(91,45,144,0.16)" stroke="#5b2d90" stroke-width="2" stroke-linejoin="round"/>`
      : points.map((point, i) => {
        const next = points[(i + 1) % N];
        return point && next ? `<line x1="${point[0]}" y1="${point[1]}" x2="${next[0]}" y2="${next[1]}" stroke="#5b2d90" stroke-width="2"/>` : "";
      }).join("");

    const dots = list.map((d, i) => {
      if (!points[i]) return "";
      const [x, y] = points[i];
      if (d.tested === false) {
        return `<circle cx="${x}" cy="${y}" r="4.2" fill="#fff" stroke="#9990a6" stroke-width="1.7" stroke-dasharray="2,1.4"/>`;
      }
      return `<circle cx="${x}" cy="${y}" r="4.2" fill="#5b2d90" stroke="#fff" stroke-width="1.5"/>`;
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

    return `<svg role="img" aria-label="${N}维学科分析雷达图" viewBox="0 0 340 248">${rings}${axes}${outline}${dots}${labels}</svg>`;
  }

  function chartTone(item) {
    return /^#[0-9a-f]{6}$/i.test(item.color) ? item.color : "#8c8396";
  }

  function parentRadar(axes, analysis) {
    const foot = [
      analysis.bestDim?.tested && `<span><b>优势维度</b> ${h(analysis.bestDim.name)}</span>`,
      analysis.weakDim?.tested && analysis.weakDim !== analysis.bestDim && `<span><b>重点补强</b> ${h(analysis.weakDim.name)}</span>`,
    ].filter(Boolean).join("");
    return `<div class="bp-radar-body">
        <div class="bp-radar-panel">${radarSVG(axes, { parent: true })}</div>
        <ul class="bp-axis-list">${axes.map(axis => `<li style="--tone:${chartTone(axis)}">
          <i aria-hidden="true"></i><b>${h(axis.name)}</b>${axis.level ? `<small>${h(axis.level)}</small>` : ""}<span>${h(axis.comment)}</span>
        </li>`).join("")}</ul>
      </div>${foot ? `<p class="bp-chart-foot">${foot}</p>` : ""}`;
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
    const brief = ExpertCopy.parentBrief({ ...analysis, subject: paper.subject });

    const targetSub = target.isGradeSubj
      ? (target.eligible ? "上海等级考目标等第" : "建议巩固基础后复测")
      : (target.eligible ? (paper.subject === "英语" && paper.full_mark === 140 ? "满分 150（含折算口语）" : `满分 ${c.final_full_mark} · 上海高考对标`) : "建议巩固基础后复测");

    const customNote = (settings.note || "").trim();
    const insight = (ExpertCopy.EXAM_INSIGHTS && ExpertCopy.EXAM_INSIGHTS[paper.subject]) || ExpertCopy.EXAM_INSIGHTS["数学"];
    const defaultStageHabit = insight?.steps?.length >= 4
      ? `${insight.steps[0]}，${insight.steps[3]}`
      : "紧跟课上母题拆解，按周完成错题变式复盘";

    const stages = Syllabus.parentStages(plan, paper.subject, defaultStageHabit);
    const stageRowsHtml = stages.map((stage, i) => {
      const startTerm = i !== 0 && stage.season !== stages[i - 1].season;
      return `<tr${startTerm ? ' class="bp-stage-term-start"' : ""}>
        <th scope="row"><b>${h(stage.range)}</b>${stage.name ? `<small>${h(stage.name)}</small>` : ""}</th>
        <td class="bp-stage-copy">${h(stage.modules)}</td>
        <td class="bp-stage-copy">${h(stage.goal)}</td>
        <td class="bp-stage-focus">${stage.focus.length
          ? stage.focus.map(focus => `<strong>${h(focus)}</strong>`).join("<br>")
          : `<span class="bp-stage-habit">${h(stage.habit)}</span>`}</td>
      </tr>`;
    }).join("");

    const frontPage = `<div class="bp-duplex bp-duplex-front">
        <header class="bp-cover bp-cover-duplex">
          <div class="bp-cover-top">
            <div class="bp-cover-titles">
              <h1>${h(paper.subject)}专属保分报告</h1>
              <p class="bp-cover-sub">家辉高中私塾　/　${h(s.grade)}定制保分报告</p>
            </div>
            <img class="bp-cover-logo" src="${assets.dark}" alt="家辉高中私塾">
          </div>
          <div class="bp-cover-student-row">
            <strong class="bp-cover-student">${h(row.name)}</strong>
            <span class="bp-cover-meta">家辉私享档案</span>
          </div>
        </header>
        <div class="bp-score-pair${target.eligible ? "" : " is-foundation"}">
          ${mini(settings.scoreLabel || "本次测评卷面", `${n(c.current_total)} 分`, `试卷满分 ${paper.full_mark} 分`)}
          ${mini(target.eligible ? "推荐保分目标" : "现阶段建议", target.displayMain, targetSub, true)}
        </div>
        <section class="bp-parent-chart" data-chart-mode="radar">
          ${section(ExpertCopy.radarTitle(paper.subject), "得分速览")}
          ${parentRadar(brief.axes, analysis)}
        </section>
        <section class="bp-prescriptions">
          ${section("提分处方", "错因与突破动作")}
          ${brief.weakItems.map((w, i) => `
            <article class="bp-recipe bp-${h(w.badgeTone)}">
              <div class="bp-recipe-priority"><b>${String(i + 1).padStart(2, "0")}</b><small>${h(w.priority)}</small></div>
              <div class="bp-recipe-body">
                <header><h4>${h(w.topic)}</h4><small>${h(w.examTag || w.section)}</small></header>
                ${w.path ? `<div class="bp-recipe-path">${h(w.path)}</div>` : ""}
                <p><strong>症结</strong>${h(w.cause)}</p>
                <p><strong>突破</strong>${h(w.fix)}</p>
              </div>
            </article>`).join("") || "<p>本卷没有明显薄弱点，后续用限时变式巩固稳定性。</p>"}
        </section>
      </div>`;

    const backPage = `<div class="bp-duplex bp-duplex-back">
        <div class="bp-runner bp-duplex-runner"><img src="${assets.light}" alt="家辉高中私塾"><span>${h(row.name)}　/　${h(paper.subject)}　/　专属保分报告</span></div>
        ${section("阶段课程安排", `寒春课程 · ${plan.lessons.length} 讲`)}
        <table class="bp-stage-table bp-duplex-stage-table">
          <thead><tr><th scope="col">讲次</th><th scope="col">核心模块课题</th><th scope="col">阶段教学目标</th><th scope="col">${h(row.name)}重点跟进</th></tr></thead>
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
        section: ExpertCopy.radarTitle(paper.subject) + "与提分处方",
        owner: `${row.name} · ${paper.subject}`,
        duplex: true,
      },
      {
        html: backPage,
        section: "阶段课程安排",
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

    const overrideBanner = target.isAdjusted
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
          ${mini("最终对外目标", target.displayMain, target.isAdjusted ? "已由组长确认微调" : target.hasOverride ? "已确认采用 AI 推荐" : "采用 AI 推荐标准", true)}
          ${mini("历史合同对照", c.contract_raw != null ? String(c.contract_raw) : "未录入", c.contract_diff != null ? `AI 差值 ${plus(c.contract_diff)} 分` : "按现行系数测算")}
        </div>
        <div class="bp-chartcols">
          <div>${section("四档得分与算法回收拆解", "含真实回收率")}${teacherTierSVG(c.tiers)}</div>
          <div>${section("各二级知识专题精确得分率", "按薄弱排序 · 实得/满分")}${teacherKnowledgeSVG(analysis.knowledgeTopics)}</div>
        </div>
        <div class="bp-teacher-competency">
          <div>
            ${section(ExpertCopy.radarTitle(paper.subject), "对应本卷考查维度")}
            ${radarSVG(analysis.competencies)}
          </div>
          <div>
            ${section("老师 1 对 1 沟通与讲评切入策略", "按知识树精准备课")}
            <div class="bp-diagnosis">
              <div><b>先肯定亮点（稳定心态）</b><p>${h(strongSummary)}掌握扎实，「${h(analysis.bestDim?.name || "优势维度")}」表现稳健。沟通时先肯定这些知识专题的表现，缓解孩子的紧张感。</p></div>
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
    if(new Set(subjects.map(s=>s.row.name.trim())).size>1)throw Error("请核对报告学生");
    const result=[...(subjects.length > 1 ? [parentMultiCover(subjects, settings, assets, offset)] : []), ...subjects.flatMap((s) => parentSinglePages(s, settings, assets))];
    // Only rendered fields leave the teacher document. Never serialize a score model into a report.
    const scrub = value => String(value).replace(/(?:\+?86[ -]?)?1[3-9](?:[ -]?\d){9}/g,"[已隐藏]");
    return result.map(({html,section,owner,duplex})=>{
      if (/\b(?:scores|tiers|student_no|student_id|band_rates|sub_score_history)\b|<\s*(?:script|iframe|object)\b/i.test(html))
        throw Error("家长报告包含内部字段，请检查评语或课纲");
      return {html:scrub(html),section:scrub(section),owner:scrub(owner),duplex};
    });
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
    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow"><title>${h(String(title).replace(/1[3-9]\d{9}/g,"[已隐藏]"))}</title><style>${assets.css}</style></head><body class="plan-output"><main class="jh-book">${pagesList.map((p, i) => `<article class="bp-page${p.duplex ? " bp-page-duplex" : ""}"><div class="bp-flow">${p.html}</div><footer class="bp-foot"><span>家辉高中私塾高三保分</span><span>${h(p.owner)} · ${h(p.section)}　 ${String(i + 1).padStart(2, "0")} / ${String(pagesList.length).padStart(2, "0")}</span></footer></article>`).join("")}</main><script>(${fitPages.toString()})();</` + `script></body></html>`;
  }

  return { pages, documentHTML, radarSVG };
})();
