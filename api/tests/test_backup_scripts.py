"""Exercise real POSIX backup control flow using a fake Docker CLI, not a daemon."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
import uuid

ROOT = Path(__file__).resolve().parents[2]
BASH = shutil.which('bash') if os.name != 'nt' else str(Path(shutil.which('git') or '').parent / 'bash.exe')


def shell_path(path):
    value = str(Path(path).resolve()).replace('\\', '/')
    return '/' + value[0].lower() + value[2:] if os.name == 'nt' else value


@unittest.skipUnless(BASH and Path(BASH).exists(), 'POSIX shell required')
class BackupScriptTests(unittest.TestCase):
    def scenario(self, active=0, fail_stop=False):
        with tempfile.TemporaryDirectory() as directory:
            folder = Path(directory)
            state = folder / 'state.json'
            initial = ['api', 'dispatcher', 'postgres', 'redis']
            state.write_text(json.dumps({'running': initial, 'active': active, 'fail_stop': fail_stop, 'calls': []}))
            fake = folder / 'fake.py'
            fake.write_text('''import json,os,sys
from pathlib import Path
sys.stdout.reconfigure(newline=chr(10))
path=Path(os.environ['FAKE_DOCKER_STATE']); state=json.loads(path.read_text())
args=sys.argv[1:]; state['calls'].append(args); code=0
commands={'run','ps','stop','start','exec'}
command=next(value for value in args if value in commands); tail=args[args.index(command)+1:]
if command=='ps': print('\\n'.join(state['running']))
elif command=='stop':
    state['running']=[value for value in state['running'] if value not in tail]
    if state['fail_stop']: state['fail_stop']=False; code=1
elif command=='start': state['running']=list(dict.fromkeys(state['running']+tail))
elif command=='exec': print(state['active'] if 'pg_dump' not in ' '.join(tail) else 'database-fixture')
elif command=='run':
    if 'app.backup_manifest' in tail: print('{}')
    elif 'tarfile' in ' '.join(tail): print('archive-fixture')
path.write_text(json.dumps(state)); sys.exit(code)
''', encoding='utf-8')
            wrapper = folder / 'docker'
            wrapper.write_text(f'#!/bin/sh\nexec "{shell_path(sys.executable)}" "{shell_path(fake)}" "$@"\n', encoding='utf-8')
            wrapper.chmod(0o700)
            backups = folder / 'backups'
            env = dict(os.environ, FAKE_DOCKER_STATE=str(state), EC_PROJECT_NAME='backup-test-' + uuid.uuid4().hex,
                       EC_ENV_FILE=shell_path(folder / 'unused.env'))
            # Assign PATH inside Bash: Windows native PATH uses semicolons.
            result = subprocess.run([BASH, '-c', f'export PATH="{shell_path(folder)}:$PATH"; sh deploy/singlehost/backup.sh "{shell_path(backups)}"'],
                                    cwd=ROOT, env=env, capture_output=True, text=True, timeout=30)
            final = json.loads(state.read_text())
            self.assertEqual(set(final['running']), set(initial), result.stderr)
            self.assertFalse((ROOT / ('.backup-' + env['EC_PROJECT_NAME'] + '.lock')).exists())
            self.assertEqual(bool(list(backups.glob('*/COMPLETE'))), not active and not fail_stop)
            self.assertEqual(result.returncode == 0, not active and not fail_stop, result.stderr)

    def test_success_resumes_only_originally_running_services(self):
        self.scenario()

    def test_active_task_refusal_resumes_original_services(self):
        self.scenario(active=1)

    def test_partial_stop_failure_still_restores_service_state(self):
        self.scenario(fail_stop=True)
