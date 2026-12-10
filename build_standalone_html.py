"""打包原生页面、品牌资源和内置数据，生成可离线打开的 V3.7 审核版。"""
import argparse
import base64
import json
import re
from pathlib import Path
from tempfile import NamedTemporaryFile

from engine import DEFAULT_RULES, ERMO_REFERENCE_RULES, RULES_CALIBRATION_VERSION, DIFFICULTY_LEVELS

APP_DIR = Path(__file__).resolve().parent
STATIC = APP_DIR / "static"
OUTPUT = APP_DIR.parent / "家辉私塾高三保分测算系统_V3.7审核版.html"


def inline_script(source):
    # Escape closing tags even inside JS template literals and embedded JSON.
    source = re.sub(r"</script", lambda m: "<\\/" + m.group()[2:], source, flags=re.I)
    return f"<script>\n{source}\n</script>"


def validate_papers(papers, tags):
    official = {f"summer_2026_{s}" for s in ("chinese", "math", "english", "physics", "chem")}
    official.update(f"autumn_2026_12_{s}_{n}" for s in ("chinese", "math", "physics", "chem") for n in (1, 2))
    rows = {p["id"]: p for p in papers}
    assert len(rows) == len(papers) and official <= set(rows), "内置试卷 ID 缺失或重复"
    labels = {s: {t["label"] for t in items} for s, items in tags.items()}
    tiers = {item["code"] for item in DIFFICULTY_LEVELS}
    for pid in official:
        p = rows[pid]
        qs = p["questions"]
        assert len(qs) == len({q["id"] for q in qs}), f"{pid} 有重复题号"
        assert abs(sum(q["score"] for q in qs) - p["full_mark"]) < 1e-8, f"{pid} 满分不符"
        assert all(q["tag"] in labels[p["subject"]] for q in qs), f"{pid} 有未收录标签"
        assert all(q.get("stem") and q.get("answer") for q in qs), f"{pid} 有缺失题干或答案"
        assert all(q["difficulty"] in tiers for q in qs), f"{pid} 难度档不符"
    en = rows["summer_2026_english"]
    children = [c for q in en["questions"] for c in q.get("sub_questions", [])]
    leaves = [c for q in en["questions"] for c in (q.get("sub_questions") or [q])]
    ids = [q["id"] for q in en["questions"] + children]
    assert len(ids) == len(set(ids)) and len(children) == 74, "英语子题 ID 或数量不符"
    assert [int(q.get("exam_qno", q["qno"])) for q in leaves] == list(range(1, 77)), "英语原题号不完整"
    assert sum(q["score"] for q in leaves) == 140 and all(q["stem"] and q["answer"] for q in leaves)
    for q in en["questions"]:
        subs = q.get("sub_questions") or []
        assert not subs or abs(sum(c["score"] for c in subs) - q["score"]) < 0.011
        assert all(c["tag"] in labels["英语"] and c["difficulty"] in tiers for c in subs)
    q17 = next(q for q in rows["autumn_2026_12_math_1"]["questions"] if q["qno"] == "17(2)")
    assert q17["difficulty"] == "①", "数学 17(2) 应为稳拿分"


