"""Real pg_dump/pg_restore plus production file restore; disposable databases only."""
import io
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile
import unittest
import uuid
from unittest.mock import patch

TEST_URL = os.environ.get('TEST_DATABASE_URL')
PG_BIN = os.environ.get('PG_BIN', '')
PG_DUMP = shutil.which('pg_dump', path=PG_BIN or None)
PG_RESTORE = shutil.which('pg_restore', path=PG_BIN or None)


@unittest.skipUnless(TEST_URL and PG_DUMP and PG_RESTORE, 'Disposable PostgreSQL and pg_dump/pg_restore required')
class BackupRoundtripTests(unittest.TestCase):
    def test_real_database_and_artifact_roundtrip(self):
        from sqlalchemy import create_engine, text
        from sqlalchemy.engine import make_url
        from sqlalchemy.orm import sessionmaker
        from app.database import Base
        from app.models import User, Document, Task, OcrDailyUsage
        from app.backup_manifest import manifest
        from app.restore_files import restore
        from datetime import date
        url = make_url(TEST_URL)
        if not (url.database or '').endswith(('_test', '_audit')):
            self.fail('Disposable database URL required')
        names = ['backup_' + uuid.uuid4().hex + '_audit' for _ in range(2)]
        admin = create_engine(url.set(database='postgres'), isolation_level='AUTOCOMMIT')
        engines = []
        created = []
        try:
            with admin.connect() as connection:
                for name in names:
                    connection.execute(text(f'CREATE DATABASE "{name}"'))
                    created.append(name)
                    engines.append(create_engine(url.set(database=name)))
            source, target = engines
            # Include the current model schema, durable deletion queue and OCR ledger.
            Base.metadata.create_all(source)
            with tempfile.TemporaryDirectory() as directory:
                folder = Path(directory)
                original = folder / 'original'
                paths = ['tmp/uploads/owner/source.pdf', 'tmp/results/task/result.txt']
                for index, path in enumerate(paths):
                    file = original / path
                    file.parent.mkdir(parents=True)
                    file.write_bytes(('原始文件与转换结果 ' + str(index)).encode())
                with sessionmaker(bind=source)() as db:
                    user = User(); db.add(user); db.flush()
                    document = Document(user_id=user.id, filename='原始报告.pdf', file_type='pdf',
                        file_size=32, oss_path=str(original / paths[0]))
                    db.add(document); db.flush()
                    db.add(Task(document_id=document.id, user_id=user.id, task_type='ocr_to_word',
                        status='success', result_paths=[str(original / paths[1])]))
                    db.add(OcrDailyUsage(day=date.today(), admitted_tasks=7))
                    db.commit()
                with patch('app.backup_manifest.SessionLocal', sessionmaker(bind=source)), patch(
                        'app.backup_manifest.permitted_file', side_effect=lambda value: original in Path(value).parents):
                    before = manifest()
                archive = io.BytesIO()
                with tarfile.open(fileobj=archive, mode='w:gz') as tar:
                    for path in paths:
                        tar.add(original / path, arcname=path)
                dump = folder / 'database.dump'
                env = dict(os.environ, PGPASSWORD=url.password or '')
                args = ['-h', url.host or 'localhost', '-p', str(url.port or 5432), '-U', url.username]
                subprocess.run([PG_DUMP, *args, '-Fc', '-f', str(dump), names[0]], env=env, check=True, capture_output=True)
                subprocess.run([PG_RESTORE, *args, '--exit-on-error', '--no-owner', '-d', names[1], str(dump)], env=env, check=True, capture_output=True)
                with source.connect() as left, target.connect() as right:
                    for table in Base.metadata.sorted_tables:
                        query = text(f'SELECT row_to_json(row)::text FROM "{table.name}" row ORDER BY row_to_json(row)::text')
                        self.assertEqual(left.execute(query).scalars().all(), right.execute(query).scalars().all(), table.name)
                archive.seek(0)
                restored = folder / 'restored'
                restore(archive, restored)
                import hashlib
                for path in paths:
                    data = (restored / path).read_bytes()
                    self.assertEqual(before[str(original / path)], {'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()})
                # The production manifest must detect same-size content corruption.
                (original / paths[1]).write_bytes(b'x' * (original / paths[1]).stat().st_size)
                with patch('app.backup_manifest.SessionLocal', sessionmaker(bind=target)), patch(
                        'app.backup_manifest.permitted_file', side_effect=lambda value: original in Path(value).parents):
                    self.assertNotEqual(manifest(), before)
        finally:
            for engine in engines:
                engine.dispose()
            with admin.connect() as connection:
                for name in created:
                    connection.execute(text(f'DROP DATABASE "{name}"'))
            admin.dispose()
