"""
家辉私塾高三保分智能测算系统 · FastAPI 后端服务
提供试卷管理、Excel批量导入与去重、手动逐题录分、AI保分实时计算、
暑期合同对比验证、规则调参沙盒、官方四级标签检索以及带公式 Excel 导出。
"""
import asyncio
import contextvars
from concurrent.futures import ThreadPoolExecutor
import ipaddress
import hmac
import math
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone

import copy
import io
import json
import os
import re
import time
from typing import Dict, List, Any, Optional
from urllib.parse import quote, urlsplit

import syllabus_data
import question_tree
import paper_io
import middle_platform_integration as mp_sync
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Query, Request
from fastapi.responses import FileResponse, StreamingResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from engine import (
    DEFAULT_RULES,
    ERMO_REFERENCE_RULES,
    RULES_CALIBRATION_VERSION,
    migrate_calibrated_rules,
    DIFFICULTY_LEVELS,
    calculate_student,
    question_score,
    round_score,
    evaluate_cohort,
    normalize_tier,
    tier_full_label,
)
from excel_builder import (
    build_paper_analysis_workbook,
    build_summer_validation_workbook,
    build_cc_cr_export_workbook,
    workbook_to_bytes, excel_input,
    FILL_TITLE,
    FILL_HEADER,
    FILL_INPUT,
    FONT_TITLE,
    FONT_HEADER,
    FONT_BODY,
    BORDER_ALL,
    ALIGN_CENTER,
    ALIGN_LEFT,
)

APP_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(APP_DIR, "data")
STATIC_DIR = os.path.join(APP_DIR, "static")

app = FastAPI(title="家辉高中私塾 · 高三保分智能测算系统", version="3.7.0", docs_url=None, redoc_url=None, openapi_url=None)
RUNTIME_DIR = os.environ.get("JHSS_RUNTIME_DIR") or DATA_DIR


# ---------------------------------------------------------------------------
# JSON Persistence Helpers
# ---------------------------------------------------------------------------
# A request operates on one snapshot. SQLite serializes writers across workers and
# commits papers, students, rules and protection together, leaving V1 JSON intact.
_workspace = contextvars.ContextVar("workspace", default=None)
# A waiting SQLite writer must not consume the only executor slot available to commit the lock owner.
_sqlite_commits = ThreadPoolExecutor(max_workers=1, thread_name_prefix="workspace-commit")
_SUBJECTS = ("语文", "数学", "英语", "物理", "化学")
_OFFICIAL = ({f"summer_2026_{s}" for s in ("physics", "math", "chem", "chinese", "english")} |
             {f"autumn_2026_12_{s}_{n}" for s in ("physics", "math", "chem", "chinese") for n in (1, 2)})


def _read_json(name: str):
    with open(os.path.join(DATA_DIR, name), encoding="utf-8") as f:
        return json.load(f)


def _calibrate_once(state):
    version = state.get("rules_calibration_version")
    state["rules"] = migrate_calibrated_rules(state["rules"], version)
    state["rules_calibration_version"] = RULES_CALIBRATION_VERSION


def _initial_state():
    papers = _read_json("papers.json")
    students = {p["id"]: [] for p in papers}
    try:
        students.update(_read_json("students.json"))
    except FileNotFoundError:
        pass
    state = {"papers": papers, "students": students,
            "rules": _read_json("rules.json"), "version": 1, "syllabuses":_read_json("syllabuses.json")}
    mp_sync.ensure_mp_state(state)
    _calibrate_once(state)
    return state


def _open_snapshot(write):
    if write:
        os.makedirs(RUNTIME_DIR, mode=0o700, exist_ok=True)
    path = os.path.join(RUNTIME_DIR, "workspace-v2.sqlite3")
    if not write and not os.path.exists(path):
        return None, _initial_state()
    db = sqlite3.connect(path, timeout=10, check_same_thread=False)
    try:
        if write:
            db.execute("BEGIN IMMEDIATE")
            db.execute("CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY, payload TEXT NOT NULL)")
        table = db.execute("SELECT name FROM sqlite_master WHERE name='workspace'").fetchone()
        row = table and db.execute("SELECT payload FROM workspace WHERE id=1").fetchone()
        state = json.loads(row[0]) if row else _initial_state()
        if state.get("rules_calibration_version") != RULES_CALIBRATION_VERSION:
            if not write:
                db.execute("BEGIN IMMEDIATE")
                state = json.loads(db.execute("SELECT payload FROM workspace WHERE id=1").fetchone()[0])
            if state.get("rules_calibration_version") != RULES_CALIBRATION_VERSION:
                _calibrate_once(state)
                state["version"] = state.get("version", 1) + 1
                db.execute("UPDATE workspace SET payload=? WHERE id=1", (json.dumps(state, ensure_ascii=False, allow_nan=False),))
            db.commit()
            if write:
                db.execute("BEGIN IMMEDIATE")
                state = json.loads(db.execute("SELECT payload FROM workspace WHERE id=1").fetchone()[0])
        if "syllabuses" not in state:
            state["syllabuses"] = _read_json("syllabuses.json")
        if any(p["id"]=="summer_2026_english" and not p.get("sub_questions_version") for p in state["papers"]):
            question_tree.migrate_english(state["papers"], _read_json("papers.json"))
        return db, state
    except Exception:
        db.close()
        raise


_PUBLIC_ASSETS = {"/static/share-view.css", "/static/share-view.js", "/static/share-boot.js",
                  "/static/parent-copy.js", "/static/plan-print.js", "/static/pdf-export.js", "/static/logo-dark.png"}
_WEBHOOK = {"/api/middle-platform/work-order-graded", "/api/middle-platform/work-orders/batch"}
_ADMIN_OPS = {("/api/middle-platform/config", "PUT"), ("/api/rules","PUT"),
              ("/api/rules/lock","PUT"), ("/api/rules/reset","POST"), ("/api/syllabuses","PUT")}


def _demo(request):
    if os.environ.get("JHSS_LOCAL_DEMO") != "1" or not request.client:
        return False
    def loopback(host):
        if host in {"localhost","testclient","testserver"}:
            return True
        try:
            return ipaddress.ip_address(host).is_loopback
        except (TypeError,ValueError):
            return False
    return loopback(request.client.host) and loopback(request.url.hostname)


def _staff(request):
    secret = os.environ.get("JHSS_STAFF_PROXY_SECRET","")
    return _demo(request) or bool(secret and hmac.compare_digest(
        secret.encode(), request.headers.get("X-JHSS-Staff-Key","").encode()))


def _admin(request):
    return _demo(request) or (_staff(request) and request.headers.get("X-JHSS-Staff-Role") == "admin")


def _answer_error(status, detail):
    return JSONResponse({"detail":detail}, status_code=status, headers={"Cache-Control":"no-store"})


async def _bounded_body(request, limit):
    chunks=bytearray()
    async for chunk in request.stream():
        if len(chunks) + len(chunk) > limit:
            raise ValueError("请求体积超限")
        chunks.extend(chunk)
    # Starlette BaseHTTPMiddleware forwards cached bytes to FastAPI's parser.
    request._body = bytes(chunks)
    return request._body


def _commit_snapshot(db,state):
    state["version"] += 1
    serialized = json.dumps(state,ensure_ascii=False,separators=(",",":"),allow_nan=False)
    db.execute("INSERT OR REPLACE INTO workspace VALUES(1, ?)",(serialized,))
    db.commit()


