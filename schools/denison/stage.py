"""Stage only the current campus HTTP build. Run after bun run build."""
import json
import re
from base64 import b64encode
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

WEB = Path(__file__).resolve().parent
DIST = WEB / 'dist'
SITE = WEB / 'cloudflare-site'
LIMIT = 25 * 1024**2
ASSETS = json.loads((WEB / 'asset-list.json').read_bytes())


def public_files():
    data = json.loads((WEB / 'map/public/map.json').read_bytes())
    files = set(ASSETS['campus'])
    layers = [row[0] for row in data['detail']]
    masks = list(data['ground'])
    if (not layers or not masks or len(set(layers)) != len(layers)
            or not all(re.fullmatch(r'near\d+', k) for k in layers)
            or not all(re.fullmatch(r'land\d+', k) for k in masks)):
        raise ValueError('Invalid map layers')
    return files | {k + '.glb.gz' for k in layers} | {k + '.webp' for k in masks}


def check_chapel(page):
    marker = b'<script type="application/json" id="embedded">'
    expected = {}
    for name in ASSETS['chapel']:
        mime = 'model/gltf-binary' if name.endswith('.glb') else 'image/webp'
        data = (WEB / 'landmark/public' / name).read_bytes()
        expected[name] = f'data:{mime};base64,' + b64encode(data).decode('ascii')
    packed = json.dumps(expected, separators=(',', ':')).encode('ascii')
    if page.count(marker) != 1 or marker + packed + b'</script></body>' not in page:
        raise ValueError('Unexpected or stale chapel assets. Run bun run build.')


def stage():
    html = (DIST / 'index.html').read_text(encoding='utf-8')
    bundles = re.findall(r'(?:src|href)="\./(assets/[\w.-]+\.(?:js|css))"', html)
    if sorted(Path(f).suffix for f in bundles) != ['.css', '.js'] or './Swasey-Chapel.html' not in html:
        raise ValueError('Unexpected Vite entry. Review scripts, styles and chapel link.')
    public = public_files()
    files = public | set(bundles) | {'index.html', 'Swasey-Chapel.html', 'licenses.txt'}
    with TemporaryDirectory(dir=WEB) as temp:
        folder = Path(temp) / 'new'
        folder.mkdir()
        for name in sorted(files):
            src = DIST / name
            if not src.resolve().is_relative_to(DIST.resolve()) or not 0 < src.stat().st_size <= LIMIT:
                raise ValueError(f'Invalid or oversized asset: {src}')
            payload = src.read_bytes()
            if name == 'Swasey-Chapel.html':
                check_chapel(payload)
            if name in public and payload != (WEB / 'map/public' / name).read_bytes():
                raise ValueError(f'Stale asset: {name}. Run bun run build.')
            dest = folder / name
            dest.parent.mkdir(exist_ok=True)
            dest.write_bytes(payload)
        # Only replace a previous staging directory whose contents we recognize.
        if SITE.exists():
            previous = WEB / '.cloudflare-files.json'
            if SITE.is_symlink() or getattr(SITE, 'is_junction', lambda: False)() or not previous.is_file():
                raise ValueError('Move the existing cloudflare-site aside first.')
            if inventory(SITE) != json.loads(previous.read_bytes()):
                raise ValueError('Staged files changed. Move cloudflare-site aside first.')
            SITE.rename(Path(temp) / 'old')
        try:
            folder.rename(SITE)
        except OSError:
            if (Path(temp) / 'old').exists():
                (Path(temp) / 'old').rename(SITE)
            raise
    (WEB / '.cloudflare-files.json').write_text(json.dumps(inventory(SITE), indent=2))
    print(SITE, len(files), 'files', sum((SITE / f).stat().st_size for f in files), 'bytes')


def inventory(folder):
    return {p.relative_to(folder).as_posix(): sha256(p.read_bytes()).hexdigest()
            for p in folder.rglob('*') if p.is_file()}


if __name__ == '__main__':
    stage()
