"""Transactional deletion intents; physical deletion is retried after commit."""
import logging
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import HTTPException
from sqlalchemy import or_, func, cast, String

from app.config import settings
from app.database import SessionLocal
from app.models import Document, FileDeletion, Task
from app.task_service import has_unresolved_ocr_submission

logger = logging.getLogger(__name__)


def references(document_id):
    return or_(Task.document_id == document_id, Task.source_document_ids.contains([str(document_id)]))


def enqueue_files(db, paths):
    for path in set(paths):
        if path:
            db.add(FileDeletion(path=path))


def delete_conversion(db, task_id, *, cutoff=None):
    # Admission locks sources before inserting a task. Match that order so a
    # concurrent reuse cannot appear after the last-reference check.
    task = db.get(Task, task_id)
    if task is None:
        return False
    if task.error_code == 'ERR_ACCESS' or has_unresolved_ocr_submission(task):
        raise HTTPException(409, '任务记录待核对，暂不能删除')
    try:
        sources = task.source_document_ids
        if sources is not None and not isinstance(sources, list):
            raise ValueError('Invalid source metadata')
        source_ids = {task.document_id, *(uuid.UUID(value) for value in (sources or []))}
    except (ValueError, TypeError, AttributeError) as error:
        raise HTTPException(409, '任务来源记录待核对，暂不能删除') from error
    documents = (db.query(Document).filter(Document.id.in_(source_ids)).order_by(Document.id)
                 .populate_existing().with_for_update().all())
    task = db.query(Task).filter(Task.id == task_id).populate_existing().with_for_update().first()
    if task is None:
        return False
    if task.status not in {'success', 'failed'} or has_unresolved_ocr_submission(task) or task.error_code == 'ERR_ACCESS':
        raise HTTPException(409, '任务正在处理或 OCR 记录待核对，暂不能删除')
    if cutoff is not None and task.updated_at > cutoff:
        return False
    enqueue_files(db, task.result_paths or [])
    db.delete(task)
    db.flush()
    for document in documents:
        if db.query(Task.id).filter(references(document.id)).first() is None:
            enqueue_files(db, [document.oss_path])
            db.delete(document)
    return True


def permitted_file(path):
    resolved = Path(path).resolve()
    roots = [settings.result_dir, '/tmp/uploads', '/tmp/guest']
    return any(resolved != Path(root).resolve() and Path(root).resolve() in resolved.parents for root in roots)


def drain_deletions(limit=200):
    removed = 0
    with SessionLocal() as db:
        now = datetime.now(timezone.utc)
        rows = (db.query(FileDeletion).filter(FileDeletion.next_attempt_at <= now)
                .order_by(FileDeletion.next_attempt_at, FileDeletion.id).limit(limit)
                .with_for_update(skip_locked=True).all())
        for row in rows:
            row.attempts += 1
            row.next_attempt_at = now + timedelta(seconds=min(3600, 30 * 2 ** min(row.attempts - 1, 7)))
            if not permitted_file(row.path):
                row.last_error = 'OUTSIDE_STORAGE_ROOTS'
                logger.error('File deletion outside storage roots; intent retained: %s', row.id)
                continue
            # Fail closed if inconsistent metadata still publishes this file.
            if db.query(Document.id).filter(Document.oss_path == row.path).first() or db.query(Task.id).filter(Task.result_paths.contains([row.path])).first():
                row.last_error = 'STILL_REFERENCED'
                continue
            try:
                Path(row.path).unlink(missing_ok=True)
            except OSError:
                row.last_error = 'UNLINK_FAILED'
                logger.warning('File deletion deferred: %s', row.id)
                continue
            parent = Path(row.path).parent
            if parent.resolve() != Path(settings.result_dir).resolve() and Path(settings.result_dir).resolve() in parent.resolve().parents:
                try:
                    parent.rmdir()  # Only an empty output directory; never recursive.
                except OSError:
                    pass
            db.delete(row)
            removed += 1
        db.commit()
    return removed


def cleanup_once(limit=200):
    cutoff = datetime.now(timezone.utc) - timedelta(hours=settings.file_retention_hours)
    with SessionLocal() as scan:
        ids = scan.query(Task.id).filter(Task.status.in_(['success', 'failed']), Task.updated_at <= cutoff,
               or_(Task.error_code.is_(None), Task.error_code.notin_(['ERR_ACCESS', 'ERR_OCR_UNCERTAIN'])),
               or_(Task.ocr_job_state.is_(None), Task.ocr_job_state.in_(['submitted', 'rejected']))).order_by(Task.updated_at, Task.id).yield_per(limit)
        deleted = 0
        # Stream past protected or malformed rows; a full first page of them
        # must not prevent all later, healthy conversions from expiring.
        for (task_id,) in ids:
            with SessionLocal() as db:
                try:
                    deleted += bool(delete_conversion(db, task_id, cutoff=cutoff))
                    db.commit()
                except HTTPException:
                    db.rollback()
            if deleted >= limit:
                break
    with SessionLocal() as db:
        # NOT EXISTS avoids expired, still-referenced inputs starving uploads.
        documents = (db.query(Document).filter(Document.created_at <= cutoff,
                     ~db.query(Task.id).filter(or_(Task.document_id == Document.id,
                         Task.source_document_ids.contains(func.jsonb_build_array(cast(Document.id, String))))).exists())
                     .order_by(Document.id).limit(limit).with_for_update(skip_locked=True).all())
        for document in documents:
            # Recheck after obtaining the source lock.
            if db.query(Task.id).filter(references(document.id)).first() is None:
                enqueue_files(db, [document.oss_path])
                db.delete(document)
        db.commit()
    return drain_deletions(limit)


def main():
    logging.basicConfig(level=logging.INFO)
    while True:
        try:
            logger.info('Removed %s expired files', cleanup_once())
        except Exception:
            logger.exception('Cleanup failed; will retry')
        time.sleep(300)


if __name__ == '__main__':
    main()
