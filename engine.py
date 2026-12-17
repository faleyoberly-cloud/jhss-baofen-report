"""
家辉私塾高三保分智能测算引擎
按当前选定的五科规则计算，完整保留 2025 二模卷参考系数。
"""
from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, List, Any, Optional
import copy
import math
import re

DIFFICULTY_LEVELS = [
    {"code": "①", "label": "① 稳拿分（送分基础）", "short": "稳拿分", "desc": "送分基础"},
    {"code": "②", "label": "② 中档提分（方法常规）", "short": "中档提分", "desc": "方法常规"},
    {"code": "③", "label": "③ 攻坚（难题综合）", "short": "攻坚", "desc": "难题综合"},
    {"code": "④", "label": "④ 压轴/上限（区分所在）", "short": "压轴/上限", "desc": "区分所在"},
]

ERMO_REFERENCE_RULES: Dict[str, Any] = {
    "语文": {
        "full_mark": 150,
        "has_grade": False,
        "bands": [
            {"label": "≤90", "max": 90, "rates": {"①": 0.65, "②": 0.30, "③": 0.00, "④": 0.00}},
            {"label": "90<分数≤105", "max": 105, "rates": {"①": 0.65, "②": 0.35, "③": 0.05, "④": 0.05}},
            {"label": "105<分数≤115", "max": 115, "rates": {"①": 0.70, "②": 0.40, "③": 0.10, "④": 0.05}},
            {"label": ">115", "max": None, "rates": {"①": 0.70, "②": 0.40, "③": 0.15, "④": 0.10}},
        ],
    },
    "数学": {
        "full_mark": 150,
        "has_grade": False,
        "bands": [
            {"label": "≤105", "max": 105, "rates": {"①": 0.75, "②": 0.40, "③": 0.10, "④": 0.00}},
            {"label": "105<分数≤115", "max": 115, "rates": {"①": 0.75, "②": 0.45, "③": 0.15, "④": 0.10}},
            {"label": "115<分数≤125", "max": 125, "rates": {"①": 0.80, "②": 0.50, "③": 0.20, "④": 0.10}},
            {"label": ">125", "max": None, "rates": {"①": 0.80, "②": 0.50, "③": 0.25, "④": 0.15}},
        ],
    },
    "英语": {
        "full_mark": 140,
        "has_grade": False,
        "bands": [
            {"label": "≤100", "max": 100, "rates": {"①": 0.75, "②": 0.40, "③": 0.10, "④": 0.00}},
            {"label": "100<分数≤115", "max": 115, "rates": {"①": 0.75, "②": 0.45, "③": 0.15, "④": 0.10}},
            {"label": "115<分数≤125", "max": 125, "rates": {"①": 0.80, "②": 0.50, "③": 0.20, "④": 0.10}},
            {"label": ">125", "max": None, "rates": {"①": 0.80, "②": 0.50, "③": 0.25, "④": 0.15}},
        ],
    },
    "物理": {
        "full_mark": 100,
        "has_grade": True,
        "grades": [
            {"min": 90, "grade": "A"},
            {"min": 85, "grade": "B+"},
            {"min": 78, "grade": "B"},
            {"min": 65, "grade": "B-"},
            {"min": None, "grade": "不保分"},
        ],
        "bands": [
            {"label": "≤65", "max": 65, "rates": {"①": 0.75, "②": 0.40, "③": 0.10, "④": 0.00}},
            {"label": "65<分数≤75", "max": 75, "rates": {"①": 0.75, "②": 0.45, "③": 0.15, "④": 0.10}},
            {"label": "75<分数≤85", "max": 85, "rates": {"①": 0.80, "②": 0.50, "③": 0.20, "④": 0.10}},
            {"label": ">85", "max": None, "rates": {"①": 0.80, "②": 0.50, "③": 0.25, "④": 0.15}},
        ],
    },
    "化学": {
        "full_mark": 100,
        "has_grade": True,
        "grades": [
            {"min": 90, "grade": "A"},
            {"min": 85, "grade": "B+"},
            {"min": 78, "grade": "B"},
            {"min": 65, "grade": "B-"},
            {"min": None, "grade": "不保分"},
        ],
        "bands": [
            {"label": "≤65", "max": 65, "rates": {"①": 0.75, "②": 0.40, "③": 0.10, "④": 0.00}},
            {"label": "65<分数≤75", "max": 75, "rates": {"①": 0.75, "②": 0.45, "③": 0.15, "④": 0.10}},
            {"label": "75<分数≤85", "max": 85, "rates": {"①": 0.80, "②": 0.50, "③": 0.20, "④": 0.10}},
            {"label": ">85", "max": None, "rates": {"①": 0.80, "②": 0.50, "③": 0.25, "④": 0.15}},
        ],
    },
}


