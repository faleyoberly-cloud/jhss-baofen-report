/**
 * 家辉高中私塾 · 上海高考考情与一线重点高中把关名师学情诊断话术引擎 (V3.5)
 * 设计原则：
 * 1. 全程基于官方五科四级知识树（KnowledgeDiagnosis）逐错题溯源到真实知识点，彻底告别“按试卷大题名泛泛分析”；
 * 2. 分学科构建 5~6 维上海新高考核心素养画像（数学 6 维，语/英/物/化各 5 维），诚实标注本卷未测维度；
 * 3. 语言完全对齐上海四校八大高三把关名师面谈家长的专业人话，一针见血讲清错因病根与落地动作；
 * 4. 家长版（PDF & 手机 H5）严守脱敏底线：绝不泄露小题得分、失分数值、回收系数百分比及物化小数预测分。
 */
const ExpertCopy = (() => {
  const EXAM_INSIGHTS = {
    语文: {
      examFeature: "上海高考语文最看重“两篇现代文精准找依据、双文言文语境翻译、以及材料作文的思辨层次”，不考死记硬背套模板，拉分往往出在主观题踩分点漏写和作文立意偏浅。",
      steps: ["先圈清题干问法", "回原文划出对应句", "按分值分点踩实", "作文先立辩证框架"],
      lines: [
        "阅读拿分关键 · 答案都长在文本里，先定位原句再提炼关键词，杜绝凭印象泛泛而谈。",
        "作文升档关键 · 避开简单举例子堆砌，把材料里的对立面讲透，层层递进写出思辨深度。",
      ],
      homeAdvice: "语文提分最怕突击刷套卷。建议每周固定留出两次 20 分钟，让孩子拿一道刚订正过的现代文或诗歌题，口头给您讲一遍“标准答案是怎么从原文推出来的”；平时聊新闻或社会现象时多顺嘴问一句“反过来怎么看”，能帮孩子把上海卷最看重的作文思辨感慢慢养出来。",
    },
    数学: {
      examFeature: "近两年上海高考数学延续“12填4选5解、多思少算”的命题思路：前中段拼的是概念通透、等价转化与运算稳态，立体几何、解析几何与函数导数/新定义压轴则重点筛查条件翻译与分类讨论的严密性。",
      steps: ["慢审题译出隐含条件", "先画图定模型少盲算", "关键步骤留痕防跳步", "算完回代查边界取值"],
      lines: [
        "中档稳分关键 · 根治“会而不对、对而不全”，把定义域、等号成立条件和分类边界做成固定检查动作。",
        "综合破题关键 · 遇到陌生新定义或解析大题先搭清已知与目标的桥梁，拿下前两问再稳抢压轴步骤分。",
      ],
      homeAdvice: "数学大考丢分，家长最容易误以为只是“粗心”。其实背后往往是草稿凌乱、跳步心算或者遇到条件转化卡壳心态慌乱。建议在家帮孩子准备专门的分区草稿本，每周末不急着刷很多新题，而是把本周错过的 2~3 道典型中档题盖住答案重新独立算一遍，能一步不跳完整算对才算真正过关。",
    },
    英语: {
      examFeature: "上海春考、秋考英语结构高度稳定（听力、语法10空、11选10、完形15空、阅读、六选四、概要写作、翻译与作文，卷面140分另折算口语10分），近年越来越强调真实外刊语境下的语篇逻辑推理与同义改写能力，光背孤立中文释义远远不够。",
      steps: ["先抓长难句主干结构", "结合上下文逻辑找线索", "排除脱离语境的干扰项", "写译落笔必查时态搭配"],
      lines: [
        "客观题稳分关键 · 完形与六选四绝不靠第一感觉蒙，必须划出前后文的指代词、转折词与语义复现。",
        "主观题提档关键 · 概要写作抓准每段核心句再做同义转述，中译英按“主谓宾+修饰+时态核对”稳步拿满踩分点。",
      ],
      homeAdvice: "英语是典型的日积月累型学科，每天坚持 25 分钟远胜过周末突击 3 小时。建议每天固定听 15 分钟真题听力磨耳朵、大声读熟 3 句翻译高频好句，把错题里反复卡壳的词块放进完整句子里记，坚持两个月语感和做题速度就会有明显变化。",
    },
    物理: {
      examFeature: "上海物理等级考只有 60 分钟，实行全市同赛道等级赋分——相邻一档就是实打实的 3 分总分差距。试卷紧扣课本模型深化、多过程物理图景拆解与 DIS/图像实验原理；同时家辉内部测评卷综合密度通常比等级考真题偏高，目的是提前帮孩子拉高抗压标准。",
      steps: ["先画受力与过程示意图", "锁定研究对象与初末态", "找准临界条件再列方程", "算完量纲与物理意义复核"],
      lines: [
        "模型建模关键 · 把板块、传送带、电磁感应等高频场景拆成清晰的分段过程，拒绝拿到题直接套结论。",
        "实验与限时关键 · 吃透图像斜率、截距和误差来源，平时练题严格卡表，守住 60 分钟的答题节奏。",
      ],
      homeAdvice: "面对物理等级考，家长最重要的是帮孩子稳住心态——内部测评卷偏难、分数有起伏非常正常，千万别只盯着一次卷面分施压。平时可以鼓励孩子做“说题复盘”：拿一道做错的物理题，让他指着自己画的受力图讲清“物体每一步怎么动、受力怎么变”，能讲顺了，这一类题就真通了。",
    },
    化学: {
      examFeature: "上海化学等级考同样按全市相对排位赋分，一档差 3 分。命题常以真实化工流程、前沿材料与实验探究为背景，表面看情境很新，落脚点仍是“宏微结合、结构—性质—应用”的主干规律，以及化学用语与工艺条件控制的规范表达。",
      steps: ["圈出核心物质与转化主线", "抓守恒关系配平定比例", "紧扣实验现象排除干扰", "规范书写化学用语踩实点"],
      lines: [
        "流程与实验关键 · 把“调pH除杂、控温防分解、洗涤检验”等高频工业答题规范练成条件反射，不丢冤枉分。",
        "原理与计算关键 · 面对平衡移动、滴定曲线与 Ksp 计算，先画清粒子守恒和起点终点关系，再列式求解。",
      ],
      homeAdvice: "化学看着知识点碎，其实规律性极强，很多孩子丢分不是不会做，而是方程式漏条件、专业词写错别字、简答题踩不到关键词。建议家长配合督促孩子准备一本“化学规范表达口袋本”，每天睡前花 10 分钟过一遍易错方程式和流程术语，把不该丢的规范分一分不落地拿回来。",
    },
  };

  const hasKD = () => typeof KnowledgeDiagnosis !== "undefined";
  const leaf = (tag) => String(tag || "").split(/[|｜]/).filter(Boolean).at(-1) || "综合能力";

  function analyzeStudent(paper, calc, plan) {
    if (hasKD()) return KnowledgeDiagnosis.analyzeStudent(paper, calc, plan);
    return {
      subject: paper.subject,
      competencies: [],
      knowledgeTopics: [],
      weakItems: [],
      strongTopics: [],
      weakTopics: [],
      bestDim: null,
      weakDim: null,
    };
  }

  function causeFor(topic, section, subject, rawTag = "") {
    if (hasKD()) {
      const node = KnowledgeDiagnosis.parseTag(subject, rawTag || topic, section);
      const diag = KnowledgeDiagnosis.diagnoseNode(subject, node);
      return { cause: diag.cause, fix: diag.fix, exam: diag.exam, node };
    }
    return {
      cause: "知识概念细节与条件转化不够稳，答题规范度还需加固",
      fix: "回归对应二级专题梳理通法步骤，配合同类变式做独立重做闭环",
      exam: "上海高考核心考点",
      node: { l1: subject, l2: section || topic, l3: topic, l4: topic, shortLeaf: topic, parentPath: section || topic, fullPath: topic },
    };
  }

  function effectiveTarget(paper, calc, override) {
    const isGradeSubj = Boolean(STATE.rules?.[paper.subject]?.has_grade);
    const aiGrade = calc.grade || (calc.guarantee_eligible === false ? "不保分" : "");
    const aiScore = calc.final_score;
    const hasOverride = Boolean(override && override.confirmed && override.value !== "" && override.value != null);
    if (isGradeSubj) {
      const displayGrade = hasOverride ? String(override.value) : (aiGrade || "不保分");
      const eligible = displayGrade !== "不保分";
      return {
        isGradeSubj: true,
        eligible,
        hasOverride,
        aiDisplay: aiGrade === "不保分" ? "暂建议先夯实基础（不保分）" : `保 ${aiGrade}`,
        aiShort: aiGrade === "不保分" ? "不保分" : `保 ${aiGrade}`,
        aiNumeric: aiScore,
        displayMain: eligible ? `保 ${displayGrade}` : "先夯实基础",
        displayShort: eligible ? `保 ${displayGrade}` : "暂不保分",
        displayGrade,
        rawValue: displayGrade,
      };
    }
    const overrideText = hasOverride ? String(override.value).trim() : "";
    const numericTarget = hasOverride
      ? (overrideText === "不保分" ? null : Number(overrideText))
      : Number(aiScore);
    const finalNum = Number.isFinite(numericTarget) && numericTarget > 0 ? numericTarget : null;
    const eligible = finalNum !== null && (hasOverride || calc.guarantee_eligible !== false);
    return {
      isGradeSubj: false,
      eligible,
      hasOverride,
      aiDisplay: calc.guarantee_eligible === false ? `参考测算 ${aiScore} 分（暂建议先夯基）` : `${aiScore} 分`,
      aiShort: `${aiScore} 分`,
      aiNumeric: aiScore,
      displayMain: eligible ? `${finalNum} 分` : "先夯实基础",
      displayShort: eligible ? `${finalNum} 分` : "暂不保分",
      displayScore: finalNum,
      rawValue: finalNum ?? "不保分",
    };
  }

  function levelTag(rate) {
    if (hasKD()) return KnowledgeDiagnosis.levelTag(rate);
    if (rate >= 0.88) return { label: "", tone: "strong", color: "#157347" };
    if (rate >= 0.70) return { label: "努力提升", tone: "steady", color: "#2b6cb0" };
    if (rate >= 0.45) return { label: "核心提分区", tone: "focus", color: "#b55228" };
    return { label: "急需补漏", tone: "urgent", color: "#a42646" };
  }

  function radarTitle() {
    return "学科素养画像";
  }

  function abilityDimensions(paper, calc, plan) {
    return analyzeStudent(paper, calc, plan).competencies;
  }

  function buildParentWeakItems(paper, calc, plan) {
    return analyzeStudent(paper, calc, plan).weakItems;
  }

  function buildExecutiveSummary(paper, row, target, plan, customGoal, preAnalysis = null) {
    if (customGoal && customGoal.trim()) return customGoal.trim();
    const c = row.calc, subj = paper.subject, rate = c.score_rate || 0;
    const analysis = preAnalysis || analyzeStudent(paper, c, plan);
    const strongNames = analysis.strongTopics.slice(0, 3).map((t) => t.name);
    const weakNames = analysis.weakTopics.slice(0, 2).map((t) => t.name);
    const topLeaves = analysis.weakItems.slice(0, 2).map((w) => w.topic);
    const bestDim = analysis.bestDim;
    const weakDim = analysis.weakDim;
    const baseRate = c.tiers[0]?.full > 0 ? c.tiers[0].earned / c.tiers[0].full : rate;

    const strongClause = strongNames.length
      ? `「${strongNames.join("、")}」等专题已经过关`
      : (bestDim ? `「${bestDim.name}」已有较好起色` : "部分基础概念已初步上手");
    const strongBasePhrase = strongNames.length
      ? `「${strongNames.join("、")}」等专题已经具备稳拿能力`
      : (bestDim ? `「${bestDim.name}」已有较好起色` : "部分基础概念已初步上手");
    const weakTopicPhrase = weakNames.length
      ? `「${weakNames.join("」「")}」`
      : (weakDim ? `「${weakDim.name}」` : "综合拓展专题");
    const priorityLeafClause = topLeaves.length
      ? `，其中${topLeaves.map((x) => `「${x}」`).join("与")}是最值得优先攻克的提分突破口`
      : "";
    const harderNote = (subj === "物理" || subj === "化学")
      ? "需要特别说明的是，这套内部测评卷的综合题密度比上海等级考真题偏高，目的是提前拉高孩子的抗压上限。"
      : "";

    if (!target.eligible) {
      return `本次${subj}测评卷面 ${Number(c.current_total)} 分。客观和家长沟通：从逐题知识树诊断看，孩子目前在${weakTopicPhrase}等主干专题上存在较明显的知识断层${priorityLeafClause}，现阶段硬定高保分反而会加重焦虑。寒假最务实的做法是先放慢节奏、把这些基础专题的课内核心模型扎扎实实补牢，等阶段复测稳步上台阶后，我们再来一起确定保分目标。`;
    }

    const goalPhrase = target.isGradeSubj
      ? `综合本次知识掌握结构与上海等级考赋分梯度，我们为孩子设定的推荐保分目标为「${target.displayMain}」。${harderNote}`
      : `综合本次知识掌握结构与上海高考真题难度梯度，我们为孩子设定的推荐保分目标为「${target.displayMain}」${subj === "英语" && paper.full_mark === 140 ? "（已综合考虑上海高考折算口语分）" : ""}。`;

    if (rate >= 0.80) {
      return `本次${subj}卷面拿到 ${Number(c.current_total)} 分，整体学科底子非常扎实——${strongClause}，「${bestDim?.name || "核心素养"}」表现稳健，说明课内主干知识网已经搭起来了。目前距离更高一档只差临门一脚，主要卡在${weakTopicPhrase}的细节严密性与高难综合转化上${priorityLeafClause}。${goalPhrase}接下来的保分报告不搞题海战术，重点打磨薄弱细目的零失误稳态与压轴破题节奏。`;
    }
    if (baseRate >= 0.70) {
      return `本次${subj}测评卷面 ${Number(c.current_total)} 分，孩子的基础骨架其实是稳的——像${strongClause}，并不是学不会。真正把分数拉住的，是${weakTopicPhrase}等专题存在“概念知道大概、换个情境或进深一步就失手”的情况${priorityLeafClause}。${goalPhrase}寒春阶段我们把精力精准投向这几个高性价比专题，只要把规范解题步骤练成固定动作，提分空间非常可观。`;
    }
    return `本次${subj}测评卷面 ${Number(c.current_total)} 分。逐题拆解知识体系后能看到，孩子在${strongBasePhrase}，但${weakTopicPhrase}等关键专题失分偏多${priorityLeafClause}，导致「${weakDim?.name || "综合应用"}」成为主要短板。${goalPhrase}接下来寒春阶段先坚持“先保底、再拔高”的节奏，把高性价比的基础与中档专题逐个过关，绝不贪难贪多，先把稳分基本盘筑牢。`;
  }

  function buildParentDiagnosisCards(paper, row, target, weakItems, preAnalysis = null) {
    const c = row.calc, subj = paper.subject;
    const analysis = preAnalysis || analyzeStudent(paper, c, null);
    const strongNames = analysis.strongTopics.slice(0, 3).map((t) => t.name);
    const weakTopicNames = analysis.weakTopics.slice(0, 2).map((t) => t.name);
    const bestDim = analysis.bestDim;
    const weakDim = analysis.weakDim;
    const w0 = weakItems[0], w1 = weakItems[1];
    const topCauses = [w0, w1].filter(Boolean)
      .map((w) => {
        const tag = w.section && w.section !== w.topic ? `【${w.section} › ${w.topic}】` : `【${w.topic}】`;
        return `${tag}${w.cause}`;
      })
      .join("；");
    const baseInsight = (EXAM_INSIGHTS[subj] || EXAM_INSIGHTS["数学"]).examFeature;
    const examLink = w0
      ? `本次暴露的「${w0.topic}」属于${w0.examTag}，${w1 ? `连同「${w1.topic}」（${w1.examTag}）` : ""}均是上海卷稳定高频拿分位。${baseInsight}`
      : baseInsight;

    return [
      {
        title: "学科优势知识板块",
        text: strongNames.length
          ? `本次测评中，「${strongNames.join("、")}」等二级专题完成度突出，带动「${bestDim?.name || "核心素养"}」成为当前优势项，后续做好保温与防低级失误即可。`
          : `孩子在「${bestDim?.name || "基础概念"}」上已有起步基础，当下最需要通过小步快跑的专题过关把做题信心和手感立起来。`,
      },
      {
        title: "错题暴露的核心知识盲区",
        text: topCauses
          ? `逐题溯源到知识细目，本阶段最拖分的症结集中在：${topCauses}。这些问题本质上是特定知识节点的条件转化或规范步骤未固化，专项攻克见效极快。`
          : `本次测评各知识专题完成度均很高，下一步重点是在陌生情境与考场限时高压下检验零失误稳定性。`,
      },
      {
        title: "上海高考/等级考考情映射",
        text: examLink,
      },
      {
        title: "寒春分阶段知识补漏抓手",
        text: !target.eligible
          ? `现阶段以“夯实主干专题、建立手感”为第一要务：寒假先围绕「${weakTopicNames.join("、") || "核心基础专题"}」吃透课内原型例题与两道基础变式，稳步缩小差距。`
          : `寒假先集中火力扫清「${weakTopicNames.join("、") || (weakDim?.name || "核心薄弱专题")}」里的优先抢分细目，把「${weakDim?.name || "短板素养"}」拉齐；春季再通过上海一二模真题限时套卷打磨考场节奏，稳稳兑现「${target.displayShort}」目标。`,
      },
    ];
  }

  function buildParentLessonNote(lesson, studentName, subject) {
    const parsedNodes = [];
    for (const q of lesson.linked || []) {
      const node = hasKD()
        ? KnowledgeDiagnosis.parseTag(subject, q.tag, q.section)
        : { l2: q.section, shortLeaf: leaf(q.tag), fullPath: leaf(q.tag) };
      const label = q.score_mode === "weighted_parent" ? node.l2 : node.shortLeaf;
      if (label && !parsedNodes.some((x) => x.label === label)) {
        parsedNodes.push({ label, node, section: q.section, tag: q.tag });
      }
    }
    const topics = parsedNodes.slice(0, 2).map((x) => x.label);
    const primary = parsedNodes[0];
    const advice = primary
      ? causeFor(primary.label, primary.section, subject, primary.tag)
      : causeFor(lesson.title, "", subject, "");
    const pathTip = primary?.node?.l2 && primary.node.l2 !== primary.label ? `【${primary.node.l2}】中的` : "";
    return `本讲精准对应${studentName}本次暴露的${pathTip}「${topics.join("、") || lesson.title}」（典型卡点：${advice.cause}）。课上紧跟老师拆透母题思路，课后按“${advice.fix}”完成 2~3 道变式闭环，就能把这个丢分点变成稳拿分。`;
  }

  function buildDefaultTeacherNote(paper, row, target, customNote, preAnalysis = null) {
    if (customNote && customNote.trim()) return customNote.trim();
    const subj = paper.subject, name = row.name;
    const insight = EXAM_INSIGHTS[subj] || EXAM_INSIGHTS["数学"];
    const analysis = preAnalysis || analyzeStudent(paper, row.calc, null);
    const weakTopics = analysis.weakTopics.slice(0, 2).map((t) => `「${t.name}」`).join("和");
    const strongTopic = analysis.strongTopics[0]?.name;

    if (!target.eligible) {
      return `${name}家长您好，高三这一年最忌讳的是看到一次分数就互相着急。其实孩子并不笨，这次卷子帮我们精准定位到了${weakTopics || "几个核心基础专题"}上的断层。咱们先把步子放稳，趁寒假跟着保分报告把这些专题的地基一讲一讲补牢，只要孩子愿意动笔复盘，进步一定会看得见。${insight.homeAdvice}`;
    }
    const opening = strongTopic
      ? `${name}家长您好，这次测评最大的价值不是看一个孤立的分数，而是帮我们看清了${name}的真实底色——像「${strongTopic}」这部分其实掌握得挺稳，真正拉分的是${weakTopics || "少数中档薄弱专题"}上的几个具体知识点盲区。`
      : `${name}家长您好，这次测评最大的价值不是看一个孤立的分数，而是帮我们把${name}在${subj}上真正拉分的${weakTopics || "几个关键知识盲区"}照得清清楚楚。`;
    return `${opening}距离大考还有充足的窗口期，只要咱们家校配合好——老师在课上帮孩子把这几个薄弱专题的方法链打通，家长在家做好情绪后盾和每周错题复盘提醒，孩子稳稳拿下「${target.displayMain}」非常有希望！${insight.homeAdvice}`;
  }

  function buildParentSharePayload(person, chosenSubjects, settings, overrides) {
    const subjects = chosenSubjects.map((s) => {
      const { paper, row, teacher, plan } = s;
      const c = row.calc;
      const ov = overrides?.[paper.subject] || null;
      const target = effectiveTarget(paper, c, ov);
      const analysis = analyzeStudent(paper, c, plan);
      const insight = EXAM_INSIGHTS[paper.subject] || EXAM_INSIGHTS["数学"];

      // Strictly desensitized L2 knowledge topics (NO small scores, NO lost/full fractions!)
      const knowledgeTopics = analysis.knowledgeTopics.map((t) => ({
        name: t.name,
        pct: t.pct,
        level: t.level,
        color: t.color,
        weakPoints: t.weakPoints,
        subHint: t.subHint,
      }));

      const defaultStageHabit = insight?.steps?.length >= 4
        ? `${insight.steps[0]}，${insight.steps[3]}`
        : "紧跟课上母题拆解，按周完成错题变式复盘";
      const stages = plan.stages.map((st) => {
        const nums = String(st.range || "").match(/\d+/g)?.map(Number) || [];
        const fromNo = nums[0] || 1;
        const toNo = nums[1] || fromNo;
        const segLessons = (plan.lessons || []).filter(
          (l) => l.season === st.season && l.number >= fromNo && l.number <= toNo
        );
        const firstTitle = segLessons[0]?.title || st.name || "";
        const lastTitle = segLessons.at(-1)?.title || firstTitle;
        const modules = firstTitle && lastTitle && firstTitle !== lastTitle
          ? `${firstTitle} 至 ${lastTitle}`
          : firstTitle;
        const focus = [];
        for (const l of segLessons) {
          if (!l.linked?.length) continue;
          const q0 = l.linked[0];
          const node = hasKD() ? KnowledgeDiagnosis.parseTag(paper.subject, q0.tag, q0.section) : { l2: q0.section, shortLeaf: leaf(q0.tag) };
          const topic = q0.score_mode === "weighted_parent" ? node.l2 : node.shortLeaf;
          focus.push(`${l.label} · ${topic}`);
        }
        return {
          season: st.season,
          range: st.range,
          name: st.name,
          modules,
          goal: st.goal,
          focus: focus.slice(0, 3),
          habit: defaultStageHabit,
        };
      });

      return {
        subject: paper.subject,
        teacher: teacher || "家辉高中私塾主讲团队",
        current_total: Number(c.current_total),
        full_mark: Number(paper.full_mark),
        is_grade_subject: target.isGradeSubj,
        target_display: target.displayMain,
        target_short: target.displayShort,
        target_eligible: target.eligible,
        radar_title: radarTitle(paper.subject),
        abilities: analysis.competencies,
        knowledge_topics: knowledgeTopics,
        // Keep `sections` populated from knowledge_topics for older renderer compatibility
        sections: knowledgeTopics.slice(0, 10).map((t) => ({
          name: t.name,
          pct: t.pct,
          level: t.level,
          color: t.color,
          subHint: t.subHint,
        })),
        weak_items: analysis.weakItems,
        diagnosis_cards: buildParentDiagnosisCards(paper, row, target, analysis.weakItems, analysis),
        stages,
      };
    });
    return ShareView.publicSnapshot({
      student_name: person.name,
      date: settings.date || new Date().toLocaleDateString("sv-SE"),
      advisor: settings.advisor || "家辉高中私塾学业规划团队",
      note: settings.note || "",
      subjects,
    });
  }

  return {
    EXAM_INSIGHTS,
    analyzeStudent,
    effectiveTarget,
    abilityDimensions,
    radarTitle,
    levelTag,
    causeFor,
    buildParentWeakItems,
    buildExecutiveSummary,
    buildParentDiagnosisCards,
    buildParentLessonNote,
    buildDefaultTeacherNote,
    buildParentSharePayload,
  };
})();
