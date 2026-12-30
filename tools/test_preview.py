"""Standard library smoke tests for the loopback preview and private overlay."""
from contextlib import contextmanager
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import unittest
from unittest.mock import patch
from urllib.request import build_opener, ProxyHandler
from urllib.error import HTTPError
from xml.etree import ElementTree

import preview


@contextmanager
def previewing(path=None):
    with preview.make_server(0, path) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            base = f"http://127.0.0.1:{server.server_port}/"
            opener = build_opener(ProxyHandler({}))
            def fetch(resource):
                with opener.open(base + resource, timeout=5) as response:
                    return response.read()
            yield fetch
        finally:
            server.shutdown()
            thread.join()


class PreviewTests(unittest.TestCase):
    def test_static(self):
        with previewing() as fetch:
            html = fetch("").decode()
            self.assertEqual(html, fetch("index.html").decode())
            self.assertIn('<script defer src="catalog.js">', html)
            self.assertNotIn('data-build=', html)
            for name in ("i18n.js", "drafts.js", "camera.js", "app.js", "progress.js", "account.js", "account.css", "style.css", "poster.js", "studio.js", "colors.js", "encounter.js", "catalog.js", "emblems.js", "logo.svg"):
                self.assertIn(name, html)
                self.assertTrue(fetch(name))
            self.assertNotIn('data-accounts="on"', html)
            self.assertIn(b"LOCAL_MODE = false", fetch("catalog.js"))
            for image in sorted((preview.WEB / "examples").glob("*.svg")):
                ElementTree.fromstring(fetch("examples/" + image.name))
            for denied in ("preview.html", "Terra-Palette-local.json", ".git/config", "tools/preview.py",
                           "local-assets/catalog.json", "../README.md", "art/unused.webp", "i18n/en.json"):
                with self.assertRaises(HTTPError) as error:
                    fetch(denied)
                self.assertEqual(error.exception.code, 404)
                error.exception.close()

    def test_overlay(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            path = root / "external.json"
            original = (preview.WEB / "catalog.js").read_bytes()
            row = json.loads(original.decode().split("const OPERATORS = ")[-1])[0]
            row["n"] = "test operator"
            row["skins"][0].pop("by")
            data = {"format": "terra-palette-1", "operators": [row], "version": "check-01"}
            path.write_text(json.dumps(data), encoding="utf-8")
            key = row["skins"][0]["key"]
            (root / "art").mkdir()
            (root / "art" / (key + ".webp")).write_bytes(b"test")
            with patch.object(preview, "ASSETS", root), previewing(path) as fetch:
                html = fetch("")
                self.assertEqual(html, fetch("index.html"))
                self.assertIn(b'<script defer src="catalog.js">', html)
                self.assertNotIn(b'data-build=', html)
                loaded = fetch("catalog.js")
                self.assertIn(b"LOCAL_MODE = true", loaded)
                self.assertIn(b"test operator", loaded)
                self.assertIn(b'"hasArt":true', loaded)
                self.assertIn(b'"hasArt":false', loaded)
                self.assertIn(b'const ARCHIVE_INFO = {"version": "check-01"}', loaded)
                self.assertEqual(fetch("art/" + key + ".webp"), b"test")
                en_table = json.loads(fetch("i18n/en.json").decode("utf-8"))
                self.assertEqual(en_table["lang"], "en")
                for resource in ("external.json", ".terra-updates/state.json", "asset-import/catalog.json", "i18n/unknown.json"):
                    with self.assertRaises(HTTPError) as error:
                        fetch(resource)
                    error.exception.close()
            self.assertEqual(original, (preview.WEB / "catalog.js").read_bytes())
            row["skins"][0]["key"] = "../bad"
            path.write_text(json.dumps(data), encoding="utf-8")
            with self.assertRaises(ValueError):
                preview.load_catalog(path)


if __name__ == "__main__":
    unittest.main()