def _bands(rows):
    """Each row specifies the band label, inclusive upper bound and four recovery rates."""
    return [{"label": label, "max": upper, "rates": dict(zip("①②③④", rates))}
            for label, upper, *rates in rows]


_PREVIOUS_DEFAULT_RULES = copy.deepcopy(ERMO_REFERENCE_RULES)
_PREVIOUS_DEFAULT_RULES["数学"].update(min_guarantee_score=84, bands=_bands([
    ("≤65（极低基础）", 65, 0.15, 0.05, 0.00, 0.00),
    ("65<分数≤84（薄弱）", 84, 0.35, 0.20, 0.05, 0.00),
    ("84<分数≤105（夯实）", 105, 0.45, 0.30, 0.05, 0.00),
    ("105<分数≤125（提分）", 125, 0.45, 0.30, 0.10, 0.00),
    (">125（冲刺拔尖）", None, 0.50, 0.30, 0.15, 0.05),
]))
_PREVIOUS_DEFAULT_RULES["英语"].update(min_guarantee_score=77, bands=_bands([
    ("≤60（极低基础）", 60, 0.15, 0.05, 0.00, 0.00),
    ("60<分数≤77（薄弱）", 77, 0.35, 0.20, 0.05, 0.00),
    ("77<分数≤98（夯实）", 98, 0.55, 0.40, 0.10, 0.00),
    ("98<分数≤115（提分）", 115, 0.55, 0.40, 0.10, 0.05),
    (">115（冲刺拔尖）", None, 0.55, 0.40, 0.15, 0.05),
]))
for _subject in ("物理", "化学"):
    _PREVIOUS_DEFAULT_RULES[_subject]["bands"] = _bands([
        ("≤38（极低基础）", 38, 0.15, 0.05, 0.00, 0.00),
        ("38<分数≤50（薄弱）", 50, 0.35, 0.20, 0.05, 0.00),
        ("50<分数≤68（夯实）", 68, 0.50, 0.35, 0.20, 0.05),
        ("68<分数≤82（提分）", 82, 0.50, 0.35, 0.20, 0.10),
        (">82（冲A拔尖）", None, 0.55, 0.35, 0.25, 0.15),
    ])

RULES_CALIBRATION_VERSION = 2
DEFAULT_RULES = copy.deepcopy(_PREVIOUS_DEFAULT_RULES)
for _subject, _new_rates in {
    "数学": [(.15, .05, 0, 0), (.35, .20, .05, 0), (.38, .20, .05, 0), (.40, .25, .10, 0), (.50, .30, .15, .05)],
    "物理": [(.15, .05, 0, 0), (.35, .20, .05, 0), (.40, .30, .20, .05), (.45, .35, .20, .10), (.50, .30, .25, .15)],
}.items():
    for _band, _rates in zip(DEFAULT_RULES[_subject]["bands"], _new_rates):
        _band["rates"] = dict(zip("①②③④", _rates))
DEFAULT_RULES["物理"]["grades"][3]["min"] = 73


