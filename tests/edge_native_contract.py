"""Local HTTP reference for node --test tests/edge.test.cjs. Inputs are synthetic."""
import json
import os
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from fastapi.testclient import TestClient
import server
from engine import DEFAULT_RULES


def run(cases):
    results = []
    with tempfile.TemporaryDirectory() as tmp:
        seeds = Path(tmp, "seeds")
        seeds.mkdir()
        for name, value in {"papers": [], "rules": DEFAULT_RULES, "tags": {}, "syllabuses": []}.items():
            (seeds / (name + ".json")).write_text(json.dumps(value), encoding="utf-8")
        env = {"JHSS_MP_API_TOKEN": "fixture-token", "JHSS_STAFF_PROXY_SECRET": "fixture-staff"}
        with (patch.dict(os.environ, env, clear=True), patch.object(server, "DATA_DIR", str(seeds)),
              TestClient(server.app, base_url="http://testserver") as client):
            for i, case in enumerate(cases):
                with patch.object(server, "RUNTIME_DIR", str(Path(tmp, str(i)))):
                    if case.get("config"):
                        cfg = client.put("/api/middle-platform/config", json=case["config"],
                                         headers={"X-JHSS-Staff-Key":"fixture-staff", "X-JHSS-Staff-Role":"admin"})
                        cfg.raise_for_status()
                    record_results = []
                    for record in case["records"]:
                        response = client.post("/api/middle-platform/work-order-graded", json=record,
                                               headers={"Authorization":"Bearer fixture-token"})
                        record_results.append({"status": response.status_code, "data": response.json()})
                    results.append(record_results)
    return results


if __name__ == "__main__":
    print(json.dumps(run(json.load(sys.stdin)), ensure_ascii=False, allow_nan=False))
