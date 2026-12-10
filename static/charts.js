/**
 * 家辉高中私塾保分系统 · 离线零依赖交互式 SVG 图表引擎（支持明暗双主题）
 */

function showChartTip(target, event) {
  const tip = document.getElementById("chartTooltip");
  if (!tip) return;
  tip.textContent = target.dataset.chartTip;
  tip.style.display = "block";
  const bounds = target.getBoundingClientRect();
  const x = event?.clientX ?? bounds.x + bounds.width/2;
  const y = event?.clientY ?? bounds.y + bounds.height/2;
  const w = tip.offsetWidth, h = tip.offsetHeight, gap = 12;
  tip.style.left = Math.max(5, Math.min(x + gap, innerWidth - w - 5)) + "px";
  tip.style.top = Math.max(5, y + gap + h < innerHeight ? y + gap : y - h - gap) + "px";
}

function hideChartTip() {
  const tip = document.getElementById("chartTooltip");
  if (tip) tip.style.display = "none";
}

function chartPoint(row, cx, cy, fill, tip) {
  return `<g class="chart-point" role="button" tabindex="0" aria-label="${esc(tip)}，打开诊断"
    data-chart-paper="${esc(row.calc.paper_id)}" data-chart-student="${esc(row.student_id)}" data-chart-tip="${esc(tip)}">
    <circle class="chart-halo" cx="${cx}" cy="${cy}" r="10" fill="${fill}"/>
    <circle cx="${cx}" cy="${cy}" r="5" fill="${fill}" fill-opacity=".9" stroke="var(--chart-dot-stroke)" stroke-width="1.4"/>
  </g>`;
}

function selectChartPoint(point) {
  document.querySelectorAll(".chart-point.is-selected").forEach(el=>el.classList.remove("is-selected"));
  point.classList.add("is-selected");
  hideChartTip();
  const row = studentDirectories.get("validation")?.results.find(r=>r.calc.paper_id === point.dataset.chartPaper && r.student_id === point.dataset.chartStudent);
  openStudentDrawer(point.dataset.chartPaper, point.dataset.chartStudent, row);
}

document.addEventListener("pointermove", event => {
  const target = event.target.closest?.("[data-chart-tip]");
  if (target && event.pointerType !== "touch") showChartTip(target, event);
});
document.addEventListener("pointerout", event => {
  const target = event.target.closest?.("[data-chart-tip]");
  if (target && !target.contains(event.relatedTarget)) hideChartTip();
});
document.addEventListener("focusin", event => {
  const target = event.target.closest?.("[data-chart-tip]");
  if (target) showChartTip(target);
});
document.addEventListener("focusout", event => {
  if (event.target.closest?.("[data-chart-tip]")) hideChartTip();
});
document.addEventListener("click", event => {
  const point = event.target.closest?.(".chart-point");
  if (point) selectChartPoint(point);
  else {
    const bar = event.target.closest?.(".chart-bar");
    if (bar) showChartTip(bar,event);
    else hideChartTip();
  }
});
document.addEventListener("keydown", event => {
  const target = event.target.closest?.("[data-chart-tip]");
  if (!target) return;
  if (event.key === "Escape") return hideChartTip();
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  if (target.classList.contains("chart-point")) selectChartPoint(target);
  else showChartTip(target);
});
window.addEventListener("wheel",hideChartTip,{passive:true});

/**
 * 1. AI保分 与 实际保分 散点对比图（直白标注 AI保分偏高 / AI保分偏低）
 */