def migrate_calibrated_rules(rules, version):
    """Upgrade recognized defaults once. Explicit reference and custom rules stay selectable."""
    if version == RULES_CALIBRATION_VERSION:
        return rules
    if version is None and rules == ERMO_REFERENCE_RULES:
        return copy.deepcopy(DEFAULT_RULES)
    result = dict(rules)
    for subject in ("数学", "物理"):
        current = rules.get(subject, {})
        previous = _PREVIOUS_DEFAULT_RULES[subject]
        if current.get("bands") != previous["bands"]:
            continue
        updated = {**current, "bands": copy.deepcopy(DEFAULT_RULES[subject]["bands"])}
        if subject == "物理" and current.get("grades") == previous["grades"]:
            updated["grades"] = copy.deepcopy(DEFAULT_RULES[subject]["grades"])
        result[subject] = updated
    return result


def round_score(value: float, digits: int = 0) -> float:
    """Round as Excel does, keeping its 15 significant decimal digits."""
    decimal = Decimal(format(value, ".15g"))
    return float(decimal.quantize(Decimal(1).scaleb(-digits), rounding=ROUND_HALF_UP))


def excel_round(value: float) -> int:
    return int(round_score(value))


def decimal_value(raw):
    if isinstance(raw, str) and not re.fullmatch(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[Ee][+-]?[0-9]+)?", raw.strip()):
        return None
    try:
        value = float(raw)
    except (TypeError, ValueError):
        return None
    return value if math.isfinite(value) else None


def child_score(question, scores):
    raw = scores.get(question["id"])
    if type(raw) not in (str, int, float):
        return None
    value = decimal_value(raw)
    return min(float(question["score"]), max(0.0, value)) if value is not None else None


def question_score(question, index, scores):
    child_values = [child_score(child, scores) for child in question.get("sub_questions", [])]
    if any(v is not None for v in child_values):
        return sum(v or 0.0 for v in child_values)
    qno = str(question.get("qno", "")).strip()
    simple = qno.replace("（", "(").replace("）", ")")
    full_width = simple.replace("(", "（").replace(")", "）")
    keys = (question["id"], str(index + 1), qno, question.get("score_col"), simple, full_width,
            f"第{simple}题", f"第{full_width}题", f"第{index + 1}题")
    raw = next((scores[k] for k in keys if k and scores.get(k) is not None), None)
    value = decimal_value(raw)
    return min(float(question["score"]), max(0.0, value)) if value is not None else 0.0


def normalize_tier(tier_str: str) -> str:
    s = str(tier_str or "").strip()
    for code in ("①", "②", "③", "④"):
        if s.startswith(code):
            return code
    if s in ("1", "一"):
        return "①"
    if s in ("2", "二"):
        return "②"
    if s in ("3", "三"):
        return "③"
    if s in ("4", "四"):
        return "④"
    return "②"


def tier_full_label(code: str) -> str:
    c = normalize_tier(code)
    for item in DIFFICULTY_LEVELS:
        if item["code"] == c:
            return item["label"]
    return DIFFICULTY_LEVELS[1]["label"]