@app.middleware("http")
async def workspace_transaction(request, call_next):
    path, method = request.scope.get("path",request.url.path), request.method
    root = request.scope.get("root_path","").rstrip("/")
    if root and path.startswith(root + "/"):
        path=path[len(root):]
    public = method in {"GET","HEAD"} and (path in _PUBLIC_ASSETS or path in {"/api/share-plan","/healthz","/share","/share.html"} or (path == "/" and "share" in request.query_params))
    if path in _WEBHOOK and method == "POST":
        try:
            raw = await _bounded_body(request,2_000_000)
        except ValueError as exc:
            return _answer_error(413,str(exc))
        ok, mode = mp_sync.verify_webhook_auth(dict(request.headers),raw)
        if not ok:
            return _answer_error(503 if mode=="AUTH_NOT_CONFIGURED" else 401,mode)
        request.state.sync_auth = mode
    elif not public:
        if not _staff(request):
            return _answer_error(401,"需要教师网关认证")
        question_edit = re.fullmatch(r"/api/papers/([^/]+)/questions",path)
        official_edit = method == "PUT" and question_edit and question_edit[1] in _OFFICIAL
        if (path.startswith("/api/management/") or (path,method) in _ADMIN_OPS or official_edit) and not _admin(request):
            return _answer_error(403,"需要管理员权限")
    if path == "/api/share-plan" and method == "POST":
        try:
            await _bounded_body(request,260_000)
        except ValueError as exc:
            return _answer_error(413,str(exc))
    if not path.startswith("/api/") or path == "/api/share-plan":
        response = await call_next(request)
    else:
        write = method in {"PATCH","DELETE","PUT","POST"} and path not in {"/api/calculate/preview","/api/sandbox/evaluate","/api/papers/preview-import","/api/syllabuses/preview"}
        try:
            db,state = await asyncio.to_thread(_open_snapshot,write)
        except sqlite3.OperationalError:
            return _answer_error(503,"工作区暂不可用，请稍后重试")
        initial = json.dumps(state,ensure_ascii=False,sort_keys=True) if write and path in _WEBHOOK else None
        token = _workspace.set(state)
        try:
            response = await call_next(request)
            if write and response.status_code < 300 and (initial is None or initial != json.dumps(state,ensure_ascii=False,sort_keys=True)):
                await asyncio.get_running_loop().run_in_executor(_sqlite_commits,_commit_snapshot,db,state)
        finally:
            _workspace.reset(token)
            if db is not None:
                db.close()
    if path.startswith("/api/") or public:
        response.headers["Cache-Control"] = "no-store"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Content-Type-Options"] = "nosniff"
    return response


def _state():
    return _workspace.get() or _initial_state()


def load_papers():
    return _state()["papers"]


def save_papers(papers):
    _state()["papers"] = papers


def load_rules():
    return _state()["rules"]


def save_rules(rules):
    _state()["rules"] = rules


def load_students():
    return _state()["students"]


def save_students(students):
    _state()["students"] = students


def load_tags():
    return _read_json("tags.json")


def _require(value, message, status=400):
    if not value:
        raise HTTPException(status_code=status, detail=message)


def _version(request):
    expected = request.headers.get("X-Baofen-Version")
    if expected is not None:
        _require(expected == str(_state()["version"]), "数据已更新，请刷新后重新确认", 409)


def _number(value):
    return type(value) in (int, float) and math.isfinite(value)


_RESERVED = {"__proto__", "constructor", "toString", "valueOf", "hasOwnProperty", "isPrototypeOf",
             "propertyIsEnumerable", "toLocaleString", "__defineGetter__", "__defineSetter__", "__lookupGetter__", "__lookupSetter__"}


def _identifier(value):
    return isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9_-]+", value) and value not in _RESERVED


def _score_entry(key, value):
    if not isinstance(key, str) or not key.strip() or key in _RESERVED:
        return False
    if value is None or isinstance(value, str) and not value.strip():
        return True
    try:
        number = float(value)
        return not isinstance(value, bool) and math.isfinite(number) and number >= 0
    except (TypeError, ValueError, OverflowError):
        return False


def _text(value):
    return isinstance(value, str) and bool(value.strip())


def _validate_rules(rules):
    for subject in _SUBJECTS:
        rule = rules.get(subject, {}) if isinstance(rules, dict) else {}
        _require(isinstance(rule, dict) and _number(rule.get("full_mark")) and isinstance(rule.get("bands"), list)
                 and rule["bands"], "缺少有效的五科分档规则")
        _require(rule.get("min_guarantee_score") is None or _number(rule["min_guarantee_score"]), "保分准入线必须是有效数字")
        lower = -math.inf
        for i, band in enumerate(rule["bands"]):
            _require(isinstance(band, dict) and _text(band.get("label")) and "max" in band, "分档区间无效")
            limit = band["max"]
            _require(limit is None if i == len(rule["bands"]) - 1 else _number(limit) and limit > lower, "分档区间无效")
            lower = limit
            rates = band.get("rates")
            _require(isinstance(rates, dict) and all(_number(rates.get(t)) and 0 <= rates[t] <= 1 for t in "①②③④"), "四档回收比例应在 0 到 1 之间")
        if subject in ("物理", "化学"):
            grades = rule.get("grades")
            expected = ("A", "B+", "B", "B-", "不保分")
            _require(rule.get("has_grade") is True and isinstance(grades, list) and len(grades) == 5
                     and all(isinstance(grades[i], dict) and grades[i].get("grade") == expected[i] for i in range(5)), "物理和化学等第线不完整")
            prev = 101
            for i in range(4):
                mn = grades[i].get("min")
                _require(_number(mn) and 1 <= mn <= 100 and mn < prev, "等第分数线须严格递减且在 1 至 100 之间")
                prev = mn
            _require(grades[4].get("min") is None, "末档不保分线必须为空")


def _validate_rule_change(rules):
    _validate_rules(rules)


def _validate_tree(questions, subject):
    _require(questions and all(isinstance(q,dict) and _identifier(q.get("id")) and _number(q.get("score"))
                               and q["score"] >= 0 for q in questions) and len({q["id"] for q in questions})==len(questions), "父题标识重复或满分无效")
    if not any("sub_questions" in q for q in questions):
        return
    try:
        question_tree.validate(questions, {item["label"] for item in load_tags().get(subject,[])})
    except (ValueError,TypeError,KeyError) as err:
        raise HTTPException(400,detail=str(err))


def _validate_backup(backup):
    _require(isinstance(backup, dict) and backup.get("format") == "jhss-baofen" and backup.get("schema") == 2, "不支持的备份格式")
    db = backup.get("db")
    _require(isinstance(db, dict) and isinstance(db.get("papers"), list) and isinstance(db.get("students"), dict), "备份需要包含试卷、学生及规则")
    _validate_rules(db.get("rules"))
    ids = set()
    for p in db["papers"]:
        _require(isinstance(p, dict) and _identifier(p.get("id")) and p["id"] not in ids and _text(p.get("name"))
                 and p.get("subject") in _SUBJECTS and isinstance(p.get("questions"), list) and p["questions"], "试卷信息无效")
        pid = p["id"]
        ids.add(pid)
        total = 0
        qids = set()
        for q in p["questions"]:
            _require(isinstance(q, dict) and _identifier(q.get("id")) and q["id"] not in qids and type(q.get("index")) is int
                     and q["index"] > 0 and _number(q.get("score")) and q["score"] >= 0 and q.get("difficulty") in ("①", "②", "③", "④")
                     and all(isinstance(q.get(k), str) for k in ("section", "qno", "tag")), "题目标识、标签、难度或分值无效")
            qids.add(q["id"])
            total += q["score"]
        _validate_tree(p["questions"],p["subject"])
        _require(_number(p.get("full_mark")) and abs(p["full_mark"] - total) < 0.011, "试卷满分与题目分值之和不一致")
        records = db["students"].get(pid)
        _require(isinstance(records, list), "学生名单格式无效")
        sids = set()
        for s in records:
            _require(isinstance(s, dict) and _identifier(s.get("id")) and s["id"] not in sids and s.get("paper_id") == pid and _text(s.get("name"))
                     and isinstance(s.get("scores"), dict) and all(_score_entry(k, n) for k, n in s["scores"].items())
                     and (s.get("contract_score") is None or isinstance(s["contract_score"], str) or _number(s["contract_score"])), "学生姓名、标识或成绩无效")
            history=s.get("sub_score_history")
            if history is not None:
                _require(isinstance(history,dict) and all(_identifier(k) and isinstance(h,dict) and _number(h.get("total")) and h["total"]>=0
                    and ("parent_raw" not in h or _number(h["parent_raw"]) and h["parent_raw"]>=0)
                    and isinstance(h.get("items"),list) and all(isinstance(c,dict) and _identifier(c.get("id")) and _text(c.get("qno"))
                    and _number(c.get("value")) and c["value"]>=0 for c in h["items"]) for k,h in history.items()), "已收拢的子分历史无效")
            sids.add(s["id"])
    _require(_OFFICIAL <= ids and set(db["students"]) == ids, "备份必须包含全部内置卷并正确对应学生名单")
    data = {k: db[k] for k in ("papers", "rules", "students")}
    if "rules_calibration_version" in db:
        _require(type(db["rules_calibration_version"]) is int and db["rules_calibration_version"] in (1, RULES_CALIBRATION_VERSION), "不支持的系数迁移标记")
        data["rules_calibration_version"] = db["rules_calibration_version"]
    _calibrate_once(data)
    if "syllabuses" in db:
        data["syllabuses"] = _validate_syllabuses(db["syllabuses"])
    if "mp_config" in db:
        try:
            data["mp_config"] = mp_sync.validate_mp_config_patch(mp_sync.DEFAULT_MP_CONFIG,db["mp_config"])
        except (AttributeError,TypeError,ValueError) as e:
            raise HTTPException(400, detail="无效的中台配置") from e
    return data


