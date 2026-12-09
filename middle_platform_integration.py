"""
家辉高中私塾 · 教研中台（new-admin-teach.jhpy.com）测评工单自动入库与规则过滤引擎
----------------------------------------------------------------------------
核心能力：
1. 严格六维准入过滤（Gatekeeper）：
   - 产品线：仅限 高中私塾 (productLineId = "350848578677248000")
   - 考试类型：仅限 阶段考 (evaluationType = "STAGE")
   - 年级：仅限 高三 (gradeId = "910000000000000002")
   - 工单状态：仅限 已批阅有效单 (reviewStatus = "COMPLETED", validity != "INVALID")
   - 学科：仅限 五科（语文/数学/英语/物理/化学）
   - 月份白名单：默认仅放行 ["2026-12"]（十二月新卷），后续月份由教研组长按需勾选扩展
2. 中台试卷自动建卷 & 题目四档难度（①②③④）自动映射 & 官方四级知识标签挂接
3. 按工单唯一入库，识别重送与修订时间，保留独立工单的成绩
4. Webhook HMAC-SHA256 签名防重放鉴权 + 内网 Bearer Token 双模支持
"""
from __future__ import annotations

import copy
import hashlib
import hmac
import json
import math
import os
import re
import struct
import time
from datetime import datetime, timezone
from urllib.parse import urlencode
from typing import Any, Dict, List, Optional, Tuple

from engine import calculate_student, round_score, normalize_tier

# ---------------------------------------------------------------------------
# 中台真实字典常量（实测自 https://new-admin-teach.jhpy.com/api/v1/baseDictionaries）
# ---------------------------------------------------------------------------
MP_PRODUCT_LINE_HIGH_SCHOOL_SISHU = "350848578677248000"  # 高中私塾
MP_GRADE_SENIOR_3 = "910000000000000002"                  # 高三
MP_EVALUATION_TYPE_STAGE = "STAGE"                        # 阶段考
MP_REVIEW_STATUS_COMPLETED = "COMPLETED"                  # 已批阅

MP_SUBJECT_ID_TO_NAME: Dict[str, str] = {
    "910000000000000081": "语文",
    "910000000000000082": "数学",
    "910000000000000083": "英语",
    "910000000000000087": "化学",
    "910000000000000088": "物理",
}
MP_SUBJECT_NAME_TO_ID: Dict[str, str] = {v: k for k, v in MP_SUBJECT_ID_TO_NAME.items()}

SUPPORTED_SUBJECTS = ("语文", "数学", "英语", "物理", "化学")

DEFAULT_MP_CONFIG: Dict[str, Any] = {
    "enabled": True,
    "product_line_id": MP_PRODUCT_LINE_HIGH_SCHOOL_SISHU,
    "product_line_name": "高中私塾",
    "evaluation_type": MP_EVALUATION_TYPE_STAGE,
    "evaluation_type_name": "阶段考",
    "grade_id": MP_GRADE_SENIOR_3,
    "grade_name": "高三",
    "required_review_status": MP_REVIEW_STATUS_COMPLETED,
    "allowed_subjects": list(SUPPORTED_SUBJECTS),
    "allowed_months": ["2026-12"],  # 默认仅录入十二月新卷，后续月份通过配置随时勾选开启
    "strict_month_filter": True,
    "allowed_exam_ids": [],         # 可选：显式放行的中台 evaluationExamId 白名单
    "allowed_paper_ids": [],        # 可选：显式放行的中台 paperId 白名单
    "paper_id_map": {},             # 可选：中台 paperId -> 保分系统已有 paper_id 映射（如官方精标卷）
    "auto_create_paper": True,      # 若中台新卷在保分系统未预设，自动按中台细目建卷
    "updated_at": None,
}

MONTH_RE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")
CN_MONTH_MAP = {
    "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6,
    "七": 7, "八": 8, "九": 9, "十": 10, "十一": 11, "十二": 12,
}


def ensure_mp_state(state: Dict[str, Any]) -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    """确保工作区状态中包含 mp_config 与 mp_sync_logs。"""
    cfg = state.get("mp_config")
    if not isinstance(cfg, dict):
        cfg = copy.deepcopy(DEFAULT_MP_CONFIG)
        state["mp_config"] = cfg
    else:
        for k, v in DEFAULT_MP_CONFIG.items():
            if k not in cfg:
                cfg[k] = copy.deepcopy(v)
    logs = state.get("mp_sync_logs")
    if not isinstance(logs, list):
        logs = []
        state["mp_sync_logs"] = logs
    return cfg, logs


def safe_logs(logs):
    fields=("at","status","reason_code","detected_month")
    return [{k:row[k] for k in fields if isinstance(row.get(k),str)} for row in logs if isinstance(row,dict)]


