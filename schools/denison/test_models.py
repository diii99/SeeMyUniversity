"""Validate the packaged relative dependencies without changing any Blender library."""
import hashlib
import json
import unittest
from pathlib import Path

MODELS = Path(__file__).resolve().parent / "blender"


class ModelTests(unittest.TestCase):
    def test_package(self):
        manifest = json.loads((MODELS / "manifest.json").read_bytes())
        self.assertEqual(manifest["units"], "metres")
        files = {row["file"] for row in manifest["files"]}
        self.assertEqual(len(files), len(manifest["files"]))
        self.assertTrue({"Campus.blend", "Chapel Walk.blend", "Stadium.blend"} <= files)
        for row in manifest["files"]:
            with self.subTest(path=row["file"]):
                path = (MODELS / row["file"]).resolve()
                self.assertTrue(path.is_relative_to(MODELS))
                with path.open("rb") as stream:
                    self.assertEqual(hashlib.file_digest(stream, "sha256").hexdigest(), row["sha256"])
                self.assertFalse(set(row["dependencies"]) - files)