@app.get("/api/management/backup")
def api_backup():
    db = _state()
    mp_sync.ensure_mp_state(db)
    return {"format": "jhss-baofen", "schema": 2, "exported_at": datetime.now(timezone.utc).isoformat(),
            "db": {k: db[k] for k in ("papers", "rules", "students", "syllabuses", "rules_calibration_version", "mp_config")}}


@app.post("/api/management/restore")
def api_restore(payload: Dict[str, Any], request: Request):
    _require(type(payload.get("base_version")) is int and payload["base_version"] == _state()["version"], "数据已更新，请刷新后重新确认", 409)
    restored = _validate_backup(payload.get("backup"))
    question_tree.migrate_english(restored["papers"], _read_json("papers.json"))
    _state().update(restored)
    return {"ok": True}


@app.patch("/api/papers/{paper_id}")
def api_rename_paper(paper_id: str, payload: Dict[str, Any], request: Request):
    paper = get_paper_or_404(paper_id)
    _version(request)
    _require(paper_id not in _OFFICIAL, "内置试卷受保护", 403)
    _require(_text(payload.get("name")), "试卷名称不能为空")
    paper["name"] = payload["name"].strip()
    return {"ok": True}


@app.delete("/api/papers/{paper_id}")
def api_delete_paper(paper_id: str, request: Request):
    get_paper_or_404(paper_id)
    _version(request)
    _require(paper_id not in _OFFICIAL, "内置试卷受保护", 403)
    save_papers([p for p in load_papers() if p["id"] != paper_id])
    load_students().pop(paper_id, None)
    return {"ok": True}


def get_paper_or_404(paper_id: str) -> Dict[str, Any]:
    for p in load_papers():
        if p["id"] == paper_id:
            return p
    raise HTTPException(status_code=404, detail=f"未找到试卷: {paper_id}")


# ---------------------------------------------------------------------------
# Pydantic Models
# ---------------------------------------------------------------------------
class StudentUpsert(BaseModel):
    id: Optional[str] = None
    name: str
    class_type: str = ""
    class_name: str = ""
    contract_score: Any = None
    confirmed_target: Any = None
    scores: Dict[str, Any]
    score_schema: Optional[int] = None
    base_student: Optional[Dict[str, Any]] = None
    base_questions: Optional[List[Dict[str, Any]]] = None
    note: str = ""


class QuestionItem(BaseModel):
    id: str
    index: int
    section: str
    module: Optional[str] = None
    qno: str
    score_col: Optional[str] = None
    tag: str
    score: float
    difficulty: str
    answer: str = ""
    stem: str = ""
    detail: Optional[str] = None
    full_stem: Optional[str] = None
    exam_qno: Optional[str] = None
    sub_questions: Optional[List[Dict[str, Any]]] = None


class QuestionsUpdate(BaseModel):
    questions: List[QuestionItem]
    base_questions: Optional[List[Dict[str, Any]]] = None


class NewPaperRequest(BaseModel):
    name: str
    subject: str
    category: str = "autumn"
    term: str = "2026年12月保分卷"
    description: str = ""
    questions: List[QuestionItem]


class SandboxRequest(BaseModel):
    rules: Dict[str, Any]
    paper_id: Optional[str] = None


class PreviewCalcRequest(BaseModel):
    paper_id: str
    scores: Dict[str, Any]
    contract_score: Any = None
    rules: Optional[Dict[str, Any]] = None


# ---------------------------------------------------------------------------
# Core API Routes
# ---------------------------------------------------------------------------
@app.get("/api/bootstrap")
def api_bootstrap():
    papers = load_papers()
    rules = load_rules()
    students_map = load_students()

    paper_summaries = []
    summer_validation = []
    for p in papers:
        stus = students_map.get(p["id"], [])
        ev = evaluate_cohort(p, stus, rules)
        tier_full = {c: round(sum(float(x["score"]) for q in p["questions"] for x in (q.get("sub_questions") or [q]) if normalize_tier(x["difficulty"]) == c), 2) for c in ("①", "②", "③", "④")}
        summary = {
            "id": p["id"],
            "name": p["name"],
            "built_in": p["id"] in _OFFICIAL,
            "created_at": p.get("created_at"),
            "category": p.get("category", "summer"),
            "term": p.get("term", ""),
            "sync_month": p.get("sync_month"),
            "source": p.get("source"),
            "middle_platform_paper_id": p.get("middle_platform_paper_id"),
            "subject": p["subject"],
            "full_mark": p["full_mark"],
            "final_full_mark": ev.get("final_full_mark", p["full_mark"]),
            "question_count": len(p["questions"]),
            "description": p.get("description", ""),
            "tier_full": tier_full,
            "student_count": ev["student_count"],
            "avg_current": ev["avg_current"],
            "avg_recovered": ev["avg_recovered"],
            "avg_listening": ev.get("avg_listening", 0.0),
            "avg_final": ev["avg_final"],
            "avg_gain": ev["avg_gain"],
            "grade_distribution": ev["grade_distribution"],
            "band_distribution": ev["band_distribution"],
            "contract_summary": ev["contract_summary"],
        }
        paper_summaries.append(summary)
        if p.get("category") == "summer":
            summer_validation.append({**summary, "results": ev["results"]})

    mp_cfg, mp_logs = mp_sync.ensure_mp_state(_state())
    return {
        "papers": paper_summaries,
        "protected": False,
        "leader_locked": bool(_state().get("leader_locked")),
        "state_version": _state()["version"],
        "syllabuses": _state()["syllabuses"],
        "storage": "server",
        "rules": rules,
        "default_rules": DEFAULT_RULES,
        "ermo_reference_rules": ERMO_REFERENCE_RULES,
        "difficulty_levels": DIFFICULTY_LEVELS,
        "summer_validation": summer_validation,
        "mp_config": mp_cfg,
        "mp_sync_logs": mp_sync.safe_logs(mp_logs[:20]),
    }


@app.get("/api/papers/{paper_id}")
def api_get_paper(paper_id: str):
    paper = get_paper_or_404(paper_id)
    rules = load_rules()
    students = load_students().get(paper_id, [])
    cohort = evaluate_cohort(paper, students, rules)
    return {
        "state_version": _state()["version"],
        "paper": paper,
        "students": students,
        "cohort": cohort,
    }


@app.put("/api/papers/{paper_id}/questions")
def api_update_questions(paper_id: str, payload: QuestionsUpdate):
    papers = load_papers()
    target_idx = None
    for i, p in enumerate(papers):
        if p["id"] == paper_id:
            target_idx = i
            break
    if target_idx is None:
        raise HTTPException(status_code=404, detail="试卷不存在")

    new_qs = []
    for idx, item in enumerate(payload.questions, 1):
        d = item.dict(exclude_none=True)
        d["index"] = idx
        d["difficulty"] = normalize_tier(d["difficulty"])
        d["module"] = d.get("module") or d["section"]
        d["score_col"] = d.get("score_col") or f"第{idx}题"
        new_qs.append(d)

    old=papers[target_idx]["questions"]
    _require(payload.base_questions is None or payload.base_questions == old, "试卷细目已由其他老师修改。当前草稿已保留，请核对最新细目后再保存", 409)
    question_tree.attach_children(old,new_qs)
    _validate_tree(new_qs,papers[target_idx]["subject"])
    old_ids={q["id"]:i for i,q in enumerate(old)}
    matched={j:old_ids[q["id"]] for j,q in enumerate(new_qs) if q["id"] in old_ids}
    load_students()[paper_id]=question_tree.remap_students(load_students().get(paper_id, []), old, new_qs, matched)
    papers[target_idx]["questions"] = new_qs
    papers[target_idx]["full_mark"] = round(sum(float(x["score"]) for x in new_qs), 2)
    save_papers(papers)

    rules = load_rules()
    students = load_students().get(paper_id, [])
    cohort = evaluate_cohort(papers[target_idx], students, rules)
    return {"paper": papers[target_idx], "cohort": cohort}