function renderContractScatterSVG(results, fullMark, subject) {
  const matched = results.filter((r) => r.calc.contract_num !== null);
  if (!matched.length) {
    return `<div style="padding:48px;text-align:center;" class="text-muted">暂无实际保分目标数据</div>`;
  }

  const W = 540, H = 318;
  const ml = 50, mr = 24, mt = 24, mb = 44;
  const pw = W - ml - mr;
  const ph = H - mt - mb;

  const xs = matched.map((r) => r.calc.contract_num);
  const ys = matched.map((r) => r.calc.final_score);
  const maxCap = Math.max(fullMark, subject === "英语" ? 150 : fullMark, ...xs, ...ys);
  const lo = Math.floor((Math.min(...xs, ...ys) - 6) / 5) * 5;
  const hi = Math.min(maxCap, Math.ceil((Math.max(...xs, ...ys) + 6) / 5) * 5);

  const sx = (v) => ml + ((v - lo) / (hi - lo || 1)) * pw;
  const sy = (v) => mt + ph - ((v - lo) / (hi - lo || 1)) * ph;

  const step = hi - lo > 40 ? 10 : 5;
  let gridSvg = "";
  for (let v = lo; v <= hi; v += step) {
    const x = sx(v);
    const y = sy(v);
    gridSvg += `<line x1="${ml}" y1="${y}" x2="${W - mr}" y2="${y}" stroke="var(--chart-grid)" stroke-dasharray="3,3" />`;
    gridSvg += `<line x1="${x}" y1="${mt}" x2="${x}" y2="${H - mb}" stroke="var(--chart-grid-minor)" />`;
    gridSvg += `<text x="${ml - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--chart-label)">${v}</text>`;
    gridSvg += `<text x="${x}" y="${H - mb + 16}" text-anchor="middle" font-size="11" fill="var(--chart-label)">${v}</text>`;
  }

  const bandPts = [
    [sx(lo), sy(Math.min(hi, lo + 3))],
    [sx(Math.max(lo, hi - 3)), sy(hi)],
    [sx(hi), sy(hi)],
    [sx(hi), sy(Math.max(lo, hi - 3))],
    [sx(Math.min(hi, lo + 3)), sy(lo)],
    [sx(lo), sy(lo)],
  ]
    .map((p) => p.join(","))
    .join(" ");

  let dotsSvg = "";
  matched.forEach((r) => {
    const c = r.calc;
    const cx = sx(c.contract_num);
    const cy = sy(c.final_score);
    const d = c.contract_diff;
    const ad = Math.abs(d);
    const fill = ad <= 3 ? "var(--emerald)" : ad <= 5 ? "var(--amber)" : "var(--danger)";
    const plainDiff = d === 0 ? "完全一致" : d > 0 ? `AI保分偏高 ${d} 分` : `AI保分偏低 ${Math.abs(d)} 分`;
    const lines = [`${r.name} · ${r.class_type || "学生"}`, `试卷得分 ${c.current_total} · 卷面提分 +${c.recovered_score}`];
    if (subject === "英语") lines.push(`折算口语 +${c.listening_bonus}`);
    lines.push(`AI保分 ${c.final_score} · 实际保分 ${c.contract_num}`, plainDiff);
    dotsSvg += chartPoint(r,cx,cy,fill,lines.join("\n"));

  });

  return `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;">
      ${gridSvg}
      <polygon points="${bandPts}" fill="var(--chart-band-fill)" fill-opacity="0.13" />
      <line x1="${sx(lo)}" y1="${sy(lo)}" x2="${sx(hi)}" y2="${sy(hi)}" stroke="var(--chart-line-ideal)" stroke-width="1.6" stroke-dasharray="6,4" />
      <text x="${ml + 10}" y="${mt + 16}" text-anchor="start" font-size="11.5" font-weight="700" fill="var(--amber)">▲ 虚线以上：AI保分偏高</text>
      <text x="${W - mr - 8}" y="${H - mb - 10}" text-anchor="end" font-size="11.5" font-weight="700" fill="var(--brand)">▼ 虚线以下：AI保分偏低</text>
      <text x="${W - mr - 8}" y="${mt + 15}" text-anchor="end" font-size="10.5" font-weight="600" fill="var(--chart-line-ideal)">虚线 = 完全一致 · 绿带 = 相差3分内</text>
      <line x1="${ml}" y1="${mt}" x2="${ml}" y2="${H - mb}" stroke="var(--chart-axis)" />
      <line x1="${ml}" y1="${H - mb}" x2="${W - mr}" y2="${H - mb}" stroke="var(--chart-axis)" />
      <text x="${ml + pw / 2}" y="${H - 8}" text-anchor="middle" font-size="12" font-weight="700" fill="var(--chart-title)">实际保分（${esc(subject)}）</text>
      <text x="15" y="${mt + ph / 2}" text-anchor="middle" font-size="12" font-weight="700" fill="var(--chart-title)" transform="rotate(-90, 15, ${mt + ph / 2})">AI保分</text>
      ${dotsSvg}
    </svg>
    <div class="chart-legend">
      <span><b style="color:var(--emerald);">●</b> 相差 ≤3分（非常接近）</span>
      <span><b style="color:var(--amber);">●</b> 相差 4~5分（基本一致）</span>
      <span><b style="color:var(--danger);">●</b> 相差 &gt;5分（点圆点看详情）</span>
    </div>
  `;
}

