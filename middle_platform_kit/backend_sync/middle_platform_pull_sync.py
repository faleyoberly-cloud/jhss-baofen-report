#!/usr/bin/env python3
"""
家辉教学教研中台 -> 高三保分报告系统 定时补偿/手动拉取同步器（纯 Python 3 标准库，零外部依赖）
========================================================================================
适用场景：
- 模式 B（兜底补偿任务）：每 5 分钟由 K8s CronJob / XXL-JOB 触发一次，补偿拉取中台已完成批改但 Webhook
  漏推的高中私塾高三阶段考工单；
- 也可在技术尚未上线 Webhook 回调前，直接作为首批 12 月阶段考的自动化同步管道投入生产！

环境变量：
  MP_BASE_URL             必填，由公司配置的中台 API 地址
  MP_AUTH_HEADER          中台接口鉴权头（如 "Bearer <内部服务Token>"）
  BAOFEN_BASE_URL         保分系统地址（如 http://baofen-svc:8765 或 https://baofen.jhss.vip）
  BAOFEN_WEBHOOK_ENDPOINT 可选；默认 FastAPI 走 /api/middle-platform/work-order-graded，
                          EdgeOne 走 /api/middle-platform-sync
  JHSS_MP_WEBHOOK_SECRET  HMAC-SHA256 签名密钥（对接 EdgeOne 时与接收端 JHSS_MP_HMAC_SECRET 值一致）
  JHSS_MP_API_TOKEN       仅 FastAPI 可选内网 Bearer Token
  SYNC_LOOKBACK_DAYS      每次拉取回溯天数，默认 31 天
  DRY_RUN                 设为 "1" 时仅拉取并打印命中列表，不写入保分系统
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

MP_BASE_URL = os.environ.get("MP_BASE_URL", "").rstrip("/")
MP_AUTH_HEADER = os.environ.get("MP_AUTH_HEADER", "").strip()
BAOFEN_BASE_URL = os.environ.get("BAOFEN_BASE_URL", "http://127.0.0.1:8765").rstrip("/")
BAOFEN_WEBHOOK_ENDPOINT = os.environ.get("BAOFEN_WEBHOOK_ENDPOINT", "/api/middle-platform/work-order-graded")
WEBHOOK_SECRET = os.environ.get("JHSS_MP_WEBHOOK_SECRET", "").strip()
API_TOKEN = os.environ.get("JHSS_MP_API_TOKEN", "").strip()
LOOKBACK_DAYS = int(os.environ.get("SYNC_LOOKBACK_DAYS", "31"))
DRY_RUN = os.environ.get("DRY_RUN", "0") == "1"

# 中台实测真实字典 ID
PRODUCT_LINE_HIGH_SCHOOL_SISHU = "350848578677248000"  # 高中私塾
GRADE_SENIOR_3 = "910000000000000002"                  # 高三
EVALUATION_TYPE_STAGE = "STAGE"                        # 阶段考
REVIEW_STATUS_COMPLETED = "COMPLETED"                  # 已批阅


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _http_json(url: str, method: str = "GET", headers: Optional[Dict[str, str]] = None, body: Optional[bytes] = None, timeout: int = 20) -> Dict[str, Any]:
    req = urllib.request.Request(url, data=body, method=method, headers=headers or {})
    with urllib.request.build_opener(NoRedirect).open(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def mp_get(path: str, params: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    q = dict(params or {})
    q.setdefault("requestId", str(uuid.uuid4()))
    q.setdefault("timestamp", str(int(time.time() * 1000)))
    url = f"{MP_BASE_URL}{path}?{urllib.parse.urlencode(q)}"
    headers = {"Accept": "application/json"}
    if MP_AUTH_HEADER:
        headers["Authorization"] = MP_AUTH_HEADER
    res = _http_json(url, "GET", headers=headers)
    if res.get("code") not in (200, 0, None):
        raise RuntimeError(f"中台接口返回异常：{res.get('code')}")
    return res.get("data") if isinstance(res.get("data"), (dict, list)) else res


def post_to_baofen(payload: Dict[str, Any]) -> Dict[str, Any]:
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    headers = {"Content-Type": "application/json; charset=utf-8"}
    if API_TOKEN and not WEBHOOK_SECRET:
        headers["Authorization"] = f"Bearer {API_TOKEN}"
    if WEBHOOK_SECRET:
        ts = str(int(time.time()))
        sig = hmac.new(WEBHOOK_SECRET.encode("utf-8"), f"{ts}.".encode("utf-8") + raw, hashlib.sha256).hexdigest()
        headers["X-JHSS-Timestamp"] = ts
        headers["X-JHSS-Signature"] = sig
    url = f"{BAOFEN_BASE_URL}{BAOFEN_WEBHOOK_ENDPOINT}"
    return _http_json(url, "POST", headers=headers, body=raw)


def source_value(source: Dict[str, Any], *keys: str):
    return next((source[key] for key in keys if source.get(key) is not None), None)


def extract_question_scores_from_detail(detail: Dict[str, Any], question_cache: Dict[str, Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    将中台 GET /api/v1/evaluationWorkOrders/{id} 返回的 paperSnapshotJson + 逐题批阅数组
    转换为保分系统标准 questionScores[]。
    注：如中台详情接口中逐题得分字段名为 questionResults / itemScores / reviewItems / questionDetails，
    本函数自动兼容探测；技术团队联调时可按实际字段名进一步收口。
    """
    if isinstance(detail.get("questionScores"), list) and detail["questionScores"]:
        return detail["questionScores"]
    snap_raw = detail.get("paperSnapshotJson")
    snap = json.loads(snap_raw) if isinstance(snap_raw, str) and snap_raw.strip() else (snap_raw or {})
    if not isinstance(snap, dict):
        raise ValueError("缺少有效试卷结构")
    paper_items = snap.get("paperItems") or snap.get("items") or []

    # 兼容探测详情中的逐题批阅得分数组（按 questionId / sortOrder 建索引）
    score_records = (
        detail.get("questionScores")
        or detail.get("questionResults")
        or detail.get("reviewItems")
        or detail.get("itemScores")
        or detail.get("items")
        or detail.get("answers")
        or []
    )
    score_by_qid: Dict[str, Dict[str, Any]] = {}
    for rec in score_records:
        if isinstance(rec, dict):
            k = str(rec.get("questionId") or rec.get("paperItemId") or rec.get("displayNo") or "").strip()
            if k:
                score_by_qid[k] = rec

    out: List[Dict[str, Any]] = []
    for idx, pitem in enumerate(paper_items, 1):
        qid = str(pitem.get("questionId") or "").strip()
        qmeta = question_cache.get(qid)
        if qid and qmeta is None:
            try:
                qmeta = mp_get(f"/api/v1/questions/{urllib.parse.quote(qid, safe='')}")
            except Exception:
                qmeta = {}
            question_cache[qid] = qmeta if isinstance(qmeta, dict) else {}

        qmeta = qmeta if isinstance(qmeta, dict) else {}
        srec = score_by_qid.get(qid) or score_by_qid.get(str(pitem.get("displayNo") or idx)) or {}
        tags = [
            t.get("tagName")
            for t in (qmeta.get("tags") or [])
            if isinstance(t, dict) and t.get("tagType") in (None, "", "KNOWLEDGE") and t.get("tagName")
        ]

        subs = pitem.get("subQuestions") or srec.get("subQuestions") or []
        if subs:
            sub_out = []
            nested_scores = {str(item.get("questionId") or item.get("displayNo") or ""): item
                             for item in (srec.get("subQuestions") or []) if isinstance(item, dict)}
            for si, sub in enumerate(subs, 1):
                sqid = str(sub.get("questionId") or "").strip()
                ssrec = nested_scores.get(sqid) or nested_scores.get(str(sub.get("displayNo") or "")) or score_by_qid.get(sqid) or sub
                sub_out.append({
                    "questionId": sqid or f"{qid}_{si}",
                    "displayNo": str(sub.get("displayNo") or f"{pitem.get('sortOrder', idx)}.{si}"),
                    "fullScore": source_value(sub, "score", "fullScore"),
                    "earnedScore": source_value(ssrec, "earnedScore", "getScore", "scoreGot"),
                    "difficulty": sub.get("difficulty") or qmeta.get("difficulty"),
                    "difficultyCoefficient": sub.get("difficultyCoefficient") or qmeta.get("difficultyCoefficient"),
                    "knowledgeTags": tags,
                })
            out.append({
                "questionId": qid or f"item_{idx}",
                "displayNo": str(pitem.get("displayNo") or pitem.get("sortOrder") or idx),
                "sectionLabel": pitem.get("sectionLabel") or "综合题",
                "difficulty": qmeta.get("difficulty"),
                "difficultyCoefficient": qmeta.get("difficultyCoefficient"),
                "knowledgeTags": tags,
                "subQuestions": sub_out,
            })
        else:
            out.append({
                "questionId": qid or f"item_{idx}",
                "displayNo": str(pitem.get("displayNo") or pitem.get("sortOrder") or idx),
                "sectionLabel": pitem.get("sectionLabel") or qmeta.get("subjectQuestionTypeName") or "测评题",
                "fullScore": source_value(pitem, "score", "fullScore") if source_value(pitem, "score", "fullScore") is not None else qmeta.get("defaultScore"),
                "earnedScore": source_value(srec, "earnedScore", "getScore", "scoreGot"),
                "difficulty": qmeta.get("difficulty"),
                "difficultyCoefficient": qmeta.get("difficultyCoefficient"),
                "knowledgeTags": tags,
                "stem": qmeta.get("stem") or pitem.get("stemSummary") or "",
                "answer": qmeta.get("answer") or "",
            })
    return out


