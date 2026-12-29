"""Exercise the production Compose profile with disposable data and no cloud OCR.

Run on a Linux Docker host: python scripts/docker_acceptance.py
Requires worker/requirements-test.txt and API requirements for fixture generation.
Only uniquely named acceptance/restore projects are removed; snapshots/logs remain.
"""
import hashlib
import io
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]


def free_port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


def main():
    stamp = f'{int(time.time())}-{secrets.token_hex(3)}'
    project = f'easy-convert-accept-{stamp}'
    evidence = ROOT / '.scratch' / f'docker-acceptance-{stamp}'
    evidence.mkdir(parents=True)
    report = {'project': project, 'passed': [], 'status': 'running', 'not_covered': ['public TLS issuance', 'real WeChat', 'real PaddleOCR provider']}
    projects = []
    env = dict(os.environ)
    env_file = evidence / 'test.env'
    password = secrets.token_hex(16)
    env_file.write_text('\n'.join([
        'POSTGRES_USER=easyconvert', 'POSTGRES_DB=easyconvert_test', f'POSTGRES_PASSWORD={password}',
        f'DATABASE_URL=postgresql://easyconvert:{password}@postgres:5432/easyconvert_test',
        'REDIS_URL=redis://redis:6379/0', 'CELERY_BROKER_URL=redis://redis:6379/0',
        'CELERY_RESULT_BACKEND=redis://redis:6379/1', f'JWT_SECRET={secrets.token_hex(32)}',
        'WECHAT_APPID=acceptance-only', 'WECHAT_SECRET=acceptance-only',
        'PADDLEOCR_ACCESS_TOKEN=acceptance-no-provider-calls', 'API_DOMAIN=http://localhost',
        'PROXY_BIND_ADDRESS=127.0.0.1', f'HTTP_PORT={free_port()}', f'HTTPS_PORT={free_port()}',
    ]) + '\n', encoding='utf-8')
    os.chmod(env_file, 0o600)
    values = dict(line.split('=', 1) for line in env_file.read_text().splitlines())
    # Ambient production variables must not override the disposable profile.
    env.update(values)
    env.update(EC_ENV_FILE=str(env_file), APP_ENV_FILE=str(env_file), EC_PROJECT_NAME=project,
               EC_COMPOSE_OVERRIDE='', COMPOSE_PARALLEL_LIMIT='1')
    compose_base = ['docker', 'compose', '--env-file', str(env_file), '-f', str(ROOT / 'deploy/singlehost/compose.yml')]

    def run(args, *, data=None, check=True, timeout=900):
        result = subprocess.run(args, input=data, capture_output=True, text=True, cwd=ROOT, env=env, timeout=timeout)
        if check and result.returncode:
            # Do not emit command lines/stdout that may contain synthetic tokens.
            (evidence / 'last-command-error.txt').write_text(result.stderr, encoding='utf-8')
            raise RuntimeError(f'Command failed ({args[0]}), exit {result.returncode}; see last-command-error.txt')
        return result

    def compose(*args, target=project, **kwargs):
        return run(compose_base + ['-p', target, *args], **kwargs)

    def python(code, *, target=project, data=None):
        return compose('exec', '-T', 'api', 'python', '-c', code, target=target, data=data).stdout.strip()

    def running(target=project):
        return set(compose('ps', '--status', 'running', '--services', target=target).stdout.split())

    def passed(name):
        report['passed'].append(name)
        print(f'PASS: {name}', flush=True)

    try:
        run(['docker', 'info'], timeout=20)
        import httpx
        import fitz
        from docx import Document
        from PIL import Image
        from openpyxl import Workbook
        from pptx import Presentation
        projects.append(project)
        compose('up', '-d', '--build', '--wait', '--wait-timeout', '180', timeout=1200)
        assert {'postgres', 'redis', 'api', 'dispatcher', 'worker', 'cleanup', 'proxy'} <= running()
        for service in ('api', 'worker'):
            assert compose('exec', '-T', service, 'id', '-u').stdout.strip() == '10001'
        passed('full stack, independent migration, non-root applications')

        tokens = json.loads(python("from app.database import SessionLocal; from app.models import User; from app.auth import create_access_token; import json; db=SessionLocal(); users=[User(),User()]; db.add_all(users); db.commit(); print(json.dumps([create_access_token({'sub':str(u.id)}) for u in users]))"))
        client = httpx.Client(base_url=f"http://localhost:{values['HTTP_PORT']}", headers={'Authorization': f'Bearer {tokens[0]}'}, timeout=35)
        assert client.get('/health').json()['status'] == 'healthy'
        assert client.post('/api/auth/register', json={}).status_code == 404
        passed('reverse proxy, health, blocked Web registration')

        pdf = evidence / 'source.pdf'
        with fitz.open() as document:
            for index in range(2):
                document.new_page().insert_text((30, 30), f'ACCEPTANCE PAGE {index + 1}')
            document.save(pdf)
        picture = evidence / 'source.png'
        Image.new('RGB', (60, 40), 'red').save(picture)
        word = evidence / 'source.docx'
        document = Document(); document.add_paragraph('OFFICE ACCEPTANCE'); document.save(word)
        excel = evidence / 'source.xlsx'
        book = Workbook(); book.active['A1'] = 'OFFICE ACCEPTANCE'; book.active.column_dimensions['A'].width = 40; book.save(excel)
        slides = evidence / 'source.pptx'
        presentation = Presentation(); presentation.slides.add_slide(presentation.slide_layouts[0]).shapes.title.text = 'OFFICE ACCEPTANCE'; presentation.save(slides)

        def upload(path):
            response = client.post('/api/documents/upload', files={'file': (path.name, path.read_bytes(), 'application/octet-stream')})
            response.raise_for_status()
            return response.json()['id']

        def create(kind, sources, params=None):
            response = client.post('/api/tasks/create', json={'document_id': sources[0], 'source_document_ids': sources, 'task_type': kind, 'params': params or {}})
            response.raise_for_status()
            return response.json()['id']

        def wait(task):
            deadline = time.monotonic() + 240
            while time.monotonic() < deadline:
                response = client.get(f'/api/tasks/{task}/status')
                response.raise_for_status()
                status = response.json()
                if status['status'] == 'success':
                    return
                if status['status'] == 'failed':
                    raise AssertionError(status)
                time.sleep(1)
            raise TimeoutError('Task did not finish')

        cases = [
            ('pdf_to_word', [pdf], {}, 'docx'), ('word_to_pdf', [word], {}, 'pdf'),
            ('excel_to_pdf', [excel], {}, 'pdf'), ('ppt_to_pdf', [slides], {}, 'pdf'),
            ('pdf_to_image', [pdf], {}, 'png'), ('images_to_pdf', [picture, picture], {}, 'pdf'),
            ('pdf_merge', [pdf, pdf], {}, 'pdf'), ('pdf_split', [pdf], {'pages': '2'}, 'pdf'),
            ('pdf_compress', [pdf], {}, 'pdf'), ('pdf_rotate', [pdf], {'angle': 90}, 'pdf'),
            ('pdf_watermark', [pdf], {'text': 'REVIEW'}, 'pdf'),
            ('ocr_to_word', [pdf], {'output_format': 'txt'}, 'txt'),
        ]
        completed = []
        for kind, files, params, extension in cases:
            task = create(kind, [upload(path) for path in files], params)
            wait(task)
            page_info = client.get(f'/api/tasks/{task}/pages').json()
            assert page_info['ext'] == extension
            output = client.get(f'/api/tasks/{task}/download'); output.raise_for_status()
            if extension == 'pdf':
                with fitz.open(stream=output.content, filetype='pdf') as converted:
                    assert len(converted) > 0
                    if kind in ('word_to_pdf', 'excel_to_pdf', 'ppt_to_pdf'):
                        text = ' '.join(page.get_text() for page in converted)
                        assert 'OFFICE ACCEPTANCE' in ' '.join(text.split())
            elif extension == 'docx':
                assert 'ACCEPTANCE PAGE' in '\n'.join(p.text for p in Document(io.BytesIO(output.content)).paragraphs)
            elif extension == 'txt':
                assert 'ACCEPTANCE PAGE 2' in output.text
            else:
                Image.open(io.BytesIO(output.content)).verify()
                assert page_info['total'] == 2
                client.get(f'/api/tasks/{task}/download/1').raise_for_status()
            completed.append((task, hashlib.sha256(output.content).hexdigest()))
            passed(f'HTTP upload -> DB -> dispatcher -> Celery -> download: {kind}')

        preserved_task, preserved_hash = completed[0]
        download = f'/api/tasks/{preserved_task}/download'
        with httpx.Client(base_url=client.base_url, timeout=35) as visitor:
            assert visitor.get(download).status_code == 401
            assert visitor.get(download, headers={'Authorization': f'Bearer {tokens[1]}'}).status_code == 403
        passed('private artifact access denied to other identities')

        # Ensure the exact backup script refuses a busy queue and restores only
        # services that were running before the attempt.
        compose('stop', 'worker', 'cleanup')
        pending = create('pdf_rotate', [upload(pdf)], {'angle': 90})
        backups = evidence / 'backups'; backups.mkdir()
        rejected = run(['sh', 'deploy/singlehost/backup.sh', str(backups)], check=False)
        assert rejected.returncode != 0
        assert 'api' in running() and 'worker' not in running() and 'cleanup' not in running()
        assert not list(backups.glob('*/COMPLETE'))
        client.post(f'/api/tasks/{pending}/cancel').raise_for_status()
        compose('start', 'worker')
        passed('busy backup refused; previously stopped services stay stopped')

        # Worker restart with an already admitted, queued task.
        compose('stop', 'worker')
        queued = create('pdf_rotate', [upload(pdf)], {'angle': 180})
        compose('start', 'worker'); wait(queued)
        passed('queued task survives worker restart')

        result = run(['sh', 'deploy/singlehost/backup.sh', str(backups)])
        (evidence / 'backup.log').write_text(result.stdout + result.stderr, encoding='utf-8')
        snapshots = list(backups.glob('*/COMPLETE'))
        assert len(snapshots) == 1
        snapshot = snapshots[0].parent
        assert 'api' in running() and 'worker' in running() and 'cleanup' not in running()
        passed('production backup script creates checksummed quiescent snapshot')

        restore = run(['sh', 'deploy/singlehost/restore-check.sh', str(snapshot)], check=False)
        (evidence / 'restore.log').write_text(restore.stdout + restore.stderr, encoding='utf-8')
        for line in restore.stdout.splitlines():
            if line.startswith('Restore project: '):
                target = line.split(': ', 1)[1]
                if not target.startswith('easy-convert-restore-'):
                    raise AssertionError('Unexpected restore project')
                projects.append(target)
        assert restore.returncode == 0, 'Restore script failed; see restore.log'
        assert len(projects) == 2
        restored = projects[-1]
        assert running(restored) == {'postgres'}
        passed('restore script verifies database references and artifact hashes in isolated volumes')
        compose('up', '-d', '--wait', 'api', target=restored)
        digest = python("import sys,json,httpx,hashlib; data=json.load(sys.stdin); r=httpx.get('http://127.0.0.1:8000/api/tasks/'+data['task']+'/download',headers={'Authorization':'Bearer '+data['token']}); r.raise_for_status(); print(hashlib.sha256(r.content).hexdigest())", target=restored, data=json.dumps({'task': preserved_task, 'token': tokens[0]}))
        assert digest == preserved_hash
        passed('restored API downloads the same artifact bytes')
        report['status'] = 'passed'
    except Exception as error:
        report['status'] = 'failed' if projects else 'environment_blocked'
        report['error'] = f'{type(error).__name__}: {error}'
        print(report['error'], file=sys.stderr)
    finally:
        for target in reversed(projects):
            if not target.startswith(('easy-convert-accept-', 'easy-convert-restore-')):
                continue
            try:
                logs = compose('logs', '--no-color', '--tail', '150', target=target, check=False)
                (evidence / f'{target}.log').write_text(logs.stdout + logs.stderr, encoding='utf-8')
                compose('down', '--volumes', '--remove-orphans', target=target)
            except Exception as error:
                report.setdefault('cleanup_errors', []).append(str(error))
                report['status'] = 'failed'
        (evidence / 'report.json').write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding='utf-8')
        print(f'Evidence: {evidence}', flush=True)
    return 0 if report['status'] == 'passed' else 1


if __name__ == '__main__':
    raise SystemExit(main())