@app.post("/api/papers")
def api_create_paper(payload: NewPaperRequest):
    papers = load_papers()
    pid = "custom_" + secrets.token_hex(12)
    new_qs = []
    for idx, item in enumerate(payload.questions, 1):
        d = item.dict(exclude_none=True)
        d["id"] = f"q{idx}"
        d["index"] = idx
        d["difficulty"] = normalize_tier(d["difficulty"])
        d["module"] = d.get("module") or d["section"]
        d["score_col"] = d.get("score_col") or f"第{idx}题"
        new_qs.append(d)
    if not new_qs:
        raise HTTPException(status_code=400, detail="至少需要包含 1 道题目")

    paper = {
        "id": pid,
        "name": payload.name.strip(),
        "created_at": datetime.now(timezone.utc).isoformat(),
        "category": payload.category,
        "term": payload.term,
        "subject": payload.subject,
        "full_mark": round(sum(float(x["score"]) for x in new_qs), 2),
        "source_file": "网页端新建/导入配置",
        "description": payload.description or f"{payload.term} {payload.subject} 保分测评卷",
        "questions": new_qs,
    }
    _validate_tree(new_qs,paper["subject"])
    papers.append(paper)
    save_papers(papers)

    stus = load_students()
    stus[pid] = []
    save_students(stus)
    return {"paper": paper}


def _syllabus_key(item):
    return tuple(item[k] for k in ("subject","grade","tier","term"))


def _validate_syllabuses(items):
    _require(isinstance(items, list) and items, "大纲列表为空或格式无效")
    seen = set()
    for x in items:
        _require(isinstance(x, dict) and x.get("subject") in _SUBJECTS and x.get("grade") in ("高一","高二","高三")
                 and x.get("tier") in ("卓越","领航","腾飞","乘风") and x.get("term") in ("2027 寒","2027 春")
                 and x.get("source") in ("official_excel","builtin_preset") and _text(x.get("sheet_name")) and _text(x.get("title"))
                 and all(isinstance(x.get(k),dict) for k in ("basic","profile","pathway"))
                 and isinstance(x.get("stages"), list) and all(isinstance(st, dict) and all(isinstance(st.get(k), str) for k in ("name","range","goal")) for st in x["stages"])
                 and isinstance(x.get("lessons"), list) and x["lessons"], "大纲学科、学段、班型、学期或阶段资料无效")
        ids = set()
        for lesson in x["lessons"]:
            _require(isinstance(lesson, dict) and type(lesson.get("number")) is int and lesson["number"] > 0 and lesson["number"] not in ids
                     and _text(lesson.get("title")) and isinstance(lesson.get("goals"),list) and all(isinstance(g,str) for g in lesson["goals"])
                     and all(isinstance(lesson.get(k),str) for k in ("label","textbook","stage","trial")), "大纲课次资料无效")
            ids.add(lesson["number"])
        key = _syllabus_key(x)
        _require(key not in seen, "大纲中有重复的学科、学段、班型和学期")
        seen.add(key)
    return items


@app.get("/api/syllabuses")
def api_syllabuses():
    return {"syllabuses":_state()["syllabuses"]}


@app.get("/api/export/syllabus-template")
def api_syllabus_template(subject: str = "物理"):
    _require(subject in _SUBJECTS, "学科无效")
    wb = paper_io.styled_sheet(f"27寒_高三{subject}领航_大纲", syllabus_data.template_grid(subject), [17,36,18,62,5,5,38,5,22,15])
    return _excel_response(workbook_to_bytes(wb), f"{subject}_寒春教学大纲模板.xlsx")


@app.post("/api/syllabuses/preview")
async def api_preview_syllabus(file: UploadFile = File(...)):
    try:
        items = syllabus_data.parse_workbook(io.BytesIO(await file.read()))
    except Exception as e:
        raise HTTPException(400, detail=f"无法解析大纲：{e}")
    return {"syllabuses":_validate_syllabuses(items), "state_version":_state()["version"]}


@app.put("/api/syllabuses")
def api_update_syllabus(payload: Dict[str,Any]):
    _require(type(payload.get("base_version")) is int and payload["base_version"] == _state()["version"], "数据已变化，请重新预览后再确认", 409)
    items = _validate_syllabuses(payload.get("syllabuses"))
    merged = {_syllabus_key(x): x for x in _state()["syllabuses"]}
    merged.update({_syllabus_key(x): x for x in items})
    _state()["syllabuses"] = list(merged.values())
    return {"updated":len(items)}


@app.get("/api/export/paper-import-template")
def api_paper_template(subject: str = "物理"):
    _require(subject in _SUBJECTS, "学科无效")
    return _excel_response(workbook_to_bytes(paper_io.paper_template(subject, excel_input(load_papers()))), f"{subject}_标准保分卷导入模板.xlsx")


async def _paper_upload(file):
    try:
        return paper_io.parse_workbook(io.BytesIO(await file.read()))
    except Exception as e:
        raise HTTPException(400, detail=f"无法解析试卷：{e}")


@app.post("/api/papers/preview-import")
async def api_preview_import(file: UploadFile = File(...), target_id: str = Form("")):
    result = await _paper_upload(file)
    if target_id:
        target = get_paper_or_404(target_id)
        result["mapping"] = paper_io.align_questions(target["questions"], result["questions"], result["has_stem"], result["has_answer"])[2]
    return {**result, "student_count":len(load_students().get(target_id, [])), "state_version": _state()["version"]}


@app.post("/api/papers/import-paper-excel")
async def api_import_paper_excel(request: Request, file: UploadFile = File(...), name: str = Form(...), subject: str = Form(...),
                                 category: str = Form("autumn"), term: str = Form("2026年12月保分卷"),
                                 mode: str = Form("new"), target_id: str = Form(""), base_version: Optional[int] = Form(None)):
    if mode=="update" and target_id in _OFFICIAL:
        _require(_admin(request),"修改内置卷需要管理员权限",403)
    _require(subject in _SUBJECTS and _text(name) and mode in ("new","update","copy"), "试卷名称、模式或学科无效")
    parsed = await _paper_upload(file)
    old = get_paper_or_404(target_id) if mode != "new" else None
    qs = parsed["questions"]
    mapping = None
    if old:
        _require(old["subject"] == subject, "新版试卷必须属于原学科")
        _require(base_version == _state()["version"], "数据已变化，请重新预览后再确认", 409)
        _require(mode != "update" or target_id not in _OFFICIAL, "内置试卷请另存为新版", 403)
        qs, matched, mapping = paper_io.align_questions(old["questions"], qs, parsed["has_stem"], parsed["has_answer"])
        if mode == "update":
            _validate_tree(qs,subject)
            load_students()[target_id] = paper_io.update_students(load_students().get(target_id, []), old["questions"], qs, matched)
    pid = target_id if mode == "update" else "import_" + secrets.token_hex(12)
    paper = dict(id=pid, name=name.strip(), category=category, term=term, subject=subject, full_mark=round(sum(q["score"] for q in qs),2),
                 source_file=file.filename or "Excel", description=f"由《{file.filename or 'Excel'}》导入，共 {len(qs)} 题。", questions=qs)
    if mode == "update":
        if old.get("created_at"):
            paper["created_at"] = old["created_at"]
        load_papers()[load_papers().index(old)] = paper
    else:
        paper["created_at"] = datetime.now(timezone.utc).isoformat()
        load_papers().append(paper)
        load_students()[pid] = []
    return {"paper":paper, "mapping":mapping, "imported_questions":len(qs)}