def build(output=OUTPUT, *, private_students=None):
    db = {key: json.loads((APP_DIR / "data" / f"{key}.json").read_text(encoding="utf-8"))
          for key in ("papers", "rules", "tags", "syllabuses")}
    db["students"] = {paper["id"]: [] for paper in db["papers"]}
    if private_students is not None:
        db["students"].update(json.loads(private_students.read_text(encoding="utf-8")))
    validate_papers(db["papers"], db["tags"])
    keys = {(s["subject"], s["grade"], s["tier"], s["term"]) for s in db["syllabuses"]}
    assert len(keys) == len(db["syllabuses"]), "大纲索引重复"
    for subject in ("物理", "数学", "语文", "英语", "化学"):
        for grade in (("高一", "高二", "高三") if subject == "物理" else ("高三",)):
            for tier in ("卓越", "领航", "腾飞", "乘风"):
                assert all((subject, grade, tier, term) in keys for term in ("2027 寒", "2027 春")), "大纲索引缺失"
    db.update(rules_calibration_version=RULES_CALIBRATION_VERSION, default_rules=DEFAULT_RULES, ermo_reference_rules=ERMO_REFERENCE_RULES, difficulty_levels=DIFFICULTY_LEVELS)
    html = (STATIC / "index.html").read_text(encoding="utf-8")
    pngs = {name: "data:image/png;base64," + base64.b64encode((STATIC / name).read_bytes()).decode("ascii")
            for name in ("favicon.png", "logo-light.png", "logo-dark.png")}
    edge = (APP_DIR / "edge-functions/api/cloud-state.js").read_text(encoding="utf-8")
    preset_source = edge.split("const EDGE_RULE_PRESETS = ", 1)[1].split(";\n", 1)[0]
    assert json.loads(preset_source) == {"default_rules": DEFAULT_RULES, "ermo_reference_rules": ERMO_REFERENCE_RULES}, "Edge 与引擎的官方系数不同"
    sync = (APP_DIR / "edge-functions/api/middle-platform-sync.js").read_text(encoding="utf-8")
    calibration = edge.split("  const previousRecommended", 1)[1].split("  function validateRules", 1)[0]
    assert f"const EDGE_RULE_PRESETS = {preset_source};" in sync and calibration in sync, "中台入口的规则迁移与教师端不一致"
    assert db["rules"] == DEFAULT_RULES, "内置默认规则与引擎不一致"
    shared_model = edge.split("// BEGIN SHARED STATE MODEL\n", 1)[1].split("// END SHARED STATE MODEL", 1)[0]
    init = "\n".join((
        f"window.__BRAND_LOGO_LIGHT__ = {json.dumps(pngs['logo-light.png'])};",
        f"window.__BRAND_LOGO_DARK__ = {json.dumps(pngs['logo-dark.png'])};",
        "window.__OFFLINE_DB__ = " + json.dumps(db, ensure_ascii=False, separators=(",", ":")) + ";",
    ))

    def script_tag(match):
        name = match[1]
        source = (STATIC / name).read_text(encoding="utf-8")
        blocks = [source]
        if name == "scoring.js":
            blocks = [init, source, shared_model, (APP_DIR / "offline_runtime.js").read_text(encoding="utf-8")]
        for logo, key in (("logo-light.png", "LIGHT"), ("logo-dark.png", "DARK")):
            blocks = [b.replace(f'"/static/{logo}"', f"window.__BRAND_LOGO_{key}__").replace(f'"./static/{logo}"', f"window.__BRAND_LOGO_{key}__") for b in blocks]
        return "\n".join(inline_script(b) for b in blocks)

    html = re.sub(r'<link rel="stylesheet" href="(?:\./)?static/([\w.-]+)"\s*/?>',
                  lambda m: "<style>\n" + (STATIC / m[1]).read_text(encoding="utf-8") + "\n</style>", html)
    for name, uri in pngs.items():
        html = html.replace(f'"./static/{name}"', f'"{uri}"').replace(f'"/static/{name}"', f'"{uri}"')
    html = re.sub(r'<script src="(?:\./)?static/([\w.-]+)"></script>', script_tag, html)
    assert "window.__OFFLINE_DB__ =" in html, "内置数据未打包"
    assert "/static/" not in html, "单文件仍有静态资源引用"
    assert not re.search(r'<(?:script|link|img)\b[^>]*(?:src|href)=["\'](?:https?:)?//', html, re.I), "页面含外部资源引用"

    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=output.parent, delete=False) as temp:
        temp.write(html)
    Path(temp.name).replace(output)
    print(f"[OK] {output} ({output.stat().st_size:,} bytes)")
    print(f"13 套官方卷满分、标签及难度已核验，内嵌 {sum(map(len, db['students'].values()))} 人次、"
          f"{sum(map(len, db['tags'].values()))} 个知识点。")


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--output", type=Path, default=OUTPUT)
    args.add_argument("--private-students", type=Path, help="仅限私下使用的离线复制件，含真实成绩时指定源 JSON")
    options = args.parse_args()
    build(options.output, private_students=options.private_students)
