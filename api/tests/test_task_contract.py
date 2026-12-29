"""Run only against a migrated, disposable PostgreSQL database.

TEST_DATABASE_URL must name a database ending in _test or _audit.
The suite truncates application tables; never point it at user data.
"""
import os
import tempfile
import unittest
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

TEST_URL = os.environ.get("TEST_DATABASE_URL")
if TEST_URL:
    from sqlalchemy.engine import make_url
    if not (make_url(TEST_URL).database or "").endswith(("_test", "_audit")):
        raise RuntimeError("Use a disposable database ending in _test or _audit")
    os.environ["DATABASE_URL"] = TEST_URL
    os.environ.setdefault("JWT_SECRET", "isolated-regression-test-only")


@unittest.skipUnless(TEST_URL, "TEST_DATABASE_URL is required (disposable PostgreSQL)")
class TaskContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        from fastapi.testclient import TestClient
        from app.main import app
        from app.database import SessionLocal
        cls.client = TestClient(app)
        cls.session_factory = staticmethod(SessionLocal)

    def setUp(self):
        from sqlalchemy import text
        from app.models import User
        from app.auth import create_access_token
        self.files = tempfile.TemporaryDirectory()
        self.addCleanup(self.files.cleanup)
        with self.session_factory() as db:
            db.execute(text("TRUNCATE ocr_daily_usage, file_deletions, tasks, documents, users CASCADE"))
            self.owner, self.other = uuid.uuid4(), uuid.uuid4()
            now = datetime.now(timezone.utc)
            for user_id in (self.owner, self.other):
                db.add(User(id=user_id, role="free", daily_quota_used=0, quota_reset_at=now))
            db.commit()
        self.headers = {"Authorization": "Bearer " + create_access_token({"sub": str(self.owner)})}
        self.other_headers = {"Authorization": "Bearer " + create_access_token({"sub": str(self.other)})}

    def document(self, owner=True, file_type="pdf"):
        from app.models import Document
        path = Path(self.files.name) / (str(uuid.uuid4()) + "." + file_type)
        path.write_bytes(b"isolated fixture")
        document_id = uuid.uuid4()
        with self.session_factory() as db:
            db.add(Document(id=document_id, user_id=self.owner if owner else None,
                            filename=path.name, file_type=file_type, file_size=path.stat().st_size,
                            oss_path=str(path), status="uploaded", file_status="active"))
            db.commit()
        return str(document_id)

    def create(self, document_id, task_type="pdf_to_word", headers=None):
        return self.client.post("/api/tasks/create", json={"document_id": document_id,
                                "task_type": task_type}, headers=headers or {})

    def used(self):
        from app.models import User
        with self.session_factory() as db:
            return db.get(User, self.owner).daily_quota_used

    def test_private_sources_and_tasks_fail_closed(self):
        document_id = self.document()
        for headers in ({}, self.other_headers):
            self.assertIn(self.create(document_id, headers=headers).status_code, (401, 403, 404))
        created = self.create(document_id, headers=self.headers)
        self.assertEqual(created.status_code, 201, created.text)
        task_id = created.json()["id"]
        for headers in ({}, self.other_headers, {"Authorization": "Bearer invalid"}):
            for suffix in ("status", "pages", "download", "download/0"):
                response = self.client.get(f"/api/tasks/{task_id}/{suffix}", headers=headers)
                self.assertIn(response.status_code, (401, 403, 404), (suffix, response.text))
            self.assertIn(self.client.post(f"/api/tasks/{task_id}/cancel", headers=headers).status_code,
                          (401, 403, 404))

    def test_legacy_guest_anchor_cannot_expose_private_secondary(self):
        from app.models import Task
        guest, private = self.document(owner=False), self.document()
        task_id = uuid.uuid4()
        with self.session_factory() as db:
            db.add(Task(id=task_id, document_id=uuid.UUID(guest), task_type="pdf_merge",
                        source_document_ids=[guest, private], user_id=None, status="success", result_paths=[]))
            db.commit()
        for headers in ({}, self.other_headers):
            response = self.client.get(f"/api/tasks/{task_id}/status", headers=headers)
            self.assertIn(response.status_code, (401, 403))
        self.assertEqual(self.client.get(f"/api/tasks/{task_id}/status", headers=self.headers).status_code, 200)

    def test_concurrent_creation_admits_and_charges_only_one_task(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier
        document_id = self.document()
        barrier = Barrier(2)
        def create_after_barrier(_):
            barrier.wait(timeout=5)
            return self.create(document_id, headers=self.headers).status_code
        with ThreadPoolExecutor(max_workers=2) as executor:
            statuses = list(executor.map(create_after_barrier, range(2)))
        self.assertEqual(sorted(statuses), [201, 429])
        self.assertEqual(self.used(), 1)

    def test_ocr_requires_login_before_task_or_quota_side_effects(self):
        from sqlalchemy import select, func
        from app.models import Task
        response = self.create(self.document(owner=False, file_type="png"), "ocr_to_word")
        self.assertIn(response.status_code, (401, 403))
        with self.session_factory() as db:
            self.assertEqual(db.scalar(select(func.count()).select_from(Task)), 0)
        self.assertEqual(self.used(), 0)

    def test_creator_owns_task_even_with_guest_source_and_cancel_refunds_once(self):
        from app.models import Task, User
        response = self.create(self.document(owner=False), headers=self.headers)
        self.assertEqual(response.status_code, 201, response.text)
        task_id = response.json()["id"]
        self.assertEqual(self.used(), 1)
        with self.session_factory() as db:
            self.assertEqual(db.get(Task, uuid.UUID(task_id)).user_id, self.owner)
            db.get(User, self.owner).daily_quota_used = 3
            db.commit()
        self.assertEqual(self.client.post(f"/api/tasks/{task_id}/cancel", headers=self.headers).status_code, 200)
        self.assertEqual(self.used(), 2)
        self.client.post(f"/api/tasks/{task_id}/cancel", headers=self.headers)
        self.assertEqual(self.used(), 2)
        history = self.client.get("/api/documents/history", headers=self.headers)
        self.assertIn(task_id, [item["task_id"] for item in history.json()["items"]])

    def test_old_charge_cancellation_does_not_refund_current_day(self):
        from app.models import Task, User
        response = self.create(self.document(), headers=self.headers)
        task_id = response.json()["id"]
        with self.session_factory() as db:
            db.get(Task, uuid.UUID(task_id)).quota_date = datetime.now(timezone.utc).date() - timedelta(days=1)
            db.get(User, self.owner).daily_quota_used = 3
            db.commit()
        self.client.post(f"/api/tasks/{task_id}/cancel", headers=self.headers)
        self.assertEqual(self.used(), 3)

    def test_invalid_type_does_not_charge_and_active_task_blocks_both_entries(self):
        document_id = self.document()
        self.assertEqual(self.create(document_id, "unknown", self.headers).status_code, 422)
        self.assertEqual(self.used(), 0)
        self.assertEqual(self.create(document_id, headers=self.headers).status_code, 201)
        self.assertEqual(self.create(document_id, headers=self.headers).status_code, 429)
        images = [self.document(file_type="png"), self.document(file_type="png")]
        response = self.client.post("/api/tasks/create-merge", json={"document_ids": images}, headers=self.headers)
        self.assertEqual(response.status_code, 429)
        self.assertEqual(self.used(), 1)

    def test_durable_dispatch_retries_broker_failure_and_uses_stable_id(self):
        from app import dispatcher
        from app.models import Task
        task_id = self.create(self.document(), headers=self.headers).json()["id"]
        with patch.object(dispatcher.celery_app, "send_task", side_effect=ConnectionError("offline")):
            dispatcher.dispatch_pending()
        with self.session_factory() as db:
            task = db.get(Task, uuid.UUID(task_id))
            self.assertEqual(task.status, "waiting")
            self.assertIsNone(task.dispatched_at)
        self.assertEqual(self.used(), 1)
        with patch.object(dispatcher.celery_app, "send_task") as publish:
            dispatcher.dispatch_pending()
            self.assertEqual(publish.call_args.kwargs["task_id"], task_id)
        with self.session_factory() as db:
            self.assertIsNotNone(db.get(Task, uuid.UUID(task_id)).dispatched_at)

    def test_active_multi_source_prevents_deletion(self):
        sources = [self.document(), self.document()]
        response = self.client.post("/api/tasks/create", headers=self.headers,
                                    json={"document_id": sources[0], "task_type": "pdf_merge",
                                          "source_document_ids": sources})
        self.assertEqual(response.status_code, 201, response.text)
        self.assertEqual(self.client.delete(f"/api/documents/{sources[1]}", headers=self.headers).status_code, 409)
        from app.models import Task
        with self.session_factory() as db:
            db.get(Task, uuid.UUID(response.json()["id"])).status = "success"
            db.commit()
        self.assertEqual(self.client.delete(f"/api/documents/{sources[1]}", headers=self.headers).status_code, 204)
        task_id = response.json()["id"]
        self.assertEqual(self.client.get(f"/api/tasks/{task_id}/status", headers=self.headers).status_code, 200)
        self.assertEqual(self.client.delete(f"/api/documents/{sources[0]}", headers=self.headers).status_code, 204)

    def test_guest_anchor_deletion_still_checks_task_ownership(self):
        from app.models import Document, Task

        document_id = self.document(owner=False)
        created = self.create(document_id, headers=self.headers)
        self.assertEqual(created.status_code, 201, created.text)
        task_id = uuid.UUID(created.json()["id"])
        with self.session_factory() as db:
            db.get(Task, task_id).status = "success"
            db.commit()

        response = self.client.delete(
            f"/api/documents/{document_id}", headers=self.other_headers
        )
        self.assertEqual(response.status_code, 403, response.text)
        with self.session_factory() as db:
            self.assertIsNotNone(db.get(Task, task_id))
            self.assertIsNotNone(db.get(Document, uuid.UUID(document_id)))

    def test_unresolved_ocr_submission_evidence_blocks_anchor_deletion(self):
        from app.models import Document, Task, User

        document_id = uuid.UUID(self.document())
        with self.session_factory() as db:
            document = db.get(Document, document_id)
            source_path = Path(document.oss_path)
            db.get(User, self.owner).daily_quota_used = 1
            task = Task(
                document_id=document_id,
                user_id=self.owner,
                task_type="ocr_to_word",
                status="failed",
                quota_date=datetime.now(timezone.utc).date(),
                quota_refunded=False,
                ocr_job_state="uncertain",
                error_code="ERR_OCR_UNCERTAIN",
            )
            db.add(task)
            db.commit()
            task_id = task.id

        response = self.client.delete(f"/api/documents/{document_id}", headers=self.headers)
        self.assertEqual(response.status_code, 409, response.text)
        with self.session_factory() as db:
            self.assertIsNotNone(db.get(Task, task_id))
            self.assertIsNotNone(db.get(Document, document_id))
        self.assertEqual(self.used(), 1)
        self.assertTrue(source_path.exists())

    def test_reconciled_ocr_submission_does_not_block_anchor_deletion(self):
        from app.models import Document, Task

        document_id = uuid.UUID(self.document())
        with self.session_factory() as db:
            document = db.get(Document, document_id)
            source_path = Path(document.oss_path)
            task = Task(
                document_id=document_id,
                user_id=self.owner,
                task_type="ocr_to_word",
                status="failed",
                quota_date=datetime.now(timezone.utc).date(),
                quota_refunded=True,
                ocr_job_state="rejected",
                error_code="ERR_003",
            )
            db.add(task)
            db.commit()

        response = self.client.delete(f"/api/documents/{document_id}", headers=self.headers)
        self.assertEqual(response.status_code, 204, response.text)
        self.assertFalse(source_path.exists())

    def test_ordered_sources_and_guest_pdf_merge_with_large_status_poll(self):
        from sqlalchemy import event
        from app.database import engine
        from app.models import Task
        from app.redis_client import redis_client
        from worker.tasks import _input_path

        sources = sorted((self.document(owner=False) for _ in range(20)), reverse=True)
        created = self.client.post("/api/tasks/create", json={
            "document_id": sources[0], "task_type": "pdf_merge", "source_document_ids": sources,
        })
        self.assertEqual(created.status_code, 201, created.text)
        task_id = uuid.UUID(created.json()["id"])
        with self.session_factory() as db:
            from app.models import Document
            task = db.get(Task, task_id)
            self.assertEqual(str(task.document_id), sources[0])
            self.assertEqual(task.source_document_ids, sources)
            self.assertIsNone(task.quota_date)
            expected = [db.get(Document, uuid.UUID(source)).oss_path for source in sources]
            self.assertEqual(_input_path(db, task), ",".join(expected))
            task.status = "success"
            task.result_paths = [f"/private/results/{i}.png" for i in range(4096)]
            db.commit()

        statements = []

        def observe(connection, cursor, statement, parameters, context, executemany):
            statements.append(statement.lower())

        event.listen(engine, "before_cursor_execute", observe)
        try:
            with patch.object(redis_client, "hgetall") as progress:
                response = self.client.get(f"/api/tasks/{task_id}/status")
                progress.assert_not_called()
        finally:
            event.remove(engine, "before_cursor_execute", observe)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertNotIn("/private", response.text)
        self.assertTrue(1 <= len(statements) <= 2, statements)
        self.assertNotRegex(" ".join(statements), r"\b(result_paths|params|ocr_jobs?|ocr_job_id|ocr_job_state|"
                            r"actual_engine|oss_path|filename|file_size|expires_at|file_status)\b|select\s+(\w+\.)?\*")

    def test_corrupt_source_ids_do_not_expose_task_or_raise_500(self):
        from app.models import Task
        created = self.create(self.document(), headers=self.headers)
        task_id = uuid.UUID(created.json()["id"])
        for broken in (["bad"], [1], [None], {}, False, "text"):
            with self.subTest(broken=broken), self.session_factory() as db:
                db.get(Task, task_id).source_document_ids = broken
                db.commit()
                response = self.client.get(f"/api/tasks/{task_id}/status", headers=self.headers)
                self.assertEqual(response.status_code, 404)
                self.assertEqual(self.client.get(f"/api/tasks/{task_id}/status").status_code, 401)

    def test_status_hides_error_paths_and_preserves_normal_messages(self):
        from app.models import Task
        task_id = uuid.UUID(self.create(self.document(), headers=self.headers).json()["id"])
        for message in ("用户取消", "仅支持 PNG/JPG", "cannot open /private/result.pdf", r"bad path D:\data\private.pdf"):
            with self.subTest(message=message), self.session_factory() as db:
                task = db.get(Task, task_id)
                task.status = "failed"
                task.error_code = "ERR_003"
                task.error_message = message
                db.commit()
                response = self.client.get(f"/api/tasks/{task_id}/status", headers=self.headers)
                self.assertEqual(response.status_code, 200, response.text)
                self.assertEqual(response.json()["error_code"], "ERR_003")
                self.assertNotIn("private", response.text)
                if message in ("用户取消", "仅支持 PNG/JPG"):
                    self.assertEqual(response.json()["error_message"], message)

    def test_progress_snapshot_is_atomic_and_bounded(self):
        from app.models import Task
        from app.redis_client import redis_client
        task_id = uuid.UUID(self.create(self.document(), headers=self.headers).json()["id"])
        with self.session_factory() as db:
            db.get(Task, task_id).status = "processing"
            db.commit()
        for data, expected in [
            (TimeoutError(), (None, None, None)),
            ({"progress": "70", "current": "7"}, (None, None, None)),
            ({"progress": "70", "current": "7", "total": "bad"}, (None, None, None)),
            ({"progress": "-1", "current": "0", "total": "10"}, (0, 0, 10)),
            ({"progress": "105", "current": "10", "total": "10"}, (100, 10, 10)),
        ]:
            with self.subTest(data=data), patch.object(redis_client, "hgetall") as read:
                if isinstance(data, Exception):
                    read.side_effect = data
                else:
                    read.return_value = data
                response = self.client.get(f"/api/tasks/{task_id}/status", headers=self.headers)
                self.assertEqual(response.status_code, 200, response.text)
                self.assertEqual(response.json()["status"], "processing")
                fields = ("progress", "progress_current", "progress_total")
                self.assertEqual(tuple(response.json()[key] for key in fields), expected)

    def test_multi_image_admission_validates_before_charging_and_charges_once(self):
        from app.models import Task
        images = [self.document(file_type="png") for _ in range(21)]

        def submit(ids, headers):
            return self.client.post("/api/tasks/create-merge", headers=headers, json={"document_ids": ids})

        for ids, headers, status in [
            (images[:1], self.headers, 422),
            (images, self.headers, 422),
            ([images[0]] * 2, self.headers, 400),
            ([images[0], self.document()], self.headers, 400),
            ([images[0], str(uuid.uuid4())], self.headers, 404),
            (images[:2], self.other_headers, 403),
            (images[:2], {}, 401),
        ]:
            self.assertEqual(submit(ids, headers).status_code, status)
            self.assertEqual(self.used(), 0)
        ordered = images[:20][::-1]
        response = submit(ordered, self.headers)
        self.assertEqual(response.status_code, 201, response.text)
        self.assertEqual(self.used(), 1)
        with self.session_factory() as db:
            task = db.get(Task, uuid.UUID(response.json()["id"]))
            self.assertEqual(task.source_document_ids, ordered)
            self.assertEqual(str(task.document_id), ordered[0])

    def test_download_uses_ordered_artifacts_and_cannot_escape_result_root(self):
        from app.config import settings
        from app.models import Task
        created = self.create(self.document(), "pdf_to_image", self.headers)
        task_id = uuid.UUID(created.json()["id"])
        root = Path(self.files.name) / "results"
        root.mkdir()
        first, second = root / "z,1.PNG", root / "a.png"
        outside = root.with_name("results-other")
        outside.mkdir()
        private = outside / "page.png"
        for p in (first, second, private):
            p.write_bytes(p.name.encode())
        with self.session_factory() as db:
            task = db.get(Task, task_id)
            task.status = "success"
            task.result_paths = [str(p) for p in (first, second, private)]
            db.commit()

        def get(suffix):
            return self.client.get(f"/api/tasks/{task_id}/{suffix}", headers=self.headers)

        with patch.object(settings, "result_dir", str(root)):
            self.assertEqual(get("pages").json(), {"total": 3, "ext": "png"})
            self.assertEqual(get("download").content, first.read_bytes())
            self.assertEqual(get("download/1").content, second.read_bytes())
            self.assertEqual(get("download/1?preview=true").headers["Content-Disposition"], "inline")
            self.assertEqual(get("download/2").status_code, 403)
            self.assertEqual(get("download/-1").status_code, 400)
            self.assertEqual(get("download/3").status_code, 400)
            second.unlink()
            self.assertEqual(get("download/1").status_code, 404)

    def test_dispatcher_sends_each_office_kind_to_registered_worker_handler(self):
        from app import dispatcher
        from worker.tasks import convert_document, convert_document_office
        expected = {}
        for kind, ext in (("word_to_pdf", "docx"), ("ppt_to_pdf", "pptx"),
                          ("excel_to_pdf", "xlsx"), ("pdf_to_word", "pdf")):
            task = self.create(self.document(owner=False, file_type=ext), kind)
            self.assertEqual(task.status_code, 201)
            office = ext != "pdf"
            handler = convert_document_office if office else convert_document
            expected[task.json()["id"]] = (handler.name, "office" if office else "default")
        with patch.object(dispatcher.celery_app, "send_task") as send:
            self.assertEqual(dispatcher.dispatch_pending(), len(expected))
        self.assertEqual({c.kwargs["task_id"]: (c.args[0], c.kwargs["queue"]) for c in send.call_args_list}, expected)


if __name__ == "__main__":
    unittest.main()