@app.post("/api/papers/{paper_id}/students")
def api_upsert_student(paper_id: str, payload: StudentUpsert):
    paper = get_paper_or_404(paper_id)
    rules = load_rules()
    students_map = load_students()
    stu_list = students_map.get(paper_id, [])

    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="学生姓名不能为空")

    # Parse contract score
    c_raw = payload.contract_score
    if c_raw is not None and str(c_raw).strip() != "":
        s = str(c_raw).strip()
        try:
            c_val = float(s)
            if c_val.is_integer():
                c_val = int(c_val)
        except ValueError:
            c_val = s
    else:
        c_val = None

    found_idx = None
    if payload.id:
        for i, st in enumerate(stu_list):
            if st["id"] == payload.id:
                found_idx = i
                break

    stu_obj = {
        "id": payload.id if found_idx is not None else f"{paper_id}_m" + secrets.token_hex(12),
        "paper_id": paper_id,
        "name": name,
        "grade_level": "高三",
        "class_name": payload.class_name.strip(),
        "class_type": payload.class_type.strip(),
        "source_paper": paper["name"],
        "scores": payload.scores,
        "contract_score": c_val,
        "note": payload.note or "手动录入",
    }

    previous=stu_list[found_idx] if found_idx is not None else None
    fields_set = getattr(payload, "model_fields_set", getattr(payload, "__fields_set__", set()))
    if "confirmed_target" in fields_set:
        ct_raw = payload.confirmed_target
        if ct_raw is not None and str(ct_raw).strip() != "":
            s_ct = str(ct_raw).strip()
            try:
                ct_val = float(s_ct)
                if ct_val.is_integer():
                    ct_val = int(ct_val)
            except ValueError:
                ct_val = s_ct
        else:
            ct_val = None
        stu_obj["confirmed_target"] = ct_val
    elif previous and "confirmed_target" in previous:
        stu_obj["confirmed_target"] = previous["confirmed_target"]
    _require(payload.base_questions is None or payload.base_questions == paper["questions"], "试卷细目已由其他老师修改。录分草稿已保留，请核对最新细目后再保存", 409)
    _require(payload.base_student is None or payload.base_student == previous, "该学生的记录已更新或删除。录分草稿已保留，请核对最新成绩后再保存", 409)
    if previous:
        stu_obj = {**previous, **stu_obj}
    stu_obj=question_tree.clean_student(paper,stu_obj,previous,payload.score_schema==2)
    clean_scores=stu_obj["scores"]
    if found_idx is not None:
        stu_list[found_idx] = stu_obj
    else:
        stu_list.append(stu_obj)

    students_map[paper_id] = stu_list
    save_students(students_map)

    calc = calculate_student(paper, clean_scores, rules=rules, contract_score=c_val)
    cohort = evaluate_cohort(paper, stu_list, rules)
    return {"student": stu_obj, "calc": calc, "cohort": cohort}


@app.delete("/api/papers/{paper_id}/students/{student_id}")
def api_delete_student(paper_id: str, student_id: str):
    paper = get_paper_or_404(paper_id)
    rules = load_rules()
    students_map = load_students()
    stu_list = students_map.get(paper_id, [])
    new_list = [s for s in stu_list if s["id"] != student_id]
    if len(new_list) == len(stu_list):
        raise HTTPException(status_code=404, detail="未找到该学生记录")
    students_map[paper_id] = new_list
    save_students(students_map)
    cohort = evaluate_cohort(paper, new_list, rules)
    return {"deleted": student_id, "cohort": cohort}


def _match_question_columns(headers: List[str], questions: List[Dict[str, Any]]) -> Dict[str, int]:
    """智能将上传 Excel 的表头列映射到试卷的 q1..qN。"""
    mapping = {}
    norm_headers = [(i + 1, str(h or "").strip()) for i, h in enumerate(headers)]

    by_index = {re.sub(r"\s+", "", h): i for i,h in norm_headers}
    indexed = all(f"第{q['index']}题" in by_index for q in questions)
    # Strategy 1: Match "第k题" or "第k题(...)" or exact qno
    for q in questions:
        qid = q["id"]
        idx = q["index"]
        if indexed:
            mapping[qid] = by_index[f"第{idx}题"]
            continue
        qno = str(q["qno"]).strip()
        qno_ascii = qno.replace("（", "(").replace("）", ")")
        found_col = None

        # Priority A: exact 第{idx}题 or starts with 第{qno}题
        for col_idx, h in norm_headers:
            h_clean = h.replace("（", "(").replace("）", ")").replace(" ", "")
            if h_clean in (f"第{idx}题", f"第{qno_ascii}题", f"Q{idx}", f"q{idx}", f"题{idx}", f"题{qno_ascii}"):
                found_col = col_idx
                break
            if re.match(rf"^第{re.escape(qno_ascii)}题(\(|（|$)", h_clean) or re.match(rf"^第{idx}题(\(|（|$)", h_clean):
                found_col = col_idx
                break

        # Priority B: exact match qno alone (e.g. "1", "17(1)")
        if not found_col:
            for col_idx, h in norm_headers:
                h_clean = h.replace("（", "(").replace("）", ")").replace(" ", "")
                if h_clean == qno_ascii or h_clean == str(idx):
                    found_col = col_idx
                    break

        if found_col:
            mapping[qid] = found_col

    columns={}
    for i, header in norm_headers:
        columns.setdefault(question_tree.clean_key(header),[]).append(i)
    used={}
    for q in questions:
        for sub in q.get("sub_questions",[]):
            label=question_tree.clean_key("小题"+sub["qno"])
            names=columns.get(label,[])
            ordinal=used.get(label,0)
            if sub["id"] in columns:
                mapping[sub["id"]]=columns[sub["id"]][0]
            elif ordinal < len(names):
                mapping[sub["id"]]=names[ordinal]
            used[label]=ordinal+1
    return mapping