def work_order_payload(row: Dict[str, Any], detail: Dict[str, Any], scores: List[Dict[str, Any]]) -> Dict[str, Any]:
    header = detail.get("header") if isinstance(detail.get("header"), dict) else {}
    values = dict(row)
    for source in (header, detail):
        values.update({key: value for key, value in source.items() if value is not None})
    keys = ("productLineId", "productLineIds", "evaluationType", "gradeId", "subjectId",
            "subjectName", "reviewStatus", "validity", "evaluationExamId", "evaluationName",
            "examName", "paperName", "paperId", "fullScore", "academicYearName", "examMonth",
            "examTime", "paperCreateTime", "createTime", "reviewedAt", "reviewVersion")
    payload = {key: values[key] for key in keys if values.get(key) is not None}
    learner = values.get("student") if isinstance(values.get("student"), dict) else {}
    student_keys = ("studentNo", "studentId", "studentName", "classId", "className",
                    "classLevelName", "campusName", "teacherName")
    student = {key: learner.get(key) or values.get(key) for key in student_keys}
    return {**payload, "event": "EVALUATION_WORK_ORDER_COMPLETED",
            "workOrderId": str(row.get("id") or row.get("workOrderId") or ""),
            "student": student, "questionScores": scores}


def run_sync() -> int:
    if not MP_BASE_URL or not MP_AUTH_HEADER:
        raise SystemExit("需明确指定 MP_BASE_URL 和 MP_AUTH_HEADER")
    if not DRY_RUN and not (WEBHOOK_SECRET or API_TOKEN):
        raise SystemExit("缺少保分同步凭据")
    end_date = datetime.now().strftime("%Y-%m-%d")
    start_date = (datetime.now() - timedelta(days=LOOKBACK_DAYS)).strftime("%Y-%m-%d")
    print(f"[SYNC] 开始拉取中台工单: {start_date} ~ {end_date} | DRY_RUN={DRY_RUN}")

    question_cache: Dict[str, Dict[str, Any]] = {}
    stats = {"scanned": 0, "imported": 0, "updated": 0, "skipped": 0, "errors": 0}
    page = 1
    size = 50

    while True:
        data = mp_get(
            "/api/v1/evaluationWorkOrderListViews",
            {
                "view": "MAIN",
                "page": page,
                "size": size,
                "validity": "VALID",
                "productLineId": PRODUCT_LINE_HIGH_SCHOOL_SISHU,
                "gradeId": GRADE_SENIOR_3,
                "evaluationType": EVALUATION_TYPE_STAGE,
                "reviewStatus": REVIEW_STATUS_COMPLETED,
                "createStartDate": start_date,
                "createEndDate": end_date,
            },
        )
        records = data.get("records") or []
        if not records:
            break

        for row in records:
            stats["scanned"] += 1
            wo_id = str(row.get("id") or row.get("workOrderId") or "")
            try:
                if not wo_id:
                    raise ValueError("缺少工单编号")
                detail = mp_get(f"/api/v1/evaluationWorkOrders/{urllib.parse.quote(wo_id, safe='')}")
                scores = extract_question_scores_from_detail(detail, question_cache)
                payload = work_order_payload(row, detail, scores)
                if DRY_RUN:
                    print(f"  [DRY_RUN] qs={len(scores)}")
                    continue
                res = post_to_baofen(payload)
                st = res.get("status", "error")
                if st not in ("imported", "updated", "skipped", "duplicate"):
                    raise ValueError("保分系统未确认接收")
                stats["skipped" if st == "duplicate" else st] += 1
            except Exception as err:
                stats["errors"] += 1
                print(f"  [ERROR] {type(err).__name__}", file=sys.stderr)

        total = int(data.get("total") or 0)
        if (total and page * size >= total) or len(records) < size:
            break
        page += 1

    print("[SYNC] 完成汇总:", json.dumps(stats, ensure_ascii=False))
    return 1 if stats["errors"] else 0


if __name__ == "__main__":
    raise SystemExit(run_sync())