def match_band(subject: str, total_score: float, rules: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    rule_set = rules or DEFAULT_RULES
    subj_rule = rule_set.get(subject, DEFAULT_RULES["物理"])
    for band in subj_rule["bands"]:
        if band["max"] is None or total_score <= band["max"]:
            return band
    return subj_rule["bands"][-1]


def compute_grade(subject: str, final_score: int, rules: Optional[Dict[str, Any]] = None) -> Optional[str]:
    rule_set = rules or DEFAULT_RULES
    subj_rule = rule_set.get(subject)
    if not subj_rule or not subj_rule.get("has_grade"):
        return None
    for g in subj_rule.get("grades", []):
        if g["min"] is None or final_score >= g["min"]:
            return g["grade"]
    return "不保分"


def calculate_student(
    paper: Dict[str, Any],
    scores_map: Dict[str, float],
    rules: Optional[Dict[str, Any]] = None,
    contract_score: Any = None,
) -> Dict[str, Any]:
    """
    计算单名学生在指定试卷上的四档失分、预计回收分、最终保分目标、板块分析及薄弱知识点。
    scores_map: {question_id 或 str(index): score}
    """
    subject = paper["subject"]
    questions = paper["questions"]

    tier_stats: Dict[str, Dict[str, Any]] = {
        c: {"code": c, "label": tier_full_label(c), "count": 0, "full": 0.0, "earned": 0.0, "lost": 0.0, "rate": 0.0, "recovered": 0.0}
        for c in ("①", "②", "③", "④")
    }
    section_order: List[str] = []
    section_stats: Dict[str, Dict[str, Any]] = {}

    total_full = 0.0
    total_earned = 0.0
    question_details = []

    parent_questions = []
    allocations = []

    def detail(q, full, earned, section):
        code = normalize_tier(q["difficulty"])
        return {
            "id": q["id"], "qno": q.get("exam_qno") or q["qno"], "section": section, "tag": q["tag"],
            "difficulty": code, "difficulty_label": tier_full_label(code),
            "full": full, "earned": earned, "lost": round_score(full - earned, 2),
            "score_rate": round_score(earned / full, 4) if full else 0.0,
        }

    for idx, parent in enumerate(questions):
        children = parent.get("sub_questions") or []
        full = float(parent["score"])
        earned = question_score(parent, idx, scores_map)
        section = parent.get("section") or parent.get("module") or "综合"
        total_full += full
        total_earned += earned
        if section not in section_stats:
            section_order.append(section)
            section_stats[section] = {"section": section, "count": 0, "full": 0.0, "earned": 0.0, "lost": 0.0}
        ss = section_stats[section]
        ss["count"] += len(children) or 1
        ss["full"] += full
        ss["earned"] += earned
        ss["lost"] += full - earned
        sub_scores = [child_score(child, scores_map) for child in children]
        exact = any(value is not None for value in sub_scores)
        parent_row = detail(parent, full, earned, section)
        by_tier = {}
        for i, item in enumerate(children or [parent]):
            fm = float(item["score"])
            tier = normalize_tier(item["difficulty"])
            if not children:
                actual = earned
                lost = full - earned
            elif exact:
                actual = sub_scores[i] or 0.0
                lost = fm - actual
            else:
                share = fm / full if full else 0
                actual = earned * share
                lost = (full - earned) * share
            ts = tier_stats[tier]
            ts["count"] += 1
            ts["full"] += fm
            ts["earned"] += actual
            ts["lost"] += lost
            if children:
                part = by_tier.setdefault(tier, {"full": 0.0, "lost": 0.0})
                part["full"] += fm
                part["lost"] += lost
                if exact:
                    row = detail(item, fm, actual, section)
                    row.update(parent_id=parent["id"], parent_qno=parent["qno"], score_mode="subquestion", entered=sub_scores[i] is not None)
                    question_details.append(row)
        if children:
            parent_row["score_mode"] = "exact_parent" if exact else "weighted_parent"
            parent_row["tier_weights"] = {t: round_score(v["full"] / full, 8) if full else 0 for t,v in by_tier.items()}
            parent_questions.append(parent_row)
            allocations.append((parent_row, by_tier))
        if not exact:
            question_details.append(parent_row)

    total_earned = float(format(total_earned, ".15g"))
    total_full = float(format(total_full, ".15g"))
    band = match_band(subject, total_earned, rules)

    total_recovered = 0.0
    tier_list = []
    for c in ("①", "②", "③", "④"):
        ts = tier_stats[c]
        r = float(band["rates"][c])
        rec = ts["lost"] * r
        ts["rate"] = r
        ts["recovered"] = round_score(rec, 4)
        ts["score_rate"] = round_score(ts["earned"] / ts["full"], 4) if ts["full"] > 0 else None
        ts["full"] = round_score(ts["full"], 2)
        ts["earned"] = round_score(ts["earned"], 2)
        ts["lost"] = round_score(ts["lost"], 2)
        total_recovered += rec
        tier_list.append(ts)

    # Also compute per-question recoverable score for diagnosis prioritization
    for qd in question_details:
        r = float(band["rates"][qd["difficulty"]])
        qd["recovery_rate"] = r
        lost = qd["full"] - qd["earned"] if qd.get("score_mode") == "subquestion" else qd["lost"]
        qd["recoverable"] = round_score(lost * r, 3)

    for parent, by_tier in allocations:
        rec = sum(v["lost"] * float(band["rates"][t]) for t,v in by_tier.items())
        lost = sum(v["lost"] for v in by_tier.values())
        mean_rate = sum(v["full"] * float(band["rates"][t]) for t,v in by_tier.items())
        parent["recovery_rate"] = round_score(rec / lost if lost else mean_rate / parent["full"] if parent["full"] else 0, 8)
        parent["recoverable"] = round_score(rec, 3)

    has_listening = (subject == "英语" and total_full == 140)
    listening_bonus_exact = (total_earned / 140.0) * 10.0 if has_listening else 0.0
    final_full_mark = 150 if has_listening else int(round_score(total_full))

    final_raw = total_earned + total_recovered + listening_bonus_exact
    final_score = excel_round(final_raw)
    if final_score > final_full_mark:
        final_score = final_full_mark
    grade = compute_grade(subject, final_score, rules)

    eligible = True
    if subject in ("物理", "化学"):
        eligible = grade != "不保分"
    elif subject in ("数学", "英语"):
        threshold = (rules or DEFAULT_RULES).get(subject, {}).get("min_guarantee_score")
        eligible = threshold is None or total_earned > threshold

    sections = []
    for sec in section_order:
        ss = section_stats[sec]
        ss["score_rate"] = round_score(ss["earned"] / ss["full"], 4) if ss["full"] > 0 else 0.0
        ss["full"] = round_score(ss["full"], 2)
        ss["earned"] = round_score(ss["earned"], 2)
        ss["lost"] = round_score(ss["lost"], 2)
        sections.append(ss)

    # Priority recovery targets (sorted by recoverable desc, then ①/② first)
    priority_order = {"①": 0, "②": 1, "③": 2, "④": 3}
    weak_points = sorted(
        [q for q in question_details if q["lost"] > 0],
        key=lambda x: (-x["recoverable"], priority_order[x["difficulty"]], -x["lost"]),
    )

    # Contract comparison
    contract_num = None
    contract_status = None
    contract_diff = None
    if contract_score is not None and str(contract_score).strip() != "":
        contract_num = decimal_value(contract_score)
        if contract_num is None:
            contract_status = str(contract_score).strip()
        else:
            contract_status = "有合同分"
            contract_diff = round_score(final_score - contract_num, 2)

    return {
        "subject": subject,
        "paper_id": paper["id"],
        "full_mark": total_full,
        "final_full_mark": final_full_mark,
        "current_total": round_score(total_earned, 2),
        "score_rate": round_score(total_earned / total_full, 4) if total_full > 0 else 0.0,
        "band_label": band["label"],
        "band_rates": copy.deepcopy(band["rates"]),
        "total_lost": round_score(total_full - total_earned, 2),
        "recovered_score": round_score(total_recovered, 2),
        "listening_bonus": round_score(listening_bonus_exact, 2),
        "final_raw": round_score(final_raw, 2),
        "final_score": final_score,
        "guarantee_eligible": eligible,
        "guarantee_status": "可保分" if eligible else "建议不保分",
        "gain": round_score(final_score - total_earned, 2),
        "grade": grade,
        "tiers": tier_list,
        "sections": sections,
        "questions": question_details,
        **({"parent_questions": parent_questions} if parent_questions else {}),
        "weak_points": weak_points[:10],
        "contract_raw": contract_score,
        "contract_num": contract_num,
        "contract_status": contract_status,
        "contract_diff": contract_diff,  # final_score - contract_num
    }


def evaluate_cohort(
    paper: Dict[str, Any],
    students: List[Dict[str, Any]],
    rules: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """批量测算整个班/学科学生，并输出聚合统计与历史合同对比指标。"""
    results = []
    diffs = []
    abs_diffs = []
    grade_dist: Dict[str, int] = {}
    band_dist: Dict[str, int] = {}
    no_guarantee_contract = 0
    within_3 = 0
    within_5 = 0
    within_6 = 0

    for stu in students:
        calc = calculate_student(
            paper,
            stu.get("scores", {}),
            rules=rules,
            contract_score=stu.get("contract_score"),
        )
        calc["confirmed_target"] = stu.get("confirmed_target")
        row = {
            "student_id": stu.get("id"),
            "name": stu.get("name"),
            "class_name": stu.get("class_name", ""),
            "class_type": stu.get("class_type", ""),
            "source_paper": stu.get("source_paper", ""),
            "calc": calc,
        }
        results.append(row)

        b = calc["band_label"]
        band_dist[b] = band_dist.get(b, 0) + 1
        if calc["grade"]:
            grade_dist[calc["grade"]] = grade_dist.get(calc["grade"], 0) + 1

        if calc["contract_num"] is not None:
            d = calc["contract_diff"]
            diffs.append(d)
            ad = abs(d)
            abs_diffs.append(ad)
            if ad <= 3:
                within_3 += 1
            if ad <= 5:
                within_5 += 1
            if ad <= 6:
                within_6 += 1
        elif calc["contract_status"] == "不保分":
            no_guarantee_contract += 1

    n = len(results)
    avg_current = round_score(sum(r["calc"]["current_total"] for r in results) / n, 2) if n else 0
    avg_recovered = round_score(sum(r["calc"]["recovered_score"] for r in results) / n, 2) if n else 0
    avg_listening = round_score(sum(r["calc"].get("listening_bonus", 0.0) for r in results) / n, 2) if n else 0
    avg_final = round_score(sum(r["calc"]["final_score"] for r in results) / n, 2) if n else 0
    final_full_mark = 150 if (paper["subject"] == "英语" and float(paper["full_mark"]) == 140) else paper["full_mark"]

    contract_summary = None
    if diffs:
        cn = len(diffs)
        mae = round_score(sum(abs_diffs) / cn, 2)
        bias = round_score(sum(diffs) / cn, 2)
        rmse = round_score((sum(d * d for d in diffs) / cn) ** 0.5, 2)
        contract_summary = {
            "matched_count": cn,
            "no_guarantee_count": no_guarantee_contract,
            "mae": mae,
            "bias": bias,
            "rmse": rmse,
            "min_diff": round_score(min(diffs), 2),
            "max_diff": round_score(max(diffs), 2),
            "within_3_count": within_3,
            "within_3_rate": round_score(within_3 / cn, 4),
            "within_5_count": within_5,
            "within_5_rate": round_score(within_5 / cn, 4),
            "within_6_count": within_6,
            "within_6_rate": round_score(within_6 / cn, 4),
        }

    return {
        "paper_id": paper["id"],
        "paper_name": paper["name"],
        "subject": paper["subject"],
        "full_mark": paper["full_mark"],
        "final_full_mark": final_full_mark,
        "student_count": n,
        "avg_current": avg_current,
        "avg_recovered": avg_recovered,
        "avg_listening": avg_listening,
        "avg_final": avg_final,
        "avg_gain": round_score(avg_final - avg_current, 2),
        "band_distribution": band_dist,
        "grade_distribution": grade_dist,
        "contract_summary": contract_summary,
        "results": results,
    }