@app.post("/api/papers/{paper_id}/import-excel")
async def api_import_students_excel(
    paper_id: str,
    file: UploadFile = File(...),
    mode: str = Form("append"),  # append | replace | contract_only
    sheet_name: str = Form(""),
    skip_midterm: bool = Form(True),
):
    """
    智能导入学生小分 Excel（兼容官方《高三学生成绩分学科汇总》及系统标准导入模板）。
    支持三种模式：
    - append: 追加导入（自动去重同名同分，或按同名覆盖更新）
    - replace: 清空当前试卷已有学生后全量导入
    - contract_only: 仅按学生姓名匹配补录/更新「合同/期望分数」列，保留已有小分！
    """
    paper = get_paper_or_404(paper_id)
    rules = load_rules()
    content = await file.read()
    try:
        wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"无法读取 Excel 文件，请确认是有效的 .xlsx 文件: {e}")

    # Pick sheet
    chosen_sheet = None
    if sheet_name and sheet_name in wb.sheetnames:
        chosen_sheet = sheet_name
    elif paper["subject"] in wb.sheetnames:
        chosen_sheet = paper["subject"]
    else:
        chosen_sheet = wb.sheetnames[0]

    ws = wb[chosen_sheet]

    # Locate header row (Row 1 or Row 2)
    hdr_row = 1
    for r in range(1, min(6, ws.max_row + 1)):
        vals = [str(ws.cell(r, c).value or "").strip() for c in range(1, ws.max_column + 1)]
        if any("姓名" in x for x in vals):
            hdr_row = r
            break

    headers = [str(ws.cell(hdr_row, c).value or "").strip() for c in range(1, ws.max_column + 1)]

    def find_col(keywords):
        for i, h in enumerate(headers, 1):
            if any(k in h for k in keywords):
                return i
        return None

    name_col = find_col(["学员姓名", "学生姓名", "姓名"])
    if not name_col:
        raise HTTPException(status_code=400, detail=f"工作表“{chosen_sheet}”中未找到“姓名/学员姓名”列")

    cls_col = find_col(["班级"])
    ct_col = find_col(["班型"])
    paper_col = find_col(["试卷名称", "试卷"])
    contract_col = find_col(["期望分数", "合同分数", "合同保分", "签约分数", "目标保分"])

    q_col_map = _match_question_columns(headers, paper["questions"])

    if mode != "contract_only" and len(set(q_col_map.values())) != len(q_col_map):
        raise HTTPException(400, "多个题目匹配到同一列，请使用本卷标准导入模板")
    if mode != "contract_only" and len(q_col_map) == 0:
        raise HTTPException(
            status_code=400,
            detail=f"工作表“{chosen_sheet}”未匹配到任何小题列（请使用“第1题…第{len(paper['questions'])}题”表头或下载本卷标准导入模板）。",
        )

    students_map = load_students()
    existing = [] if mode == "replace" else copy.deepcopy(students_map.get(paper_id, []))

    # Mode: contract_only
    if mode == "contract_only":
        if not contract_col:
            raise HTTPException(status_code=400, detail="未在上传文件中找到“期望分数/合同分数/合同保分”列")
        by_name = {}
        for r in range(hdr_row + 1, ws.max_row + 1):
            nm = str(ws.cell(r, name_col).value or "").strip()
            cv = ws.cell(r, contract_col).value
            if nm and cv is not None and str(cv).strip() != "":
                by_name[nm] = cv
        updated = 0
        for st in existing:
            if st["name"] in by_name:
                st["contract_score"] = by_name[st["name"]]
                updated += 1
        students_map[paper_id] = existing
        save_students(students_map)
        cohort = evaluate_cohort(paper, existing, rules)
        return {
            "sheet": chosen_sheet,
            "mode": mode,
            "imported": updated,
            "skipped_dup": 0,
            "skipped_midterm": 0,
            "matched_q_cols": len(q_col_map),
            "cohort": cohort,
        }

    def signature(scores):
        return tuple((question_score(q,i,scores),tuple(question_tree.child_score(sub,scores) for sub in q.get("sub_questions",[])))
                     for i,q in enumerate(paper["questions"]))
    seen={(st["name"], st.get("class_name") or "", st.get("class_type") or "", signature(st["scores"])) for st in existing}
    limits={item["id"]:item["score"] for q in paper["questions"] for item in [q,*q.get("sub_questions",[])]}

    imported = 0
    skipped_dup = 0
    skipped_midterm = 0

    for r in range(hdr_row + 1, ws.max_row + 1):
        nm = str(ws.cell(r, name_col).value or "").strip()
        if not nm or nm in ("均值", "平均", "合计", "总计", "样例学生（请替换）"):
            continue
        src_paper = str(ws.cell(r, paper_col).value or "").strip() if paper_col else ""
        if skip_midterm and "期中" in src_paper:
            skipped_midterm += 1
            continue

        raw_scores = {}
        for key, col in q_col_map.items():
            value = ws.cell(r,col).value
            if isinstance(value,bool) or value is None or isinstance(value,str) and not value.strip():
                continue
            try:
                numeric=float(value)
                if math.isfinite(numeric):
                    if not 0 <= numeric <= limits[key]:
                        raise HTTPException(400, f"第{r}行第{col}列超出该题分值范围")
                    raw_scores[key]=round_score(numeric,2)
            except (ValueError,TypeError):
                continue
        if not raw_scores:
            continue
        scores=question_tree.clean_student(paper,{"scores":raw_scores})["scores"]
        key=(nm, str(ws.cell(r,cls_col).value or "").strip() if cls_col else "",
             str(ws.cell(r,ct_col).value or "").strip() if ct_col else "", signature(scores))
        if key in seen:
            skipped_dup += 1
            continue
        seen.add(key)

        c_val = ws.cell(r, contract_col).value if contract_col else None
        if isinstance(c_val, str) and c_val.strip() == "":
            c_val = None

        existing.append({
            "id": f"{paper_id}_imp_{int(time.time()*1000)%1000000}_{imported+1}",
            "paper_id": paper_id,
            "name": nm,
            "grade_level": "高三",
            "class_name": str(ws.cell(r, cls_col).value or "").strip() if cls_col else "",
            "class_type": str(ws.cell(r, ct_col).value or "").strip() if ct_col else "",
            "source_paper": src_paper or paper["name"],
            "scores": scores,
            "contract_score": c_val,
            "note": f"Excel导入({file.filename})",
        })
        imported += 1

    if mode=="replace" and not imported:
        raise HTTPException(400, "未读取到有效成绩，已取消整班替换")
    students_map[paper_id] = existing
    save_students(students_map)
    cohort = evaluate_cohort(paper, existing, rules)
    return {
        "sheet": chosen_sheet,
        "available_sheets": wb.sheetnames,
        "mode": mode,
        "imported": imported,
        "skipped_dup": skipped_dup,
        "skipped_midterm": skipped_midterm,
        "matched_q_cols": len(q_col_map),
        "total_q_cols": len(paper["questions"]),
        "cohort": cohort,
    }


@app.post("/api/calculate/preview")
def api_calc_preview(payload: PreviewCalcRequest):
    paper = get_paper_or_404(payload.paper_id)
    rules = payload.rules or load_rules()
    if payload.rules is not None:
        _validate_rule_change(payload.rules)
    return calculate_student(paper, payload.scores, rules=rules, contract_score=payload.contract_score)


@app.post("/api/sandbox/evaluate")
def api_sandbox_evaluate(payload: SandboxRequest):
    """规则调参沙盒：用临时回收比例实时重算暑期五科（或指定试卷）的误差与提分，不修改持久化规则。"""
    _validate_rule_change(payload.rules)
    papers = load_papers()
    students_map = load_students()
    if payload.paper_id:
        p = get_paper_or_404(payload.paper_id)
        return evaluate_cohort(p, students_map.get(p["id"], []), payload.rules)

    out = []
    for p in papers:
        if p.get("category") == "summer":
            ev = evaluate_cohort(p, students_map.get(p["id"], []), payload.rules)
            out.append(ev)
    return {"summer_validation": out}


def _check_leader_lock(request: Request):
    if _state().get("leader_locked"):
        _require(_admin(request), "当前规则已锁定，需要管理员权限", 403)


@app.put("/api/rules/lock")
def api_set_leader_lock(payload: Dict[str, Any], request: Request):
    _version(request)
    locked = payload.get("locked")
    _require(type(locked) is bool,"锁定状态须为布尔值")
    _state()["leader_locked"] = locked
    return {"status":"ok","leader_locked":locked}


@app.put("/api/rules")
def api_save_rules(rules: Dict[str, Any], request: Request):
    _version(request)
    _check_leader_lock(request)
    _validate_rule_change(rules)
    save_rules(rules)
    return {"status": "ok", "rules": rules}


@app.post("/api/rules/reset")
def api_reset_rules(request: Request):
    _version(request)
    _check_leader_lock(request)
    rules = copy.deepcopy(DEFAULT_RULES)
    save_rules(rules)
    return {"status": "ok", "rules": rules}


@app.get("/api/tags/{subject}")
def api_search_tags(subject: str, q: str = Query("", max_length=60), limit: int = Query(40, le=100)):
    all_tags = load_tags()
    items = all_tags.get(subject, [])
    kw = q.strip().lower()
    if kw:
        matched = [t for t in items if kw in t["label"].lower() or kw in t["l1"].lower()]
    else:
        matched = items
    return {"subject": subject, "total": len(matched), "items": matched[:limit]}


# ---------------------------------------------------------------------------
# Excel Export Endpoints
# ---------------------------------------------------------------------------
def _excel_response(data: bytes, filename: str):
    encoded = quote(filename, safe="")
    headers = {
        "Content-Disposition": f"attachment; filename=\"export.xlsx\"; filename*=UTF-8''{encoded}",
    }
    return StreamingResponse(
        io.BytesIO(data),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers=headers,
    )


