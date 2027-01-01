"""Compare fresh exports with the supplied assets without overwriting them."""
from pathlib import Path
import subprocess
import sys
import tempfile

WEB = Path(__file__).resolve().parent


def verify():
    with tempfile.TemporaryDirectory() as temp:
        for script, name, reference in [('landmark/export.py', 'chapel', WEB / 'landmark/public'),
                                        ('map/extract.py', 'campus', WEB / 'map/public')]:
            output = Path(temp) / name
            subprocess.run([sys.executable, WEB / script, '--output', output], check=True)
            expected = {'swasey.glb'} if name == 'chapel' else {p.name for p in reference.iterdir()}
            actual = {p.name for p in output.iterdir()}
            if actual != expected:
                raise ValueError(f'Unexpected or missing files: {actual ^ expected}')
            for file in output.iterdir():
                if file.read_bytes() != (reference / file.name).read_bytes():
                    raise ValueError(f'Export differs from {reference / file.name}')
            print('Matched', len(actual), 'files in', reference, flush=True)
        subprocess.run(['bun', WEB / 'map/check.js', Path(temp) / 'campus'], check=True)


if __name__ == '__main__':
    verify()
