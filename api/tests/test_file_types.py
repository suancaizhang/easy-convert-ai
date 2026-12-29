import io
import unittest
import zipfile
from fastapi import HTTPException, UploadFile
from starlette.datastructures import Headers
from app.file_types import detect_file_type


class FileTypeTests(unittest.TestCase):
    def upload(self, content, mime='application/octet-stream'):
        return UploadFile(io.BytesIO(content), filename='wechat-file', headers=Headers({'content-type': mime}))

    def test_wechat_generic_mime_detects_office_from_container(self):
        for kind, entry in [('docx', 'word/document.xml'), ('xlsx', 'xl/workbook.xml'), ('pptx', 'ppt/presentation.xml')]:
            buffer = io.BytesIO()
            with zipfile.ZipFile(buffer, 'w') as archive:
                archive.writestr('[Content_Types].xml', '<Types/>')
                archive.writestr(entry, '<document/>')
            file = self.upload(buffer.getvalue())
            self.assertEqual(detect_file_type(file), kind)
            self.assertEqual(file.file.tell(), 0)

    def test_rejects_mislabeled_payload_and_keeps_stream_position(self):
        for content in (b'not a pdf', b'\x89PNG\r\n\x1a\n'):
            file = self.upload(content, 'application/pdf')
            with self.assertRaises(HTTPException):
                detect_file_type(file)
            self.assertEqual(file.file.tell(), 0)

    def test_generic_mime_accepts_pdf_signature(self):
        self.assertEqual(detect_file_type(self.upload(b'%PDF-1.7 fixture')), 'pdf')
