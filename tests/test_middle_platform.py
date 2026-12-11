"""合成工单回归，全程使用临时种子和 SQLite。运行 python -m unittest discover -s tests"""
import copy
import hashlib
import hmac
import json
import os
import tempfile
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlsplit, parse_qs

from fastapi.testclient import TestClient
import middle_platform_integration as mp
import server
from engine import DEFAULT_RULES


class MiddlePlatformContract(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.seeds = Path(self.folder.name,"seeds")
        self.runtime = Path(self.folder.name,"runtime")
        self.seeds.mkdir()
        for name,data in {"papers":[],"rules":DEFAULT_RULES,"syllabuses":[],
                          "tags":{"物理":[{"label":"层一｜层二｜层三｜合成专题"}]}}.items():
            (self.seeds/(name+".json")).write_text(json.dumps(data,ensure_ascii=False))
        self.secret="synthetic-staff-credential"
        self.service="synthetic-inbox-credential"
        for ctx in [patch.object(server,"DATA_DIR",str(self.seeds)),patch.object(server,"RUNTIME_DIR",str(self.runtime)),
                    patch.dict(os.environ,{"JHSS_STAFF_PROXY_SECRET":self.secret,"JHSS_MP_API_TOKEN":self.service},clear=True)]:
            ctx.start()
            self.addCleanup(ctx.stop)
        self.staff={"X-JHSS-Staff-Key":self.secret}
        self.admin={**self.staff,"X-JHSS-Staff-Role":"admin"}
        self.machine={"Authorization":"Bearer "+self.service}
        self.client=TestClient(server.app,base_url="http://testserver")
        self.addCleanup(self.client.close)
        self.url="/api/middle-platform/work-order-graded"
        self.order={"workOrderId":"synthetic-order","examMonth":"2026-12","paperId":"synthetic-paper",
                    "paperName":"合成期末","reviewStatus":"COMPLETED","productLineId":mp.MP_PRODUCT_LINE_HIGH_SCHOOL_SISHU,
                    "gradeId":mp.MP_GRADE_SENIOR_3,"subjectId":mp.MP_SUBJECT_NAME_TO_ID["物理"],
                    "evaluationType":"STAGE","validity":"VALID","reviewedAt":"2026-12-01T08:00:00Z",
                    "student":{"studentNo":"synthetic-person","studentName":"合成学生"},
                    "questionScores":[{"questionId":"first","displayNo":"1","difficulty":"EASY","fullScore":100,
                                       "earnedScore":0,"knowledgeTags":["合成专题"]}]}

    def send(self,payload):
        return self.client.post(self.url,json=payload,headers=self.machine)

    def boot(self):
        return self.client.get("/api/bootstrap",headers=self.staff).json()

    def test_authority_and_public_health(self):
        self.assertEqual(self.client.get("/healthz").json(),{"ok":True})
        for path in ["/","/api/bootstrap","/api/middle-platform/config","/api/middle-platform/lookup?workOrderId=x"]:
            self.assertEqual(self.client.get(path).status_code,401)
        self.assertFalse(self.runtime.exists())
        self.assertEqual(self.client.get("/api/middle-platform/config",headers=self.staff).status_code,200)
        for method,path in [("get","/api/management/backup"),("post","/api/management/restore"),
                            ("put","/api/management/security"),("put","/api/rules"),
                            ("put","/api/rules/lock"),("post","/api/rules/reset"),
                            ("put","/api/papers/summer_2026_physics/questions"),("put","/api/middle-platform/config")]:
            self.assertEqual(getattr(self.client,method)(path,headers=self.staff).status_code,403)
        self.assertEqual(self.client.get("/api/management/backup",headers=self.admin).status_code,200)
        self.assertEqual(self.client.put("/api/middle-platform/config",headers=self.admin,json={"allowed_months":[]}).status_code,200)
        self.assertEqual(self.send(self.order).json()["reason_code"],"MONTH_NOT_ALLOWED")

    def test_closed_credentials_hmac_and_valid_synthetic_signature(self):
        raw=json.dumps(self.order).encode()
        ts=str(int(time.time()))
        secret="synthetic-hmac"
        signed={"X-JHSS-Timestamp":ts,"X-JHSS-Signature":hmac.new(secret.encode(),ts.encode()+b"."+raw,hashlib.sha256).hexdigest()}
        with patch.dict(os.environ,{"JHSS_MP_API_TOKEN":"","JHSS_MP_WEBHOOK_SECRET":""}):
            self.assertEqual(self.send(self.order).status_code,503)
        with patch.dict(os.environ,{"JHSS_MP_WEBHOOK_SECRET":secret}):
            self.assertEqual(self.client.post(self.url,content=raw,headers={**self.machine,"X-JHSS-Timestamp":ts}).status_code,401)
            self.assertEqual(self.client.post(self.url,content=raw,headers=signed).json()["status"],"imported")
            for timestamp,expected in [(ts+"000",200),(str(int(ts)-301),401),(ts+"0",401)]:
                signature=hmac.new(secret.encode(),timestamp.encode()+b"."+raw,hashlib.sha256).hexdigest()
                headers={"X-JHSS-Timestamp":timestamp,"X-JHSS-Signature":signature}
                self.assertEqual(self.client.post(self.url,content=raw,headers=headers).status_code,expected)

    def test_precise_identity_revisions_and_numerical_status(self):
        order=copy.deepcopy(self.order)
        order["workOrderId"]="9007199254740993123"
        first=self.send(order).json()
        self.assertEqual(first["status"],"imported");self.assertFalse(first["guarantee_calc"]["eligible"])
        self.assertEqual(set(parse_qs(urlsplit(first["report_preview_url"]).query)),{"embed","workOrderId","action"})
        version=self.boot()["state_version"]
        self.assertEqual(self.send(order).json()["status"],"duplicate")
        self.assertEqual(self.boot()["state_version"],version)
        change=copy.deepcopy(order);change["questionScores"][0]["earnedScore"]=80
        self.assertEqual(self.send(change).status_code,409)
        change["reviewedAt"]="2026-12-01T09:00:00Z"
        self.assertEqual(self.send(change).json()["status"],"updated")
        self.assertEqual(self.send(order).json()["reason_code"],"STALE_REVISION")
        self.assertEqual(self.send({**order,"workOrderId":"second-order"}).json()["status"],"imported")
        match="/api/middle-platform/lookup"
        self.assertEqual(self.client.get(match,params={"studentNo":"synthetic-person"},headers=self.staff).status_code,409)
        self.assertFalse(self.client.get(match,params={"workOrderId":order["workOrderId"],"studentNo":"other"},headers=self.staff).json()["found"])
        self.assertEqual(self.client.get(match,params={"workOrderId":order["workOrderId"]},headers=self.staff).json()["current_total"],80)
        self.assertEqual(self.send({**order,"workOrderId":9007199254740993}).status_code,400)

    def test_duplicate_after_teacher_correction_keeps_source_identity(self):
        self.assertEqual(self.send(self.order).json()["status"],"imported")
        url="/api/papers/mp_synthetic-paper"
        record=self.client.get(url,headers=self.staff).json()
        student=record["students"][0]
        question=record["paper"]["questions"][0]["id"]
        correction={"id":student["id"],"name":student["name"],"scores":{question:60},"contract_score":65,"note":"合成批注"}
        self.assertEqual(self.client.post(url+"/students",json=correction,headers=self.staff).status_code,200)
        version=self.boot()["state_version"]
        reply=self.send(self.order).json()
        self.assertEqual(reply["status"],"duplicate")
        self.assertEqual(reply["guarantee_calc"]["current_total"],60)
        self.assertEqual(self.boot()["state_version"],version)
        change=copy.deepcopy(self.order)
        change["reviewedAt"]="2026-12-01T09:00:00Z"
        change["questionScores"][0]["earnedScore"]=80
        self.assertEqual(self.send(change).json()["status"],"updated")
        refreshed=self.client.get(url,headers=self.staff).json()["students"]
        self.assertEqual(len(refreshed),1)
        self.assertEqual((refreshed[0]["note"],refreshed[0]["contract_score"]),("合成批注",65))

    def test_months_and_six_gates(self):
        for m in range(1,13):
            self.assertEqual(mp.detect_exam_month({"examTime":f"2026-{m:02}-15 09:00"})[0],f"2026-{m:02}")
        for row,ok in [({"createTime":"2026-11-21"},False),({"paperName":"2026年12月合成卷","createTime":"2026-11-21"},True),
                       ({"examTime":"2026-11-20","paperName":"2026年12月合成卷"},False),
                       ({"reviewedAt":"2026-12-03","syncedAt":"2026-12-03"},False),
                       ({"examMonth":"2026-12oops"},False)]:
            p={**self.order,**row}
            if "examMonth" not in row:p.pop("examMonth")
            self.assertEqual(mp.evaluate_admission(p,mp.DEFAULT_MP_CONFIG)["admitted"],ok,row)
        historical_config = {**mp.DEFAULT_MP_CONFIG,"strict_month_filter":False,
                             "allowed_paper_ids":[self.order["paperId"]],"allowed_exam_ids":["legacy"]}
        for fields,code in [({"examMonth":"2026-11"},"MONTH_NOT_ALLOWED"),({"examMonth":None},"MONTH_UNDETECTED")]:
            record={**self.order,**fields,"evaluationExamId":"legacy"}
            self.assertEqual(mp.evaluate_admission(record,historical_config)["reason_code"],code)
        for k,v in [("productLineId","other"),("gradeId","other"),("subjectId","other"),("evaluationType","MOCK"),
                    ("reviewStatus","PENDING"),("validity"," invalid "),("validity",5)]:
            p={**self.order,k:v,"subjectName":"物理"}
            self.assertFalse(mp.evaluate_admission(p,mp.DEFAULT_MP_CONFIG)["admitted"])

        for value in ("VALID","other-source-status",None):
            self.assertTrue(mp.evaluate_admission({**self.order,"validity":value},mp.DEFAULT_MP_CONFIG)["admitted"])

    def test_no_partial_paper_and_no_score_position_fallback(self):
        invalid=copy.deepcopy(self.order)
        invalid["paperId"]="other";invalid["questionScores"][0].pop("earnedScore")
        response=self.client.post("/api/middle-platform/work-orders/batch",json={"records":[invalid,self.order]},headers=self.machine)
        self.assertEqual(response.json()["summary"]["errors"],1);self.assertEqual(response.json()["summary"]["imported"],1)
        self.assertEqual([p["id"] for p in self.boot()["papers"]],["mp_synthetic-paper"])
        for field,val in [("earnedScore",105),("earnedScore","NaN"),("fullScore",99)]:
            bad=copy.deepcopy(self.order);bad["workOrderId"]="new";bad["questionScores"][0][field]=val
            self.assertEqual(self.send(bad).status_code,400)
        for val in (0,90):
            self.assertEqual(self.send({**self.order,"fullScore":val}).status_code,400)
        bad=copy.deepcopy(self.order);bad["questionScores"][0].update(questionId="missing",displayNo="missing")
        self.assertEqual(self.send(bad).status_code,400)
        bad["questionScores"][0]["displayNo"]="1"
        self.assertEqual(self.send(bad).status_code,400)

    def test_unique_tags_and_atomic_concurrent_resend(self):
        tagset={"物理":[{"label":"a｜b｜c｜合成专题"},{"label":"e｜f｜g｜合成专题"}]}
        self.assertEqual(mp.match_official_tag("物理",["合成专题"],"通用",tagset),"合成专题")
        with ThreadPoolExecutor(max_workers=3) as pool:
            reply=list(pool.map(lambda _:self.send(self.order).json()["status"],range(3)))
        self.assertCountEqual(reply,["imported","duplicate","duplicate"])
        self.assertEqual(self.boot()["state_version"],2)
        record=self.client.get("/api/papers/mp_synthetic-paper",headers=self.staff).json()
        self.assertEqual(len(record["students"]),1)
        self.assertEqual(record["paper"]["questions"][0]["tag"],"层一｜层二｜层三｜合成专题")
        self.assertTrue((self.runtime/"workspace-v2.sqlite3").exists())
        self.assertFalse((self.seeds/"workspace-v2.sqlite3").exists())

    def test_parent_share_projection_expiry_and_shell(self):
        payload={"student_name":"合成家长模板","subjects":[{"subject":"物理","current_total":60,"target_eligible":False,
                  "teacher_private":"omit","knowledge_topics":[{"name":"合成主题","pct":50,"unused":"omit"}]}]}
        r=self.client.post("/api/share-plan",json=payload,headers=self.staff)
        self.assertEqual(r.status_code,200);token=r.json()["id"];self.assertRegex(token,r"^jh[0-9a-f]{32}$")
        url="/api/share-plan";plan=self.client.get(url,params={"id":token}).json()["plan"]
        self.assertNotIn("omit",str(plan))
        self.assertEqual(plan["subjects"][0]["knowledge_topics"][0]["pct"],50)
        self.assertEqual(self.client.get(url,params={"id":"jh"+"c"*10}).status_code,410)
        path=self.runtime/"shares"/(token+".json");saved=json.loads(path.read_text())
        saved["expires_at"]=(datetime.now(timezone.utc)-timedelta(days=1)).isoformat()
        path.write_text(json.dumps(saved));self.assertEqual(self.client.get(url,params={"id":token}).status_code,410)
        shell=self.client.get("/?share="+token)
        self.assertEqual(shell.status_code,200);self.assertIn("share-boot.js",shell.text);self.assertNotIn("offline_runtime",shell.text)
        self.assertIn("parent-copy.js",shell.text)
        self.assertEqual(self.client.get("/static/parent-copy.js").status_code,200)
        self.assertFalse((self.runtime/"workspace-v2.sqlite3").exists())
        with patch.dict(os.environ,{"JHSS_SHARE_BASE_URL":"https://family.example.test/baofen"}):
            self.assertTrue(self.client.post(url,json=payload,headers=self.staff).json()["url"].startswith("https://family.example.test/baofen/share.html?share="))

    def test_demo_explicit_loopback_only_and_staff_score_entry(self):
        with patch.dict(os.environ,{"JHSS_STAFF_PROXY_SECRET":"","JHSS_LOCAL_DEMO":"1"}):
            self.assertEqual(self.client.get("/api/bootstrap").status_code,200)
        self.assertEqual(self.send(self.order).status_code,200)
        data={"name":"合成手录","scores":{"q1":60}}
        self.assertEqual(self.client.post("/api/papers/mp_synthetic-paper/students",json=data,headers=self.staff).status_code,200)


if __name__ == "__main__":
    unittest.main()
