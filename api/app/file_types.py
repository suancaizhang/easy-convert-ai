"""Recognize supported uploads even when WeChat sends application/octet-stream."""
import zipfile
from fastapi import HTTPException

MIME_TYPES = {
    'application/pdf': 'pdf',
    'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
}


def detect_file_type(file):
    stream = file.file
    try:
        stream.seek(0)
        header = stream.read(16)
        kind = None
        if header.startswith(b'%PDF-'):
            kind = 'pdf'
        elif header.startswith(b'\x89PNG\r\n\x1a\n'):
            kind = 'png'
        elif header.startswith(b'\xff\xd8\xff'):
            kind = 'jpg'
        elif header.startswith(b'RIFF') and header[8:12] == b'WEBP':
            kind = 'webp'
        elif header.startswith(b'PK\x03\x04'):
            with zipfile.ZipFile(stream) as package:
                entries = package.infolist()
                if len(entries) > 10000 or sum(entry.file_size for entry in entries) > 200 * 1024 * 1024:
                    raise HTTPException(413, 'Office 文档解压大小超过安全限制')
                names = set(package.namelist())
                candidates = [ext for ext, entry in [('docx', 'word/document.xml'), ('xlsx', 'xl/workbook.xml'), ('pptx', 'ppt/presentation.xml')] if entry in names]
                if '[Content_Types].xml' in names and len(candidates) == 1:
                    kind = candidates[0]
        if not kind or (file.content_type in MIME_TYPES and MIME_TYPES[file.content_type] != kind):
            raise HTTPException(400, '文件内容与格式不符，或不是受支持的文件')
        return kind
    except zipfile.BadZipFile as error:
        raise HTTPException(400, 'Office 文件已损坏') from error
    finally:
        stream.seek(0)
