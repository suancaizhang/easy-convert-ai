"""Real PostgreSQL tests; never use a database containing user data."""
import os
from pathlib import Path
import tempfile
import unittest
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

TEST_URL = os.environ.get('TEST_DATABASE_URL')
if TEST_URL:
    from sqlalchemy.engine import make_url
    if not (make_url(TEST_URL).database or '').endswith(('_test', '_audit')):
        raise RuntimeError('Disposable database required')
    os.environ['DATABASE_URL'] = TEST_URL
    os.environ.setdefault('JWT_SECRET', 'isolated-test-only')


@unittest.skipUnless(TEST_URL, 'Disposable PostgreSQL required')
class ReleaseLifecycleTests(unittest.TestCase):
    def setUp(self):
        from sqlalchemy import text
        from app.database import SessionLocal
        from app.config import settings
        self.db = SessionLocal
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        setting = patch.object(settings, 'result_dir', str(self.root))
        setting.start()
        self.addCleanup(setting.stop)
        with self.db() as db:
            db.execute(text('TRUNCATE ocr_daily_usage, file_deletions, tasks, documents, users CASCADE'))
            db.commit()

    def conversion(self, status='success', old=True, uncertain=False):
        from app.models import Document, Task
        source_id, task_id = uuid.uuid4(), uuid.uuid4()
        source, output = self.root / f'{source_id}.pdf', self.root / f'{task_id}.pdf'
        source.write_bytes(b'source')
        output.write_bytes(b'output')
        now = datetime.now(timezone.utc)
        with self.db() as db:
            db.add(Document(id=source_id, filename='source.pdf', file_type='pdf', file_size=6,
                            oss_path=str(source), created_at=now-timedelta(days=3)))
            db.flush()
            db.add(Task(id=task_id, document_id=source_id, task_type='ocr_to_word' if uncertain else 'pdf_rotate',
                        status=status, result_paths=[str(output)], created_at=now-timedelta(days=3),
                        updated_at=now-timedelta(days=2) if old else now,
                        ocr_job_state='uncertain' if uncertain else None))
            db.commit()
        return task_id, source_id, source, output

    def test_expiry_uses_completion_time_and_preserves_active_and_uncertain(self):
        from app.retention import cleanup_once
        expired = self.conversion()
        protected = [self.conversion(old=False), self.conversion(status='processing'), self.conversion(status='failed', uncertain=True)]
        cleanup_once()
        self.assertFalse(expired[2].exists())
        self.assertFalse(expired[3].exists())
        for _, _, source, output in protected:
            self.assertTrue(source.exists())
            self.assertTrue(output.exists())

    def test_invalid_old_source_metadata_does_not_starve_expiry(self):
        from app.models import Task
        from app.retention import cleanup_once
        protected = self.conversion()
        expired = self.conversion()
        with self.db() as db:
            task = db.get(Task, protected[0])
            task.source_document_ids = ['not-a-uuid']
            task.updated_at = datetime.now(timezone.utc) - timedelta(days=5)
            db.commit()
        cleanup_once(limit=1)
        with self.db() as db:
            self.assertIsNotNone(db.get(Task, protected[0]))
            self.assertIsNone(db.get(Task, expired[0]))
        self.assertTrue(protected[2].exists())

    def test_delete_retains_shared_sources_and_retries_failed_unlink(self):
        from app.models import Task, Document, FileDeletion
        from app.retention import delete_conversion, drain_deletions
        task_id, source_id, source, output = self.conversion()
        with self.db() as db:
            db.add(Task(id=uuid.uuid4(), document_id=source_id, task_type='pdf_rotate', status='waiting', result_paths=[]))
            db.commit()
            delete_conversion(db, task_id)
            db.commit()
            self.assertIsNotNone(db.get(Document, source_id))
        with patch.object(Path, 'unlink', side_effect=PermissionError('busy')):
            self.assertEqual(drain_deletions(), 0)
        with self.db() as db:
            self.assertEqual(db.query(FileDeletion).count(), 1)
            row = db.query(FileDeletion).one()
            self.assertEqual(row.attempts, 1)
            self.assertEqual(row.last_error, 'UNLINK_FAILED')
            row.next_attempt_at = datetime.now(timezone.utc) - timedelta(seconds=1)
            db.commit()
        self.assertEqual(drain_deletions(), 1)
        self.assertTrue(source.exists())
        self.assertFalse(output.exists())

    def test_multi_source_conversion_removes_every_unshared_source(self):
        from app.models import Document, Task
        from app.retention import delete_conversion, drain_deletions
        task_id, source_id, source, output = self.conversion()
        second = self.root / 'second.pdf'
        second.write_bytes(b'second')
        second_id = uuid.uuid4()
        with self.db() as db:
            db.add(Document(id=second_id, filename='second.pdf', file_type='pdf', file_size=6, oss_path=str(second)))
            db.get(Task, task_id).source_document_ids = [str(source_id), str(second_id)]
            db.commit()
            delete_conversion(db, task_id)
            db.commit()
        drain_deletions()
        self.assertFalse(any(path.exists() for path in (source, second, output)))

    def test_ocr_chunk_recovery_never_resubmits_known_chunks(self):
        from worker.tasks import _OcrJobStore
        from worker.models import Task
        from worker.database import SessionLocal
        task_id, _, _, _ = self.conversion(status='processing')
        with SessionLocal() as db:
            store = _OcrJobStore(db, db.get(Task, task_id))
            self.assertIsNone(store.for_chunk(0).begin_submission())
            store.for_chunk(0).record_job('job-0')
            self.assertIsNone(store.for_chunk(1).begin_submission())
            store.for_chunk(1).record_job('job-1')
        with SessionLocal() as db:
            store = _OcrJobStore(db, db.get(Task, task_id))
            self.assertEqual(store.for_chunk(0).begin_submission(), 'job-0')
            self.assertEqual(store.for_chunk(1).begin_submission(), 'job-1')

    def test_006_downgrade_preserves_chunk_evidence(self):
        from alembic import command
        from alembic.config import Config
        from app.models import Task
        task_id, _, _, _ = self.conversion()
        with self.db() as db:
            db.get(Task, task_id).ocr_jobs = {'0': 'vendor-job'}
            db.commit()
        config = Config(str(Path(__file__).resolve().parents[1] / 'alembic.ini'))
        config.set_main_option('script_location', str(Path(__file__).resolve().parents[1] / 'alembic'))
        with self.assertRaisesRegex(RuntimeError, 'Archive OCR chunk'):
            command.downgrade(config, '005')
        with self.db() as db:
            self.assertEqual(db.get(Task, task_id).ocr_jobs, {'0': 'vendor-job'})

    def test_deleted_ocr_history_does_not_reset_global_daily_limit(self):
        from app.models import User, Task, OcrDailyUsage
        from app.config import settings
        from app.retention import delete_conversion
        from app.task_service import create_task_record
        from fastapi import HTTPException
        _, first, _, _ = self.conversion()
        _, second, _, _ = self.conversion()
        with self.db() as db, patch.object(settings, 'daily_ocr_task_limit', 1):
            user = User()
            db.add(user); db.commit()
            task = create_task_record(db, user, [first], 'ocr_to_word', None)
            task.status = 'success'; db.commit()
            delete_conversion(db, task.id); db.commit()
            with self.assertRaises(HTTPException) as denied:
                create_task_record(db, user, [second], 'ocr_to_word', None)
            self.assertEqual(denied.exception.status_code, 429)
            db.rollback()
            self.assertEqual(db.query(OcrDailyUsage).one().admitted_tasks, 1)

    def test_bad_deletion_does_not_starve_later_files(self):
        from app.models import FileDeletion
        from app.retention import drain_deletions
        path = self.root / 'remove-me.pdf'
        path.write_bytes(b'fixture')
        now = datetime.now(timezone.utc)
        with self.db() as db:
            db.add(FileDeletion(path='/not-an-application-directory/file', next_attempt_at=now-timedelta(minutes=2)))
            db.add(FileDeletion(path=str(path), next_attempt_at=now-timedelta(minutes=1)))
            db.commit()
        self.assertEqual(drain_deletions(limit=1), 0)
        self.assertEqual(drain_deletions(limit=1), 1)
        self.assertFalse(path.exists())
        with self.db() as db:
            self.assertEqual(db.query(FileDeletion).one().last_error, 'OUTSIDE_STORAGE_ROOTS')

    def test_inconsistent_chunk_evidence_blocks_deletion(self):
        from app.models import Task
        from app.retention import delete_conversion
        from fastapi import HTTPException
        for state, job, chunks in [(None, None, {'0': 'job-0'}), ('submitted', 'wrong', {'0': 'job-0'}), ('submitted', 'job-1', {'1': 'job-1'})]:
            task_id, _, _, _ = self.conversion()
            with self.db() as db:
                task = db.get(Task, task_id)
                task.task_type = 'ocr_to_word'; task.ocr_job_state = state; task.ocr_job_id = job; task.ocr_jobs = chunks
                db.commit()
                with self.assertRaises(HTTPException):
                    delete_conversion(db, task_id)
                db.rollback()
                self.assertIsNotNone(db.get(Task, task_id))
