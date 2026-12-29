import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import uuid
import zipfile
import fitz
import signal

from worker.converters import ConvertResult


def run_office(command, timeout=120):
    options = {'start_new_session': True} if os.name == 'posix' else {
        'creationflags': subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP,
    }
    with subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, **options) as process:
        try:
            stdout, stderr = process.communicate(timeout=timeout)
        except BaseException:
            # LibreOffice may spawn soffice.bin; killing just the launcher leaks
            # a busy child after timeout, cancellation or Celery's soft limit.
            if os.name == 'posix':
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
            else:
                subprocess.run(['taskkill', '/PID', str(process.pid), '/T', '/F'],
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                               creationflags=subprocess.CREATE_NO_WINDOW, check=False)
            process.communicate()
            raise
        return subprocess.CompletedProcess(command, process.returncode, stdout, stderr)


def convert_office_pdf(input_path: str, output_dir: str) -> ConvertResult:
    try:
        with zipfile.ZipFile(input_path) as package:
            entries = package.infolist()
            if len(entries) > 10000 or sum(entry.file_size for entry in entries) > 200 * 1024 * 1024:
                raise ValueError('Office 文档解压大小超过安全限制')
            required = {'.docx': 'word/document.xml', '.xlsx': 'xl/workbook.xml', '.pptx': 'ppt/presentation.xml'}.get(Path(input_path).suffix.lower())
            if required not in package.namelist() or '[Content_Types].xml' not in package.namelist():
                raise ValueError('Office 文档内容与文件类型不符')
            if any(entry.filename.lower().endswith('vbaproject.bin') for entry in entries):
                raise ValueError('暂不支持含宏的 Office 文档，请另存为不含宏的文件')
    except zipfile.BadZipFile as error:
        raise ValueError('Office 文件已损坏或不是受支持的文档') from error
    lo_path = shutil.which("libreoffice") or shutil.which("soffice")
    if not lo_path:
        raise ValueError("LibreOffice is not installed or not in PATH")

    # LibreOffice forwards calls sharing a profile to an existing process. Both
    # the profile and intermediate basename must be private to this invocation.
    with tempfile.TemporaryDirectory(prefix="office_", dir=output_dir) as work_dir:
        profile_uri = (Path(work_dir).resolve() / "profile").as_uri()
        result = run_office(
            [lo_path, f"-env:UserInstallation={profile_uri}", "--headless",
             "--convert-to", "pdf", "--outdir", work_dir, str(Path(input_path).resolve())],
            timeout=120,
        )
        if result.returncode != 0:
            raise RuntimeError(f"LibreOffice conversion failed: {result.stderr}")
        intermediate = Path(work_dir) / f"{Path(input_path).stem}.pdf"
        if not intermediate.is_file() or not intermediate.stat().st_size:
            raise RuntimeError("LibreOffice did not produce output file")
        with fitz.open(intermediate) as pdf:
            if pdf.needs_pass or not len(pdf):
                raise ValueError('Office 转换未生成可读取的 PDF')
            page_count = len(pdf)
        final_path = os.path.join(output_dir, f"{uuid.uuid4()}.pdf")
        os.replace(intermediate, final_path)

    return ConvertResult(
        output_path=final_path,
        file_size=os.path.getsize(final_path),
        page_count=page_count,
        metadata={"engine": "libreoffice"},
    )
