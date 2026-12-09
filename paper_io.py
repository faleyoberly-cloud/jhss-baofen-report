"""保分卷工作簿、预览与逐题成绩迁移。"""
import math
import re
import unicodedata
from collections import Counter
from copy import deepcopy

from openpyxl import Workbook, load_workbook
from openpyxl.comments import Comment
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from question_tree import remap_students

HEADERS = ["分区/大题", "题号", "满分", "难度档(①②③④)", "官方四级知识点标签", "题干要点/题目详情", "参考答案"]
NOTES = ["填写所属大题或分区，连续相同分区可以合并单元格。", "按原卷填写，如 17(2)。更新试卷时按题号匹配已有成绩。",
         "填写该小题满分，支持小数。", "①稳拿分、②中档提分、③攻坚、④压轴，每题填一档。", "使用学科知识点完整路径，以｜分隔各级。",
         "粘贴题干要点或完整题意，可在录分时查看。", "填写答案、解题提示或评分步骤。"]
FIELDS = {"section":r"分区|大题", "qno":r"题号", "score":r"分值|满分", "difficulty":r"难度", "tag":r"知识点|标签",
          "stem":r"题干|题目详情|题意|题目内容|要点", "answer":r"答案|解析", "module":r"板块|模块"}


def styled_sheet(name, grid, widths, notes=()):
    wb = Workbook()
    ws = wb.active
    ws.title = name
    for i, row in enumerate(grid, 1):
        for j, value in enumerate(row, 1):
            cell = ws.cell(i, j, value)
            if isinstance(value, str):
                cell.data_type = "s"
            cell.font = Font(name="微软雅黑", bold=i == 1, size=11, color="FFFFFF" if i == 1 else "262532")
            cell.fill = PatternFill("solid", fgColor="392451" if i == 1 else "F6F3F9" if i % 2 == 0 else "FFFFFF")
            cell.alignment = Alignment(vertical="center", wrap_text=True)
        ws.row_dimensions[i].height = 38 if i == 1 else 48
    for j, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(j)].width = w
    for j, note in enumerate(notes, 1):
        ws.cell(1, j).comment = Comment(note, "家辉私塾教研")
    ws.freeze_panes = "A2"
    return wb


def paper_template(subject, papers):
    paper = next(p for p in papers if p["subject"] == subject and p["id"].startswith("summer_2026_"))
    qs = paper["questions"]
    samples = [next((q for q in qs if q["difficulty"] == code), qs[i % len(qs)]) for i, code in enumerate("①②③")]
    rows = [HEADERS] + [[q["section"], q["qno"], q["score"], q["difficulty"], q["tag"], q.get("stem",""), q.get("answer","")] for q in samples]
    ws = styled_sheet("逐题记录", rows, [24, 14, 11, 19, 50, 66, 40], NOTES)
    ws.active.auto_filter.ref = "A1:G4"
    return ws


def _clean(val):
    return "" if val is None else str(val).strip()


def key(s):
    return re.sub(r"\s+", "", unicodedata.normalize("NFKC", _clean(s)))


