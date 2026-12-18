/**
 * 家辉私塾高三保分系统 · 100% 离线单文件运行时引擎
 * - 零外网依赖、零后端依赖：双击 HTML 即可完整运行
 * - 内置纯原生 JS 真 .xlsx 读取器（ZIP + DecompressionStream）与带公式真 .xlsx 生成器（OOXML）
 * - 自动拦截 /api/* 请求与 /api/export/* 导出链接，与在线版功能 100% 对等
 * - 所有新增/修改自动保存到浏览器 localStorage，支持一键恢复初始内置数据
 */
(function () {
  if (!window.__OFFLINE_DB__) return;

  const STORAGE_KEY = "jiahui_baofen_offline_v8";
  const OLD_KEYS = ["jiahui_baofen_offline_v7", "jiahui_baofen_offline_v6"];
  const origFetch = window.fetch ? window.fetch.bind(window) : null;
  const deepClone = obj => (typeof structuredClone === "function" ? structuredClone(obj) : JSON.parse(JSON.stringify(obj)));

  // High-speed in-memory evaluation caches (invalidated automatically when DB.version advances)
  let _cohortCacheVer = -1;
  const _cohortCache = new Map();
  let _bootstrapCache = null; // { version, shared, leader_locked, data }
  const hosted = ["https:","http:"].includes(location.protocol);

  function invalidateEvalCache() {
    _cohortCacheVer = -1;
    _cohortCache.clear();
    _bootstrapCache = null;
  }

  function getCachedCohort(paper, students, rules) {
    if (rules !== DB.rules) return evaluateCohort(paper, students, rules);
    if (_cohortCacheVer !== DB.version) {
      _cohortCache.clear();
      _cohortCacheVer = DB.version;
    }
    let ev = _cohortCache.get(paper.id);
    if (!ev) {
      ev = evaluateCohort(paper, students, rules);
      _cohortCache.set(paper.id, ev);
    }
    return ev;
  }

  function emptyHostedState() {
    return {...deepClone(seedData()), students:{}, version:0};
  }
  function seedData() {
    const {papers, rules, students, syllabuses} = window.__OFFLINE_DB__;
    return {papers, rules, students, syllabuses, rules_calibration_version:BaofenStateModel.rulesCalibrationVersion};
  }
  let cacheError = "";
  function initStore() {
    let saved, current;
    try {
      current = localStorage.getItem(STORAGE_KEY);
      saved = current || OLD_KEYS.map(key=>localStorage.getItem(key)).find(Boolean);
    } catch (err) {
      throw new Error("无法读取本机存储，请检查浏览器的存储权限");
    }
    let db;
    try {
      db = saved ? JSON.parse(saved) : deepClone(seedData());
      if (!Array.isArray(db?.papers) || !db.rules || !db.students) throw new Error();
      const ids = new Set(db.papers.map(p => p.id));
      const calibrated = BaofenStateModel.migrateRules(db);
      let added = calibrated;
      for (const p of window.__OFFLINE_DB__.papers) {
        if (ids.has(p.id)) continue;
        db.papers.push(deepClone(p));
        db.students[p.id] ??= deepClone(window.__OFFLINE_DB__.students[p.id] || []);
        added = true;
      }
      if(BaofenStateModel.migrateEnglish(db.papers,window.__OFFLINE_DB__.papers)) added=true;
      const seeded = window.__OFFLINE_DB__.syllabuses;
      const knownKeys = new Set((db.syllabuses || []).map(BaofenStateModel.syllabusKey));
      if (Array.isArray(seeded) && seeded.some(item=>!knownKeys.has(BaofenStateModel.syllabusKey(item)))) {
        db.syllabuses = BaofenStateModel.mergeSyllabuses(deepClone(seeded), db.syllabuses || []);
        added = true;
      }
      db.version ||= 1;
      if (saved && calibrated && !db.cloudBound) db.version++;
      // Keep previous cache values until an explicit cache reset. A failed copy remains readable.
      if (saved) {
        BaofenStateModel.validateData(db);
        if (!current || added) {
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); }
          catch (err) { cacheError = "本机存储空间不足，请导出备份后释放空间"; }
        }
      }
    } catch (err) {
      throw new Error("本机缓存无法解析，原始记录已保留");
    }
    return db;
  }
  let DB;
  try {
    if (hosted) {
      DB = emptyHostedState();
      // Older hosted builds cached a copy of the teacher workspace. Keep independent file data.
      try {
        for (const key of [STORAGE_KEY,...OLD_KEYS]) {
          const record=localStorage.getItem(key);
          if (record && JSON.parse(record).cloudBound) localStorage.removeItem(key);
        }
      } catch (_) { /* Hosted access does not depend on browser storage. */ }
    } else DB=initStore();
  }
  catch (err) {
    cacheError = err.message;
    DB = {...deepClone(seedData()), version: 1, readFallback: true};
  }
  if (!hosted && !DB.cloudBound && !cacheError) {
    try { localGeneration(); }
    catch (error) { cacheError = "本机存储无法写入，已保留原始记录"; }
  }
  window.baofenStateVersion = () => DB.version;
  const DEFAULT_RULES = deepClone(window.__OFFLINE_DB__.default_rules);
  const DIFFICULTY_LEVELS = deepClone(window.__OFFLINE_DB__.difficulty_levels);
  const TAGS = window.__OFFLINE_DB__.tags;
  const CLOUD = {enabled: false, checked: false, unavailable: false, lastError: null, lastPullAt: 0};
  const isShared = () => Boolean(hosted || DB.cloudBound || CLOUD.enabled || CLOUD.unavailable);

  function updateCloudStatusUI() {
    const connected = CLOUD.enabled && !CLOUD.unavailable;
    const label = connected ? "云端已同步" : CLOUD.lastError?.status === 401 ? "云端需要登录" : isShared() ? "云端连接中断" : cacheError ? "本机只读" : "本机保存";
    document.querySelectorAll("[data-cloud-status], #cloudSyncStatus").forEach(el => {
      el.textContent = label;
      el.dataset.state = connected ? "synced" : isShared() || cacheError ? "error" : "local";
      el.title = connected ? "上次同步 " + new Date(CLOUD.lastPullAt).toLocaleString("zh-CN") + "，点击刷新" : CLOUD.lastError?.message || cacheError || label;
    });
    const reset = document.getElementById("offlineResetBtn");
    if (reset) { reset.hidden = false; reset.textContent = isShared() ? "清除本机缓存" : "恢复初始内置数据"; }
  }
  function adoptCloud(data) {
    CLOUD.enabled = true;
    CLOUD.unavailable = false;
    CLOUD.lastError = null;
    CLOUD.lastPullAt = Date.now();
    if (data.unchanged) {
      updateCloudStatusUI();
      return false;
    }
    const changed = !DB.cloudBound || data.version > DB.version;
    if (!DB.cloudBound || data.version >= DB.version) {
      DB = {...data.db, cloudBound: true, version: data.version, updated_at: data.updated_at};
      invalidateEvalCache();

    }
    updateCloudStatusUI();
    return changed;
  }
  // Keep an immutable serialized copy. Never restore a paper from a mutable draft.
  let partIndex;
  function seedParts() {
    if (!partIndex) partIndex = (async () => {
      const parts = new Map();
      if (!globalThis.crypto?.subtle) return parts;
      const seed = window.__OFFLINE_DB__;
      const values = [seed.syllabuses, ...seed.papers.slice(0,24),
        ...Object.entries(seed.students || {}).filter(([id])=>id.startsWith("summer_")).slice(0,24).map(([,rows])=>rows)];
      await Promise.all(values.map(async item=>{
        const text = JSON.stringify(item);
        if (!text || text.length < 256) return;
        const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
        const id = Array.from(new Uint8Array(hash), x=>x.toString(16).padStart(2,"0")).join("");
        parts.set(id,text);
      }));
      return parts;
    })().catch(()=>new Map());
    return partIndex;
  }
  function expandState(data, parts) {
    if (!data?.packed) return data;
    const db = data.packed;
    for (const [group,key,id] of data.refs) {
      if (!parts.has(id)) throw Error("本机基础数据与云端不一致");
      const item = JSON.parse(parts.get(id));
      if (group === "syllabuses" && db.syllabuses === null) db.syllabuses = item;
      else if ((group === "papers" || group === "students") && Object.hasOwn(db[group],key) && db[group][key] === null)
        db[group][key] = item;
      else throw Error("云端数据引用无效");
    }
    if (db.papers.includes(null) || Object.values(db.students).includes(null) || db.syllabuses === null)
      throw Error("云端数据不完整");
    data.db = db;
    delete data.packed;
    delete data.refs;
    return data;
  }
  async function fetchCloudJSON(url, opts) {
    // A slow but active transfer must not share a 15 s budget with storage and TLS.
    const controller = new AbortController();
    let idle;
    const arm = ms => {
      clearTimeout(idle);
      idle = setTimeout(()=>controller.abort(),ms);
    };
    const limit = setTimeout(()=>controller.abort(),60000);
    try {
      arm(30000);
      const resp = await origFetch(url,{...opts,cache:"no-store",signal:controller.signal});
      arm(20000);
      if (!resp.body?.getReader) return [resp,await resp.json().catch(()=>null)];
      const reader = resp.body.getReader(), decoder = new TextDecoder();
      let text = "";
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        arm(20000);
        text += decoder.decode(chunk.value,{stream:true});
      }
      text += decoder.decode();
      let data;
      try { data = JSON.parse(text); } catch (_) { data = null; }
      return [resp,data];
    } finally { clearTimeout(idle); clearTimeout(limit); }
  }
  async function cloudRequest(payload, sinceVersion = 0) {
    const url = (!payload && sinceVersion > 0) ? `/api/cloud-state?since=${encodeURIComponent(sinceVersion)}&delta=1&ev=1` : "/api/cloud-state";
    const opts = payload ? {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(payload)} : {};
    if (opts.body && new TextEncoder().encode(opts.body).length > 1000000)
      throw Object.assign(new Error("提交超过 1 MB，请拆分文件后再提交"),{status:413});
    const parts = await seedParts();
    const headers = {...opts.headers};
    if (parts.size) headers["X-Baofen-Parts"] = [...parts.keys()].join(",");
    for (let attempt=0; ; attempt++) {
      try {
        const [resp,data] = await fetchCloudJSON(url,{...opts,headers});
        if (data?.packed) {
          try { expandState(data,parts); }
          catch (error) { delete headers["X-Baofen-Parts"]; throw error; }
        }
        if (resp.ok && data?.ok && data.cloud) return data;
        const status=resp.ok?502:resp.status;
        const conflict=status===409 && data?.detail && data.code!=="WRITE_CONFLICT" &&
          /记录已|草稿|刷新|其他老师|已有变化|重新核对|已存在|重新预览|已提交|同名/.test(data.detail);
        throw Object.assign(new Error(data?.detail || "云端暂不可用"),{status,conflict});
      } catch (e) {
        const status=e.status||503;
        if (attempt>=3 || e.conflict || !(status>=500 || [408,409,429].includes(status))) {
          if (e.status) throw e;
          throw Object.assign(new Error("云端连接中断，请恢复连接后重试"),{status});
        }
      }
      await new Promise(r=>setTimeout(r,(200+Math.random()*500)*2**attempt));
    }
  }
  const familyPage = () => new URLSearchParams(location.search).has("share") || location.hash.startsWith("#share-data=");
  let inFlightPull = null;
  async function pullFromCloud(refresh = false, silent = false) {
    if (familyPage()) return false;
    if (inFlightPull) return inFlightPull;
    inFlightPull = (async () => {
      CLOUD.checked = true;
      if (!origFetch || !["http:", "https:"].includes(location.protocol)) {
        updateCloudStatusUI();
        if (refresh && !silent && !cacheError && typeof refreshSharedViews === "function") {
          DB = initStore();
          invalidateEvalCache();
          if (await refreshSharedViews()) toast("已读取本机最新数据");
        }
        return false;
      }
      let changed = false;
      try {
        const since = (DB.cloudBound && DB.version > 0 && Array.isArray(DB.papers) && DB.papers.length) ? DB.version : 0;
        let data = await cloudRequest(null, since);
        if (Array.isArray(data.events) && !data.db) {
          if (!DB.cloudBound || data.from !== DB.version) return true;
          const nextDb = deepClone(DB);
          for (const ev of data.events) BaofenStateModel.apply(nextDb, ev);
          data.db = nextDb;
        }
        if(data.students && !data.db) {
          if(!DB.cloudBound || data.from!==DB.version) return true;
          data.db={...DB,students:{...DB.students,...data.students}};
        }
        if (data.unchanged) {
          adoptCloud(data);
          if (refresh && !silent && typeof toast === "function") toast("已是云端最新数据", "success");
          return true;
        }
        const cloudKeys = new Set((data.db?.syllabuses || []).map(BaofenStateModel.syllabusKey));
        const needsSyllabus = (window.__OFFLINE_DB__.syllabuses || []).some(x=>!cloudKeys.has(BaofenStateModel.syllabusKey(x)));
        const englishSeed=window.__OFFLINE_DB__.papers.find(p=>p.id==="summer_2026_english");
        const needsEnglish=englishSeed?.questions.some(q=>q.sub_questions?.length) &&
          !data.db?.papers.find(p=>p.id===englishSeed.id)?.sub_questions_version;
        if (!data.initialized || needsEnglish || needsSyllabus || window.__OFFLINE_DB__.papers.some(p => !data.db.papers.some(x => x.id === p.id))) {
          data = await cloudRequest({action: "init_seed", seed: seedData()});
        }
        changed = adoptCloud(data);
      } catch (err) {
        const revoked=hosted && CLOUD.enabled && (err.status===401 || err.status===403);
      CLOUD.unavailable = Boolean(hosted || DB.cloudBound || err.status !== 404);
      if (revoked) { CLOUD.enabled=false; DB=emptyHostedState(); invalidateEvalCache(); location.reload(); }
        CLOUD.lastError = err;
        updateCloudStatusUI();
        if (refresh && !silent && typeof toast === "function") toast(isShared() ? err.message : "数据保存在本机浏览器");
        return false;
      }
      if (refresh && typeof refreshSharedViews === "function") {
        if (!silent || changed) {
          const didRefresh = await refreshSharedViews();
          if (didRefresh && !silent && typeof toast === "function") toast("已读取云端最新数据", "success");
          else if (didRefresh && silent && changed && typeof toast === "function") toast("已自动同步其他老师的新增/更新数据", "info", 2200);
        }
      }
      return true;
    })().finally(() => { inFlightPull = null; });
    return inFlightPull;
  }
  window.syncFromCloud = (refresh = true) => pullFromCloud(refresh, false);
  // Refresh a deferred view even when the next poll has no new revision.
  // Poll every 30s (60s backoff when unavailable) to keep Blob traffic minimal even with 100+ open tabs.
  setInterval(async () => {
    if (familyPage() || document.visibilityState !== "visible" || !isShared() || inFlightPull) return;
    try {
      const minGap = CLOUD.unavailable ? 55000 : 25000;
      if (Date.now()-CLOUD.lastPullAt > minGap) await pullFromCloud(true,true);
      if (window.baofenRefreshPending && !window.baofenEditing?.()) await refreshSharedViews();
    } catch(err) {window.baofenRefreshPending=true;CLOUD.lastError=err;updateCloudStatusUI();}
  }, 30000+Math.random()*5000);
  async function refreshPreviewState() {
    if (isShared() && !await pullFromCloud(false)) {
      throw CLOUD.lastError || Object.assign(new Error("无法读取云端最新数据"), {status:503});
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && isShared() && Date.now() - CLOUD.lastPullAt > 12000) pullFromCloud(true, true);
  });
  window.addEventListener("storage", async event => {
    if (hosted) return;
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      const incoming = JSON.parse(event.newValue);
      if (incoming.version <= DB.version) return;
      if (isShared() || incoming.cloudBound) {
        await pullFromCloud(true);
        return;
      }
      const latest = initStore();
      if (latest.version <= DB.version) return;
      DB = latest;
      if (typeof refreshSharedViews === "function" && STATE.bootstrap) await refreshSharedViews();
    } catch (err) { if (typeof toast === "function") toast(err.message); }
  });
  // Chrome may briefly expose the previous localStorage value in a second renderer
  // even after it acquires the Web Lock. IndexedDB serializes a small commit receipt.
  let receiptDB;
  function openReceiptDB() {
    if (!receiptDB) {
      receiptDB = new Promise((resolve, reject) => {
        const request = indexedDB.open("jiahui_baofen_write_receipts", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("commits");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }).catch(error => { receiptDB = null; throw error; });
    }
    return receiptDB;
  }
  function localGeneration() {
    const key = STORAGE_KEY + "_generation";
    let generation = localStorage.getItem(key);
    if (!generation) {
      generation = uniqueId("local_");
      localStorage.setItem(key, generation);
    }
    return generation;
  }
  async function writeLocalSnapshot(db, baseVersion) {
    const generation = localGeneration();
    const serialized = JSON.stringify(db);
    if (!window.indexedDB) {
      localStorage.setItem(STORAGE_KEY,serialized);
      return;
    }
    const receipts = await openReceiptDB();
    await new Promise((resolve, reject) => {
      const tx = receipts.transaction("commits","readwrite");
      const commits = tx.objectStore("commits");
      const request = commits.get(STORAGE_KEY);
      let error;
      request.onsuccess = () => {
        try {
          const previous = request.result;
          if (previous?.generation === generation && previous.version > baseVersion) {
            throw Object.assign(new Error("其他标签页已保存新数据，请刷新后重新确认"), {status:409});
          }
          localStorage.setItem(STORAGE_KEY, serialized);
          commits.put({generation,version:db.version}, STORAGE_KEY);
        } catch (reason) { error = reason; tx.abort(); }
      };
      tx.onabort = () => reject(error || tx.error || new Error("本机保存失败，请检查浏览器存储空间"));
      tx.oncomplete = () => resolve();
    });
  }
  let queuedWrite = Promise.resolve();
  async function commitMutation(payload) {
    if (inFlightPull) await inFlightPull;
    if (!CLOUD.checked) await pullFromCloud();
    if (isShared()) {
      try {
        if (!CLOUD.enabled) throw CLOUD.lastError || new Error("云端尚未同步，请重试");
        const data = await cloudRequest({...payload,request_id:payload.request_id || uniqueId("")});
        adoptCloud(data);
      } catch (err) {
        if (err.status >= 500 || err.status === 401 || err.status === 404 && !CLOUD.enabled) {
          CLOUD.unavailable = true; CLOUD.lastError = err;
        }
        updateCloudStatusUI();
        throw err;
      }
      return;
    }
    const write = async () => {
      if (cacheError) throw Object.assign(new Error(cacheError), {status: 503});
      const db = initStore();
      const event = await BaofenStateModel.prepare(db, payload);
      BaofenStateModel.apply(db, event);
      db.version++;
      db.updated_at = Date.now();
      try { await writeLocalSnapshot(db, db.version - 1); }
      catch (err) {
        if (err.status === 409) throw err;
        throw new Error("本机保存失败，请检查浏览器存储权限和空间");
      }
      DB = db;
      invalidateEvalCache();
    };
    const job = queuedWrite.then(() => navigator.locks ? navigator.locks.request(STORAGE_KEY, write) : write());
    queuedWrite = job.catch(() => {});
    await job;
  }
  function uniqueId(prefix) {
    return prefix + Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, "0")).join("");
  }
  window.resetOfflineData = async function () {
    if (isShared()) {
      if (!confirm("清除本机缓存，并重新读取云端数据？")) return;
      if (!await pullFromCloud()) return;
    } else {
      if (!confirm("恢复内置试卷与学生记录？本机录入的数据将被替换。")) return;
      try {
        await commitMutation({action: "replace_all", db: seedData(), base_version: DB.version});
      } catch (err) { toast(err.message); return; }
      location.reload();
      return;
    }
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(STORAGE_KEY + "_generation");
    OLD_KEYS.forEach(key=>localStorage.removeItem(key));
    location.reload();
  };

  // =========================================================================
  // 2. Calculation Engine (100% synced with engine.py)
  // =========================================================================
  const { normalizeTier, roundScore } = ScoreEngine;
  function tierFullLabel(code) {
    return ScoreEngine.tierFullLabel(code, DIFFICULTY_LEVELS);
  }

  function calculateStudent(paper, scoresMap, rules, contractScore) {
    return ScoreEngine.calculateStudent(paper, scoresMap, rules || DB.rules, contractScore, DIFFICULTY_LEVELS);
  }

  function evaluateCohort(paper, students, rules) {
    const results = [];
    const diffs = [], absDiffs = [];
    const gradeDist = {}, bandDist = {};
    let noGuarantee = 0, w3 = 0, w5 = 0, w6 = 0;

    (students || []).forEach((stu) => {
      const calc = calculateStudent(paper, stu.scores || {}, rules, stu.contract_score);
      calc.confirmed_target = stu.confirmed_target ?? null;
      results.push({
        student_id: stu.id,
        name: stu.name,
        class_name: stu.class_name || "",
        class_type: stu.class_type || "",
        source_paper: stu.source_paper || "",
        calc,
      });
      bandDist[calc.band_label] = (bandDist[calc.band_label] || 0) + 1;
      if (calc.grade) gradeDist[calc.grade] = (gradeDist[calc.grade] || 0) + 1;
      if (calc.contract_num !== null) {
        const d = calc.contract_diff;
        const ad = Math.abs(d);
        diffs.push(d);
        absDiffs.push(ad);
        if (ad <= 3) w3++;
        if (ad <= 5) w5++;
        if (ad <= 6) w6++;
      } else if (calc.contract_status === "不保分") {
        noGuarantee++;
      }
    });

    const n = results.length;
    const avgCurrent = n ? roundScore((results.reduce((a, r) => a + r.calc.current_total, 0) / n), 2) : 0;
    const avgRec = n ? roundScore((results.reduce((a, r) => a + r.calc.recovered_score, 0) / n), 2) : 0;
    const avgListening = n ? roundScore((results.reduce((a, r) => a + (r.calc.listening_bonus || 0), 0) / n), 2) : 0;
    const avgFinal = n ? roundScore((results.reduce((a, r) => a + r.calc.final_score, 0) / n), 2) : 0;
    const finalFullMark = paper.subject === "英语" && Number(paper.full_mark) === 140 ? 150 : paper.full_mark;

    let contractSummary = null;
    if (diffs.length) {
      const cn = diffs.length;
      contractSummary = {
        matched_count: cn,
        no_guarantee_count: noGuarantee,
        mae: roundScore((absDiffs.reduce((a, b) => a + b, 0) / cn), 2),
        bias: roundScore((diffs.reduce((a, b) => a + b, 0) / cn), 2),
        rmse: roundScore(Math.sqrt(diffs.reduce((a, d) => a + d * d, 0) / cn), 2),
        min_diff: roundScore(Math.min(...diffs), 2),
        max_diff: roundScore(Math.max(...diffs), 2),
        within_3_count: w3,
        within_3_rate: roundScore((w3 / cn), 4),
        within_5_count: w5,
        within_5_rate: roundScore((w5 / cn), 4),
        within_6_count: w6,
        within_6_rate: roundScore((w6 / cn), 4),
      };
    }

    return {
      paper_id: paper.id,
      paper_name: paper.name,
      subject: paper.subject,
      full_mark: paper.full_mark,
      final_full_mark: finalFullMark,
      student_count: n,
      avg_current: avgCurrent,
      avg_recovered: avgRec,
      avg_listening: avgListening,
      avg_final: avgFinal,
      avg_gain: roundScore((avgFinal - avgCurrent), 2),
      band_distribution: bandDist,
      grade_distribution: gradeDist,
      contract_summary: contractSummary,
      results,
    };
  }

  // =========================================================================
  // 3. Zero-Dependency Pure-JS Real XLSX Writer (OOXML + ZIP Store)
  // =========================================================================
  const {buildXlsxBlob, colLetter, read: parseXlsxFile} = WorkbookTools;
  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 800);
  }

  // Formula helpers matching excel_builder.py
  function buildBandIfFormula(totalCell, subject, tierCode, rules) {
    const sr = (rules || DB.rules)[subject] || DEFAULT_RULES["物理"];
    const bands = sr.bands;
    const rec = (idx) => {
      const b = bands[idx];
      const value = tierCode ? b.rates[tierCode] : `"${b.label.replace(/"/g, '""')}"`;
      if (b.max === null || idx === bands.length - 1) return String(value);
      return `IF(${totalCell}<=${b.max},${value},${rec(idx + 1)})`;
    };
    return rec(0);
  }

  function buildGradeFormula(finalCell, subject, rules) {
    const sr = (rules || DB.rules)[subject];
    if (!sr || !sr.has_grade) return null;
    const gs = sr.grades || [];
    const rec = (idx) => {
      const g = gs[idx];
      if (g.min === null || idx === gs.length - 1) return `"${g.grade}"`;
      return `IF(${finalCell}>=${g.min},"${g.grade}",${rec(idx + 1)})`;
    };
    return rec(0);
  }

  function tierStyleIdx(code) {
    const c = normalizeTier(code);
    return c === "①" ? 8 : c === "②" ? 9 : c === "③" ? 10 : 11;
  }

  function gradePassFloor(subject, rules) {
    const gs = (rules || DB.rules)[subject]?.grades || DEFAULT_RULES[subject].grades;
    return Math.min(...gs.map(g => g.min).filter(Number.isFinite));
  }

  function eligibilityFormula(subject, current, final, rules) {
    if (subject === "物理" || subject === "化学") return `IF(${final}>=${gradePassFloor(subject, rules)},"可保分","建议不保分")`;
    const cutoff = (rules || DB.rules)[subject]?.min_guarantee_score;
    return cutoff == null ? '"可保分"' : `IF(${current}>${cutoff},"可保分","建议不保分")`;
  }

  function excelValue(cell, full) {
    return `MIN(${full},MAX(0,IF(ISNUMBER(${cell}),${cell},0)))`;
  }

  function dualDetailRows(paper, scores) {
    const rows = [];
    paper.questions.forEach((parent, index) => {
      const children = parent.sub_questions || [];
      const first = 3 + rows.length, last = first + children.length - 1;
      const input = `K${first}`, aggregate = excelValue(input, parent.score);
      const active = `COUNT(L${first}:L${last})>0`;
      (children.length ? children : [parent]).forEach((q, i) => {
        const r = first + i;
        const item = {...q, qno: q.exam_qno || q.qno, section: parent.section || parent.module || "综合"};
        const raw = children.length && scores ? ScoreEngine.childScore(q, scores) : null;
        const total = !i && scores ? ScoreEngine.questionScore(parent, index, scores) : null;
        let score = `IF(ISNUMBER(${input}),${aggregate},"")`;
        let mode = `IF(ISNUMBER(${input}),"整题实录","")`, parentTotal = score;
        if (children.length) {
          score = `IF(${active},${excelValue("L" + r,"D" + r)},IF(ISNUMBER(${input}),${aggregate}*IFERROR(D${r}/${parent.score},0),""))`;
          mode = `IF(${active},IF(ISNUMBER(L${r}),"小题实录","未填小题按0"),IF(ISNUMBER(${input}),"按大题分值权重估算",""))`;
          parentTotal = `IF(${active},SUM(H${first}:H${last}),IF(ISNUMBER(${input}),${aggregate},""))`;
        }
        rows.push({item, score, mode, total, raw, parentTotal: i ? null : parentTotal, children: !!children.length});
      });
    });
    return rows;
  }

  function dualCohortLayout(questions, offset) {
    let childColumn = offset + questions.length + 1;
    return questions.map((q, i) => ({
      q, col: colLetter(offset + i + 1),
      children: (q.sub_questions || []).map(child => ({q: child, col: colLetter(childColumn++)})),
    }));
  }

  function dualCohortFormulas(layout, row) {
    const totals = [], losses = {"①": [], "②": [], "③": [], "④": []};
    for (const {q, col, children} of layout) {
      const aggregate = excelValue(col + row, q.score);
      if (!children.length) {
        totals.push(aggregate);
        losses[normalizeTier(q.difficulty)].push(`(${q.score}-${aggregate})`);
        continue;
      }
      const active = `COUNT(${children[0].col}${row}:${children[children.length - 1].col}${row})>0`;
      const scores = [], groups = {};
      for (const child of children) {
        const score = excelValue(child.col + row, child.q.score);
        scores.push(score);
        (groups[normalizeTier(child.q.difficulty)] ||= []).push([Number(child.q.score), score]);
      }
      totals.push(`IF(${active},${scores.join("+")},${aggregate})`);
      for (const [tier, items] of Object.entries(groups)) {
        const portion = Number(items.reduce((s, [n]) => s + n, 0).toPrecision(15));
        const exact = [portion, ...items.map(([,v]) => v)].join("-");
        const estimate = Number(q.score) ? `(${q.score}-${aggregate})*${portion}/${q.score}` : "0";
        losses[tier].push(`IF(${active},${exact},${estimate})`);
      }
    }
    return {total: totals.join("+"), losses: Object.fromEntries(Object.entries(losses).map(([k,v]) => [k,v.join("+") || "0"]))};
  }

  function dualCohortValues(layout, calc) {
    const details = new Map([...calc.questions, ...(calc.parent_questions || [])].map(q => [q.id, q]));
    return layout.map(({q}) => details.get(q.id).earned).concat(
      layout.flatMap(p => p.children.map(({q}) => details.get(q.id)?.entered ? details.get(q.id).earned : null))
    );
  }

  function buildCohortSheetObj(title, paper, cohortEval, rules) {
    const subject = paper.subject;
    const questions = paper.questions;
    const hasGrade = Boolean((rules || DB.rules)[subject]?.has_grade);
    const hasListening = subject === "英语" && Number(paper.full_mark) === 140;
    const finalCap = hasListening ? 150 : roundScore(paper.full_mark);
    const hasContract = cohortEval.results.some((r) => r.calc.contract_raw !== null);

    const baseCols = [
      "序号", "学员姓名", "班型", "班级",
      "当前总分", "得分率", "总分落档区间",
      "①档失分", "②档失分", "③档失分", "④档失分",
      "①档回收", "②档回收", "③档回收", "④档回收",
      "预计回收分",
    ];
    if (hasListening) baseCols.push("折算口语分");
    baseCols.push("AI保分目标", "预计提分");
    if (hasGrade) baseCols.push("保分等第");
    if (hasContract) baseCols.push("实际保分目标", "差值(AI−实际)", "偏高/偏低判断");
    const layout = questions.some(q => q.sub_questions?.length) ? dualCohortLayout(questions, baseCols.length) : null;
    const qHeaders = layout ? questions.map((q,i) => `第${i+1}题`).concat(layout.flatMap(p => p.children.map(({q}) => `小题${q.qno}`))) : questions.map((q) => `第${q.qno}题(${normalizeTier(q.difficulty)}/${q.score}分)`);
    const showAdvice = ["物理","化学","数学","英语"].includes(subject);
    const allHeaders = baseCols.concat(qHeaders, showAdvice ? ["保分建议"] : []);

    const colMap = {};
    baseCols.forEach((h, i) => (colMap[h] = i + 1));
    const cCurr = colLetter(colMap["当前总分"]);
    const cR1 = colLetter(colMap["①档回收"]);
    const cR4 = colLetter(colMap["④档回收"]);
    const cRec = colLetter(colMap["预计回收分"]);
    const cLis = hasListening ? colLetter(colMap["折算口语分"]) : null;
    const cFin = colLetter(colMap["AI保分目标"]);
    const cQStart = colLetter(baseCols.length + 1);
    const cQEnd = colLetter(baseCols.length + questions.length);

    const rows = [
      {
        r: 1,
        ht: 28,
        cells: [{ c: 1, v: `${paper.name}｜全班学生保分测算汇总（共${cohortEval.student_count}人｜均分${cohortEval.avg_current} → AI保分均分${cohortEval.avg_final}${hasListening ? "，含折算口语分" : ""}）${layout ? "｜填写任一小题即按实录（含0），仅有大题总分时按分值占比分摊" : ""}`, s: 1 }],
      },
      {
        r: 2,
        ht: 25,
        cells: allHeaders.map((h, i) => ({ c: i + 1, v: h, s: 2 })),
      },
    ];

    const tierCodes = ["①", "②", "③", "④"];
    const fullByTier = Object.fromEntries(tierCodes.map(code => [
      code, questions.filter(q => normalizeTier(q.difficulty) === code).reduce((total, q) => total + Number(q.score), 0),
    ]));
    const tierColumns = Object.fromEntries(tierCodes.map(code => [
      code, questions.flatMap((q, i) => normalizeTier(q.difficulty) === code ? [colLetter(baseCols.length + i + 1)] : []),
    ]));
    function lossFormula(code, row) {
      const cells = tierColumns[code].map(col => col + row);
      const terms = [Number(fullByTier[code].toPrecision(15))];
      for (let i = 0; i < cells.length; i += 200) {
        terms.push(`SUM(${cells.slice(i, i + 200).join(",")})`);
      }
      return terms.join("-");
    }
    const sorted = [...cohortEval.results].sort((a, b) => b.calc.current_total - a.calc.current_total);
    sorted.forEach((row, idx) => {
      const ri = 3 + idx;
      const calc = row.calc;
      const currRef = `${cCurr}${ri}`;
      const dual = layout && dualCohortFormulas(layout, ri);
      const cells = [
        { v: idx + 1, s: 3 },
        { v: row.name, s: 3 },
        { v: row.class_type || "", s: 3 },
        { v: row.class_name || "", s: 4 },
        { f: dual?.total || `SUM(${cQStart}${ri}:${cQEnd}${ri})`, s: 3 },
        { f: `${cCurr}${ri}/${paper.full_mark}`, s: 12 },
        { f: buildBandIfFormula(currRef, subject, null, rules), s: 3 },
        ...tierCodes.map(t => ({ f: dual?.losses[t] || lossFormula(t, ri), s: 3 })),
        ...tierCodes.map(t => ({ f: `${colLetter(colMap[t + "档失分"])}${ri}*${buildBandIfFormula(currRef, subject, t, rules)}`, s: 3 })),
        { f: `SUM(${cR1}${ri}:${cR4}${ri})`, s: 3 },
      ];
      if (hasListening) {
        cells.push({ f: `${cCurr}${ri}/140*10`, s: 3 });
        cells.push({ f: `MIN(150,ROUND(${cCurr}${ri}+${cRec}${ri}+${cLis}${ri},0))`, s: 7 });
      } else {
        cells.push({ f: `MIN(${finalCap},ROUND(${cCurr}${ri}+${cRec}${ri},0))`, s: 7 });
      }
      cells.push({ f: `${cFin}${ri}-${cCurr}${ri}`, s: 3 });
      if (hasGrade) {
        const gf = buildGradeFormula(`${cFin}${ri}`, subject, rules);
        cells.push({ f: gf, s: calc.grade === "不保分" ? 15 : 7 });
      }
      if (hasContract) {
        const cRaw = calc.contract_raw;
        cells.push({ v: cRaw !== null ? cRaw : "", s: 3 });
        if (calc.contract_num !== null) {
          const cCon = colLetter(colMap["实际保分目标"]);
          const d = calc.contract_diff;
          const ad = Math.abs(d);
          cells.push({ f: `${cFin}${ri}-${cCon}${ri}`, s: ad <= 3 ? 8 : ad <= 5 ? 10 : 15 });
          const diffRef = `${colLetter(colMap["差值(AI−实际)"])}${ri}`;
          cells.push({ f: `IF(ABS(${diffRef})<=3,"基本一致(≤3分)",IF(${diffRef}>0,"AI偏高","AI偏低")&ROUND(ABS(${diffRef}),0)&"分")`, s: 3 });
        } else {
          cells.push({ v: "", s: 3 });
          cells.push({ v: cRaw === "不保分" ? "不保分/未签" : "无合同记录", s: 3 });
        }
      }
      const values = layout ? dualCohortValues(layout, calc) : calc.questions.map(q => q.earned);
      values.forEach(v => cells.push({v, s: 3}));
      if (showAdvice) cells.push({f: eligibilityFormula(subject, currRef, cFin + ri, rules), s: 3});
      rows.push({ r: ri, ht: 21, cells: cells.map((cell, ci) => ({ ...cell, c: ci + 1 })) });
    });

    const avgR = 3 + sorted.length;
    const avgCells = [];
    for (let c = 1; c <= baseCols.length; c++) avgCells.push({ c, v: "", s: 5 });
    avgCells[0].v = "均值";
    avgCells[1].v = `共${sorted.length}人`;
    avgCells[colMap["当前总分"] - 1] = { c: colMap["当前总分"], f: `AVERAGE(${cCurr}3:${cCurr}${avgR - 1})`, s: 5 };
    avgCells[colMap["预计回收分"] - 1] = { c: colMap["预计回收分"], f: `AVERAGE(${cRec}3:${cRec}${avgR - 1})`, s: 5 };
    if (hasListening) {
      avgCells[colMap["折算口语分"] - 1] = { c: colMap["折算口语分"], f: `AVERAGE(${cLis}3:${cLis}${avgR - 1})`, s: 5 };
    }
    avgCells[colMap["AI保分目标"] - 1] = { c: colMap["AI保分目标"], f: `AVERAGE(${cFin}3:${cFin}${avgR - 1})`, s: 5 };
    rows.push({ r: avgR, ht: 24, cells: avgCells });

    const widths = allHeaders.map((h, i) => (i === 0 ? 7 : i === 3 ? 26 : i < baseCols.length ? 12 : 10));
    return {
      name: title,
      widths,
      merges: [`A1:${colLetter(Math.min(allHeaders.length, 22))}1`],
      rows,
    };
  }

  function exportPaperWorkbook(paper, rules, student, cohortEval) {
    const subject = paper.subject;
    const dual = paper.questions.some(q => q.sub_questions?.length) ? dualDetailRows(paper, student ? student.scores || {} : null) : null;
    const qs = dual ? dual.map(d => d.item) : paper.questions;
    const nQ = qs.length;
    const lastR = 2 + nQ;
    const totR = lastR + 1;
    const stuHint = dual ? "｜K列填大题总分，或在L列填小题分（含0即切换，未填小题按0）" : student ? `｜学生：${student.name}` : "｜黄色“本题得分”录入真实成绩";
    const scoresMap = student ? student.scores || {} : {};
    const secOrder = [];

    // Sheet 1: 逐题记录
    const s1Rows = [
      { r: 1, ht: 28, cells: [{ c: 1, v: `${paper.name}｜逐题记录表（${subject}｜满分${paper.full_mark}分${stuHint}）`, s: 1 }] },
      { r: 2, ht: 24, cells: ["分区", "题号", "知识点标签（四级）", "分值", "板块", "难度档", "参考答案", dual ? "测算用得分" : "本题得分（录入）", "得分率", ...(dual ? ["计分口径","大题总分（仅首行）","小题实录（可留空）","计入卷面总分"] : [])].map((h, i) => ({ c: i + 1, v: h, s: 2 })) },
    ];
    qs.forEach((q, i) => {
      const r = 3 + i;
      const sec = q.section || q.module || "综合";
      if (!secOrder.includes(sec)) secOrder.push(sec);
      const tc = normalizeTier(q.difficulty);
      const d = dual?.[i];
      const scCell = d ? {c: 8, f: d.score, s: 3} : student ? { c: 8, v: ScoreEngine.questionScore(q, i, scoresMap), s: 6 } : { c: 8, v: "", s: 6 };
      s1Rows.push({
        r,
        ht: 22,
        cells: [
          { c: 1, v: sec, s: 4 },
          { c: 2, v: String(q.qno), s: 3 },
          { c: 3, v: q.tag, s: 4 },
          { c: 4, v: Number(q.score), s: 3 },
          { c: 5, v: sec, s: 4 },
          { c: 6, v: tierFullLabel(tc), s: tierStyleIdx(tc) },
          { c: 7, v: q.answer || "", s: 4 },
          scCell,
          { c: 9, f: `IF(D${r}=0,"",IF(H${r}="","",H${r}/D${r}))`, s: 12 },
          ...(d ? [{c: 10, f: d.mode, s: 4},
            ...(d.parentTotal ? [{c: 11, v: d.total, s: 6}, {c: 13, f: d.parentTotal, s: 3}] : []),
            ...(d.children ? [{c: 12, v: d.raw, s: 6}] : [])].sort((a,b) => a.c-b.c) : []),
        ],
      });
    });
    s1Rows.push({
      r: totR,
      ht: 24,
      cells: [
        { c: 1, v: "合计", s: 5 },
        { c: 2, v: "", s: 5 },
        { c: 3, v: "", s: 5 },
        { c: 4, f: `SUM(D3:D${lastR})`, s: 5 },
        { c: 5, v: "", s: 5 },
        { c: 6, v: "", s: 5 },
        { c: 7, v: "", s: 5 },
        { c: 8, f: dual ? `SUM(M3:M${lastR})` : `SUM(H3:H${lastR})`, s: 5 },
        { c: 9, f: `IF(OR(D${totR}=0,COUNT(逐题记录!$H$3:$H$${lastR})=0),"",H${totR}/D${totR})`, s: 14 },
      ],
    });

    // Sheet 2: 汇总分析
    const scRng = `逐题记录!$H$3:$H$${lastR}`;
    const trRng = `逐题记录!$F$3:$F$${lastR}`;
    const fmRng = `逐题记录!$D$3:$D$${lastR}`;
    const totRef = `逐题记录!$H$${totR}`;
    const s2Rows = [
      { r: 1, ht: 28, cells: [{ c: 1, v: `${paper.name}｜汇总分析（按难度档回收｜录入逐题得分后自动计算）`, s: 1 }] },
      { r: 3, ht: 22, cells: [{ c: 1, v: "一、按难度档汇总与回收（回收比例随当前总分落区间自动切换）", s: 13 }] },
      { r: 4, ht: 23, cells: ["难度档", "含义", "题数", "分值", "实得", "得分率", "失分", "回收比例", "回收分"].map((h, i) => ({ c: i + 1, v: h, s: 2 })) },
    ];
    DIFFICULTY_LEVELS.forEach((ti, idx) => {
      const r = 5 + idx;
      const ifExp = buildBandIfFormula(totRef, subject, ti.code, rules);
      s2Rows.push({
        r,
        ht: 22,
        cells: [
          { c: 1, v: ti.code, s: tierStyleIdx(ti.code) },
          { c: 2, v: `${ti.short}（${ti.desc}）`, s: tierStyleIdx(ti.code) },
          { c: 3, f: `COUNTIF(${trRng},"${ti.code}*")`, s: 3 },
          { c: 4, f: `SUMPRODUCT(--(LEFT(${trRng},1)="${ti.code}"),${fmRng})`, s: 3 },
          { c: 5, f: `SUMPRODUCT(--(LEFT(${trRng},1)="${ti.code}"),${scRng})`, s: 3 },
          { c: 6, f: `IF(D${r}=0,"",E${r}/D${r})`, s: 12 },
          { c: 7, f: `D${r}-E${r}`, s: 3 },
          { c: 8, f: `IF(COUNT(${scRng})=0,"",${ifExp})`, s: 12 },
          { c: 9, f: `IF(COUNT(${scRng})=0,"",G${r}*H${r})`, s: 3 },
        ],
      });
    });
    s2Rows.push({
      r: 9,
      ht: 24,
      cells: [
        { c: 1, v: "合计", s: 5 },
        { c: 2, v: "", s: 5 },
        { c: 3, f: "SUM(C5:C8)", s: 5 },
        { c: 4, f: "SUM(D5:D8)", s: 5 },
        { c: 5, f: "SUM(E5:E8)", s: 5 },
        { c: 6, f: 'IF(D9=0,"",E9/D9)', s: 14 },
        { c: 7, f: "SUM(G5:G8)", s: 5 },
        { c: 8, v: "", s: 5 },
        { c: 9, f: `IF(COUNT(${scRng})=0,"",SUM(I5:I8))`, s: 5 },
      ],
    });
    s2Rows.push({ r: 11, ht: 22, cells: [{ c: 1, v: "二、回收后保分成绩", s: 13 }] });
    const hasListening = subject === "英语" && Number(paper.full_mark) === 140;
    const s2Merges = ["A1:I1", "B12:I12", "B13:I13", "B14:I14"];
    let finalCellRef = "B14";
    let nextRow = 15;
    if (hasListening) {
      s2Rows.push({ r: 12, ht: 24, cells: [{ c: 1, v: "当前卷面总分（满分140）", s: 5 }, { c: 2, f: `IF(COUNT(${scRng})=0,"",${totRef})`, s: 5 }] });
      s2Rows.push({ r: 13, ht: 24, cells: [{ c: 1, v: "预计卷面回收分", s: 5 }, { c: 2, f: `IF(COUNT(${scRng})=0,"",$I$9)`, s: 5 }] });
      s2Rows.push({ r: 14, ht: 24, cells: [{ c: 1, v: "折算口语分（卷面÷140×10）", s: 5 }, { c: 2, f: `IF(COUNT(${scRng})=0,"",B12/140*10)`, s: 5 }] });
      s2Rows.push({ r: 15, ht: 26, cells: [{ c: 1, v: "AI最终保分目标（含口语，满分150）", s: 7 }, { c: 2, f: `IF(COUNT(${scRng})=0,"",MIN(150,ROUND(B12+B13+B14,0)))`, s: 7 }] });
      s2Merges.push("B15:I15");
      finalCellRef = "B15";
      nextRow = 16;
    } else {
      s2Rows.push({ r: 12, ht: 24, cells: [{ c: 1, v: "当前总分", s: 5 }, { c: 2, f: `IF(COUNT(${scRng})=0,"",${totRef})`, s: 5 }] });
      s2Rows.push({ r: 13, ht: 24, cells: [{ c: 1, v: "预计回收分", s: 5 }, { c: 2, f: `IF(COUNT(${scRng})=0,"",$I$9)`, s: 5 }] });
      s2Rows.push({ r: 14, ht: 26, cells: [{ c: 1, v: "AI保分目标", s: 7 }, { c: 2, f: `IF(COUNT(${scRng})=0,"",MIN(${roundScore(paper.full_mark)},ROUND(B12+B13,0)))`, s: 7 }] });
    }

    const gf = buildGradeFormula(finalCellRef, subject, rules);
    if (gf) {
      s2Rows.push({ r: nextRow, ht: 26, cells: [{ c: 1, v: "成绩等第", s: 7 }, { c: 2, f: `IF(COUNT(${scRng})=0,"",${gf})`, s: 7 }] });
      s2Merges.push(`B${nextRow}:I${nextRow}`);
      nextRow++;
    }
    if (["物理","化学","数学","英语"].includes(subject)) {
      const advice = eligibilityFormula(subject, totRef, finalCellRef, rules);
      s2Rows.push({r: nextRow, ht: 24, cells: [{c: 1, v: "保分建议", s: 5}, {c: 2, f: `IF(COUNT(${scRng})=0,"",${advice})`, s: 5}]});
      s2Merges.push(`B${nextRow}:I${nextRow}`);
    }

    const sheets = [
      { name: "逐题记录", widths: [22, 9, 44, 8, 22, 22, 34, 15, 11, ...(dual ? [24,23,23,17] : [])], merges: [dual ? "A1:M1" : "A1:I1"], rows: s1Rows },
      { name: "汇总分析", widths: [26, 22, 10, 10, 10, 11, 10, 12, 12], merges: s2Merges, rows: s2Rows },
    ];
    if (cohortEval && cohortEval.results && cohortEval.results.length) {
      sheets.push(buildCohortSheetObj("全班保分汇总", paper, cohortEval, rules));
    }
    return buildXlsxBlob(sheets);
  }

  function exportImportTemplate(paper) {
    const qs = paper.questions;
    const children = qs.flatMap(p => (p.sub_questions || []).map(q => ({...q,section: p.section})));
    const hdrs = ["学员姓名", "班型", "班级", "期望分数（可选合同分）"].concat(qs.map((q) => `第${q.index}题`), children.map(q => `小题${q.qno}`));
    const sample = ["样例学生（请替换）", "领航", `五角场2026高三${paper.subject}领航1班`, ""].concat(qs.map((q) => q.score));
    const s1 = {
      name: paper.subject,
      widths: hdrs.map((_, i) => (i < 4 ? 18 : 10)),
      merges: [`A1:${colLetter(Math.min(hdrs.length, 18))}1`],
      rows: [
        { r: 1, ht: 26, cells: [{ c: 1, v: `${paper.name}｜学生小分批量导入标准模板（从第3行起录入学生）`, s: 1 }] },
        { r: 2, ht: 24, cells: hdrs.map((h, i) => ({ c: i + 1, v: h, s: 2 })) },
        { r: 3, ht: 22, cells: sample.map((v, i) => ({ c: i + 1, v, s: i >= 4 ? 6 : 3 })) },
      ],
    };
    const s2 = {
      name: "题号与满分对照",
      widths: [12, 12, 22, 8, 22, 46],
      rows: [
        { r: 1, ht: 24, cells: ["导入列名", "试卷原题号", "分区/板块", "满分", "难度档", "四级知识点标签"].map((h, i) => ({ c: i + 1, v: h, s: 2 })) },
        ...qs.map((q, i) => ({
          r: 2 + i,
          ht: 21,
          cells: [
            { c: 1, v: `第${q.index}题`, s: 3 },
            { c: 2, v: String(q.qno), s: 3 },
            { c: 3, v: q.section, s: 4 },
            { c: 4, v: Number(q.score), s: 3 },
            { c: 5, v: tierFullLabel(q.difficulty), s: tierStyleIdx(q.difficulty) },
            { c: 6, v: q.tag, s: 4 },
          ],
        })),
      ],
    };
    if (children.length) {
      s1.rows[0].cells[0].v += "｜仅填大题按分值加权，任一小题填写（含0）即按小题录分";
      for (const q of children) {
        s2.rows.push({r: s2.rows.length + 1, ht: 21, cells: [
          {c: 1, v: `小题${q.qno}`, s: 3}, {c: 2, v: String(q.qno), s: 3}, {c: 3, v: q.section, s: 4},
          {c: 4, v: Number(q.score), s: 3}, {c: 5, v: tierFullLabel(q.difficulty), s: tierStyleIdx(q.difficulty)},
          {c: 6, v: q.tag, s: 4},
        ]});
      }
    }
    return buildXlsxBlob([s1, s2]);
  }

  function exportSummerValidationWorkbook() {
    const summer = DB.papers.filter((p) => p.category === "summer");
    const evals = summer.map((p) => ({ p, ev: evaluateCohort(p, DB.students[p.id] || [], DB.rules) }));
    const s1Rows = [
      { r: 1, ht: 30, cells: [{ c: 1, v: "家辉私塾 2026暑期高三期末｜五科保分计算逻辑验证总报告", s: 1 }] },
      { r: 3, ht: 22, cells: [{ c: 1, v: "一、暑期五科试跑总体统计与合同对比验证", s: 13 }] },
      {
        r: 4,
        ht: 25,
        cells: ["学科", "试卷名称", "满分", "实测人数", "当前均分", "平均回收分", "AI保分均分", "有实际保分人数", "平均相差分数", "整体偏高/偏低", "相差3分以内占比", "相差5分以内占比"].map((h, i) => ({ c: i + 1, v: h, s: 2 })),
      },
    ];
    evals.forEach(({ p, ev }, i) => {
      const cs = ev.contract_summary;
      s1Rows.push({
        r: 5 + i,
        ht: 23,
        cells: [
          { c: 1, v: p.subject, s: 3 },
          { c: 2, v: p.name, s: 4 },
          { c: 3, v: p.full_mark, s: 3 },
          { c: 4, v: ev.student_count, s: 3 },
          { c: 5, v: ev.avg_current, s: 3 },
          { c: 6, v: ev.avg_recovered, s: 3 },
          { c: 7, v: ev.avg_final, s: 7 },
          { c: 8, v: cs ? cs.matched_count : "待补充", s: 3 },
          { c: 9, v: cs ? cs.mae : "-", s: 3 },
          { c: 10, v: cs ? cs.bias : "-", s: 3 },
          { c: 11, v: cs ? cs.within_3_rate : "-", s: cs ? 12 : 3 },
          { c: 12, v: cs ? cs.within_5_rate : "-", s: cs ? 12 : 3 },
        ],
      });
    });

    const sheets = [{ name: "五科验证总览", widths: [10, 24, 8, 10, 10, 11, 10, 14, 12, 12, 13, 13], merges: ["A1:L1"], rows: s1Rows }];
    const order = { 语文: 0, 数学: 1, 英语: 2, 物理: 3, 化学: 4 };
    evals
      .sort((a, b) => (order[a.p.subject] ?? 9) - (order[b.p.subject] ?? 9))
      .forEach(({ p, ev }) => {
        const title = ev.contract_summary ? `${p.subject}合同对比明细` : `${p.subject}暑期试跑明细`;
        sheets.push(buildCohortSheetObj(title, p, ev, DB.rules));
      });
    return buildXlsxBlob(sheets);
  }

  function exportCcCrWorkbook(subjectFilter) {
    const order = { 语文: 0, 数学: 1, 英语: 2, 物理: 3, 化学: 4 };
    const summer = DB.papers
      .filter((p) => p.category === "summer" && (!subjectFilter || p.subject === subjectFilter))
      .sort((a, b) => (order[a.subject] ?? 9) - (order[b.subject] ?? 9));

    const rows = [
      {
        r: 1,
        ht: 26,
        cells: ["学生姓名", "学科", "试卷得分", "实际保分目标", "AI保分目标", "差值(AI保分−实际保分)"].map((h, i) => ({
          c: i + 1,
          v: h,
          s: 2,
        })),
      },
    ];

    let rIdx = 2;
    summer.forEach((p) => {
      const ev = evaluateCohort(p, DB.students[p.id] || [], DB.rules);
      const sorted = [...ev.results].sort((a, b) => b.calc.current_total - a.calc.current_total);
      sorted.forEach((item) => {
        const c = item.calc;
        const actualVal = c.contract_num !== null ? c.contract_num : c.contract_raw ? c.contract_raw : "-";
        let diffStyle = 3;
        if (c.contract_diff !== null) {
          const ad = Math.abs(c.contract_diff);
          diffStyle = ad <= 3 ? 8 : ad <= 5 ? 10 : 15;
        }
        rows.push({
          r: rIdx,
          ht: 22,
          cells: [
            { c: 1, v: item.name, s: 3 },
            { c: 2, v: p.subject, s: 3 },
            { c: 3, v: c.current_total, s: 3 },
            { c: 4, v: actualVal, s: 3 },
            { c: 5, v: c.final_score, s: 7 },
            { c: 6, f: `IF(ISNUMBER(D${rIdx}),E${rIdx}-D${rIdx},"-")`, s: diffStyle },
          ],
        });
        rIdx++;
      });
    });

    const lastR = Math.max(1, rIdx - 1);
    return buildXlsxBlob([
      {
        name: "CC_CR保分对比表",
        widths: [14, 10, 12, 16, 14, 22],
        autoFilter: `A1:F${lastR}`,
        rows,
      },
    ]);
  }

  // =========================================================================
  // 4. Zero-Dependency Pure-JS Real XLSX Reader (ZIP + DecompressionStream)
  // =========================================================================
  function matchQuestionCols(headers, questions) {
    const mapping = {};
    const norm = headers.map((h, i) => [i, String(h || "").trim()]);
    // Standard templates number columns sequentially, even when printed
    // question numbers repeat across sections or contain subparts.
    const byIndex=new Map(norm.map(([i,h])=>[h.replace(/\s+/g,""),i]));
    const indexed=questions.every(q=>byIndex.has("第"+q.index+"题"));
    for (const q of questions) {
      const idx = q.index;
      if(indexed){mapping[q.id]=byIndex.get("第"+idx+"题");continue;}
      const qnoAscii = String(q.qno).trim().replace(/（/g, "(").replace(/）/g, ")");
      let found = -1;
      for (const [ci, h] of norm) {
        const hc = h.replace(/（/g, "(").replace(/）/g, ")").replace(/\s+/g, "");
        if ([`第${idx}题`, `第${qnoAscii}题`, `Q${idx}`, `q${idx}`, `题${idx}`, `题${qnoAscii}`].includes(hc)) {
          found = ci;
          break;
        }
        if (hc.startsWith(`第${qnoAscii}题(`) || hc.startsWith(`第${idx}题(`)) {
          found = ci;
          break;
        }
      }
      if (found < 0) {
        for (const [ci, h] of norm) {
          const hc = h.replace(/（/g, "(").replace(/）/g, ")").replace(/\s+/g, "");
          if (hc === qnoAscii || hc === String(idx)) {
            found = ci;
            break;
          }
        }
      }
      if (found >= 0) mapping[q.id] = found;
    }
    const byHeader=new Map(), occurrences=new Map();
    headers.forEach((value,i)=>{
      const key=String(value??"").normalize("NFKC").replace(/\s+/g,"");
      if(!byHeader.has(key))byHeader.set(key,[]);
      byHeader.get(key).push(i);
    });
    for(const q of questions) for(const sub of q.sub_questions||[]){
      const key=("小题"+sub.qno).normalize("NFKC").replace(/\s+/g,""), n=occurrences.get(key)||0;
      const ci=byHeader.get(sub.id)?.[0] ?? byHeader.get(key)?.[n];
      if(ci!=null)mapping[sub.id]=ci;
      occurrences.set(key,n+1);
    }
    return mapping;
  }

  // =========================================================================
  // 5. Intercept /api/export/* clicks & window.fetch('/api/*')
  // =========================================================================
  async function handleExportUrl(urlStr) {
    const u = new URL(urlStr, "http://offline.local");
    const p = u.pathname;
    if (hosted) {
      const bulk=p==="/api/export/summer-validation" || p==="/api/export/cc-cr" ||
        (p.startsWith("/api/export/paper/") && (u.searchParams.get("mode")||"cohort")==="cohort");
      try {
        const response=await origFetch(bulk?"/api/cloud-state?op=bulk-export":"/api/cloud-state?since="+DB.version,{cache:"no-store"});
        if(!response.ok)throw Error((await response.json().catch(()=>({}))).detail||"请重新验证教师权限");
        adoptCloud(await response.json());
      } catch(error) { if(typeof toast==="function")toast(error.message);return true; }
    }
    if (p === "/api/export/summer-validation") {
      triggerDownload(exportSummerValidationWorkbook(), "家辉私塾_2026暑期五科保分计算逻辑验证总表.xlsx");
      return true;
    }
    if (p === "/api/export/paper-import-template") {
      const subject = u.searchParams.get("subject") || "物理";
      if (Object.prototype.hasOwnProperty.call(DB.rules, subject)) triggerDownload(PaperWorkbook.template(subject, DB.papers), subject + "_标准保分卷导入模板.xlsx");
      return true;
    }
    if (p === "/api/export/cc-cr") {
      const subj = u.searchParams.get("subject") || "";
      const fname = subj ? `家辉私塾_暑期保分_${subj}_CC_CR对比导出表.xlsx` : "家辉私塾_暑期保分_CC_CR对比导出表.xlsx";
      triggerDownload(exportCcCrWorkbook(subj || null), fname);
      return true;
    }
    let m = p.match(/^\/api\/export\/paper\/([^/]+)$/);
    if (m) {
      const pid = decodeURIComponent(m[1]);
      const mode = u.searchParams.get("mode") || "cohort";
      const paper = DB.papers.find((x) => x.id === pid);
      if (!paper) return true;
      if (mode === "import-template") {
        triggerDownload(exportImportTemplate(paper), `${paper.name}_学生小分批量导入模板.xlsx`);
      } else {
        const stus = DB.students[pid] || [];
        const ev = mode === "cohort" && stus.length ? evaluateCohort(paper, stus, DB.rules) : null;
        triggerDownload(exportPaperWorkbook(paper, DB.rules, null, ev), `${paper.name}_${ev ? "全班保分分析表" : "空白逐题分析模板"}.xlsx`);
      }
      return true;
    }
    m = p.match(/^\/api\/export\/student\/([^/]+)\/([^/]+)$/);
    if (m) {
      const pid = decodeURIComponent(m[1]);
      const sid = decodeURIComponent(m[2]);
      const paper = DB.papers.find((x) => x.id === pid);
      const stu = (DB.students[pid] || []).find((s) => s.id === sid);
      if (paper && stu) {
        triggerDownload(exportPaperWorkbook(paper, DB.rules, stu, null), `${stu.name}_${paper.name}_个人保分诊断表.xlsx`);
      }
      return true;
    }
    return false;
  }

  const exportLocks=new Set();
  // Intercept <a href="/api/export/..."> clicks globally
  document.addEventListener("click", (evt) => {
    const a = evt.target.closest && evt.target.closest("a[href]");
    if (!a) return;
    const href=a.getAttribute("href") || "";
    const prefix=typeof baofenApiHref === "function" ? baofenApiHref("/api/export/") : "/api/export/";
    if (href.startsWith(prefix) || href.startsWith("/api/export/")) {
      evt.preventDefault();
      if(exportLocks.has(href))return;
      exportLocks.add(href);
      const html=a.innerHTML;
      a.setAttribute("aria-disabled","true");a.textContent="正在导出…";
      const finish=()=>setTimeout(()=>{exportLocks.delete(href);a.removeAttribute("aria-disabled");a.innerHTML=html;},550);
      Promise.resolve().then(()=>handleExportUrl(href.startsWith(prefix) ? "/api/export/"+href.slice(prefix.length) : href)).catch(e=>toast(e.message,"error")).finally(finish);
    }
  });

  // Expose helper for programmatic export
  window.__offlineHandleExport = handleExportUrl;

  // Fast zero-serialize Response wrapper for internal /api/* calls (avoids 2MB JSON stringify+parse per click!)
  function jsonResp(obj, status = 200) {
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: new Headers({ "Content-Type": "application/json; charset=utf-8" }),
      json: async () => obj,
      text: async () => JSON.stringify(obj),
      blob: async () => new Blob([JSON.stringify(obj)], {type: "application/json;charset=utf-8"}),
    };
  }

  window.fetch = async function (input, init = {}) {
    const urlStr = typeof input === "string" ? input : input.url;
    if (!urlStr.startsWith("/api/") || urlStr.startsWith("/api/cloud-state") || (urlStr.startsWith("/api/share-plan") && origFetch && ["http:", "https:"].includes(location.protocol))) {
      return origFetch ? origFetch(input, init) : jsonResp({ detail: "offline" }, 404);
    }

    const u = new URL(urlStr, "http://offline.local");
    const path = u.pathname;
    const method = (init.method || "GET").toUpperCase();

    try {
      if (hosted && (!CLOUD.enabled || CLOUD.unavailable) && !await pullFromCloud(false)) {
        return jsonResp({detail:CLOUD.lastError?.message || "无法验证教师身份"},CLOUD.lastError?.status || 503);
      }
      if (method === "GET" && path === "/api/bootstrap") {
        if (!CLOUD.checked) await pullFromCloud(false);
        updateCloudStatusUI();
        const sharedFlag = isShared();
        const lockFlag = Boolean(DB.leader_locked);
        if (_bootstrapCache && _bootstrapCache.version === DB.version && _bootstrapCache.shared === sharedFlag && _bootstrapCache.leader_locked === lockFlag) {
          return jsonResp(_bootstrapCache.data);
        }
        const paperSummaries = [];
        const summerValidation = [];
        DB.papers.forEach((p) => {
          const stus = DB.students[p.id] || [];
          const ev = getCachedCohort(p, stus, DB.rules);
          const tierFull = { "①": 0, "②": 0, "③": 0, "④": 0 };
          for (const q of p.questions) {
            const leaves = q.sub_questions?.length ? q.sub_questions : [q];
            for (const leaf of leaves) {
              const t = normalizeTier(leaf.difficulty);
              tierFull[t] = (tierFull[t] || 0) + Number(leaf.score);
            }
          }
          for (const c of ["①", "②", "③", "④"]) tierFull[c] = Math.round(tierFull[c] * 100) / 100;
          const summary = {
            id: p.id,
            name: p.name,
            built_in: BaofenStateModel.official.has(p.id),
            created_at: p.created_at || null,
            category: p.category || "summer",
            term: p.term || "",
            sync_month: p.sync_month || null,
            source: p.source || null,
            middle_platform_paper_id: p.middle_platform_paper_id || null,
            subject: p.subject,
            full_mark: p.full_mark,
            final_full_mark: ev.final_full_mark || p.full_mark,
            question_count: p.questions.length,
            description: p.description || "",
            tier_full: tierFull,
            student_count: ev.student_count,
            avg_current: ev.avg_current,
            avg_recovered: ev.avg_recovered,
            avg_listening: ev.avg_listening || 0,
            avg_final: ev.avg_final,
            avg_gain: ev.avg_gain,
            grade_distribution: ev.grade_distribution,
            band_distribution: ev.band_distribution,
            contract_summary: ev.contract_summary,
          };
          paperSummaries.push(summary);
          if (p.category === "summer") {
            summerValidation.push({ ...summary, results: ev.results });
          }
        });
        const payload = {
          syllabuses: DB.syllabuses,
          protected: false,
          leader_locked: lockFlag,
          state_version: DB.version,
          storage: sharedFlag ? "cloud" : "offline",
          papers: paperSummaries,
          rules: DB.rules,
          default_rules: DEFAULT_RULES,
          ermo_reference_rules: window.__OFFLINE_DB__.ermo_reference_rules,
          difficulty_levels: DIFFICULTY_LEVELS,
          summer_validation: summerValidation,
          mp_config: DB.mp_config || BaofenStateModel.defaultMpConfig(),
          mp_sync_logs: (DB.mp_sync_logs || []).slice(0, 20),
        };
        _bootstrapCache = { version: DB.version, shared: sharedFlag, leader_locked: lockFlag, data: payload };
        return jsonResp(payload);
      }

      const expected = new Headers(init.headers || {}).get("X-Baofen-Version");
      const versionGuard = expected == null ? {} : {base_version: Number(expected)};
      if (path === "/api/management/backup" && method === "GET") {
        if (hosted) {
          const response=await origFetch("/api/cloud-state?op=backup",{cache:"no-store"});
          if(!response.ok)return response;
          adoptCloud(await response.json());
        }
        if (DB.readFallback) return jsonResp({detail: cacheError}, 503);
        const {papers, rules, students, syllabuses} = DB;
        return jsonResp({format: "jhss-baofen", schema: 2, exported_at: new Date().toISOString(), db: {papers, rules, students, syllabuses, ...(DB.mp_config?{mp_config:DB.mp_config}:{}), rules_calibration_version:DB.rules_calibration_version}});
      }
      if (path === "/api/management/restore" && method === "POST") {
        const b = JSON.parse(init.body);
        if (b.backup?.format !== "jhss-baofen" || b.backup.schema !== 2) return jsonResp({detail: "不支持的备份格式"}, 400);
        BaofenStateModel.migrateEnglish(b.backup.db.papers, window.__OFFLINE_DB__.papers);
        await commitMutation({action: "replace_all", db: b.backup.db, base_version: b.base_version});
        return jsonResp({ok: true});
      }
      const managed = path.match(/^\/api\/papers\/([^/]+)$/);
      if (managed && ["PATCH", "DELETE"].includes(method)) {
        const pid = decodeURIComponent(managed[1]);
        const action = method === "PATCH" ? "rename_paper" : "delete_paper";
        const name = method === "PATCH" ? JSON.parse(init.body).name : undefined;
        await commitMutation({action, paper_id: pid, name, ...versionGuard});
        return jsonResp({ok: true});
      }
      // GET /api/papers/{id}
      let m = path.match(/^\/api\/papers\/([^/]+)$/);
      if (method === "GET" && m) {
        const pid = decodeURIComponent(m[1]);
        const paper = DB.papers.find((p) => p.id === pid);
        if (!paper) return jsonResp({ detail: "未找到试卷" }, 404);
        const students = DB.students[pid] || [];
        return jsonResp({ state_version: DB.version, paper, students, cohort: getCachedCohort(paper, students, DB.rules) });
      }

      // PUT /api/papers/{id}/questions
      m = path.match(/^\/api\/papers\/([^/]+)\/questions$/);
      if (method === "PUT" && m) {
        const pid = decodeURIComponent(m[1]);
        const idx = DB.papers.findIndex((p) => p.id === pid);
        if (idx < 0) return jsonResp({ detail: "试卷不存在" }, 404);
        const body = JSON.parse(init.body);
        const newQs = body.questions.map((item, i) => ({
          ...item,
          index: i + 1,
          difficulty: normalizeTier(item.difficulty),
          module: item.module || item.section,
          score_col: item.score_col || `第${i + 1}题`,
        }));
        await commitMutation({
          action: "update_questions", paper_id: pid, questions: newQs, ...(body.base_questions ? {base_questions: body.base_questions} : {base_version: DB.version}),
          full_mark: Math.round(newQs.reduce((a, b) => a + Number(b.score), 0) * 100) / 100,
        });
        const updatedPaper = DB.papers.find((p) => p.id === pid) || DB.papers[idx];
        const cohort = evaluateCohort(updatedPaper, DB.students[pid] || [], DB.rules);
        return jsonResp({ paper: updatedPaper, cohort });
      }

      // POST /api/papers/{id}/students
      m = path.match(/^\/api\/papers\/([^/]+)\/students$/);
      if (method === "POST" && m) {
        const pid = decodeURIComponent(m[1]);
        const paper = DB.papers.find((p) => p.id === pid);
        if (!paper) return jsonResp({ detail: "试卷不存在" }, 404);
        const payload = JSON.parse(init.body);
        const name = String(payload.name || "").trim();
        if (!name) return jsonResp({ detail: "学生姓名不能为空" }, 400);

        let cVal = null;
        if (payload.contract_score !== null && payload.contract_score !== undefined && String(payload.contract_score).trim() !== "") {
          const n = Number(payload.contract_score);
          cVal = isNaN(n) ? String(payload.contract_score).trim() : n;
        }

        const list = DB.students[pid] || [];
        const prevStu = payload.id ? list.find((s) => s.id === payload.id) : null;
        let confirmedVal = prevStu?.confirmed_target ?? null;
        if ("confirmed_target" in payload) {
          if (payload.confirmed_target !== null && payload.confirmed_target !== undefined && String(payload.confirmed_target).trim() !== "") {
            const cn = Number(payload.confirmed_target);
            confirmedVal = isNaN(cn) ? String(payload.confirmed_target).trim() : cn;
          } else {
            confirmedVal = null;
          }
        }

        const stuObj = {
          id: payload.id || payload.pending_id || uniqueId(pid + "_m"),
          paper_id: pid,
          name,
          grade_level: prevStu?.grade_level || "高三",
          class_name: String(payload.class_name ?? prevStu?.class_name ?? "").trim(),
          class_type: String(payload.class_type ?? prevStu?.class_type ?? "").trim(),
          ...(payload.student_no != null ? { student_no: payload.student_no } : (prevStu?.student_no != null ? { student_no: prevStu.student_no } : {})),
          source_paper: prevStu?.source_paper || paper.name,
          scores: payload.scores || {},
          contract_score: cVal,
          ...(confirmedVal !== null ? { confirmed_target: confirmedVal } : ("confirmed_target" in payload ? { confirmed_target: null } : {})),
          note: payload.note !== undefined ? String(payload.note) : (prevStu?.note ?? "手动录入"),
        };
        await commitMutation({action: "upsert_student", paper_id: pid, student: stuObj, create_only:!payload.id, request_id:payload.request_id, score_schema:payload.score_schema, base_student:payload.base_student, base_questions:payload.base_questions});

        const latestList = DB.students[pid] || list;
        const stored = latestList.find(s=>s.id===stuObj.id);
        if(!stored) throw new Error("该记录已被删除，请核对成绩列表");
        const calc = calculateStudent(paper, stored.scores, DB.rules, cVal);
        const cohort = evaluateCohort(paper, latestList, DB.rules);
        return jsonResp({ student: stored, calc, cohort });
      }

      // DELETE /api/papers/{id}/students/{sid}
      m = path.match(/^\/api\/papers\/([^/]+)\/students\/([^/]+)$/);
      if (method === "DELETE" && m) {
        const pid = decodeURIComponent(m[1]);
        const sid = decodeURIComponent(m[2]);
        const paper = DB.papers.find((p) => p.id === pid);
        await commitMutation({action: "delete_student", paper_id: pid, student_id: sid, base_student:init.body?JSON.parse(init.body).base_student:null});
        return jsonResp({ deleted: sid, cohort: evaluateCohort(paper, DB.students[pid], DB.rules) });
      }

      // POST /api/papers/{id}/import-excel
      m = path.match(/^\/api\/papers\/([^/]+)\/import-excel$/);
      if (method === "POST" && m) {
        const pid = decodeURIComponent(m[1]);
        const paper = DB.papers.find((p) => p.id === pid);
        if (!paper) return jsonResp({ detail: "试卷不存在" }, 404);
        const fd = init.body;
        const file = fd.get("file");
        const mode = fd.get("mode") || "append";
        const original=STATE.paperCache[pid];
        const importVersion=original?.state_version??DB.version, originalRows=original?.students||DB.students[pid]||[];
        if(original && JSON.stringify(original.paper.questions)!==JSON.stringify(paper.questions))
          throw new Error("试卷细目已更新，请重新下载模板并核对");
        const sheetNameReq = (fd.get("sheet_name") || "").trim();
        const parsed = await parseXlsxFile(file);

        const chosen = sheetNameReq && parsed.sheets[sheetNameReq] ? sheetNameReq : parsed.sheets[paper.subject] ? paper.subject : parsed.sheetNames[0];
        const grid = parsed.sheets[chosen] || [];

        let hdrRow = 0;
        for (let r = 0; r < Math.min(6, grid.length); r++) {
          if ((grid[r] || []).some((x) => String(x || "").includes("姓名"))) {
            hdrRow = r;
            break;
          }
        }
        const headers = (grid[hdrRow] || []).map((x) => String(x || "").trim());
        const findCol = (kws) => headers.findIndex((h) => kws.some((k) => h.includes(k)));
        const nameCol = findCol(["学员姓名", "学生姓名", "姓名"]);
        if (nameCol < 0) return jsonResp({ detail: `工作表“${chosen}”未找到“姓名/学员姓名”列` }, 400);

        const clsCol = findCol(["班级"]);
        const ctCol = findCol(["班型"]);
        const paperCol = findCol(["试卷名称", "试卷"]);
        const contractCol = findCol(["期望分数", "合同分数", "合同保分", "签约分数", "目标保分"]);
        const qColMap = matchQuestionCols(headers, paper.questions);
        if(mode!=="contract_only" && new Set(Object.values(qColMap)).size!==Object.keys(qColMap).length)
          return jsonResp({detail:"多个题目匹配到同一列，请使用本卷标准导入模板"},400);

        if (mode !== "contract_only" && Object.keys(qColMap).length === 0) {
          return jsonResp({ detail: `工作表“${chosen}”未匹配到任何小题列（请使用“第1题…第${paper.questions.length}题”表头或下载标准导入模板）` }, 400);
        }

        let existing = mode === "replace" ? [] : deepClone(DB.students[pid] || []);
        if (mode === "contract_only") {
          if (contractCol < 0) return jsonResp({ detail: "未找到“期望分数/合同分数”列" }, 400);
          const byName = {};
          for (let r = hdrRow + 1; r < grid.length; r++) {
            const row = grid[r] || [];
            const nm = String(row[nameCol] || "").trim();
            const cv = row[contractCol];
            if (nm && cv !== null && cv !== undefined && String(cv).trim() !== "") byName[nm] = cv;
          }
          let updated = 0;
          existing.forEach((st) => {
            if (byName[st.name] !== undefined) updated++;
          });
          await commitMutation({action: "patch_contracts", paper_id: pid, contracts: byName, base_version:importVersion});
          return jsonResp({ sheet: chosen, mode, imported: updated, skipped_dup: 0, skipped_midterm: 0, matched_q_cols: Object.keys(qColMap).length, cohort: getCachedCohort(paper, DB.students[pid], DB.rules) });
        }

        const signature=(name,scores,cls,ct)=>JSON.stringify([name,cls||"",ct||"",...paper.questions.map((q,i)=>[ScoreEngine.questionScore(q,i,scores),
          ...(q.sub_questions||[]).map(sub=>ScoreEngine.childScore(sub,scores))])]);
        const seen=new Set(existing.map(st=>signature(st.name,st.scores,st.class_name,st.class_type)));
        const newlyAdded = [];
        let imported = 0, skippedDup = 0, skippedMid = 0;

        for (let r = hdrRow + 1; r < grid.length; r++) {
          const row = grid[r] || [];
          const nm = String(row[nameCol] || "").trim();
          if (!nm || ["均值", "平均", "合计", "总计", "样例学生（请替换）"].includes(nm)) continue;
          const sp = paperCol >= 0 ? String(row[paperCol] || "") : "";
          if (sp.includes("期中")) {
            skippedMid++;
            continue;
          }
          const rawScores={};
          for(const [key,ci] of Object.entries(qColMap)){
            const raw=row[ci];
            if(raw==null||typeof raw==="boolean"||String(raw).trim()===""||!Number.isFinite(Number(raw)))continue;
            rawScores[key]=ScoreEngine.roundScore(Number(raw),2);
          }
          if(!Object.keys(rawScores).length)continue;
          const scores=BaofenStateModel.cleanStudent(paper,{scores:rawScores},null,true).scores;
          const key=signature(nm,scores,String(row[clsCol]||"").trim(),String(row[ctCol]||"").trim());
          if (seen.has(key)) {
            skippedDup++;
            continue;
          }
          seen.add(key);
          const cv = contractCol >= 0 ? row[contractCol] : null;
          const newRow = {
            id: uniqueId(pid + "_imp_"),
            paper_id: pid,
            name: nm,
            grade_level: "高三",
            class_name: clsCol >= 0 ? String(row[clsCol] || "").trim() : "",
            class_type: ctCol >= 0 ? String(row[ctCol] || "").trim() : "",
            source_paper: sp || paper.name,
            scores,
            contract_score: cv !== null && cv !== undefined && String(cv).trim() !== "" ? cv : null,
            note: `Excel导入(${file.name})`,
          };
          existing.push(newRow);
          newlyAdded.push(newRow);
          imported++;
        }

        if (mode === "replace") {
          if (!imported) throw new Error("未读取到有效成绩，已取消整班替换");
          await commitMutation({action: "import_students", paper_id: pid, students: existing, base_students:originalRows, base_questions:paper.questions, base_version: importVersion, score_schema:2});
        } else if (newlyAdded.length) {
          // Conflict-free atomic append: multiple teachers can Excel-import different classes simultaneously!
          await commitMutation({action: "append_students", paper_id: pid, students: newlyAdded, base_questions:paper.questions, score_schema:2});
          const actual=new Set(DB.students[pid].map(s=>s.id));
          imported=newlyAdded.filter(s=>actual.has(s.id)).length;
          skippedDup+=newlyAdded.length-imported;
        }
        return jsonResp({
          sheet: chosen,
          mode,
          imported,
          skipped_dup: skippedDup,
          skipped_midterm: skippedMid,
          matched_q_cols: Object.keys(qColMap).length,
          total_q_cols: paper.questions.length,
          cohort: getCachedCohort(paper, DB.students[pid], DB.rules),
        });
      }

      if (path === "/api/syllabuses" && method === "GET") return jsonResp({syllabuses:DB.syllabuses});
      if (path === "/api/syllabuses/preview" && method === "POST") {
        await refreshPreviewState();
        try {
          const sheets = Syllabus.parseWorkbook(await parseXlsxFile(init.body.get("file")));
          return jsonResp({syllabuses:sheets, state_version:DB.version});
        } catch(err) { return jsonResp({detail:"无法解析大纲：" + err.message},400); }
      }
      if (path === "/api/syllabuses" && method === "PUT") {
        const body=JSON.parse(init.body);
        await commitMutation({action:"upsert_syllabuses",syllabuses:body.syllabuses,base_version:body.base_version});
        return jsonResp({updated:body.syllabuses.length});
      }
      if (method === "GET" && path === "/api/export/syllabus-template") {
        const subject=u.searchParams.get("subject") || "物理";
        if (!Object.prototype.hasOwnProperty.call(DB.rules,subject)) return jsonResp({detail:"学科无效"},400);
        const sheet = PaperWorkbook.sheet("27寒_高三"+subject+"领航_大纲",Syllabus.templateGrid(subject),[17,36,18,62,5,5,38,5,22,15]);
        return new Response(WorkbookTools.buildXlsxBlob([sheet]));
      }
      if (method === "GET" && path === "/api/export/paper-import-template") {
        const subject = u.searchParams.get("subject") || "物理";
        if (!DB.rules[subject]) return jsonResp({detail:"学科无效"},400);
        return new Response(PaperWorkbook.template(subject, DB.papers));
      }
      if (method === "POST" && ["/api/papers/preview-import", "/api/papers/import-paper-excel"].includes(path)) {
        const fd = init.body;
        if (path.endsWith("preview-import")) await refreshPreviewState();
        const targetId = String(fd.get("target_id") || "");
        const target = targetId && DB.papers.find(p => p.id === targetId);
        if (targetId && !target) return jsonResp({detail:"未找到目标试卷"},404);
        const file = fd.get("file");
        let parsed;
        try { parsed = PaperWorkbook.parse(await parseXlsxFile(file)); }
        catch (err) { return jsonResp({detail:"无法解析试卷：" + err.message},400); }
        const aligned = target && BaofenStateModel.alignQuestions(target.questions, parsed.questions, parsed.has_stem, parsed.has_answer);
        if (path.endsWith("preview-import")) return jsonResp({...parsed, mapping:aligned?.mapping, student_count: (DB.students[targetId] || []).length, state_version:DB.version});
        const name = String(fd.get("name") || "").trim(), subject = fd.get("subject");
        const mode = fd.get("mode") || "new";
        if (!name || !Object.hasOwn(DB.rules,subject) || !["new","update","copy"].includes(mode)) return jsonResp({detail:"试卷名称、模式或学科无效"},400);
        if (mode !== "new" && (!target || target.subject !== subject)) return jsonResp({detail:"新版试卷必须属于原学科"},400);
        const base = mode === "new" ? {} : {base_version:Number(fd.get("base_version"))};
        const qs = mode === "copy" ? aligned.questions : parsed.questions;
        const pid = mode === "update" ? targetId : uniqueId("import_");
        const paper = {id:pid,name,subject,category:fd.get("category") || "autumn",term:fd.get("term") || "2026年12月保分卷",
          full_mark:Math.round(qs.reduce((n,q)=>n+q.score,0)*100)/100, source_file:file.name, description:"由《"+file.name+"》导入，共 "+qs.length+" 题。",questions:qs};
        if (mode !== "update") paper.created_at = new Date().toISOString();
        else if (target.created_at) paper.created_at = target.created_at;
        await commitMutation(mode === "update" ? {action:"replace_paper",paper_id:pid,paper,has_stem:parsed.has_stem,has_answer:parsed.has_answer,...base}
          : {action:"add_paper",paper,...base});
        return jsonResp({paper:DB.papers.find(p=>p.id===pid),mapping:aligned?.mapping, imported_questions:qs.length});
      }

      if (method === "POST" && path === "/api/calculate/preview") {
        const body = JSON.parse(init.body);
        const paper = DB.papers.find(p => p.id === body.paper_id);
        if (!paper) return jsonResp({detail: "试卷不存在"}, 404);
        if (body.rules != null) BaofenStateModel.validateRuleChange(body.rules, DB.rules);
        return jsonResp(calculateStudent(paper, body.scores || {}, body.rules || DB.rules, body.contract_score));
      }

      // POST /api/sandbox/evaluate
      if (method === "POST" && path === "/api/sandbox/evaluate") {
        const body = JSON.parse(init.body);
        BaofenStateModel.validateRuleChange(body.rules, DB.rules);
        if (body.paper_id) {
          const p = DB.papers.find((x) => x.id === body.paper_id);
          return jsonResp(evaluateCohort(p, DB.students[p.id] || [], body.rules));
        }
        return jsonResp({
          summer_validation: DB.papers.filter((p) => p.category === "summer").map((p) => evaluateCohort(p, DB.students[p.id] || [], body.rules)),
        });
      }

      // PUT /api/rules/lock
      if (method === "PUT" && path === "/api/rules/lock") {
        const body = JSON.parse(init.body || "{}");
        await commitMutation({action: "set_leader_lock", locked: Boolean(body.locked), leader_code: body.leader_code || "", ...versionGuard});
        return jsonResp({ status: "ok", leader_locked: Boolean(DB.leader_locked) });
      }

      // PUT /api/rules
      if (method === "PUT" && path === "/api/rules") {
        const leaderCode = decodeURIComponent(new Headers(init.headers || {}).get("X-Leader-Code") || "");
        await commitMutation({action: "update_rules", base_rules:STATE.bootstrap?.rules, rules: JSON.parse(init.body), leader_code: leaderCode, ...versionGuard});
        return jsonResp({ status: "ok", rules: DB.rules });
      }

      // POST /api/rules/reset
      if (method === "POST" && path === "/api/rules/reset") {
        const leaderCode = decodeURIComponent(new Headers(init.headers || {}).get("X-Leader-Code") || "");
        await commitMutation({action: "update_rules", rules: {...deepClone(DEFAULT_RULES), "语文":DB.rules["语文"]}, leader_code: leaderCode, ...versionGuard});
        return jsonResp({ status: "ok", rules: DB.rules });
      }

      if (path === "/api/share-plan") {
        return jsonResp({detail:"本地文件请导出独立家长报告；登录教师工作台后可生成分享链接"},409);
      }

      // Middle-Platform Sync Config & Lookup (offline & EdgeOne UI parity)
      if (path === "/api/middle-platform/config" && method === "GET") {
        if (hosted) return origFetch("/api/middle-platform-sync?op=config",{cache:"no-store"});
        return jsonResp({
          ok: true,
          config: DB.mp_config || BaofenStateModel.defaultMpConfig(),
          recent_logs: (DB.mp_sync_logs || []).slice(0, 30),
        });
      }
      if (path === "/api/middle-platform/config" && method === "PUT") {
        if (hosted) return origFetch("/api/middle-platform-sync?op=config",init);
        const body = JSON.parse(init.body || "{}");
        const leaderCode = "";
        await commitMutation({action: "set_mp_config", config: body, leader_code: leaderCode, ...versionGuard});
        return jsonResp({ok: true, config: DB.mp_config || BaofenStateModel.defaultMpConfig()});
      }
      if (path === "/api/middle-platform/lookup" && method === "GET") {
        if (hosted) return origFetch("/api/middle-platform-sync?op=lookup&"+u.searchParams.toString(),{cache:"no-store"});
        const wo = (u.searchParams.get("workOrderId") || "").trim();
        const sno = (u.searchParams.get("studentNo") || "").trim();
        const mpPid = (u.searchParams.get("paperId") || "").trim();
        if (!wo && !sno) return jsonResp({detail:"请提供工单号或学号"},400);
        let match=null;
        for (const p of DB.papers) {
          for (const student of DB.students[p.id] || []) {
            if (!student.mp_work_order_id || (mpPid && ![p.id,p.middle_platform_paper_id,student.mp_paper_id].includes(mpPid))) continue;
            if ((wo && student.mp_work_order_id!==wo) || (sno && student.student_no!==sno)) continue;
            if (match) return jsonResp({detail:"有多条记录，请按工单号或试卷筛选"},409);
            match={ok:true,found:true,paper_id:p.id,paper_name:p.name,subject:p.subject,student_id:student.id,work_order_id:student.mp_work_order_id};
          }
        }
        return jsonResp(match || {ok:true,found:false});
      }

      // GET /api/tags/{subject}
      m = path.match(/^\/api\/tags\/([^/]+)$/);
      if (method === "GET" && m) {
        const subj = decodeURIComponent(m[1]);
        const kw = (u.searchParams.get("q") || "").trim().toLowerCase();
        const limit = parseInt(u.searchParams.get("limit") || "40", 10);
        const all = TAGS[subj] || [];
        const matched = kw ? all.filter((t) => t.label.toLowerCase().includes(kw) || t.l1.toLowerCase().includes(kw)) : all;
        return jsonResp({ subject: subj, total: matched.length, items: matched.slice(0, limit) });
      }

      return jsonResp({ detail: "未知接口: " + path }, 404);
    } catch (err) {
      return jsonResp({detail: err.message || String(err)}, err.status || 500);
    }
  };
})();