/**
 * 2. AI保分与实际保分 偏高/偏低分布柱状图（大白话版）
 */
function renderErrorHistSVG(results) {
  const matched = results.filter((r) => r.calc.contract_num !== null);
  if (!matched.length) return "";

  const bins = [
    ["低>6", "AI保分偏低超过6分", "var(--danger)"], ["低3~6", "AI保分偏低超过3分、至多6分", "var(--amber)"],
    ["低≤3", "AI保分偏低3分以内", "var(--emerald)"], ["一致", "与实际保分一致", "var(--brand)"],
    ["高≤3", "AI保分偏高3分以内", "var(--emerald)"], ["高3~6", "AI保分偏高超过3分、至多6分", "var(--amber)"],
    ["高>6", "AI保分偏高超过6分", "var(--danger)"]
  ].map(([label,description,color]) => ({label,description,color,names:[]}));
  let lowTotal = 0, exactTotal = 0, highTotal = 0;
  for (const r of matched) {
    const d = r.calc.contract_diff;
    if (d < 0) lowTotal++;
    else if (d > 0) highTotal++;
    else exactTotal++;
    const distance = Math.abs(d);
    const group = distance === 0 ? 0 : distance <= 3 ? 1 : distance <= 6 ? 2 : 3;
    bins[3 + Math.sign(d) * group].names.push(r.name);
  }

  const W = 420, H = 238;
  const ml = 24, mr = 14, mt = 36, mb = 40;
  const pw = W - ml - mr;
  const ph = H - mt - mb;
  const maxC = Math.max(1, ...bins.map((b) => b.names.length));
  const bw = pw / bins.length;
  const midX = ml + 3.5 * bw;

  let bars = "";
  const gradients = bins.map((b,i)=>`<linearGradient id="histBar${i}" x1="0" x2="0%" y1="0%" y2="100%">
    <stop offset="0%" stop-color="${b.color}" stop-opacity=".9"/><stop offset="100%" stop-color="${b.color}" stop-opacity=".57"/></linearGradient>`).join("");
  bins.forEach((b, i) => {
    const count = b.names.length;
    const h = (count / maxC) * ph;
    const x = ml + i * bw + 7;
    const y = mt + ph - h;
    const w = bw - 14;
    const tip = `${b.description} · ${count} 人${count ? "\n" + b.names.slice(0,5).join("、") + (count > 5 ? " 等" : "") : ""}`;
    bars += `<g class="chart-bar" tabindex="0" role="img" aria-label="${esc(tip)}" data-chart-tip="${esc(tip)}">
      <rect x="${x-3}" y="${mt}" width="${w+6}" height="${ph}" fill="transparent"/>
      <rect class="chart-bar-fill" x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="url(#histBar${i})"/></g>`;
    if (count) {
      bars += `<text x="${x+w/2}" y="${y-6}" pointer-events="none" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--chart-value)">${count}人</text>`;
    }
    bars += `<text x="${x + w / 2}" y="${H - mb + 16}" text-anchor="middle" font-size="11" font-weight="${i === 3 ? "700" : "500"}" fill="var(--chart-label)">${b.label}</text>`;
  });

  return `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;">
      <defs>${gradients}</defs>
      <text x="${ml + 6}" y="15" text-anchor="start" font-size="11.5" font-weight="700" fill="var(--brand)">← AI保分偏低（${lowTotal}人）</text>
      <text x="${midX}" y="15" text-anchor="middle" font-size="11" font-weight="700" fill="var(--emerald)">完全一致（${exactTotal}人）</text>
      <text x="${W - mr - 4}" y="15" text-anchor="end" font-size="11.5" font-weight="700" fill="var(--amber)">AI保分偏高（${highTotal}人）→</text>
      <line x1="${ml}" y1="${H - mb}" x2="${W - mr}" y2="${H - mb}" stroke="var(--chart-axis)" />
      ${bars}
      <text x="${ml + pw / 2}" y="${H - 4}" text-anchor="middle" font-size="11.5" fill="var(--chart-label)">AI保分与实际保分相差情况（左边偏低 · 右边偏高）</text>
    </svg>
  `;
}

/**
 * 3. 试卷得分 → AI保分目标 提分分布散点图（物理/化学暂未录入实际保分时展示）
 */
