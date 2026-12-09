"""读取教研院大纲（支持合并单元格及跨行教学目标），或重建离线内置大纲。"""
import argparse
import json
import re
from pathlib import Path

from openpyxl import load_workbook

SUBJECTS = ("语文", "数学", "英语", "物理", "化学")
GRADES = ("高一", "高二", "高三")
TIERS = ("卓越", "领航", "腾飞", "乘风")
COLUMNS = ("课次", "课次名称", "教学目标", "对应教材内容", "所属阶段", "试听建议")
BASIC = ("学期", "学科/学段", "班型层次", "课次数")
PROFILE = ("生源定位", "目标出口", "薄弱画像")
PATHWAY = ("三年整体路径", "学情匹配说明")


def raw_rows(grid):
    rows = []
    for row in grid:
        cells = ["" if v is None else str(v) for v in row]
        while cells and cells[-1] == "":
            cells.pop()
        rows.append(cells)
    while rows and not rows[-1]:
        rows.pop()
    return rows


def parse_sheet(name, grid):
    raw = raw_rows(grid)
    rows = [[v.strip() for v in r] for r in raw]
    header = next((i for i, r in enumerate(rows) if all(c in r for c in COLUMNS)), None)
    if header is None:
        if any("教学大纲" in v for r in rows[:2] for v in r):
            raise ValueError(f"{name} 缺少完整的六列课次表头")
        return None

    def fail(message):
        raise ValueError(f"{name}：{message}")

    metadata = {}
    stages = []
    stage_columns = None
    for r in rows[:header]:
        nonempty = [(j, v) for j, v in enumerate(r) if v]
        for pos, (_, v) in enumerate(nonempty[:-1]):
            if v in BASIC + PROFILE + PATHWAY:
                next_value = nonempty[pos + 1][1]
                if next_value not in BASIC + PROFILE + PATHWAY:
                    metadata[v] = next_value
        if all(k in r for k in ("阶段", "覆盖课次", "阶段目标")):
            stage_columns = [r.index(k) for k in ("阶段", "覆盖课次", "阶段目标")]
        elif stage_columns:
            vals = [(r[j] if j < len(r) else "") for j in stage_columns]
            if vals[0] and (vals[1] or vals[2]):
                stages.append(dict(zip(("name", "range", "goal"), vals)))

    basic = {k: metadata.get(k, "") for k in BASIC}
    subject = next((s for s in SUBJECTS if s in basic["学科/学段"]), None)
    grade = next((g for g in GRADES if g in basic["学科/学段"]), None)
    tier = next((t for t in TIERS if t in basic["班型层次"]), None)
    term = re.search(r"(20\d{2}|\d{2})\s*年?\s*([寒春])", basic["学期"])
    if not (subject and grade and tier and term):
        fail("请核对学期、学科/学段和班型层次")
    year, season = term.groups()
    term_label = f"{year if len(year) == 4 else '20' + year} {season}"
    cols = [rows[header].index(k) for k in COLUMNS]
    lessons = []
    for line_no, r in enumerate(rows[header + 1:], header + 2):
        label, title, goal, book, stage, trial = [r[j] if j < len(r) else "" for j in cols]
        if not any((label, title, goal, book, stage, trial)):
            continue
        if label:
            number = re.search(r"\d+", label)
            if not number or not title:
                fail(f"第 {line_no} 行缺少有效讲次或课题")
            lessons.append(dict(number=int(number.group()), label=label, title=title,
                                goals=[], textbook=book, stage=stage, trial=trial))
        elif not lessons or any((title, book, stage, trial)):
            fail(f"第 {line_no} 行的课次编号缺失")
        if goal:
            lessons[-1]["goals"].extend(g.strip() for g in goal.splitlines() if g.strip())
    count = re.search(r"\d+", basic["课次数"])
    if not count or int(count.group()) != len(lessons) or not lessons:
        fail(f"课次数与已识别的 {len(lessons)} 讲不符")
    if [l["number"] for l in lessons] != list(range(1, len(lessons) + 1)):
        fail("课次须从 1 连续编号，每讲只填一次")
    if not stages or not any(l["goals"] for l in lessons):
        fail("请补全阶段信息和课程教学目标")
    return dict(subject=subject, grade=grade, tier=tier, term=term_label,
                source="official_excel", sheet_name=name, title=next((v for row in rows for v in row if v), name),
                basic=basic, profile={k: metadata.get(k, "") for k in PROFILE},
                pathway={k: metadata.get(k, "") for k in PATHWAY}, stages=stages,
                lessons=lessons, source_rows=raw)


def parse_workbook(file_like_or_path):
    workbook = load_workbook(file_like_or_path, read_only=True, data_only=True)
    output = []
    keys = set()
    try:
        for sheet in workbook:
            # The official workbook declares a smaller used range than its actual cells.
            sheet.reset_dimensions()
            record = parse_sheet(sheet.title, sheet.values)
            if record:
                key = tuple(record[k] for k in ("subject", "grade", "tier", "term"))
                if key in keys:
                    raise ValueError(f"{sheet.title}：同一学科、学段、层次、学期重复")
                keys.add(key)
                output.append(record)
    finally:
        workbook.close()
    if not output:
        raise ValueError("没有识别到教研院六列课次总表")
    return output


def template_grid(subject):
    if subject not in SUBJECTS:
        raise ValueError("学科无效")
    return [
        [f"2027寒假·高三{subject}领航班·教学大纲"], ["〇、基本信息"],
        ["学期", "", "2027 寒", "", "", "", "学科/学段", "", f"高中{subject}/高三"],
        ["班型层次", "", "领航", "", "", "", "课次数", "", "共 10 次课"],
        ["一、课程亮点"], ["栏目 1　层次学生画像"], ["生源定位"], ["目标出口"], ["薄弱画像"],
        ["栏目 2　三年规划总述"], ["三年整体路径"], ["学情匹配说明"],
        ["栏目 3　本学期阶段划分与阶段目标"], ["阶段", "", "", "覆盖课次", "", "", "阶段目标"],
        ["阶段一", "", "", "寒假第 1～10 讲"], ["二、课次总表"],
        ["课次", "课次名称", "", "教学目标", "", "", "对应教材内容", "", "所属阶段", "试听建议"],
        *[[f"寒假{i:02d}", "", "", "", "", "", "", "", "阶段一"] for i in range(1, 11)]
    ]


if __name__ == "__main__":
    from syllabus_presets import build_presets

    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("workbook", type=Path)
    cli.add_argument("--output", type=Path, default=Path(__file__).parent / "data" / "syllabuses.json")
    args = cli.parse_args()
    official = parse_workbook(args.workbook)
    expected = {("物理", g, t, s) for g in GRADES for t in TIERS for s in ("2027 寒", "2027 春")}
    if {tuple(r[k] for k in ("subject", "grade", "tier", "term")) for r in official} != expected:
        cli.error("内置生成需要物理三个学段、四个层次、寒春两季的完整 24 表")
    output = official + build_presets()
    args.output.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(official)} 张官方表，{len(output) - len(official)} 张预置表，共 {sum(len(s['lessons']) for s in output)} 讲")
