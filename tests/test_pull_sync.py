"""Contract tests use synthetic details and patch the list, detail and push calls."""
import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

module_path = Path(__file__).resolve().parents[1] / "middle_platform_kit/backend_sync/middle_platform_pull_sync.py"
spec = importlib.util.spec_from_file_location("pull_sync_test", module_path)
sync = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sync)


class PullSyncTests(unittest.TestCase):
    def test_no_fabricated_admission_fields(self):
        payload = sync.work_order_payload({"id": "TEST-01", "gradeId": "other", "productLineId": "other"},
                                          {"header": {"examTime": "2026-11-23", "reviewedAt": "2026-12-08"}}, [])
        self.assertEqual(payload["gradeId"], "other")
        self.assertEqual(payload["productLineId"], "other")
        self.assertEqual(payload["examTime"], "2026-11-23")
        self.assertNotIn("evaluationType", payload)

    def test_zero_and_unknown_are_distinct(self):
        detail = {"paperSnapshotJson": {"items": [{"displayNo": "1", "score": 2}, {"displayNo": "2", "score": 4}]},
                  "reviewItems": [{"displayNo": "1", "earnedScore": 0}]}
        items = sync.extract_question_scores_from_detail(detail, {})
        self.assertEqual([item["earnedScore"] for item in items], [0, None])

    def test_detail_scores_pass_through(self):
        items = [{"displayNo": "1", "fullScore": 2, "earnedScore": 0, "subQuestions": []}]
        self.assertEqual(sync.extract_question_scores_from_detail({"questionScores": items}, {}), items)

    def test_compensation_signs_exact_body(self):
        with patch.object(sync, "WEBHOOK_SECRET", "synthetic-test-only"), patch.object(sync, "_http_json") as http:
            sync.post_to_baofen({"workOrderId": "TEST-42"})
        headers, body = http.call_args.kwargs["headers"], http.call_args.kwargs["body"]
        expected = sync.hmac.new(b"synthetic-test-only", headers["X-JHSS-Timestamp"].encode() + b"." + body,
                                 sync.hashlib.sha256).hexdigest()
        self.assertEqual(headers["X-JHSS-Signature"], expected)
