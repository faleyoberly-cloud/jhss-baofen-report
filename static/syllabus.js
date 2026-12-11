/* 教研院大纲导入、分层推荐及基于实测小分的讲次映射。 */
const Syllabus = (() => {
  const subjects = ["语文","数学","英语","物理","化学"], grades = ["高一","高二","高三"], tiers = ["卓越","领航","腾飞","乘风"];
  const columns = ["课次","课次名称","教学目标","对应教材内容","所属阶段","试听建议"];
  const basicKeys = ["学期","学科/学段","班型层次","课次数"];
  const profileKeys = ["生源定位","目标出口","薄弱画像"], pathwayKeys = ["三年整体路径","学情匹配说明"];
  const fields = [...basicKeys,...profileKeys,...pathwayKeys];
  function parseSheet(name, grid) {
    const source = Array.from(grid || [], row => {
      const cells = Array.from(row || [], v => String(v ?? ""));
      while(cells.length && cells.at(-1) === "") cells.pop();
      return cells;
    });
    while(source.length && !source.at(-1).length) source.pop();
    const rows = source.map(r=>r.map(v=>v.trim()));
    const header = rows.findIndex(r=>columns.every(k=>r.includes(k)));
    function fail(message) { throw new Error(name + "：" + message); }
    if (header < 0) {
      if (rows.slice(0,2).some(r=>r.some(v=>v.includes("教学大纲")))) fail("缺少完整的六列课次表头");
      return null;
    }
    const meta = new Map(), stages = [];
    let stageCols;
    for (const row of rows.slice(0,header)) {
      const cells = row.filter(Boolean);
      cells.slice(0,-1).forEach((k,i)=>{
        if(fields.includes(k) && !fields.includes(cells[i+1])) meta.set(k,cells[i+1]);
      });
      if (["阶段","覆盖课次","阶段目标"].every(k=>row.includes(k))) {
        stageCols = ["阶段","覆盖课次","阶段目标"].map(k=>row.indexOf(k));
      } else if (stageCols) {
        const [name,range,goal] = stageCols.map(j=>row[j] || "");
        if(name && (range || goal)) stages.push({name,range,goal});
      }
    }
    const pick = keys=>Object.fromEntries(keys.map(k=>[k,meta.get(k) || ""]));
    const basic=pick(basicKeys);
    const subject=subjects.find(s=>basic["学科/学段"].includes(s));
    const grade=grades.find(s=>basic["学科/学段"].includes(s));
    const tier=tiers.find(s=>basic["班型层次"].includes(s));
    const term=basic["学期"].match(/(20\d{2}|\d{2})\s*年?\s*([寒春])/);
    if(!subject || !grade || !tier || !term) fail("请核对学期、学科/学段和班型层次");
    const normalizedTerm = (term[1].length===4 ? term[1] : "20"+term[1]) + " " + term[2];
    const cols=columns.map(k=>rows[header].indexOf(k)), lessons=[];
    rows.slice(header+1).forEach((r,i)=>{
      const [label,title,goal,book,stage,trial]=cols.map(j=>r[j] || "");
      if(![label,title,goal,book,stage,trial].some(Boolean)) return;
      if(label) {
        const number=label.match(/\d+/);
        if(!number || !title) fail(`第 ${header+i+2} 行缺少有效讲次或课题`);
        lessons.push({number:Number(number[0]),label,title,goals:[],textbook:book,stage,trial});
      } else if(!lessons.length || [title,book,stage,trial].some(Boolean)) {
        fail(`第 ${header+i+2} 行的课次编号缺失`);
      }
      if(goal) lessons.at(-1).goals.push(...goal.split(/\r\n|[\n\r\v\f\u0085\u2028\u2029]/).map(s=>s.trim()).filter(Boolean));
    });
    const count=basic["课次数"].match(/\d+/);
    if(!count || Number(count[0])!==lessons.length || !lessons.length) fail(`课次数与已识别的 ${lessons.length} 讲不符`);
    if(lessons.some((l,i)=>l.number!==i+1)) fail("课次须从 1 连续编号，每讲只填一次");
    if(!stages.length || !lessons.some(l=>l.goals.length)) fail("请补全阶段信息和课程教学目标");
    return {subject,grade,tier,term:normalizedTerm,source:"official_excel",sheet_name:name,title:rows.flat().find(Boolean) || name,
      basic, profile:pick(profileKeys),pathway:pick(pathwayKeys),stages,lessons,source_rows:source};
  }
  function parseWorkbook(book) {
    const result=[], keys=new Set();
    for(const name of book.sheetNames || Object.keys(book.sheets)) {
      const record=parseSheet(name,book.sheets[name]);
      if(!record) continue;
      const key=[record.subject,record.grade,record.tier,record.term].join("/");
      if(keys.has(key)) throw new Error(name+"：同一学科、学段、层次、学期重复");
      keys.add(key); result.push(record);
    }
    if(!result.length) throw new Error("没有识别到教研院六列课次总表");
    return result;
  }
  function templateGrid(subject) {
    if(!subjects.includes(subject)) throw new Error("学科无效");
    return [
      [`2027寒假·高三${subject}领航班·教学大纲`],["〇、基本信息"],
      ["学期","","2027 寒","","","","学科/学段","",`高中${subject}/高三`],["班型层次","","领航","","","","课次数","","共 10 次课"],
      ["一、课程亮点"],["栏目 1　层次学生画像"],["生源定位"],["目标出口"],["薄弱画像"],["栏目 2　三年规划总述"],["三年整体路径"],["学情匹配说明"],
      ["栏目 3　本学期阶段划分与阶段目标"],["阶段","","","覆盖课次","","","阶段目标"],["阶段一","","","寒假第 1～10 讲"],["二、课次总表"],
      ["课次","课次名称","","教学目标","","","对应教材内容","","所属阶段","试听建议"],
      ...Array.from({length:10},(_,i)=>["寒假"+String(i+1).padStart(2,"0"),"","","","","","","","阶段一"])
    ];
  }

  function recommendTier(row) {
    const named=tiers.find(t=>String(row.class_type || "").includes(t));
    if(named) return named;
    const rate=row.calc.final_score/(row.calc.final_full_mark || row.calc.full_mark || 1);
    return rate>=.88 ? "卓越" : rate>=.78 ? "领航" : rate>=.68 ? "腾飞" : "乘风";
  }
  // 同一组表示可互相解释的知识域，不把宽泛的“综合题”“计算题”视作直接命中。
  const domains = {
    物理: [
      "匀变速 运动学 位移 追及 相遇 频闪 自由落体 v-t x-t", "相互作用 受力 平衡 整体法 隔离法 摩擦 弹力",
      "牛顿运动 牛顿第二 动力学 加速度 超重 失重 F-t", "曲线运动 平抛 抛体 抛射", "圆周运动 向心 临界 绳杆",
      "机械能 动能 势能 功能关系 功率 动能定理 机车 做功", "动量 冲量 碰撞 反冲 动量守恒", "天体 卫星 万有引力 轨道",
      "机械振动 简谐 单摆 周期 振子", "机械波 传播 波速 干涉 衍射 波形", "静电 电场 电势 库仑 电容",
      "磁场 洛伦兹 安培力 带电粒子 偏转", "电磁感应 磁通量 法拉第 楞次 导体棒 感应电流",
      "电路 电源 电阻 电势差 电流表 电压表 分压 伏安 变阻器", "交变电流 交流电 变压器 有效值",
      "热学 气体 热力学 内能 热机 等压 等容 等温 气态", "光学 折射 全反射 色散 波粒 光电",
      "近代物理 原子核 衰变 半衰期 核反应 能级 相对论", "传感器 光敏 热敏 力敏 光电门 DIS",
      "实验 误差 控制变量 数据处理 线性拟合 仪器读数", "图像 图象 斜率 截距 面积 曲线读取"
    ],
    数学: [
      "集合 包含 交集 并集 补集 逻辑 命题 必要 充分", "指数 对数 幂函数 幂指对 换底", "不等式 均值 放缩 恒成立 最值",
      "函数 定义域 值域 单调性 奇偶 周期 对称 零点 分段函数", "导数 极值 极大 切线 隐零点",
      "三角函数 正弦 余弦 正切 诱导 恒等 解三角形 边角", "平面向量 数量积 投影 基底",
      "等差 等比 数列 递推 通项 裂项 错位 求和", "空间几何 立体几何 几何体 圆锥体 体积 截面 二面角 空间向量 法向量",
      "椭圆 双曲线 抛物线 圆锥曲线 解析几何 离心率 渐近线 弦中点 焦点", "概率 古典概型 随机变量 数学期望 分布列 条件概率",
      "统计 抽样 样本 方差 标准差 频数 回归", "新定义 数学建模 阅读建模 反例 猜想", "复数 虚数 共轭"
    ],
    语文: [
      "名篇 名句 默写 背诵 积累", "语言运用 语言连贯 字音 字形 病句 语境 搭配",
      "社科 论述 类概念 论证 论据 论点 推断", "文学类 文学评论 细读 审美",
      "散文 意象 线索 照应 情感 主旨", "小说 情节 人物 叙事 叙述者 细节",
      "诗歌 古诗 诗词 诗句 鉴赏 用典", "文言传记 人物形象 史传 言行",
      "文言散文 文言论说 论说脉络", "文言 实词 虚词 句式 翻译 断句",
      "写作 作文 立意 议论文 分论点 辩证 观点类作文", "比较阅读 综合探究 迁移 新材料"
    ],
    英语: [
      "Listening 对话 短文信息 听力 听读 交际 服务沟通", "Grammar 语法填空 词形 时态 语态 主谓",
      "非谓语 不定式 分词 动名词 从句 连接词", "Vocabulary 十一选十 搭配 词义辨析 近义",
      "Cloze 完形填空 复现 语境衔接", "Reading 阅读理解 细节 定位 同义改写",
      "篇章 主旨 作者态度 推断 段落功能", "六选四 过渡句 句子功能 指代 话题推进",
      "Summary 概要 要点 摘要 改写", "Translation 翻译 汉译英 指定词 句法重组",
      "GuidedWriting 书面表达 作文 写作 任务回应"
    ],
    化学: [
      "原子结构 电子排布 周期律 电负性 核外电子 周期表", "分子结构 配位 配合物 化学键 价层电子 构型 键角",
      "晶体 晶胞 堆积 配位数 晶格 衍射", "氧化还原 价态 氧化剂 还原剂 电子守恒",
      "离子反应 离子方程式 电荷守恒 配平", "元素化合物 氨 铵盐 铁 盐类 氯 硫",
      "化学平衡 勒夏特列 平衡常数 转化率 反应速率 催化", "热化学 焓变 反应热 活化能 反应历程",
      "电解质 电离 水解 离子浓度 酸碱 pH 缓冲", "滴定 沉淀 溶度积 Ksp 滴定曲线",
      "电化学 原电池 电解 电极 隔膜 电池", "有机 官能团 异构体 谱图 碳骨架",
      "有机合成 反应路线 取代 加成 消去 保护基", "实验 对照 装置 数据解释 误差 控制变量",
      "化工流程 除杂 分离 提纯 萃取 结晶 洗涤 回收 流程 产率", "守恒 定量计算 纯度 物质的量 计量"
    ]
  };
  const normalize = s=>String(s || "").normalize("NFKC").toLowerCase().replace(/[^a-z0-9\u3400-\u9fff]/g,"").replaceAll("图象","图像");
  const lexicons = Object.fromEntries(Object.entries(domains).map(([key,items])=>[key,items.map(raw=>raw.split(" ").map(normalize))]));
  const genericPieces = new Set(["方法","分析","理解","掌握","简单","应用","相关","基础","学习","综合","知识","运用","认识","问题","专题","判断","其他","探究","计算"]);
  function grams(text) {
    const result = new Set();
    for (let i=0;i<text.length-1;i++) {
      const word=text.slice(i,i+2);
      if(!genericPieces.has(word)) result.add(word);
    }
    return result;
  }
  const compact = n=>Number(n.toFixed(2));
  const tierIndex = q=>["①","②","③","④"].indexOf(q.difficulty);
  function compareTargets(a,b) {
    return b.recoverable-a.recoverable || tierIndex(a)-tierIndex(b) || b.lost-a.lost;
  }

  function questionRefs(questions) {
    const refs = [];
    for (const [prefix, suffix, entries] of [
      ["大题 ", "（按总分加权）", questions.filter(q=>q.score_mode==="weighted_parent")],
      ["第 ", " 题", questions.filter(q=>q.score_mode!=="weighted_parent" && q.entered!==false)],
      ["第 ", " 题（未填按 0 分）", questions.filter(q=>q.score_mode==="subquestion" && q.entered===false)]
    ]) {
      if (!entries.length) continue;
      const numbers = entries.map(q=>String(q.qno));
      // 英语逐题精录可连续缺十余个空，压缩连续原卷题号以适应纸本规划书。
      if (entries.every(q=>q.score_mode==="subquestion") && numbers.every(n=>/^[1-9]\d*$/.test(n))) {
        const sorted = [...new Set(numbers.map(Number))].sort((a,b)=>a-b);
        const labels = [];
        for (let start=0; start<sorted.length;) {
          let end=start;
          while (end+1<sorted.length && sorted[end+1]===sorted[end]+1) end++;
          labels.push(end-start<2 ? sorted.slice(start,end+1).join("、") : sorted[start]+"–"+sorted[end]);
          start=end+1;
        }
        refs.push(prefix+labels.join("、")+suffix);
      } else {
        refs.push(prefix+numbers.join("、")+suffix);
      }
    }
    return refs.join("，");
  }

  function lessonMatcher(subject, lessons) {
    const dictionary = lexicons[subject] || [];
    const docs = lessons.map(l=>{
      const texts = [normalize(l.title),normalize(l.goals.join(" ")),normalize(l.textbook)];
      const concepts = dictionary.map(terms=>Math.max(0,...texts.map((text,i)=>terms.some(k=>text.includes(k)) ? [3,2,1][i] : 0)));
      return {texts,concepts,pairs:grams(texts.join(""))};
    });
    const frequencies = dictionary.map((_,i)=>docs.filter(d=>d.concepts[i]).length);
    const pairFreq = new Map();
    for(const doc of docs) for (const pair of doc.pairs) pairFreq.set(pair,(pairFreq.get(pair)||0)+1);
    const fallback = lessons.map((l,i)=>[i,/易错|错题回炉/.test(l.title)?5:/冲刺训练|综合检测|综合复习|整卷/.test(l.title)?4:/阶段复习|期末复习|复习|复盘|检测/.test(l.title)?3:/方法|综合/.test(l.title)?2:0])
      .sort((a,b)=>b[1]-a[1] || b[0]-a[0])[0][0];
    return (q, original)=>{
      const weighted = q.score_mode==="weighted_parent";
      const paths = weighted ? [] : String(q.tag || "").split(/[｜|／>]/).map(normalize).filter(Boolean);
      const tag = paths.join(""), leaf = paths.at(-1) || "";
      const section = normalize(q.section);
      const stem = weighted ? "" : normalize(original?.detail || original?.full_stem || original?.stem);
      const concepts = dictionary.map(terms=>Math.max(0,...[leaf,tag,section,stem].map((t,i)=>terms.some(k=>t.includes(k)) ? [5,3,subject==="英语"?7:2,1][i] : 0)));
      const pairs=grams(leaf);
      let best=-1, bestScore=0;
      docs.forEach((doc,i)=>{
        let score=0;
        concepts.forEach((weight,k)=>{
          if(weight && doc.concepts[k]) score += weight*doc.concepts[k]*(1+Math.log((docs.length+1)/(frequencies[k]+1)));
        });
        for(const path of new Set(paths)) {
          if(path.length>=2 && !genericPieces.has(path)) {
            const weights=[11,6,3];
            if(doc.texts.some(t=>t.includes(path))) score += Math.max(...doc.texts.map((t,k)=>t.includes(path)?weights[k]:0));
          }
        }
        let overlap = 0;
        for(const pair of pairs) if(doc.pairs.has(pair) && pairFreq.get(pair) < docs.length*.55) {
          overlap += Math.log((docs.length+1)/(pairFreq.get(pair)+1));
        }
        score+=Math.min(10,overlap);
        if(score>bestScore) {best=i;bestScore=score;}
      });
      return bestScore>=6 ? [best,weighted?"板块复查":"考点匹配"] : [fallback,"复习承接"];
    };
  }

  const practice = {
    "乘风": {mix:"6 道基础、3 道中档、1 道综合首问", goal:85},
    "腾飞": {mix:"5 道基础、4 道中档、1 道综合", goal:85},
    "领航": {mix:"3 道基础、5 道中档、2 道综合", goal:90},
    "卓越": {mix:"2 道基础、4 道中档、4 道综合", goal:90}
  };
  const action = {
    "物理":"先标对象、过程与受力，再做两道换条件的同模型题。",
    "数学":"先写条件与模型，再用两道变式检验取值范围和结论。",
    "语文":"先回原文圈证据，再用两道变式练分点作答。",
    "英语":"先划出语境依据，再用两组短练验证辨析与表达。",
    "化学":"先写变化条件与守恒依据，再用两道变式检验方程和结论。"
  };
  function diagnose(row,terms,lessons,targets) {
    const c=row.calc, lost=c.total_lost;
    const sections = c.sections.filter(s=>s.full>0).slice().sort((a,b)=>b.score_rate-a.score_rate || b.full-a.full);
    const strengths = sections.slice(0,3).map(s=>`${s.section} ${Math.round(s.score_rate*100)}%`);
    const early = targets.filter(q=>q.score_mode!=="weighted_parent" && tierIndex(q)>=0 && tierIndex(q)<2);
    const weighted = targets.some(q=>q.score_mode==="weighted_parent");
    const hotspots=early.length ? early : targets;
    // 同一个板块内按失分量汇总，点名的几道题与下方分数是同一组。
    const areas = new Map();
    for(const q of hotspots) areas.set(q.section,(areas.get(q.section)||0)+q.lost);
    const area=Array.from(areas).sort((a,b)=>b[1]-a[1])[0]?.[0];
    const sample = hotspots.filter(q=>q.section===area).slice().sort((a,b)=>b.lost-a.lost || compareTargets(a,b)).slice(0,3);
    const recover = sample.reduce((n,q)=>n+q.recoverable,0);
    const totalRecover = targets.reduce((n,q)=>n+q.recoverable,0);
    const baseLoss=c.tiers[0]?.lost||0, midLoss=c.tiers[1]?.lost||0;
    const deepLoss=lost-baseLoss-midLoss;
    let pattern="本次测评未失分，可用不同材料检验迁移能力。";
    if(lost>0) {
      const group = baseLoss>=midLoss && baseLoss>=deepLoss ? ["基础漏洞型","稳拿分",baseLoss] :
        midLoss>=deepLoss ? ["中档瓶颈型","中档题",midLoss] : ["冲刺提升型","攻坚与压轴题",deepLoss];
      pattern=`${group[0]}。${group[1]}失 ${compact(group[2])} 分，占全卷失分 ${Math.round(100*group[2]/lost)}%。${weighted?"含仅录总分大题的加权估算。":""}`;
    }
    const tier=terms[0].tier, {mix,goal}=practice[tier];
    const checkpoint=lessons.find(l=>l.checkpoint) || lessons.find(l=>l.season==="寒假" && l.number===terms[0].lessons.length);
    const diff=c.contract_num == null ? "" : c.final_score<c.contract_num ? `距实际保分目标仍差 ${compact(c.contract_num-c.final_score)} 分。` : `AI目标已达到实际保分 ${c.contract_num} 分。`;
    return [
      {title:"已有基础",text:strengths.length ? (sections[0].earned>0 ? "本卷得分率较高的板块为" : "本卷各板块暂未得分，可从下列模块复测。") + strengths.join("、") + "。" : "暂无可比较的分板块小分。"},
      {title:"待突破点",text:sample.length ? `${early.length?"①②档":weighted?"":"③④档"}优先复查「${area}」${questionRefs(sample)}，共失 ${compact(sample.reduce((n,q)=>n+q.lost,0))} 分，可回收 ${compact(recover)} 分${totalRecover ? `（占全卷可回收分 ${Math.round(100*recover/totalRecover)}%）` : ""}。` : "本次测评没有失分项，下一轮改用陌生情境检验。"},
      {title:"失分画像",text:pattern},
      {title:"寒春对应策略",text:`${diff}每讲按${mix}配题，过关正确率目标 ${goal}%；在${checkpoint.label}复核本卷同类错题。`,tierGoal:terms[0].profile["目标出口"]}
    ];
  }

  function makePlan(records,paper,row,options={}) {
    const grade=options.grade || "高三", tier=options.tier || recommendTier(row), subject=paper.subject;
    const terms=["2027 寒","2027 春"].map(term=>records.find(s=>s.subject===subject && s.grade===grade && s.tier===tier && s.term===term));
    if(terms.some(t=>!t || !t.lessons?.length)) throw new Error(`${grade}${subject}${tier}尚缺完整寒春大纲，请先导入相应学期。`);
    const stages=[], lessons=[];
    for(const record of terms) {
      const season=record.term.endsWith("寒")?"寒假":"春季";
      stages.push(...record.stages.map(s=>({...s,term:record.term,season})));
      lessons.push(...record.lessons.map(l=>({...l,term:record.term,season,linked:[],lost:0,recoverable:0,focus:false,
        checkpoint:/复习|期中|期末|检测|冲刺训练|复盘|回炉/.test(l.title),note:""})));
    }
    const rawQuestions=new Map();
    for(const parent of paper.questions){
      rawQuestions.set(parent.id,parent);
      for(const child of parent.sub_questions||[])rawQuestions.set(child.id,{...child,section:parent.section,module:parent.module});
    }
    const match=lessonMatcher(subject,lessons);
    const targets=row.calc.questions.filter(q=>q.lost>0).slice().sort(compareTargets).map(q=>{
      const [index,matchType]=match(q,rawQuestions.get(q.id)), lesson=lessons[index];
      const target={...q,lessonLabel:lesson.label,lessonTitle:lesson.title,matchType};
      lesson.linked.push(target);lesson.lost+=q.lost;lesson.recoverable+=q.recoverable;
      return target;
    });
    const ranked=lessons.filter(l=>l.linked.length).slice().sort((a,b)=>b.recoverable-a.recoverable || b.lost-a.lost);
    const highlighted=ranked.slice(0,Math.min(6,Math.max(3,Math.ceil(ranked.length/3))));
    highlighted.forEach(l=>{l.focus=true;});
    for(const l of ranked) {
      l.lost=compact(l.lost); l.recoverable=compact(l.recoverable);
      const tags=[...new Set(l.linked.filter(q=>q.score_mode!=="weighted_parent").map(q=>String(q.tag).split(/[｜|]/).at(-1)))];
      const tierCodes=[...new Set(l.linked.filter(q=>q.score_mode!=="weighted_parent").map(q=>q.difficulty))].sort().join("、");
      const detail = [tags.slice(0,2).join("、"),tierCodes?tierCodes+"档":""].filter(Boolean).join("；");
      const cross=l.linked.every(q=>q.matchType==="复习承接");
      l.note=`▸ 针对${row.name}：${questionRefs(l.linked)}${detail?"（"+detail+"）":""}共失 ${l.lost} 分，预计可回收 +${l.recoverable} 分。${cross?"本讲安排跨模块复查。":""}${action[subject]}`;
    }
    return {grade,tier,terms,lessons,stages,targets:targets.slice(0,6),diagnosis:diagnose(row,terms,lessons,targets),
      highlighted,assessmentCount:lessons.filter(l=>l.checkpoint).length};
  }
  function parentStages(plan, subject, habit) {
    const stagesBySeason = new Map();
    for (const stage of plan.stages || []) {
      const termStages = stagesBySeason.get(stage.season) || [];
      const numbers = String(stage.range || "").match(/\d+/g)?.map(Number) || [];
      termStages.push({ ...stage, first: numbers[0], last: numbers.at(-1) });
      stagesBySeason.set(stage.season, termStages);
    }

    // The official lesson's phase takes priority over range hints, which may use year-wide numbering.
    const groups = [];
    for (const lesson of plan.lessons || []) {
      const candidates = stagesBySeason.get(lesson.season) || [];
      const stage = candidates.find(entry => entry.name === lesson.stage)
        || candidates.find(entry => lesson.number >= entry.first && lesson.number <= entry.last);
      const name = stage?.name || lesson.stage || "";
      const previous = groups.at(-1);
      if (previous?.season === lesson.season && previous.name === name && previous.stage === stage) {
        previous.lessons.push(lesson);
      } else {
        groups.push({ season: lesson.season, stage, name, lessons: [lesson] });
      }
    }

    const renderedStages = new Set();
    const rows = [];
    for (const group of groups) {
      const { season, stage, name, lessons } = group;
      const groupSize = Math.ceil(lessons.length / Math.ceil(lessons.length / 4));
      for (let offset = 0; offset < lessons.length; offset += groupSize) {
        const block = lessons.slice(offset, offset + groupSize);
        const first = block[0].number, last = block.at(-1).number;
        const range = `${season}第 ${first}${first === last ? "" : `～${last}`} 讲`;
        const modules = block.map(lesson => `${lesson.number}｜${lesson.title}`).join("\n");
        const goals = block.flatMap(lesson => {
          const main = lesson.goals?.find(goal => typeof goal === "string" && goal.trim());
          return main ? [`${lesson.number}｜${main.trim().replace(/^\d+\s*[、.．）)]\s*/, "")}`] : [];
        });
        if (stage?.goal && !renderedStages.has(stage)) {
          goals.push(`阶段目标 · ${stage.goal}`);
          renderedStages.add(stage);
        }
        const focus = block.flatMap(lesson => {
          const question = lesson.linked?.[0];
          if (!question) return [];
          const node = typeof KnowledgeDiagnosis !== "undefined"
            ? KnowledgeDiagnosis.parseTag(subject, question.tag, question.section)
            : { l2: question.section, shortLeaf: String(question.tag || "").split(/[｜|]/).filter(Boolean).at(-1) };
          const topic = question.score_mode === "weighted_parent" ? node.l2 : node.shortLeaf;
          return [`${lesson.label} · ${topic || lesson.title}`];
        });
        rows.push({ season, range, name, modules, goal: goals.join("\n"), habit, focus });
      }
    }
    return rows;
  }

  return {parseWorkbook,templateGrid,recommendTier,makePlan,questionRefs,parentStages};
})();
