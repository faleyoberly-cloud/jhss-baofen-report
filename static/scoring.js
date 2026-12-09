// Shared by the live entry form and the standalone data and Excel adapters.
const ScoreEngine = (() => {
  // Excel keeps 15 significant decimal digits and rounds midpoint ties away from zero.
  function roundScore(value, digits = 0) {
    const scale = 10 ** digits;
    const scaled = Number((Math.abs(value) * scale).toPrecision(15));
    return Math.sign(value) * Math.round(scaled) / scale;
  }

  function decimalValue(raw) {
    if (typeof raw === "string" && !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw.trim())) return NaN;
    return Number(raw);
  }

  function rawQuestionScore(question, index, scores) {
    const qno = String(question.qno ?? "").trim();
    const simple = qno.replace(/（/g, "(").replace(/）/g, ")");
    const fullWidth = simple.replace(/\(/g, "（").replace(/\)/g, "）");
    const keys = [question.id, String(index + 1), qno, question.score_col, simple, fullWidth,
      `第${simple}题`, `第${fullWidth}题`, `第${index + 1}题`];
    for (const key of keys) {
      if (key && Object.prototype.hasOwnProperty.call(scores, key) && scores[key] != null) return scores[key];
    }
    return undefined;
  }

  function childScore(question, scores) {
    if (!Object.prototype.hasOwnProperty.call(scores, question.id)) return null;
    const raw = scores[question.id];
    if (typeof raw !== "string" && typeof raw !== "number") return null;
    const value = decimalValue(raw);
    return Number.isFinite(value) ? Math.min(Number(question.score), Math.max(0, value)) : null;
  }

  function questionScore(question, index, scores) {
    const children = (question.sub_questions || []).map(child => childScore(child, scores));
    if (children.some(v => v !== null)) return children.reduce((sum, v) => sum + (v || 0), 0);
    const value = decimalValue(rawQuestionScore(question, index, scores));
    return Number.isFinite(value) ? Math.min(Number(question.score), Math.max(0, value)) : 0;
  }

  function normalizeTier(s) {
    const t = String(s || "").trim();
    for (const c of ["①", "②", "③", "④"]) if (t.startsWith(c)) return c;
    if (t === "1" || t === "一") return "①";
    if (t === "2" || t === "二") return "②";
    if (t === "3" || t === "三") return "③";
    if (t === "4" || t === "四") return "④";
    return "②";
  }

  function tierFullLabel(code, levels) {
    const c = normalizeTier(code);
    const f = levels.find((x) => x.code === c);
    return f ? f.label : levels[1].label;
  }

  function matchBand(subject, total, rules) {
    const sr = rules[subject] || rules["物理"];
    for (const b of sr.bands) {
      if (b.max === null || total <= b.max) return b;
    }
    return sr.bands[sr.bands.length - 1];
  }

  function computeGrade(subject, finalScore, rules) {
    const sr = rules[subject];
    if (!sr || !sr.has_grade) return null;
    for (const g of sr.grades || []) {
      if (g.min === null || finalScore >= g.min) return g.grade;
    }
    return "不保分";
  }

  function calculateStudent(paper, scoresMap, rules, contractScore, levels) {
    const subject = paper.subject;
    const questions = paper.questions;
    const tierStats = {};
    for (const c of ["①", "②", "③", "④"]) {
      tierStats[c] = { code: c, label: tierFullLabel(c, levels), count: 0, full: 0, earned: 0, lost: 0, rate: 0, recovered: 0 };
    }
    const secOrder = [];
    const secStats = Object.create(null);
    let totalFull = 0, totalEarned = 0;
    const qDetails = [];

    const parents = [], allocations = [];
    function detail(q, full, earned, section) {
      const code = normalizeTier(q.difficulty);
      return {id: q.id, qno: q.exam_qno || q.qno, section, tag: q.tag, difficulty: code, difficulty_label: tierFullLabel(code, levels),
        full, earned, lost: roundScore(full - earned, 2), score_rate: full ? roundScore(earned / full, 4) : 0};
    }
    questions.forEach((parent, idx) => {
      const children = parent.sub_questions || [];
      const full = Number(parent.score), earned = questionScore(parent, idx, scoresMap);
      const section = parent.section || parent.module || "综合";
      totalFull += full;
      totalEarned += earned;
      if (!secStats[section]) {
        secOrder.push(section);
        secStats[section] = {section, count: 0, full: 0, earned: 0, lost: 0};
      }
      const ss = secStats[section];
      ss.count += children.length || 1;
      ss.full += full;
      ss.earned += earned;
      ss.lost += full - earned;
      const subScores = children.map(q => childScore(q, scoresMap)), exact = subScores.some(v => v !== null);
      const parentRow = detail(parent, full, earned, section), byTier = {};
      (children.length ? children : [parent]).forEach((q, i) => {
        const fm = Number(q.score), tier = normalizeTier(q.difficulty);
        const share = full ? fm / full : 0;
        const actual = !children.length ? earned : exact ? (subScores[i] || 0) : earned * share;
        const lost = !children.length || exact ? fm - actual : (full - earned) * share;
        const ts = tierStats[tier];
        ts.count++; ts.full += fm; ts.earned += actual; ts.lost += lost;
        if (children.length) {
          const part = byTier[tier] || (byTier[tier] = {full: 0, lost: 0});
          part.full += fm; part.lost += lost;
          if (exact) qDetails.push({...detail(q, fm, actual, section), parent_id: parent.id, parent_qno: parent.qno,
            score_mode: "subquestion", entered: subScores[i] !== null});
        }
      });
      if (children.length) {
        parentRow.score_mode = exact ? "exact_parent" : "weighted_parent";
        parentRow.tier_weights = Object.fromEntries(Object.entries(byTier).map(([t,v]) => [t,full ? roundScore(v.full/full,8) : 0]));
        parents.push(parentRow);
        allocations.push([parentRow, byTier]);
      }
      if (!exact) qDetails.push(parentRow);
    });

    totalEarned = Number(totalEarned.toPrecision(15));
    totalFull = Number(totalFull.toPrecision(15));
    const band = matchBand(subject, totalEarned, rules);

    let totalRec = 0;
    const tierList = [];
    for (const c of ["①", "②", "③", "④"]) {
      const ts = tierStats[c];
      const r = Number(band.rates[c]) || 0;
      const rec = ts.lost * r;
      ts.rate = r;
      ts.recovered = roundScore(rec, 4);
      ts.score_rate = ts.full > 0 ? roundScore(ts.earned / ts.full, 4) : null;
      ts.full = roundScore(ts.full, 2);
      ts.earned = roundScore(ts.earned, 2);
      ts.lost = roundScore(ts.lost, 2);
      totalRec += rec;
      tierList.push(ts);
    }

    qDetails.forEach((qd) => {
      const r = Number(band.rates[qd.difficulty]) || 0;
      qd.recovery_rate = r;
      const lost = qd.score_mode === "subquestion" ? qd.full - qd.earned : qd.lost;
      qd.recoverable = roundScore(lost * r, 3);
    });

    for (const [parent, byTier] of allocations) {
      let rec = 0, lost = 0, weighted = 0;
      for (const [tier, v] of Object.entries(byTier)) {
        rec += v.lost * band.rates[tier];
        lost += v.lost;
        weighted += v.full * band.rates[tier];
      }
      parent.recovery_rate = roundScore(lost ? rec/lost : parent.full ? weighted/parent.full : 0, 8);
      parent.recoverable = roundScore(rec, 3);
    }

    const hasOralBonus = subject === "英语" && totalFull === 140;
    const oralBonus = hasOralBonus ? (totalEarned / 140) * 10 : 0;
    const finalFullMark = hasOralBonus ? 150 : roundScore(totalFull);

    const finalRaw = totalEarned + totalRec + oralBonus;
    let finalScore = roundScore(finalRaw);
    if (finalScore > finalFullMark) finalScore = finalFullMark;
    const grade = computeGrade(subject, finalScore, rules);
    let eligible = true;
    if (subject === "物理" || subject === "化学") {
      eligible = grade !== "不保分";
    } else if (subject === "数学" || subject === "英语") {
      const threshold = rules[subject]?.min_guarantee_score;
      eligible = threshold == null || totalEarned > threshold;
    }

    const sections = secOrder.map((sec) => {
      const ss = secStats[sec];
      return {
        section: sec,
        count: ss.count,
        full: roundScore(ss.full, 2),
        earned: roundScore(ss.earned, 2),
        lost: roundScore(ss.lost, 2),
        score_rate: ss.full > 0 ? roundScore(ss.earned / ss.full, 4) : 0,
      };
    });

    const pOrder = { "①": 0, "②": 1, "③": 2, "④": 3 };
    const weakPoints = qDetails
      .filter((x) => x.lost > 0)
      .sort((a, b) => b.recoverable - a.recoverable || pOrder[a.difficulty] - pOrder[b.difficulty] || b.lost - a.lost)
      .slice(0, 10);

    let contractNum = null, contractStatus = null, contractDiff = null;
    if (contractScore !== null && contractScore !== undefined && String(contractScore).trim() !== "") {
      const n = decimalValue(contractScore);
      if (Number.isFinite(n)) {
        contractNum = n;
        contractStatus = "有合同分";
        contractDiff = roundScore(finalScore - n, 2);
      } else {
        contractStatus = String(contractScore).trim();
      }
    }

    return {
      subject,
      paper_id: paper.id,
      full_mark: totalFull,
      final_full_mark: finalFullMark,
      current_total: roundScore(totalEarned, 2),
      score_rate: totalFull > 0 ? roundScore(totalEarned / totalFull, 4) : 0,
      band_label: band.label,
      band_rates: { ...band.rates },
      total_lost: roundScore(totalFull - totalEarned, 2),
      recovered_score: roundScore(totalRec, 2),
      listening_bonus: roundScore(oralBonus, 2),
      final_raw: roundScore(finalRaw, 2),
      final_score: finalScore,
      guarantee_eligible: eligible,
      guarantee_status: eligible ? "可保分" : "建议不保分",
      gain: roundScore(finalScore - totalEarned, 2),
      grade,
      tiers: tierList,
      sections,
      questions: qDetails,
      ...(parents.length ? {parent_questions: parents} : {}),
      weak_points: weakPoints,
      contract_raw: contractScore ?? null,
      contract_num: contractNum,
      contract_status: contractStatus,
      contract_diff: contractDiff,
    };
  }

  return { calculateStudent, questionScore, childScore, rawQuestionScore, roundScore, normalizeTier, tierFullLabel };
})();
