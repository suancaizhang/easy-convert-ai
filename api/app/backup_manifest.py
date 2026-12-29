"""Hash every published source/result so restoration verifies bytes, not existence."""
import hashlib
import json
from pathlib import Path
import sys

from app.database import SessionLocal
from app.models import Document, Task
from app.retention import permitted_file


def manifest():
    with SessionLocal() as db:
        if db.query(Task.id).filter(Task.status.in_(['waiting', 'processing'])).first():
            raise RuntimeError('Backup/restore verification requires no active tasks')
        paths = {document.oss_path for document in db.query(Document) if document.oss_path}
        paths.update(path for task in db.query(Task) for path in task.result_paths)
    result = {}
    for path in sorted(paths):
        if not permitted_file(path) or Path(path).is_symlink():
            raise RuntimeError('Referenced artifact outside permitted storage')
        digest = hashlib.sha256()
        size = 0
        with open(path, 'rb') as source:
            while data := source.read(1024 * 1024):
                size += len(data)
                digest.update(data)
        result[path] = {'bytes': size, 'sha256': digest.hexdigest()}
    return result


def main():
    actual = manifest()
    if '--verify' in sys.argv:
        if actual != json.load(sys.stdin):
            raise SystemExit('Restored artifact set or bytes differ from the snapshot')
        print(f'Verified {len(actual)} referenced artifact hashes')
    else:
        json.dump(actual, sys.stdout, sort_keys=True)


if __name__ == '__main__':
    main()
