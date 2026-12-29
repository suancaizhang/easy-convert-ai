"""Extract a verified release backup into empty mounted storage volumes."""
from pathlib import Path, PurePosixPath
import shutil
import sys
import tarfile

STORAGE_PATHS = ('tmp/uploads', 'tmp/guest', 'tmp/results')


def restore(stream, destination=Path('/')):
    destination = Path(destination).resolve()
    roots = [(destination / path).resolve() for path in STORAGE_PATHS]
    for root in roots:
        if root.exists() and any(root.iterdir()):
            raise SystemExit('Restore requires empty file volumes')
    with tarfile.open(fileobj=stream, mode='r|gz') as archive:
        for member in archive:
            name = PurePosixPath(member.name)
            if name.is_absolute() or '..' in name.parts or '\\' in member.name or ':' in member.name:
                raise SystemExit('Unsafe backup member name')
            target = (destination / member.name).resolve()
            if not any(target == root or root in target.parents for root in roots):
                raise SystemExit('Backup member outside storage roots')
            if not (member.isfile() or member.isdir()):
                raise SystemExit('Backup must not contain links or special files')
            if member.isdir():
                target.mkdir(parents=True, exist_ok=True, mode=0o700)
            else:
                target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
                # Do not trust archived ownership/modes or overwrite duplicate
                # entries. Restored files belong to the non-root application UID.
                with archive.extractfile(member) as source, target.open('xb') as output:
                    shutil.copyfileobj(source, output, length=1024 * 1024)


def main():
    restore(sys.stdin.buffer)


if __name__ == '__main__':
    main()