def _build_import_template(paper: Dict[str, Any]) -> openpyxl.Workbook:
    wb = openpyxl.Workbook()
    ws = wb.active
    paper = excel_input(paper)
    ws.title = paper["subject"]
    qs = paper["questions"]

    headers = ["学员姓名", "班型", "班级", "期望分数（可选合同分）"] + [f"第{q['index']}题" for q in qs]
    children=[(q,sub) for q in qs for sub in q.get("sub_questions",[])]
    headers += ["小题"+sub["qno"] for _,sub in children]
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=min(len(headers), 18))
    ws["A1"] = f"{paper['name']}｜学生小分批量导入标准模板（请从第3行起录入学生分数，第2行为题号与满分提示）"
    ws["A1"].font = FONT_TITLE
    ws["A1"].fill = FILL_TITLE
    ws["A1"].alignment = ALIGN_LEFT
    ws.row_dimensions[1].height = 26

    # Row 2: official headers for import
    for c, h in enumerate(headers, 1):
        cell = ws.cell(2, c, h)
        cell.font = FONT_HEADER
        cell.fill = FILL_HEADER
        cell.alignment = ALIGN_CENTER
        cell.border = BORDER_ALL
    ws.row_dimensions[2].height = 24

    # Row 3: Sample student row (will be ignored automatically if kept as 样例学生（请替换）)
    sample = ["样例学生（请替换）", "领航", f"五角场2026高三{paper['subject']}领航1班", ""] + [q["score"] for q in qs]
    for c, v in enumerate(sample, 1):
        cell = ws.cell(3, c, v)
        cell.font = FONT_BODY
        cell.fill = FILL_INPUT if c >= 5 else PatternFill("solid", fgColor="F1F5F9")
        cell.alignment = ALIGN_CENTER
        cell.border = BORDER_ALL
    ws.row_dimensions[3].height = 22

    # Sheet 2: 题号与分值对照参考
    ws2 = wb.create_sheet("题号与满分对照")
    for c, h in enumerate(["导入列名", "试卷原题号", "分区/板块", "满分", "难度档", "四级知识点标签"], 1):
        cell = ws2.cell(1, c, h)
        cell.font = FONT_HEADER
        cell.fill = FILL_HEADER
        cell.alignment = ALIGN_CENTER
        cell.border = BORDER_ALL
    entries=[(f"第{q['index']}题",q,q["section"]) for q in qs]+[("小题"+sub["qno"],sub,q["section"]) for q,sub in children]
    for i,(label,q,section) in enumerate(entries,2):
        vals = [label, q["qno"], section, q["score"], tier_full_label(q["difficulty"]), q["tag"]]
        for c, v in enumerate(vals, 1):
            cell = ws2.cell(i, c, v)
            cell.font = FONT_BODY
            cell.border = BORDER_ALL
            cell.alignment = ALIGN_CENTER if c in (1, 2, 4) else ALIGN_LEFT
    for ci, w in enumerate([12, 12, 22, 8, 22, 46], 1):
        ws2.column_dimensions[get_column_letter(ci)].width = w

    for ci in range(1, len(headers) + 1):
        ws.column_dimensions[get_column_letter(ci)].width = 16 if ci <= 4 else 10
    ws.freeze_panes = "E3"
    return wb


@app.get("/api/export/paper/{paper_id}")
def api_export_paper(paper_id: str, mode: str = Query("cohort")):
    paper = get_paper_or_404(paper_id)
    rules = load_rules()
    if mode == "import-template":
        wb = _build_import_template(paper)
        return _excel_response(workbook_to_bytes(wb), f"{paper['name']}_学生小分批量导入模板.xlsx")

    stus = load_students().get(paper_id, [])
    ev = evaluate_cohort(paper, stus, rules) if (mode == "cohort" and stus) else None
    wb = build_paper_analysis_workbook(paper, rules=rules, student=None, cohort_eval=ev)
    suffix = "全班保分分析表" if ev else "空白逐题分析模板"
    return _excel_response(workbook_to_bytes(wb), f"{paper['name']}_{suffix}.xlsx")


@app.get("/api/export/student/{paper_id}/{student_id}")
def api_export_student(paper_id: str, student_id: str):
    paper = get_paper_or_404(paper_id)
    rules = load_rules()
    stus = load_students().get(paper_id, [])
    stu = next((s for s in stus if s["id"] == student_id), None)
    if not stu:
        raise HTTPException(status_code=404, detail="未找到该学生")
    wb = build_paper_analysis_workbook(paper, rules=rules, student=stu, cohort_eval=None)
    return _excel_response(workbook_to_bytes(wb), f"{stu['name']}_{paper['name']}_个人保分诊断表.xlsx")


@app.get("/api/export/summer-validation")
def api_export_summer_validation():
    papers = load_papers()
    rules = load_rules()
    students_map = load_students()
    wb = build_summer_validation_workbook(papers, students_map, rules)
    return _excel_response(workbook_to_bytes(wb), "家辉私塾_2026暑期五科保分计算逻辑验证总表.xlsx")


@app.get("/api/export/cc-cr")
def api_export_cc_cr(subject: Optional[str] = Query(None)):
    papers = load_papers()
    rules = load_rules()
    students_map = load_students()
    wb = build_cc_cr_export_workbook(papers, students_map, rules, subject_filter=subject or None)
    fname = f"家辉私塾_暑期保分_{subject}_CC_CR对比导出表.xlsx" if subject else "家辉私塾_暑期保分_CC_CR对比导出表.xlsx"
    return _excel_response(workbook_to_bytes(wb), fname)


# ---------------------------------------------------------------------------
# Parent Mobile Share Link Endpoints (Desensitized Snapshots)
# ---------------------------------------------------------------------------
SHARE_MAX_AGE = timedelta(days=30)
SHARE_LISTS = {
    "abilities": ("name short level comment", "weakLeaves"),
    "knowledge_topics": ("name level subHint", "weakPoints"),
    "sections": ("name level subHint", "weakPoints"),
    "weak_items": ("topic section path cause fix lessonHint examTag", ""),
    "diagnosis_cards": ("title text", ""),
    "stages": ("season range name modules goal habit", "focus"),
}


def _configured_base(name):
    value = os.environ.get(name, "").strip().rstrip("/")
    if not value:
        return ""
    url = urlsplit(value)
    if url.scheme not in {"https","http"} or not url.hostname or url.username or url.password or url.query or url.fragment:
        raise HTTPException(503,"报告地址配置无效")
    return value


def _public_text(row, names, limit=600):
    return {k:row[k][:limit] for k in names.split() if isinstance(row.get(k),str)}


def _project_share(payload):
    subjects = payload.get("subjects")
    _require(_text(payload.get("student_name")) and isinstance(subjects,list) and 1<=len(subjects)<=8,"缺少有效的家长报告内容")
    out=_public_text(payload,"student_name date advisor note")
    out["student_name"]=out["student_name"][:40]
    out["subjects"]=[]
    for raw in subjects:
        _require(isinstance(raw,dict) and raw.get("subject") in _SUBJECTS,"分享学科无效")
        item = _public_text(raw,"subject target_short target_display teacher radar_title")
        for key in ("target_eligible","is_grade_subject"):
            if type(raw.get(key)) is bool:
                item[key]=raw[key]
        for key in ("current_total","full_mark"):
            if _number(raw.get(key)) and raw[key]>=0:
                item[key]=raw[key]
        for key,(texts,strings) in SHARE_LISTS.items():
            if key not in raw:
                continue
            _require(isinstance(raw[key],list) and len(raw[key])<=200,"分享明细格式无效")
            cleaned=[]
            for row in raw[key]:
                _require(isinstance(row,dict),"分享明细格式无效")
                obj=_public_text(row,texts)
                if strings and isinstance(row.get(strings),list):
                    obj[strings]=[v[:180] for v in row[strings][:30] if isinstance(v,str)]
                if key in ("abilities","knowledge_topics","sections"):
                    color=row.get("color")
                    if isinstance(color,str) and re.fullmatch(r"#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?",color):
                        obj["color"]=color
                    field="score100" if key=="abilities" else "pct"
                    if _number(row.get(field)):
                        obj[field]=min(100,max(0,row[field]))
                    if key=="abilities" and type(row.get("tested")) is bool:
                        obj["tested"]=row["tested"]
                if key=="weak_items":
                    if row.get("badgeTone") in ("p1","p2","p3"):
                        obj["badgeTone"]=row["badgeTone"]
                    v=row.get("priority")
                    if type(v) in (str,int):
                        obj["priority"]=v[:80] if isinstance(v,str) else v
                cleaned.append(obj)
            item[key]=cleaned
        out["subjects"].append(item)
    return out