function renderScoreGainScatterSVG(results, fullMark, subject, rules) {
  if (!results.length) {
    return `<div style="padding:48px;text-align:center;" class="text-muted">当前试卷暂无学生成绩，可手动录分或上传 Excel</div>`;
  }

  const W = 540, H = 310;
  const ml = 50, mr = 24, mt = 20, mb = 42;
  const pw = W - ml - mr;
  const ph = H - mt - mb;

  const targetMax = subject === "英语" && fullMark === 140 ? 150 : fullMark;
  const sx = v => ml + (v / (fullMark || 1)) * pw;
  const sy = v => mt + ph - (v / (targetMax || 1)) * ph;
  const step = fullMark >= 140 ? 30 : 20;
  let gridSvg = "";
  for (let v = 0; v <= targetMax; v += step) {
    const y = sy(v);
    gridSvg += `<line x1="${ml}" y1="${y}" x2="${W-mr}" y2="${y}" stroke="var(--chart-grid)" stroke-dasharray="3,3"/>`;
    gridSvg += `<text x="${ml-8}" y="${y+4}" text-anchor="end" font-size="11" fill="var(--chart-label)">${v}</text>`;
  }
  for (let v = 0; v <= fullMark; v += step) {
    gridSvg += `<text x="${sx(v)}" y="${H-mb+16}" text-anchor="middle" font-size="11" fill="var(--chart-label)">${v}</text>`;
  }

  let gradeLines = "";
  if (subject === "物理" || subject === "化学") {
    const colors = {A:"var(--gA-fg)","B+":"var(--gBp-fg)",B:"var(--gB-fg)","B-":"var(--gBm-fg)"};
    for (const g of rules?.[subject]?.grades || []) {
      if (!Object.hasOwn(colors,g.grade) || !Number.isFinite(g.min)) continue;
      const y = sy(g.min);
      gradeLines += `<line x1="${ml}" y1="${y}" x2="${W - mr}" y2="${y}" stroke="${colors[g.grade]}" stroke-opacity="0.4" stroke-dasharray="4,3" />`;
      gradeLines += `<text x="${W - mr - 4}" y="${y - 3}" text-anchor="end" font-size="10" font-weight="700" fill="${colors[g.grade]}">${g.grade} (${g.min})</text>`;
    }
  }

  const gradeColors = {
    A: "var(--gA-fg)",
    "B+": "var(--gBp-fg)",
    B: "var(--gB-fg)",
    "B-": "var(--gBm-fg)",
    "不保分": "var(--gNO-fg)",
  };
  let dotsSvg = "";
  results.forEach((r) => {
    const c = r.calc;
    const cx = sx(c.current_total);
    const cy = sy(c.final_score);
    const fill = c.grade ? gradeColors[c.grade] || "var(--brand)" : "var(--accent)";
    const tip = `${r.name} · ${r.class_type || "学生"}\n试卷得分 ${c.current_total} · 区间 ${c.band_label}\n预计提分 +${c.recovered_score}\nAI保分 ${c.final_score}${c.grade ? " · " + c.grade : ""}`;
    dotsSvg += `<line x1="${cx}" y1="${sy(c.current_total)}" x2="${cx}" y2="${cy}" stroke="${fill}" stroke-opacity=".25" stroke-width="1.5"/>`;
    dotsSvg += chartPoint(r,cx,cy,fill,tip);
  });

  return `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;">
      ${gridSvg}
      ${gradeLines}
      <line x1="${sx(0)}" y1="${sy(0)}" x2="${sx(fullMark)}" y2="${sy(fullMark)}" stroke="var(--chart-axis)" stroke-width="1.4" stroke-dasharray="5,4" />
      <text x="${sx(fullMark * 0.72)}" y="${sy(fullMark * 0.65)}" font-size="10.5" fill="var(--chart-label)">不提分基准线</text>
      <line x1="${ml}" y1="${mt}" x2="${ml}" y2="${H - mb}" stroke="var(--chart-axis)" />
      <line x1="${ml}" y1="${H - mb}" x2="${W - mr}" y2="${H - mb}" stroke="var(--chart-axis)" />
      <text x="${ml + pw / 2}" y="${H - 8}" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--chart-title)">试卷得分（满分${fullMark}）</text>
      <text x="15" y="${mt + ph / 2}" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--chart-title)" transform="rotate(-90, 15, ${mt + ph / 2})">AI保分目标</text>
      ${dotsSvg}
    </svg>
    <div style="text-align:center;font-size:11.5px;margin-top:4px;" class="text-muted">
      每条竖线代表该生按四档难度算出的预计提分 · 点击任意圆点查看个人诊断
    </div>
  `;
}
