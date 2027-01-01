"""Exercise the two offline packagers and HTTP staging without building the 3D scenes."""
import json
import re
import shutil
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

WEB = Path(__file__).resolve().parent


class AssetTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.web = Path(temp.name)
        self.dist = self.web / 'dist'
        (self.dist / 'assets').mkdir(parents=True)
        (self.dist / 'assets/app.js').write_text('void 0')
        (self.dist / 'assets/app.css').write_text('body {}')
        (self.dist / 'index.html').write_text(
            '<body><script type="module" crossorigin src="./assets/app.js"></script>'
            '<link rel="stylesheet" crossorigin href="./assets/app.css">'
            '<a href="./Swasey-Chapel.html">Chapel</a></body>')
        for lib in ['three', 'three-mesh-bvh']:
            folder = self.web / 'node_modules' / lib
            folder.mkdir(parents=True)
            (folder / 'LICENSE').write_text(lib)
        for file in ['LICENSE', 'landmark/standalone.js', 'map/standalone.js', 'stage.py', 'package.json', 'asset-list.json']:
            (self.web / file).parent.mkdir(exist_ok=True)
            shutil.copy(WEB / file, self.web / file)
        shared = {'brick.webp', 'field.webp', 'joints.webp', 'sky.webp'}
        self.chapel = shared | {'swasey.glb', 'grit.webp', 'view0.webp', 'view1.webp',
                                'view2.webp', 'view3.webp'}
        self.campus = shared | {'campus.glb.gz', 'map.json', 'near5.glb.gz', 'land3.webp'}
        for folder, names in [('landmark/public', self.chapel | {'unused-draft.glb', 'draft.webp'}),
                              ('map/public', self.campus | {'private.txt', 'near6.glb.gz', 'tour.bin'})]:
            source = self.web / folder
            source.mkdir()
            for name in names:
                (source / name).write_text(name)
            if folder == 'map/public':
                (source / 'map.json').write_text('{"detail":[["near5"]],"ground":{"land3":[]}}')
            subprocess.run(['bun', source.parent / 'standalone.js'], cwd=self.web, check=True)

    def stage(self):
        return subprocess.run([sys.executable, 'stage.py'], cwd=self.web, capture_output=True)

    def test_only_used_files_ship(self):
        result = self.stage()
        self.assertEqual(result.returncode, 0, result.stderr)
        site = self.web / 'cloudflare-site'
        notice = (self.web / 'LICENSE').read_text(encoding='utf8')
        self.assertIn(notice, (site / 'licenses.txt').read_text(encoding='utf8'))
        for page, names in [(site / 'Swasey-Chapel.html', self.chapel),
                            (self.dist / 'Denison-Campus.html', self.campus)]:
            with self.subTest(page=page.name):
                self.assertIn(notice, page.read_text(encoding='utf8'))
                data = re.search(r'<script type="application/json"[^>]*>(.+?)</script>', page.read_text())
                self.assertSetEqual(set(json.loads(data[1])), names)
        for folder in (site, self.dist):
            for draft in ('private.txt', 'near6.glb.gz', 'tour.bin', 'unused-draft.glb', 'draft.webp'):
                self.assertFalse((folder / draft).exists())

    def test_reject_old_chapel_with_extra_asset(self):
        page = self.dist / 'Swasey-Chapel.html'
        page.write_text(page.read_text().replace('id="embedded">{', 'id="embedded">{"draft.webp":"x",'))
        self.assertNotEqual(self.stage().returncode, 0)
        self.assertFalse((self.web / 'cloudflare-site').exists())


if __name__ == '__main__':
    unittest.main()