def validate_mp_config_patch(current: Dict[str, Any], patch: Dict[str, Any]) -> Dict[str, Any]:
    """校验并合并中台同步配置修改（月份白名单、卷次映射等）。"""
    if not isinstance(patch,dict):
        raise ValueError("中台配置须为对象")
    nxt = copy.deepcopy(current)
    for key in ("enabled", "strict_month_filter", "auto_create_paper"):
        if key in patch:
            if type(patch[key]) is not bool:
                raise ValueError(f"{key} 须为布尔值")
            nxt[key] = patch[key]
    if "allowed_months" in patch:
        raw_months = patch["allowed_months"]
        if not isinstance(raw_months, list):
            raise ValueError("allowed_months 必须为 YYYY-MM 字符串数组")
        cleaned_months: List[str] = []
        for m in raw_months:
            s = str(m or "").strip()
            if not MONTH_RE.match(s):
                raise ValueError(f"月份格式无效：{s}（应为 YYYY-MM，例如 2026-12）")
            if s not in cleaned_months:
                cleaned_months.append(s)
        nxt["allowed_months"] = sorted(cleaned_months)
    if "allowed_subjects" in patch:
        raw_subjs = patch["allowed_subjects"]
        if not isinstance(raw_subjs, list) or not raw_subjs:
            raise ValueError("allowed_subjects 至少需保留一个有效学科")
        cleaned_subjs = [str(x).strip() for x in raw_subjs if str(x).strip() in SUPPORTED_SUBJECTS]
        if not cleaned_subjs:
            raise ValueError("未包含受支持的高三五科学科")
        nxt["allowed_subjects"] = list(dict.fromkeys(cleaned_subjs))
    for list_key in ("allowed_exam_ids", "allowed_paper_ids"):
        if list_key in patch:
            vals = patch[list_key]
            if not isinstance(vals, list):
                raise ValueError(f"{list_key} 必须为字符串数组")
            nxt[list_key] = list(dict.fromkeys(_id(v) for v in vals if _id(v)))
    if "paper_id_map" in patch:
        pm = patch["paper_id_map"]
        if not isinstance(pm, dict):
            raise ValueError("paper_id_map 必须为对象映射")
        nxt["paper_id_map"] = {
            _id(k): _id(v)
            for k, v in pm.items()
            if _id(k) and _id(v)
        }
    nxt["updated_at"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    return nxt


# ---------------------------------------------------------------------------
# Webhook 鉴权校验（支持 HMAC-SHA256 签名防重放 & Bearer 内网令牌）
# ---------------------------------------------------------------------------
def verify_webhook_auth(headers: Dict[str, str], raw_body: bytes) -> Tuple[bool, str]:
    """
    生产鉴权策略：
    - 若环境变量配置了 JHSS_MP_WEBHOOK_SECRET：要求校验 X-JHSS-Timestamp + X-JHSS-Signature
      签名算法：hex(HMAC-SHA256(secret, f"{timestamp}.{raw_body_utf8}"))
    - 或若配置了 JHSS_MP_API_TOKEN：允许 Authorization: Bearer <token> 或 X-JHSS-Token
    - 未配置凭证时拒绝请求；带签名头的请求须通过签名校验。
    """
    h = {k.lower(): v for k, v in headers.items()}
    secret = os.environ.get("JHSS_MP_WEBHOOK_SECRET", "").strip()
    api_token = os.environ.get("JHSS_MP_API_TOKEN", "").strip()

    if not secret and not api_token:
        return False, "AUTH_NOT_CONFIGURED"

    signed = "x-jhss-timestamp" in h or "x-jhss-signature" in h
    if api_token and not signed:
        auth = h.get("authorization", "").strip()
        bearer = auth[7:].strip() if auth.lower().startswith("bearer ") else ""
        x_token = h.get("x-jhss-token", "").strip()
        candidate = bearer or x_token
        if candidate and hmac.compare_digest(candidate.encode(), api_token.encode()):
            return True, "bearer_token"

    if secret:
        ts_raw = h.get("x-jhss-timestamp", "").strip()
        sig = h.get("x-jhss-signature", "").strip().lower()
        if sig.startswith("sha256="):
            sig = sig[7:]
        if ts_raw and sig:
            if not re.fullmatch(r"[0-9]{10}(?:[0-9]{3})?",ts_raw):
                return False, "X-JHSS-Timestamp 须为十位秒或十三位毫秒"
            ts_num = int(ts_raw)
            if len(ts_raw)==13:
                ts_num //= 1000
            if abs(int(time.time()) - ts_num) > 300:
                return False, "请求时间戳已过期（超过 5 分钟防重放窗口）"
            signed_payload = f"{ts_raw}.".encode("utf-8") + raw_body
            expected = hmac.new(secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest().lower()
            if re.fullmatch(r"[0-9a-f]{64}", sig) and hmac.compare_digest(expected, sig):
                return True, "hmac_sha256"
            return False, "X-JHSS-Signature 签名校验失败"

    return False, "缺少有效的中台接口鉴权凭证（请提供 X-JHSS-Signature 或 Authorization Bearer Token）"


# ---------------------------------------------------------------------------
# 字段归一化 & 月份识别 & 6 维严格过滤闸门
# ---------------------------------------------------------------------------
def _pick(obj: Dict[str, Any], *keys: str, default: Any = None) -> Any:
    for k in keys:
        if k in obj and obj[k] is not None and str(obj[k]).strip() != "":
            return obj[k]
    return default


def _extract_year_from_any(text_or_ts: Any) -> Optional[int]:
    if not text_or_ts:
        return None
    s = str(text_or_ts).strip()
    m4 = re.search(r"(20\d{2})", s)
    if m4:
        return int(m4.group(1))
    return None


def detect_exam_month(payload: Dict[str, Any]) -> Tuple[Optional[str], str]:
    """
    识别测评/试卷归属月份 (YYYY-MM) 及识别来源：
    1. 显式字段 examMonth / exam_month / month
    2. 试卷名 / 测评名 / 考试名中的年月或月份标识（如 2026年12月、2026.12、26.12、12月、十二月）
    3. 测评/试卷/工单创建时间（examTime / paperCreateTime / createTime / syncedAt / reviewedAt）
    """
    header = payload.get("header") if isinstance(payload.get("header"), dict) else {}

    # 1. Explicit month field
    explicit = _pick(payload, "examMonth", "exam_month", "month") or _pick(header, "examMonth", "exam_month")
    def timestamp_month(value):
        match = re.match(r"^(20\d{2})[-/.](1[0-2]|0?[1-9])(?=[^\d]|$)", str(value or "").strip())
        return f"{match[1]}-{int(match[2]):02d}" if match else None

    if explicit:
        m = re.fullmatch(r"(20\d{2})[-/.](1[0-2]|0?[1-9])", str(explicit).strip())
        return (f"{m[1]}-{int(m[2]):02d}" if m else None), "explicit_field"
    exam_time = _pick(payload, "examTime") or _pick(header, "examTime")
    if exam_time:
        return timestamp_month(exam_time), "timestamp:examTime"

    # Gather reference year from academicYearName or timestamps
    ref_year = (
        _extract_year_from_any(_pick(payload, "academicYearName", "examTime", "paperCreateTime", "evaluationCreateTime", "createTime"))
        or _extract_year_from_any(_pick(header, "createTime"))
        or datetime.now().year
    )

    # 2. Title inspection (paperName / evaluationName / examName)
    titles = " ".join(
        str(x) for x in [
            _pick(payload, "paperName", "paper_name"),
            _pick(payload, "evaluationName", "evaluation_name"),
            _pick(payload, "examName", "exam_name"),
            _pick(header, "examName", "paperName"),
        ] if x
    )
    if titles:
        # 2026年12月 / 2026.12 / 2026-12 / 2026/12
        m_full = re.search(r"(20\d{2})\s*[年./-]\s*(1[0-2]|0?[1-9])(?:\s*月|(?=\D|$))", titles)
        if m_full:
            return f"{m_full.group(1)}-{int(m_full.group(2)):02d}", "title_full_date"
        # 26年12月 / 26.12 / 26秋12月
        m_short = re.search(r"(?<!\d)(2[5-9])\s*(?:年|[./-]|春|暑|秋|寒)\s*(1[0-2]|0?[1-9])\s*月?", titles)
        if m_short:
            return f"20{m_short.group(1)}-{int(m_short.group(2)):02d}", "title_short_date"
        # 12月 (numeric month only)
        m_mon = re.search(r"(?<!\d)(1[0-2]|0?[1-9])\s*月", titles)
        if m_mon:
            return f"{ref_year}-{int(m_mon.group(1)):02d}", "title_month_only"
        # 十二月 / 一月 (Chinese numerals)
        m_cn = re.search(r"(十二|十一|十|九|八|七|六|五|四|三|二|一)月", titles)
        if m_cn:
            mon_num = CN_MONTH_MAP[m_cn.group(1)]
            return f"{ref_year}-{mon_num:02d}", "title_cn_month"

    # Creation dates apply when the exam and its title carry no month.
    for key in ("paperCreateTime", "evaluationCreateTime", "createTime"):
        month = timestamp_month(_pick(payload, key) or _pick(header, key))
        if month:
            return month, f"timestamp:{key}"

    return None, "undetected"


def resolve_subject(payload: Dict[str, Any]) -> Optional[str]:
    header = payload.get("header") if isinstance(payload.get("header"), dict) else {}
    sid = str(_pick(payload, "subjectId", "subject_id") or _pick(header, "subjectId") or "").strip()
    if sid:
        return MP_SUBJECT_ID_TO_NAME.get(sid)
    return None


def evaluate_admission(payload: Dict[str, Any], config: Dict[str, Any]) -> Dict[str, Any]:
    """
    六维准入判断：严格过滤仅放行 高中私塾 + 高三 + 阶段考 + 已批阅有效单 + 目标五科 + 白名单月份（默认 2026-12）。
    """
    if not config.get("enabled", True):
        return {"admitted": False, "reason_code": "SYNC_DISABLED", "reason": "中台自动同步开关当前已关闭"}

    header = payload.get("header") if isinstance(payload.get("header"), dict) else {}

    # 1. 产品线：高中私塾
    pl_id = str(_pick(payload, "productLineId", "product_line_id") or _pick(header, "productLineId") or "").strip()
    pl_name = str(_pick(payload, "productLineName", "product_line_name") or _pick(header, "productLineName") or "").strip()
    expected_pl_id = MP_PRODUCT_LINE_HIGH_SCHOOL_SISHU
    expected_pl_name = str(config.get("product_line_name") or "高中私塾")
    if pl_id:
        if pl_id != expected_pl_id:
            return {
                "admitted": False,
                "reason_code": "PRODUCT_LINE_MISMATCH",
                "reason": f"产品线不符：收到 {pl_name or pl_id}，仅录入 {expected_pl_name}({expected_pl_id})",
            }
    else:
        return {
            "admitted": False,
            "reason_code": "PRODUCT_LINE_MISSING",
            "reason": "缺少产品线标识 productLineId / productLineName（须为高中私塾）",
        }

    # 2. 考试类型：阶段考 (STAGE)
    ev_type = str(_pick(payload, "evaluationType", "evaluation_type", "scene") or _pick(header, "evaluationType") or "").strip()
    ev_type_upper = ev_type.upper()
    if ev_type_upper not in (MP_EVALUATION_TYPE_STAGE, "阶段考"):
        return {
            "admitted": False,
            "reason_code": "EVALUATION_TYPE_MISMATCH",
            "reason": f"考试类型不符：收到 {ev_type or '空'}，仅录入阶段考 (STAGE)",
        }

    # 3. 年级：高三
    g_id = str(_pick(payload, "gradeId", "grade_id") or _pick(header, "gradeId") or "").strip()
    g_name = str(_pick(payload, "gradeName", "grade_name") or _pick(header, "gradeName") or "").strip()
    expected_g_id = MP_GRADE_SENIOR_3
    expected_g_name = str(config.get("grade_name") or "高三")
    if g_id:
        if g_id != expected_g_id:
            return {
                "admitted": False,
                "reason_code": "GRADE_MISMATCH",
                "reason": f"年级不符：收到 {g_name or g_id}，仅录入 {expected_g_name}({expected_g_id})",
            }
    else:
        return {
            "admitted": False,
            "reason_code": "GRADE_MISSING",
            "reason": "缺少年级标识 gradeId / gradeName（须为高三）",
        }

    # 4. 批阅状态与有效性
    review_status = str(_pick(payload, "reviewStatus", "review_status") or _pick(header, "reviewStatus") or "").strip().upper()
    validity = payload.get("validity",header.get("validity"))
    if review_status not in (MP_REVIEW_STATUS_COMPLETED, "已批阅", "已完成"):
        return {
            "admitted": False,
            "reason_code": "REVIEW_STATUS_NOT_COMPLETED",
            "reason": f"工单尚未批阅完成：当前状态 {review_status or '空'}（须为 COMPLETED）",
        }
    if validity is not None and (not isinstance(validity,str) or validity.strip().upper()=="INVALID"):
        return {
            "admitted": False,
            "reason_code": "VALIDITY_INVALID",
            "reason": "无效或格式错误的工单有效性标记",
        }

    # 5. 学科检查
    subject = resolve_subject(payload)
    allowed_subjects = config.get("allowed_subjects") or list(SUPPORTED_SUBJECTS)
    if not subject or subject not in allowed_subjects:
        return {
            "admitted": False,
            "reason_code": "SUBJECT_NOT_SUPPORTED",
            "reason": f"学科不在高三保分范围内：识别为 {subject or '未知'}",
        }

    # 6. 月份白名单（默认仅放行 ["2026-12"] 十二月新卷）
    exam_id = _id(_pick(payload, "evaluationExamId", "examId","exam_id") or _pick(header, "evaluationExamId"))
    paper_id = _id(_pick(payload, "paperId","paper_id") or _pick(header,"paperId"))
    detected_month, month_source = detect_exam_month(payload)
    allowed_months = config.get("allowed_months", ["2026-12"])
    # Historical ID approvals and the old UI switch never widen permitted months.
    if not detected_month:
        return {
            "admitted": False,
            "reason_code": "MONTH_UNDETECTED",
            "reason": "无法识别试卷归属月份（请在中台试卷名含“12月/2026.12”或推送 examMonth 字段）",
            "detected_month": None,
            "month_source": month_source,
        }
    if detected_month not in allowed_months:
        return {
            "admitted": False,
            "reason_code": "MONTH_NOT_ALLOWED",
            "reason": f"试卷归属月份为 {detected_month}（来源：{month_source}），当前仅开放录入：{', '.join(allowed_months)}",
            "detected_month": detected_month,
            "month_source": month_source,
        }

    return {
        "admitted": True,
        "subject": subject,
        "detected_month": detected_month,
        "month_source": month_source,
        "exam_id": exam_id,
        "paper_id": paper_id,
    }


# ---------------------------------------------------------------------------
# 中台题目难度 & 知识标签 & 班型/校区 映射器
# ---------------------------------------------------------------------------
def map_mp_difficulty_to_tier(difficulty: Any, coeff: Any = None) -> str:
    """将中台难度枚举 (EASY/MEDIUM/HARD) 或难度系数 (0~100) 映射至保分四档 ①②③④。"""
    if difficulty is not None and str(difficulty).strip() in ("①", "②", "③", "④", "1", "2", "3", "4"):
        return normalize_tier(difficulty)
    if coeff is not None and str(coeff).strip() != "":
        try:
            c = float(coeff)
            if 0 < c <= 1:
                c *= 100.0
            if c >= 75:
                return "①"
            if c >= 50:
                return "②"
            if c >= 28:
                return "③"
            return "④"
        except (TypeError, ValueError):
            pass
    d = str(difficulty or "").strip().upper()
    if d in ("EASY", "VERY_EASY", "SIMPLE", "简单", "容易"):
        return "①"
    if d in ("MEDIUM_EASY", "MEDIUM", "NORMAL", "MODERATE", "中等", "中档", "较易"):
        return "②"
    if d in ("MEDIUM_HARD", "HARD_MEDIUM", "较难", "中难"):
        return "③"
    if d in ("HARD", "VERY_HARD", "DIFFICULT", "困难", "压轴"):
        return "④"
    return "②"


def match_official_tag(subject: str, raw_tags: Any, section: str, tags_catalog: Dict[str, List[Dict[str, Any]]]) -> str:
    """将中台题目 KNOWLEDGE 标签名自动对齐至家辉官方四级知识树标签。"""
    candidates: List[str] = []
    if isinstance(raw_tags, str) and raw_tags.strip():
        candidates.append(raw_tags.strip())
    elif isinstance(raw_tags, list):
        for t in raw_tags:
            if isinstance(t, str) and t.strip():
                candidates.append(t.strip())
            elif isinstance(t, dict):
                if t.get("tagType") in (None, "", "KNOWLEDGE"):
                    nm = str(t.get("tagName") or t.get("name") or t.get("label") or "").strip()
                    if nm:
                        candidates.append(nm)

    subj_tags = tags_catalog.get(subject) or []
    labels={t["label"] for t in subj_tags if isinstance(t.get("label"),str)}
    for c in candidates:
        normalized=c.replace("|","｜")
        if normalized in labels:
            return normalized
    for c in candidates:
        leaf=re.split(r"[|｜>/]",c)[-1].strip()
        matches=[label for label in labels if label==leaf or label.endswith("｜"+leaf)]
        if len(matches)==1:
            return matches[0]
    if candidates:
        return candidates[0].replace("|", "｜")
    return section or "综合应用"


def parse_class_tier(class_level_name: Any, class_name: Any) -> str:
    text = f"{class_level_name or ''} {class_name or ''}"
    for tier in ("卓越", "领航", "腾飞", "乘风"):
        if tier in text:
            return tier
    up = str(class_level_name or "").upper()
    if "S+" in up:
        return "卓越"
    if up.startswith("S"):
        return "领航"
    if "A+" in up:
        return "腾飞"
    if "A" in up:
        return "乘风"
    return str(class_level_name or "领航").strip() or "领航"


def parse_campus(campus_name: Any, class_name: Any) -> str:
    if campus_name and str(campus_name).strip():
        return str(campus_name).strip()
    m = re.search(r"【([^】]+)】", str(class_name or ""))
    return m.group(1).strip() if m else ""


class RevisionConflict(ValueError):
    pass


def _id(value):
    if value is None:
        return ""
    if isinstance(value, str):
        value = value.strip()
        if len(value) > 160:
            raise ValueError("标识字段过长")
        return value
    if type(value) is int and 0 <= value <= 9007199254740991:
        return str(value)
    raise ValueError("标识字段须为字符串或安全范围内的整数")


def _storage_id(value):
    return value if re.fullmatch(r"[A-Za-z0-9_-]{1,90}", value) and not value.startswith("xh_") else "xh_" + hashlib.sha256(value.encode()).hexdigest()[:32]


def _points(value):
    if type(value) not in (int, float, str):
        raise ValueError("须提供有效的题目分数")
    try:
        n = float(value)
    except (ValueError, OverflowError):
        raise ValueError("须提供有效的题目分数") from None
    if not math.isfinite(n) or n < 0:
        raise ValueError("题目分数必须为有限非负数")
    return n


def _review_time(value):
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(str(value).replace("Z","+00:00"))
        if dt.tzinfo is None:
            from zoneinfo import ZoneInfo
            dt = dt.replace(tzinfo=ZoneInfo("Asia/Shanghai"))
        return dt.astimezone(timezone.utc).isoformat()
    except (ValueError, OverflowError):
        raise ValueError("reviewedAt 日期时间无效") from None


def _input_fingerprint(row):
    # Hash only source-owned fields. Teacher notes, contract details and the local sync time
    # may legitimately change between deliveries of the same completed work order.
    fields = ("name","student_no","mp_student_id","class_name","class_type","campus_name",
              "teacher_name","source_paper","mp_exam_id","mp_paper_id","mp_answer_card_no")
    signature = {key:row.get(key) or "" for key in fields}
    signature["scores"] = {key:struct.pack(">d",float(value) or 0.0).hex() for key,value in row["scores"].items()}
    return hashlib.sha256(json.dumps(signature,ensure_ascii=False,sort_keys=True,separators=(",",":")).encode()).hexdigest()


def _report_url(base, work_order_id):
    return base.rstrip("/") + "/?" + urlencode({"embed":"middle-platform", "workOrderId":work_order_id, "action":"report"})


def _flatten_question_items(payload: Dict[str, Any]) -> List[Dict[str, Any]]:
    """
    兼容中台多种题目结构：
    - payload.questionScores / items / questions / answerDetails
    - 若题目下带 subQuestions / blanks 子题得分数组，自动展开为细粒度计分项（与保分系统每小问计分一致）
    """
    raw_items = (
        payload.get("questionScores")
        or payload.get("question_scores")
        or payload.get("items")
        or payload.get("questions")
        or payload.get("answerDetails")
        or []
    )
    if not isinstance(raw_items, list):
        return []

    flat: List[Dict[str, Any]] = []
    for idx, item in enumerate(raw_items, 1):
        if not isinstance(item, dict):
            raise ValueError("题目须为对象")
        subs = item.get("subQuestions") or item.get("sub_questions") or item.get("blanks")
        if isinstance(subs, list) and subs:
            parent_no = str(_pick(item, "displayNo", "qno", "questionNo", default=str(idx)))
            parent_sec = str(_pick(item, "sectionLabel", "section", "questionTypeName", default="综合题"))
            for s_idx, sub in enumerate(subs, 1):
                if not isinstance(sub, dict):
                    raise ValueError("子题须为对象")
                sub_no = str(_pick(sub, "displayNo", "qno", "questionNo", default=f"{parent_no}({s_idx})"))
                merged = dict(sub)
                merged.setdefault("sectionLabel", parent_sec)
                merged["displayNo"] = sub_no
                if not merged.get("knowledgeTags") and not merged.get("tags"):
                    merged["tags"] = item.get("knowledgeTags") or item.get("tags")
                if merged.get("difficulty") is None and item.get("difficulty") is not None:
                    merged["difficulty"] = item.get("difficulty")
                if merged.get("difficultyCoefficient") is None and item.get("difficultyCoefficient") is not None:
                    merged["difficultyCoefficient"] = item.get("difficultyCoefficient")
                flat.append(merged)
        else:
            flat.append(item)
    return flat


def _build_paper_from_mp(
    paper_id: str,
    mp_paper_id: str,
    mp_exam_id: str,
    paper_name: str,
    subject: str,
    detected_month: str,
    items: List[Dict[str, Any]],
    tags_catalog: Dict[str, List[Dict[str, Any]]],
    declared_full: Any = None,
) -> Dict[str, Any]:
    questions: List[Dict[str, Any]] = []
    for idx, item in enumerate(items, 1):
        qno = str(_pick(item, "displayNo", "qno", "questionNo", default=str(idx))).strip()
        sec = str(_pick(item, "sectionLabel", "section", "questionTypeName", "questionType", default="测评题")).strip()
        full_s = _points(_pick(item, "fullScore", "score", "totalScore", "defaultScore"))
        diff = map_mp_difficulty_to_tier(
            _pick(item, "difficulty", "tier"),
            _pick(item, "difficultyCoefficient", "difficulty_coefficient"),
        )
        raw_tags = item.get("knowledgeTags") or item.get("tags") or item.get("tag")
        tag = match_official_tag(subject, raw_tags, sec, tags_catalog)
        qid = f"q{idx}"
        mp_qid = _id(_pick(item, "questionId", "topicId", "id"))
        official = any(t.get("label")==tag for t in tags_catalog.get(subject,[]))
        questions.append({
            "id": qid,
            "index": idx,
            "mp_question_id": mp_qid or None,
            "section": sec,
            "module": sec,
            "qno": qno,
            "score_col": f"第{idx}题",
            "tag": tag,
            "tag_pending_review": not official,
            "score": round_score(full_s, 2),
            "difficulty": diff,
            "answer": str(_pick(item, "standardAnswer", "answer", default="以中台标准答案为准")).strip()[:500],
            "stem": str(_pick(item, "stem", "stemSummary", default=f"中台第 {qno} 题（{sec}）")).strip()[:600],
        })

    sum_full = round_score(sum(q["score"] for q in questions), 2)
    if sum_full <= 0 or (declared_full is not None and abs(sum_full - _points(declared_full)) > 0.001):
        raise ValueError("题目满分之和须与声明卷面满分相符")
    full_mark = sum_full
    period = "月份待核"
    if detected_month:
        year_str, mon_str = detected_month.split("-")
        period = f"{year_str}年{int(mon_str)}月"
    term_label = f"{period}阶段考（中台同步）"
    return {
        "id": paper_id,
        "name": paper_name or f"高三{subject}{period}阶段考",
        "category": "middle_platform",
        "term": term_label,
        "sync_month": detected_month,
        "subject": subject,
        "full_mark": full_mark,
        "source": "middle_platform",
        "middle_platform_paper_id": mp_paper_id or None,
        "middle_platform_exam_id": mp_exam_id or None,
        "source_file": f"中台测评工单自动同步 ({period})",
        "description": f"由中台同步（高中私塾·高三·阶段考·{period}），共 {len(questions)} 题。",
        "created_at": datetime.now().isoformat(),
        "questions": questions,
    }


def _map_student_scores(paper: Dict[str, Any], items: List[Dict[str, Any]]) -> Dict[str, float]:
    """Use stable identities. Each parent must have a complete aggregate or complete children."""
    by_id, by_no = {}, {}
    def index(mapping, key, question):
        if key:
            mapping.setdefault(str(key).strip(), []).append(question)
    for parent in paper["questions"]:
        for q in [parent, *(parent.get("sub_questions") or [])]:
            for key in {q.get("mp_question_id"), q["id"]}:
                index(by_id, key, q)
            index(by_no, q.get("exam_qno") or q.get("qno"), q)
    scores = {}
    for item in items:
        qid = _id(_pick(item,"questionId","topicId","id"))
        no = _id(_pick(item,"displayNo","qno","questionNo"))
        by_identity = by_id.get(qid) or []
        by_number = by_no.get(no) or []
        fm = _points(_pick(item,"fullScore","score","totalScore","defaultScore"))
        if by_identity and by_number:
            choices = [q for q in by_identity if q in by_number]
        else:
            choices = by_identity or by_number
        if len(choices) > 1:
            choices = [q for q in choices if abs(float(q["score"])-fm)<=.001]
        if len(choices) != 1:
            raise ValueError("题号无法唯一匹配目标试卷")
        target = choices[0]
        if qid and target.get("mp_question_id") and not by_identity:
            raise ValueError("工单的题目标识与对应试卷题号冲突")
        if target["id"] in scores:
            raise ValueError("工单存在重复题号")
        value = _points(_pick(item,"earnedScore","getScore","studentScore","scoreGot","earned"))
        if abs(fm-float(target["score"])) > .001 or value > fm:
            raise ValueError("题目满分不匹配或实得分超出上限")
        scores[target["id"]] = value
    for parent in paper["questions"]:
        sub = parent.get("sub_questions") or []
        selected = [q["id"] for q in sub if q["id"] in scores]
        if parent["id"] in scores and selected:
            raise ValueError("同一大题不能同时提交大题分与小题分")
        if parent["id"] not in scores and (not sub or len(selected) != len(sub)):
            raise ValueError("已批阅工单须提交完整的对应题目得分")
    return scores


# ---------------------------------------------------------------------------
# 主入库入口：过滤 -> 匹配/自动建卷 -> 幂等写入学生成绩 -> 实时计算保分
# ---------------------------------------------------------------------------
def ingest_work_order(
    state: Dict[str, Any],
    payload: Dict[str, Any],
    tags_catalog: Dict[str, List[Dict[str, Any]]],
    base_public_url: str = "",
) -> Dict[str, Any]:
    """
    处理单条中台批改完成工单，幂等写入 state（内存事务对象，由调用方提交持久化）。
    返回结构化响应，包含入库状态、跳过原因或实时保分测算结果与报告直达链接。
    """
    for obj in [payload, payload.get("header"),payload.get("student")]:
        if isinstance(obj,dict):
            for key,val in obj.items():
                if key.endswith(("Id","_id","No")) or key in ("id","student_no","work_order_id"):
                    _id(val)
    config, logs = ensure_mp_state(state)
    header = payload.get("header") if isinstance(payload.get("header"), dict) else {}
    student_obj = payload.get("student") if isinstance(payload.get("student"), dict) else {}

    work_order_id = _id(_pick(payload, "workOrderId", "work_order_id", "id") or _pick(header,"id"))
    if not work_order_id:
        raise ValueError("缺少必填字段 workOrderId（中台工单 ID）")

    student_name = str(
        _pick(student_obj, "studentName", "name")
        or _pick(payload, "studentName", "student_name")
        or _pick(header, "studentName")
        or ""
    ).strip()
    student_no = _id(
        _pick(student_obj, "studentNo", "student_no")
        or _pick(payload, "studentNo", "student_no")
        or _pick(header, "studentNo")
        or ""
    ).strip()
    paper_name = str(
        _pick(payload, "paperName", "paper_name", "examName", "evaluationName")
        or _pick(header, "examName")
        or ""
    ).strip()

    def _record_log(status: str, reason_code: str = "", detail: str = "", paper_id: str = "", detected_month: Optional[str] = None):
        if status == "skipped" and any(r.get("work_order_id")==work_order_id and r.get("reason_code")==reason_code and r.get("detected_month")==detected_month for r in logs):
            return
        logs.insert(0, {
            "at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "work_order_id": work_order_id,
            "paper_name": paper_name,
            "paper_id": paper_id,
            "detected_month": detected_month,
            "status": status,
            "reason_code": reason_code,
            "detail": detail,
        })
        del logs[50:]

    # 1. 六维准入过滤
    gate = evaluate_admission(payload, config)
    if not gate["admitted"]:
        _record_log("skipped", gate["reason_code"], gate["reason"], detected_month=gate.get("detected_month"))
        return {
            "ok": True,
            "status": "skipped",
            "admitted": False,
            "work_order_id": work_order_id,
            "reason_code": gate["reason_code"],
            "reason": gate["reason"],
            "detected_month": gate.get("detected_month"),
            "allowed_months": config.get("allowed_months"),
        }

    subject = gate["subject"]
    detected_month = gate["detected_month"]
    mp_paper_id = gate["paper_id"]
    mp_exam_id = gate["exam_id"]

    if not student_name:
        raise ValueError("缺少学生姓名 studentName")

    items = _flatten_question_items(payload)
    if not items:
        raise ValueError("缺少逐题批改得分列表 questionScores（至少需 1 题得分才能做保分诊断）")

    # 2. 解析目标试卷 ID（优先采用 paper_id_map，其次按 mp_<paperId> / mp_exam_<examId>）
    paper_map = config.get("paper_id_map") or {}
    mapped_pid = paper_map.get(mp_paper_id) or paper_map.get(mp_exam_id)
    if mapped_pid:
        target_pid = mapped_pid
    elif mp_paper_id:
        safe_id = _storage_id(mp_paper_id)
        target_pid = f"mp_{safe_id}"
    elif mp_exam_id:
        safe_id = _storage_id(mp_exam_id)
        target_pid = f"mp_exam_{safe_id}"
    else:
        slug = hashlib.sha256(f"{subject}|{detected_month or 'undated'}|{paper_name}".encode()).hexdigest()[:10]
        candidates = [p["id"] for p in state["papers"] if p.get("source") == "middle_platform"
                      and not p.get("middle_platform_paper_id") and not p.get("middle_platform_exam_id")
                      and p["subject"] == subject and p.get("sync_month") == detected_month and p["name"] == paper_name]
        if len(candidates) > 1:
            raise RevisionConflict("AMBIGUOUS_PAPER")
        target_pid = candidates[0] if candidates else f"mp_{(detected_month or 'undated').replace('-', '')}_{slug}"

    papers = state["papers"]
    paper = next((p for p in papers if p["id"] == target_pid), None)
    paper_created = False

    declared_full = _pick(payload,"fullScore","full_mark")
    if declared_full is None:
        declared_full = _pick(header,"fullScore","full_mark")
    if paper is None:
        if mapped_pid or not config.get("auto_create_paper", True):
            _record_log("skipped", "PAPER_NOT_MAPPED", f"未预设试卷映射且 auto_create_paper=false (paperId={mp_paper_id})", detected_month=detected_month)
            return {
                "ok": True,
                "status": "skipped",
                "admitted": False,
                "work_order_id": work_order_id,
                "reason_code": "PAPER_NOT_MAPPED",
                "reason": "该中台试卷尚未在保分系统建立映射，且已关闭自动建卷",
            }
        paper = _build_paper_from_mp(
            paper_id=target_pid,
            mp_paper_id=mp_paper_id,
            mp_exam_id=mp_exam_id,
            paper_name=paper_name,
            subject=subject,
            detected_month=detected_month,
            items=items,
            tags_catalog=tags_catalog,
            declared_full=declared_full,
        )
        paper_created = True

    # 3. 逐题得分映射 & 学生信息归一化
    if declared_full is not None and abs(_points(declared_full) - float(paper["full_mark"])) > .001:
        raise ValueError("声明满分与目标试卷满分不一致")
    if paper["subject"] != subject:
        raise ValueError("学科与映射后的试卷不一致")
    scores = _map_student_scores(paper, items)
    if not scores:
        raise ValueError("未能将 questionScores 匹配到目标试卷的任何题目，请检查题号 displayNo 或 questionId")

    class_name = str(_pick(student_obj, "className", "class_name") or _pick(payload, "className") or _pick(header, "className") or "").strip()
    class_level = str(_pick(student_obj, "classLevelName", "class_level_name") or _pick(payload, "classLevelName") or _pick(header, "classLevelName") or "").strip()
    campus_name = parse_campus(_pick(student_obj, "campusName") or _pick(payload, "campusName"), class_name)
    teacher_name = str(_pick(student_obj, "teacherName") or _pick(payload, "teacherName", "reviewerName") or "").strip()
    answer_card_no = str(_pick(payload, "answerCardNo") or _pick(header, "answerCardNo") or "").strip()
    reviewed_at = _review_time(_pick(payload, "reviewedAt") or _pick(header, "reviewedAt"))
    student_list = state["students"].get(target_pid, [])
    canonical_stu_id = "mp_wo_" + _storage_id(work_order_id)
    existing_idx = -1
    for pid, roster in state["students"].items():
        for i, existing in enumerate(roster):
            if existing.get("mp_work_order_id") == work_order_id:
                if pid != target_pid:
                    raise RevisionConflict("WORK_ORDER_CONFLICT")
                existing_idx = i
    prev = student_list[existing_idx] if existing_idx >= 0 else None
    if prev is None and any(s.get("id")==canonical_stu_id for s in student_list):
        raise RevisionConflict("WORK_ORDER_CONFLICT")
    mp_student_id = _id(_pick(student_obj,"studentId","id") or _pick(payload,"studentId"))
    if prev and prev.get("mp_student_id") and mp_student_id and mp_student_id!=prev["mp_student_id"]:
        raise RevisionConflict("WORK_ORDER_CONFLICT")
    if prev and prev["name"] != student_name:
        confirmed = ((student_no and student_no==prev.get("student_no")) or
                     (mp_student_id and mp_student_id==prev.get("mp_student_id")))
        if not confirmed:
            raise RevisionConflict("WORK_ORDER_CONFLICT")
    student_record = {
        "id": prev["id"] if prev else canonical_stu_id,
        "paper_id": target_pid,
        "name": student_name,
        "student_no": student_no or (prev.get("student_no") if prev else None),
        "mp_student_id": mp_student_id or (prev.get("mp_student_id") if prev else None),
        "grade_level": "高三",
        "class_name": class_name,
        "class_type": parse_class_tier(class_level, class_name),
        "campus_name": campus_name or None,
        "teacher_name": teacher_name or None,
        "source_paper": paper_name or paper["name"],
        "scores": scores,
        "contract_score": prev.get("contract_score") if prev else None,
        "note": prev.get("note","") if prev else f"中台工单自动同步（{detected_month}）",
        "source": "middle_platform",
        "mp_work_order_id": work_order_id,
        "mp_exam_id": mp_exam_id or None,
        "mp_paper_id": mp_paper_id or None,
        "mp_answer_card_no": answer_card_no or None,
        "mp_reviewed_at": reviewed_at,
        "mp_synced_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }

    student_record["mp_input_fingerprint"] = _input_fingerprint(student_record)
    action_status = "updated" if prev else "imported"
    if prev:
        if prev.get("student_no") and student_no and prev["student_no"] != student_no:
            raise RevisionConflict("WORK_ORDER_CONFLICT")
        previous_time = _review_time(prev.get("mp_reviewed_at"))
        digest = prev.get("mp_input_fingerprint") or _input_fingerprint(prev)
        same = reviewed_at == previous_time and student_record["mp_input_fingerprint"] == digest
        if same:
            action_status = "duplicate"
        elif previous_time and (not reviewed_at or reviewed_at < previous_time):
            return {"ok":True,"status":"skipped","admitted":False,"reason_code":"STALE_REVISION","work_order_id":work_order_id}
        elif reviewed_at == previous_time:
            raise RevisionConflict("REVISION_CONFLICT")
    active_record = prev if action_status == "duplicate" else student_record
    calc = calculate_student(paper, active_record["scores"], state["rules"], active_record.get("contract_score"))
    report_url = _report_url(base_public_url,work_order_id)
    if action_status != "duplicate":
        if paper_created:
            papers.append(paper)
        if prev:
            student_list[existing_idx] = {**prev,**student_record}
        else:
            state["students"].setdefault(target_pid, []).append(student_record)
        _record_log(action_status,"ADMITTED","已完成工单同步",paper_id=target_pid,detected_month=detected_month)

    return {
        "ok": True,
        "status": action_status,
        "admitted": True,
        "paper_created": paper_created,
        "work_order_id": work_order_id,
        "paper_id": target_pid,
        "paper_name": paper["name"],
        "subject": subject,
        "detected_month": detected_month,
        "month_source": gate["month_source"],
        "student_id": student_record["id"],
        "matched_questions": len(scores),
        "total_questions": len(paper["questions"]),
        "guarantee_calc": {
            "current_total": calc["current_total"],
            "full_mark": paper["full_mark"],
            "final_score": calc["final_score"],
            "grade": calc.get("grade"),
            "band_label": calc["band_label"],
            "eligible": calc["guarantee_eligible"],
            "guarantee_eligible": calc["guarantee_eligible"],
            "guarantee_status": calc["guarantee_status"],
        },
        "report_preview_url": report_url,
    }


def lookup_work_order_record(
    state: Dict[str, Any],
    work_order_id: str = "",
    student_no: str = "",
    mp_paper_id: str = "",
    base_public_url: str = "",
) -> Optional[Dict[str, Any]]:
    """供中台工单行内「生成保分报告」按钮反查该工单是否已入库并返回直达报告链接。"""
    wo = str(work_order_id or "").strip()
    sno = str(student_no or "").strip()
    mp_pid = str(mp_paper_id or "").strip()
    papers_by_id = {p["id"]: p for p in state.get("papers", [])}

    matches = []
    for pid, stus in (state.get("students") or {}).items():
        paper = papers_by_id.get(pid)
        if not paper:
            continue
        for stu in stus:
            if not stu.get("mp_work_order_id"):
                continue
            if wo and stu.get("mp_work_order_id") != wo or sno and stu.get("student_no") != sno:
                continue
            if mp_pid and mp_pid not in (pid,stu.get("mp_paper_id"),paper.get("middle_platform_paper_id")):
                continue
            matches.append((pid,paper,stu))
    if len(matches)>1:
        raise RevisionConflict("AMBIGUOUS_LOOKUP")
    if not matches:
        return None
    pid,paper,stu = matches[0]
    calc = calculate_student(paper,stu.get("scores") or {},state["rules"],stu.get("contract_score"))
    return {"found":True,"paper_id":pid,"paper_name":paper["name"],"subject":paper["subject"],
            "student_id":stu["id"],"work_order_id":stu["mp_work_order_id"],
            "current_total":calc["current_total"],"final_score":calc["final_score"],
            "grade":calc.get("grade"),"guarantee_eligible":calc["guarantee_eligible"],
            "guarantee_status":calc["guarantee_status"],
            "report_preview_url":_report_url(base_public_url,stu["mp_work_order_id"])}