@app.post("/api/share-plan")
def api_create_share_plan(payload: Dict[str, Any],request:Request):
    clean=_project_share(payload)
    now=datetime.now(timezone.utc)
    expires=(now + SHARE_MAX_AGE).isoformat()
    share_id="jh" + secrets.token_hex(16)
    clean.update(id=share_id,version=2,created_at=now.isoformat(),expires_at=expires)
    raw=json.dumps(clean,ensure_ascii=False,separators=(",",":"),allow_nan=False)
    _require(len(raw.encode())<=260_000,"分享报告体积超限")
    base=_configured_base("JHSS_SHARE_BASE_URL") or (request.scope.get("root_path","").rstrip("/") or ".")
    shares=os.path.join(RUNTIME_DIR,"shares")
    os.makedirs(shares,mode=0o700,exist_ok=True)
    target=os.path.join(shares,share_id+".json")
    tmp=target+"."+secrets.token_hex(8)+".tmp"
    try:
        with open(tmp,"x",encoding="utf8") as f:
            f.write(raw)
        os.replace(tmp,target)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)
    return {"ok":True,"id":share_id,"url":base+"/share.html?share="+share_id,"expires_at":expires}


@app.get("/api/share-plan")
def api_get_share_plan(id: str=Query(...,max_length=64)):
    if re.fullmatch(r"jh[0-9a-f]{10}",id):
        raise HTTPException(410,"旧分享已失效，请联系老师重新生成")
    _require(re.fullmatch(r"jh[0-9a-f]{32}",id),"无效的分享编号",404)
    try:
        with open(os.path.join(RUNTIME_DIR,"shares",id+".json"),encoding="utf8") as f:
            plan=json.load(f)
    except FileNotFoundError:
        raise HTTPException(404,"分享不存在")
    try:
        created=datetime.fromisoformat(plan["created_at"].replace("Z","+00:00"))
        expires=datetime.fromisoformat(plan["expires_at"].replace("Z","+00:00"))
        current=datetime.now(timezone.utc)
        valid=plan.get("version")==2 and plan.get("id")==id and created <= current < expires <= created + SHARE_MAX_AGE
    except (KeyError, ValueError, TypeError, AttributeError):
        valid=False
    _require(valid,"分享已失效，请联系老师重新生成",410)
    snapshot=_project_share(plan)
    snapshot.update({k:plan[k] for k in ("id","version","created_at","expires_at")})
    return {"ok":True,"plan":snapshot}


# ---------------------------------------------------------------------------
# JiaHui Middle Platform (new-admin-teach.jhpy.com) Evaluation Sync APIs
# ---------------------------------------------------------------------------
def _public_origin(request: Request) -> str:
    return _configured_base("JHSS_PUBLIC_BASE_URL") or request.scope.get("root_path","").rstrip("/")


@app.get("/api/middle-platform/config")
def api_mp_get_config():
    cfg, logs = mp_sync.ensure_mp_state(_state())
    return {
        "ok": True,
        "config": cfg,
        "recent_logs": mp_sync.safe_logs(logs[:30]),
        "dictionaries": {
            "product_line_high_school_sishu": mp_sync.MP_PRODUCT_LINE_HIGH_SCHOOL_SISHU,
            "grade_senior_3": mp_sync.MP_GRADE_SENIOR_3,
            "evaluation_type_stage": mp_sync.MP_EVALUATION_TYPE_STAGE,
            "review_status_completed": mp_sync.MP_REVIEW_STATUS_COMPLETED,
            "subjects": mp_sync.MP_SUBJECT_ID_TO_NAME,
        },
    }


@app.put("/api/middle-platform/config")
def api_mp_update_config(payload: Dict[str, Any], request: Request):
    _version(request)
    cfg, _ = mp_sync.ensure_mp_state(_state())
    try:
        updated = mp_sync.validate_mp_config_patch(cfg, payload)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))
    _state()["mp_config"] = updated
    return {"ok": True, "config": updated}


def _read_sync_json(raw):
    def reject_constant(_):
        raise ValueError("invalid number")
    def unique_keys(pairs):
        obj = {}
        for k,v in pairs:
            if k in obj:
                raise ValueError("duplicate key")
            obj[k] = v
        return obj
    try:
        return json.loads(raw.decode("utf8"),parse_constant=reject_constant,object_pairs_hook=unique_keys)
    except (ValueError,RecursionError):
        raise HTTPException(status_code=400,detail="请求体不是有效、无歧义的 JSON") from None


@app.post("/api/middle-platform/work-order-graded")
async def api_mp_work_order_graded(request: Request):
    raw_body = await request.body()
    auth_info = request.state.sync_auth
    payload = _read_sync_json(raw_body)
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="请求体必须为 JSON 对象")

    try:
        result = mp_sync.ingest_work_order(
            _state(),
            payload,
            load_tags(),
            base_public_url=_public_origin(request),
        )
    except mp_sync.RevisionConflict as err:
        raise HTTPException(status_code=409, detail=str(err))
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))
    result["auth_mode"] = auth_info
    return JSONResponse(result, headers={"X-JHSS-Sync-Auth": auth_info})


@app.post("/api/middle-platform/work-orders/batch")
async def api_mp_work_orders_batch(request: Request):
    raw_body = await request.body()
    auth_info = request.state.sync_auth
    body = _read_sync_json(raw_body)

    records = body.get("records") if isinstance(body, dict) else (body if isinstance(body, list) else None)
    if not isinstance(records, list) or not records:
        raise HTTPException(status_code=400, detail="请提供非空的 records 工单数组")
    _require(len(records) <= 200, "单次批量同步最多支持 200 条工单")

    tags = load_tags()
    origin = _public_origin(request)
    summary = {"imported": 0, "updated": 0, "duplicate": 0, "skipped": 0, "errors": 0}
    results = []
    for idx, rec in enumerate(records):
        if not isinstance(rec, dict):
            summary["errors"] += 1
            results.append({"index": idx, "ok": False, "status": "error", "detail": "记录格式非对象"})
            continue
        try:
            r = mp_sync.ingest_work_order(_state(), rec, tags, base_public_url=origin)
            st = r.get("status", "skipped")
            if st in summary:
                summary[st] += 1
            results.append(r)
        except ValueError as err:
            summary["errors"] += 1
            results.append({
                "index": idx,
                "ok": False,
                "status": "error",
                "work_order_id": rec.get("workOrderId") or rec.get("id") or "",
                "detail": str(err),
            })

    return JSONResponse(
        {"ok": True, "auth_mode": auth_info, "total": len(records), "summary": summary, "results": results},
        headers={"X-JHSS-Sync-Auth": auth_info},
    )


@app.get("/api/middle-platform/lookup")
def api_mp_lookup(
    request: Request,
    workOrderId: str = Query("", alias="workOrderId"),
    studentNo: str = Query("", alias="studentNo"),
    paperId: str = Query("", alias="paperId"),
):
    _require(bool(workOrderId.strip() or studentNo.strip()), "请提供 workOrderId 或 studentNo 查询参数")
    try:
        found = mp_sync.lookup_work_order_record(
            _state(),
            work_order_id=workOrderId,
            student_no=studentNo,
            mp_paper_id=paperId,
            base_public_url=_public_origin(request),
        )
    except mp_sync.RevisionConflict as err:
        raise HTTPException(status_code=409, detail=str(err))
    if not found:
        return {"ok": True, "found": False, "detail": "暂未在保分系统中找到该工单/学员记录（可能尚未同步或非开放月份阶段考）"}
    return {"ok": True, **found}


# ---------------------------------------------------------------------------
# Static Frontend Mount
# ---------------------------------------------------------------------------
os.makedirs(STATIC_DIR, exist_ok=True)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/healthz")
def healthz():
    return {"ok":True}


@app.get("/share")
@app.get("/share.html")
def share_shell():
    return FileResponse(os.path.join(STATIC_DIR,"share.html"))


@app.get("/")
def serve_index(request: Request):
    if "share" in request.query_params:
        return share_shell()
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8765)
