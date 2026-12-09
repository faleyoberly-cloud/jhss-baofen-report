"""父子题校验、旧卷升级和学生成绩的结构迁移。"""
import math
import re
import unicodedata

from engine import child_score, question_score

TIERS = ("①","②","③","④")
RESERVED = {"__proto__","constructor","toString","valueOf","hasOwnProperty","isPrototypeOf",
            "propertyIsEnumerable","toLocaleString","__defineGetter__","__defineSetter__","__lookupGetter__","__lookupSetter__"}


def clean_key(value):
    return "".join(unicodedata.normalize("NFKC",str(value)).split())


def validate(questions, labels):
    all_ids = {alias for i,q in enumerate(questions,1) for alias in (q["id"],str(i),q.get("qno"),q.get("score_col")) if alias}
    for q in questions:
        children = q.get("sub_questions")
        if children is None:
            continue
        if not isinstance(children, list):
            raise ValueError("子题应为列表")
        total, numbers = 0, set()
        for i, child in enumerate(children, 1):
            if not isinstance(child,dict):
                raise ValueError("子题信息无效")
            cid, number = child.get("id"), child.get("qno")
            if (not isinstance(cid,str) or not re.fullmatch(r"[A-Za-z0-9_-]+",cid) or cid in RESERVED or cid in all_ids
                or type(child.get("index")) is not int or child["index"] != i or not isinstance(number,str)
                or not number.strip() or clean_key(number) in numbers):
                raise ValueError("子题标识或题号重复，或序号不连续")
            n = child.get("score")
            if (type(n) not in (int,float) or not math.isfinite(n) or n<0 or child.get("difficulty") not in TIERS
                or child.get("tag") not in labels or any(child.get(k) is not None and not isinstance(child[k],str) for k in ("stem","answer"))
                or child.get("sub_questions") is not None):
                raise ValueError("请核对子题满分、四档难度和官方知识点")
            all_ids.add(cid)
            numbers.add(clean_key(number))
            total += n
        if children and abs(total-q["score"])>=0.011:
            raise ValueError("子题分值之和须等于父题满分")


def migrate_english(papers, seeds):
    paper = next((p for p in papers if p["id"]=="summer_2026_english"),None)
    if not paper or paper.get("sub_questions_version"):
        return False
    source = next((p for p in seeds if p["id"]==paper["id"]), None)
    if not source or not any(q.get("sub_questions") for q in source["questions"]):
        return False
    originals = {q["id"]:q for q in source["questions"]}
    for q in paper["questions"]:
        base = originals.get(q["id"], {})
        if base.get("exam_qno"):
            q.setdefault("exam_qno",base["exam_qno"])
        if q.get("sub_questions") is not None or not base.get("sub_questions") or abs(base["score"]-q["score"])>=0.011:
            continue
        q["sub_questions"] = [{**sub,"difficulty":sub["difficulty"] if base["difficulty"]==q["difficulty"] else q["difficulty"]} for sub in base["sub_questions"]]
    paper["sub_questions_version"]=1
    return True


def attach_children(previous,questions):
    old = {q["id"]:q for q in previous}
    for q in questions:
        p = old.get(q["id"],{})
        if q.get("sub_questions") is None and isinstance(p.get("sub_questions"),list):
            q["sub_questions"] = p["sub_questions"]
        if p.get("exam_qno") and not q.get("exam_qno"):
            q["exam_qno"]=p["exam_qno"]


def clean_student(paper, student, previous=None, modern=True):
    incoming=student["scores"]
    scores={}
    archive=dict((previous or {}).get("sub_score_history",{}))
    for i,q in enumerate(paper["questions"]):
        children=q.get("sub_questions") or []
        raw=incoming
        before=question_score(q,i,previous["scores"]) if previous else 0
        if (not modern and previous and not any(child_score(c,incoming) is not None for c in children)
            and abs(question_score(q,i,incoming)-before)<1e-8 and any(child_score(c,previous["scores"]) is not None for c in children)):
            raw=previous["scores"]
        scores[q["id"]]=question_score(q,i,raw)
        for c in children:
            value=child_score(c,raw)
            if value is not None:
                scores[c["id"]]=value
        if previous and (abs(scores[q["id"]]-before)>1e-8 or any(child_score(c,raw)!=child_score(c,previous["scores"]) for c in children)):
            archive.pop(q["id"],None)
    result={**student,"scores":scores}
    result.pop("sub_score_history",None)
    if archive:
        result["sub_score_history"]=archive
    return result


def remap_students(students,old,new,matched):
    result=[]
    for student in students:
        scores,archive={},{}
        for j,q in enumerate(new):
            pid=q["id"]
            if j not in matched:
                scores[pid]=0
                continue
            i=matched[j]
            prev=old[i]
            before=question_score(prev,i,student["scores"])
            saved=student.get("sub_score_history",{}).get(prev["id"],{})
            pool={}
            same = isinstance(saved.get("items"),list) and abs(saved.get("total",-100)-before)<1e-8
            parent_raw = max(before,saved.get("parent_raw",before)) if same else before
            if same:
                pool={s["id"]:s for s in saved["items"]}
            precise=False
            for sub in prev.get("sub_questions") or []:
                value=child_score(sub,student["scores"])
                if value is not None:
                    precise=True
                    prior=pool.get(sub["id"],{})
                    if not (prior.get("clipped") and abs(value-sub["score"])<1e-8 and prior["value"]>value):
                        pool[sub["id"]]=dict(id=sub["id"],qno=sub["qno"],value=value)
            by_no={clean_key(s["qno"]):s for s in pool.values()}
            count,total=0,0
            clipped={}
            for sub in q.get("sub_questions") or []:
                hit=pool.get(sub["id"]) or by_no.get(clean_key(sub["qno"]))
                if not hit or hit["id"] not in pool:
                    continue
                earned=min(sub["score"],max(0,hit["value"]))
                scores[sub["id"]]=earned
                count+=1; total+=earned
                del pool[hit["id"]]
                if hit["value"]>earned:
                    clipped[sub["id"]]=dict(id=sub["id"],qno=sub["qno"],value=hit["value"],clipped=True)
            pool.update(clipped)
            scores[pid]=total if count else 0 if precise and q.get("sub_questions") else min(q["score"],parent_raw)
            restore_parent=not precise and not count and parent_raw>q["score"]
            if pool or restore_parent:
                archive[pid]=dict(total=scores[pid],items=list(pool.values()))
                if restore_parent: archive[pid]["parent_raw"]=parent_raw
        row={**student,"scores":scores}
        row.pop("sub_score_history",None)
        if archive:
            row["sub_score_history"]=archive
        result.append(row)
    return result