def parse_workbook(fileobj):
    wb = load_workbook(fileobj, data_only=True, read_only=True)
    try:
        sheets = sorted(wb, key=lambda w: w.title != "逐题记录")
        for ws in sheets:
            ws.reset_dimensions()
            rows = iter(ws.values)
            for line, row in enumerate(rows, 1):
                if line > 25:
                    break
                cols = {k: next((i for i,v in enumerate(row) if re.search(pattern, _clean(v))), None) for k,pattern in FIELDS.items()}
                if cols["qno"] is None or cols["score"] is None or len(set(i for i in cols.values() if i is not None)) < 2:
                    continue
                questions = []
                section = ""
                for n, values in enumerate(rows, line + 1):
                    def cell(field):
                        j = cols[field]
                        return _clean(values[j]) if j is not None and j < len(values) else ""
                    if not any(_clean(v) for v in values):
                        continue
                    if cell("section") in ("合计","总计","总分") or cell("qno") in ("合计","总计"):
                        break
                    if not cell("qno") and not cell("score"):
                        if cell("section"): section = cell("section")
                        continue
                    if not cell("qno"):
                        raise ValueError(f"第 {n} 行缺少题号")
                    try:
                        points = float(cell("score"))
                        if not math.isfinite(points) or points < 0: raise ValueError()
                    except ValueError:
                        raise ValueError(f"第 {n} 行满分必须是非负数")
                    raw = cell("difficulty")
                    tier = next((c for c in "①②③④" if c in raw), None)
                    if tier is None:
                        names = ["稳拿","中档","攻坚","压轴"]
                        tier = next((c for c,t in zip("①②③④",names) if t in raw), None)
                    if tier is None and raw:
                        tier = dict(zip("1234一二三四", "①②③④①②③④")).get(raw)
                    if raw and tier is None: raise ValueError(f"第 {n} 行难度档无法识别")
                    section = cell("section") or section or cell("module") or "综合"
                    i = len(questions) + 1
                    questions.append(dict(id=f"q{i}", index=i, qno=cell("qno"), section=section, module=cell("module") or section,
                                          score_col=f"第{i}题", score=points, difficulty=tier or "②", tag=cell("tag") or "待标注知识点",
                                          stem=cell("stem"), answer=cell("answer")))
                if not questions: raise ValueError("未解析到题目，请在表头下填写题号与满分")
                pairs = [(key(q["section"]),key(q["qno"])) for q in questions]
                if len(set(pairs)) != len(pairs): raise ValueError("同一分区出现重复题号，请核对后重新选择文件")
                return dict(questions=questions, sheet=ws.title, has_stem=cols["stem"] is not None, has_answer=cols["answer"] is not None)
        raise ValueError("未找到同时包含题号和满分（或分值）的表头")
    finally:
        wb.close()


def align_questions(old, new, has_stem=True, has_answer=True):
    old_counts = Counter(key(q["qno"]) for q in old)
    new_counts = Counter(key(q["qno"]) for q in new)
    matched = {}
    used = set()
    for j,q in enumerate(new):
        n = key(q["qno"])
        candidates = [i for i,p in enumerate(old) if key(p["qno"]) == n and
                      (old_counts[n] == new_counts[n] == 1 or key(p["section"]) == key(q["section"]))]
        if len(candidates) == 1 and candidates[0] not in used:
            matched[j] = candidates[0]
            used.add(candidates[0])
    exact = len(matched)
    for j,q in enumerate(new):
        if j in matched or j in used or j >= len(old) or len(old) != len(new): continue
        p = old[j]
        # Only use position for a re-numbered question corroborated by its content.
        if (q.get("stem") and q["stem"] == p.get("stem")) or (q["tag"] != "待标注知识点" and q["tag"] == p["tag"] and q["section"] == p["section"]):
            matched[j] = j
            used.add(j)
    reserved = {q["id"] for q in old}
    result = deepcopy(new)
    seq = 1
    collapsed = 0
    for j,q in enumerate(result):
        if j in matched:
            p = old[matched[j]]
            q["id"] = p["id"]
            if not has_stem: q["stem"] = p.get("stem", "")
            if not has_answer: q["answer"] = p.get("answer", "")
            if q.get("sub_questions") is None and isinstance(p.get("sub_questions"),list):
                if p["sub_questions"] and abs(q["score"]-p["score"])>=0.011:
                    q["sub_questions"]=[]
                    collapsed+=1
                else:
                    q["sub_questions"]=deepcopy(p["sub_questions"])
            for field in ("detail","full_stem","exam_qno"):
                if p.get(field) and not q.get(field): q[field] = p[field]
        else:
            while f"q{seq}" in reserved: seq += 1
            q["id"] = f"q{seq}"
            reserved.add(q["id"])
    return result, matched, dict(exact=exact, collapsed=collapsed, ordinal=len(matched)-exact, added=len(new)-len(matched), removed=len(old)-len(used))


def update_students(students, old, new, matched):
    return remap_students(students,old,new,matched)
