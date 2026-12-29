import io
from pathlib import Path
import tarfile
import tempfile
import unittest
from app.restore_files import restore


def archive(entries):
    stream = io.BytesIO()
    with tarfile.open(fileobj=stream, mode='w:gz') as tar:
        for name, content, kind in entries:
            info = tarfile.TarInfo(name)
            info.type = kind
            if kind == tarfile.REGTYPE:
                info.size = len(content)
                tar.addfile(info, io.BytesIO(content))
            else:
                info.linkname = '/etc/passwd'
                tar.addfile(info)
    stream.seek(0)
    return stream


class RestoreFilesTests(unittest.TestCase):
    def test_roundtrip_and_nonempty_storage_refusal(self):
        with tempfile.TemporaryDirectory() as directory:
            entries = [('tmp/uploads/owner/source.pdf', b'source', tarfile.REGTYPE), ('tmp/results/task/result.pdf', b'result', tarfile.REGTYPE)]
            restore(archive(entries), Path(directory))
            self.assertEqual((Path(directory) / entries[1][0]).read_bytes(), b'result')
            with self.assertRaisesRegex(SystemExit, 'empty'):
                restore(archive(entries), Path(directory))

    def test_traversal_links_and_outside_paths_are_rejected(self):
        for name, kind in [('tmp/uploads/../../outside', tarfile.REGTYPE), ('/tmp/uploads/file', tarfile.REGTYPE),
                           ('tmp/uploads/link', tarfile.SYMTYPE), ('tmp/uploads/hard', tarfile.LNKTYPE),
                           ('etc/passwd', tarfile.REGTYPE), ('tmp/uploads/../../tmp/results/file', tarfile.REGTYPE)]:
            with self.subTest(name=name, kind=kind), tempfile.TemporaryDirectory() as directory:
                with self.assertRaises(SystemExit):
                    restore(archive([(name, b'unsafe', kind)]), Path(directory))

    def test_duplicate_member_cannot_overwrite_restored_file(self):
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaises(FileExistsError):
                restore(archive([('tmp/results/file', b'original', tarfile.REGTYPE), ('tmp/results/file', b'overwritten', tarfile.REGTYPE)]), Path(directory))
            self.assertEqual((Path(directory) / 'tmp/results/file').read_bytes(), b'original')
