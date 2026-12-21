"""Offline integration tests using real WebP, Node extraction and disposable catalogs."""
from contextlib import redirect_stdout
from copy import deepcopy
import io
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from PIL import Image

import asset_sources as sources
import asset_store as store
from asset_store import DB, INDEX, PRIVATE, digest, encode, read
import preview
import update_assets as updater


def profile(name):
    return dict(id=name, n="同名", en="Alias", job="术师", no=name,
                skins=[dict(key=name+"_1", title="初始", type="初始", by="A、B", line="系列")])


def picture(path, rgb=(50, 140, 210)):
    path.parent.mkdir(exist_ok=True, parents=True)
    im = Image.new("RGBA", (920, 490), (240, 5, 5, 0))
    im.paste((*rgb, 255), (10, 15, 910, 465))
    im.paste((0, 0, 0, 0), (10, 15, 100, 90))
    im.save(path)


class ImageTests(unittest.TestCase):
    def test_exif_orientation_is_applied_once(self):
        image = Image.new("RGB", (80, 40), "red")
        image.paste("blue", (40, 0, 80, 40))
        exif = Image.Exif()
        exif[274] = 6  # Rotate clockwise by 90 degrees.
        with TemporaryDirectory() as temp:
            output = Path(temp) / "preview.webp"
            for ext in ("jpg", "webp"):
                with self.subTest(ext=ext):
                    source = Path(temp) / ("original." + ext)
                    image.save(source, exif=exif)
                    updater.convert(source, output, "art/sample")
                    with Image.open(output) as result:
                        self.assertEqual(result.size, (40, 80))
                        self.assertNotIn(274, result.getexif())
                        self.assertGreater(result.getpixel((20, 10))[0], 220)
                        self.assertGreater(result.getpixel((20, 70))[2], 220)

    def test_webp_copy_depends_on_content(self):
        with TemporaryDirectory() as temp:
            source = Path(temp) / "source.webp"
            output = Path(temp) / "preview.webp"
            image = Image.new("RGBA", (32, 32), (5, 50, 135, 180))
            image.save(source, lossless=True, xmp=b"<credit>Example</credit>")
            updater.convert(source, output, "art/sample")
            self.assertEqual(source.read_bytes(), output.read_bytes())
            image.save(source, format="PNG")
            updater.convert(source, output, "art/sample")
            self.assertEqual(updater.decode(output, webp=True).getchannel("A").getextrema(), (180, 180))


class Updates(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.src = self.root / "in"
        self.src.mkdir()
        self.input = dict(format="terra-palette-1", operators=[profile("demo")], version="v1")
        self.art = self.root / "local-assets/art/demo_1.webp"
        self.face = self.root / "local-assets/faces/demo.webp"
        self.messages = []
        picture(self.src / "faces/demo.png")
        picture(self.src / "art/demo_1.png")
        self.save()
        self.execute()

    def save(self):
        (self.src / "catalog.json").write_bytes(encode(self.input))

    def execute(self, action="import", apply=True, **options):
        return updater.update(self.root, action, self.src, apply=apply, log=self.messages.append, **options)

    def snapshot(self):
        return {p.relative_to(self.root).as_posix(): digest(p)
                for p in [self.root / DB, self.root / INDEX, *(self.root / "local-assets").rglob("*.webp")]}

    def catalog(self):
        return read(self.root / DB)["operators"]

    def test_no_updates_repeat_and_rebuild(self):
        before = self.snapshot()
        with patch.object(updater, "convert", side_effect=AssertionError):
            self.assertEqual(self.execute("check")["files"], 0)
            self.assertEqual(self.execute()["files"], 0)
            self.execute("rebuild", key="demo_1")
        self.assertEqual(self.snapshot(), before)
        image = updater.decode(self.art)
        self.assertEqual(image.size, (720, 360))
        self.assertEqual(image.getchannel("A").getextrema(), (0, 255))
        self.assertEqual(max(updater.decode(self.face).size), 128)
        self.assertEqual(read(self.root / INDEX)["art/demo_1"]["by"], "A、B")

    def test_new_operator_costume_elite_form_repeat_undo(self):
        before = self.snapshot()
        self.input["operators"].append(profile("other"))
        picture(self.src / "faces/other.png")
        picture(self.src / "art/other_1.png")
        for name, kind in [("coat", "时装"), ("elite", "精英")]:
            skin = dict(key=name, title=name, type=kind, by="A & B", line="新系列", job="医疗")
            self.input["operators"][0]["skins"].append(skin)
            picture(self.src / f"art/{name}.png")
        self.input["version"] = "v2"
        self.save()
        stats = self.execute(apply=False)
        self.assertEqual((stats["operators"], stats["skins"], stats["files"]), (1, 3, 4))
        self.assertEqual(before, self.snapshot())
        self.execute(confirm=lambda: False)
        self.assertEqual(before, self.snapshot())
        self.execute()
        with patch.object(preview, "ASSETS", self.root / "local-assets"):
            script, images, ops, skins = preview.load_catalog(self.root / DB)
        self.assertEqual((ops, skins, len(images)), (2, 4, 6))
        self.assertIn(b'"version": "v2"', script)
        self.assertIn(b"A & B", script)
        self.assertEqual(self.catalog()[0]["skins"][1]["job"], "医疗")
        after = self.snapshot()
        self.execute()
        self.assertEqual(self.snapshot(), after)
        self.execute("restore")
        self.assertEqual(self.snapshot(), before)

    def test_accent_positions_and_legacy_catalog(self):
        data = read(self.root / DB)
        skin = data["operators"][0]["skins"][0]
        self.assertIn("accents", skin)
        skin.pop("accents")
        preview.validate_catalog(data)
        for invalid in ([0, 0], [-1], [5], [True], [1, 2, 3], "1"):
            skin["accents"] = invalid
            with self.assertRaises(ValueError):
                preview.validate_catalog(data)

    def test_artist_only_and_changed_illustration(self):
        before = self.snapshot()
        old = self.catalog()[0]["skins"][0]["p"]
        self.input["operators"][0]["skins"][0]["by"] = "联合 · Name@#"
        self.save()
        with patch.object(updater, "convert", side_effect=AssertionError):
            self.assertEqual(self.execute()["metadata"], 1)
        self.assertEqual(before["local-assets/art/demo_1.webp"], digest(self.art))
        self.assertEqual(self.catalog()[0]["skins"][0]["p"], old)
        self.assertEqual(self.catalog()[0]["skins"][0]["by"], "联合 · Name@#")
        picture(self.src / "art/demo_1.png", (250, 200, 0))
        self.assertEqual(self.execute()["files"], 1)
        self.assertNotEqual(self.catalog()[0]["skins"][0]["p"], old)
        self.assertEqual(self.execute()["files"], 0)

    def test_missing_face_and_corrupt_art_repair(self):
        before = self.snapshot()
        self.face.unlink()
        self.art.write_bytes(b"bad-webp")
        self.assertEqual(set(self.execute("info").values()), {"缺失", "损坏"})
        self.assertEqual(self.execute("repair")["files"], 2)
        self.assertFalse(self.execute("info"))
        self.assertEqual(digest(self.face), before["local-assets/faces/demo.webp"])
        self.assertEqual(digest(self.art), before["local-assets/art/demo_1.webp"])
        self.art.write_bytes(self.face.read_bytes())
        self.assertEqual(self.execute("info")["art/demo_1"], "哈希不符")
        self.execute("repair")
        self.assertFalse(self.execute("info"))

    def test_bad_source_and_palette_failure(self):
        before = self.snapshot()
        path = self.src / "art/demo_1.png"
        path.write_bytes(b"not an image")
        with self.assertRaises(OSError):
            self.execute()
        Image.new("RGBA", (30, 40)).save(path)
        with self.assertRaises(ValueError):
            self.execute()
        picture(path, (70, 10, 35))
        with patch.object(updater, "generate", side_effect=ValueError("bad extraction")):
            with self.assertRaises(ValueError):
                self.execute()
        self.assertEqual(self.snapshot(), before)

    def test_corrupt_json_and_missing_source(self):
        before = self.snapshot()
        for bad in (b"{", b'{"format":1,"format":2}', b'{"format":"terra-palette-1","operators":[]}'):
            (self.src / "catalog.json").write_bytes(bad)
            with self.assertRaises(ValueError):
                self.execute()
        self.input["operators"].append(profile("missing"))
        self.save()
        with self.assertRaises(ValueError):
            self.execute()
        self.assertEqual(self.snapshot(), before)
        (self.root / DB).write_bytes(b"[")
        with self.assertRaises(ValueError):
            self.execute()
        self.assertEqual((self.root / DB).read_bytes(), b"[")

    def test_duplicate_keys_and_path_escape(self):
        before = self.snapshot()
        for other in ("demo", "DeMo", "../escape", "NUL"):
            self.input["operators"] = [profile("demo"), profile(other)]
            self.save()
            with self.assertRaises(ValueError):
                self.execute()
        self.input["operators"] = [profile("demo"), profile("new")]
        self.input["operators"][1]["skins"][0]["key"] = "DEMO_1"
        self.save()
        with self.assertRaises(ValueError):
            self.execute()
        self.assertEqual(before, self.snapshot())

    def test_network_failure_and_short_download(self):
        before = self.snapshot()
        with patch.object(sources.time, "sleep"), patch.object(sources, "urlopen", side_effect=TimeoutError) as get:
            with self.assertRaises(RuntimeError):
                self.execute("check", network=True)
            self.assertEqual(get.call_count, 3)

        def incomplete(*args, **kwargs):
            response = io.BytesIO(b"partial")
            response.headers = {"Content-Length": "40"}
            return response
        with patch.object(sources.time, "sleep"), patch.object(sources, "urlopen", side_effect=incomplete):
            with self.assertRaises(RuntimeError):
                self.execute("check", network=True)
        self.assertEqual(before, self.snapshot())
        self.assertFalse(list((self.root / PRIVATE).glob("stage-*")))

    def test_concurrent_process(self):
        with store.locked(self.root):
            attempt = subprocess.run([sys.executable, "-c",
                                      "from asset_store import locked; from pathlib import Path; import sys\n"
                                      "with locked(Path(sys.argv[1])): print('unexpected')", str(self.root)],
                                     capture_output=True, cwd=Path(__file__).resolve().parent)
            self.assertNotEqual(attempt.returncode, 0)
            self.assertIn(b"RuntimeError", attempt.stderr)

    def test_transaction_interruption(self):
        before = self.snapshot()
        picture(self.src / "art/demo_1.png", (30, 30, 30))
        install = store.install

        def fail(path, source, digest):
            if path == self.root / DB:
                raise KeyboardInterrupt
            install(path, source, digest)

        with patch.object(store, "install", fail):
            with self.assertRaises(KeyboardInterrupt):
                self.execute()
        self.assertEqual(self.snapshot(), before)
        self.assertNotIn("pending", read(self.root / store.JOURNAL))

    def test_killed_process_recovers_at_restart(self):
        before = self.snapshot()
        picture(self.src / "art/demo_1.png", (20, 70, 60))
        result = subprocess.run([sys.executable, "-c",
                                 "import asset_store as s, update_assets as u, sys, os\n"
                                 "from pathlib import Path\norig=s.install\n"
                                 "def stop(*args):\n orig(*args)\n os._exit(37)\n"
                                 "s.install=stop\nu.update(Path(sys.argv[1]), 'import', Path(sys.argv[2]), apply=True)",
                                 str(self.root), str(self.src)], cwd=Path(__file__).resolve().parent, capture_output=True)
        self.assertEqual(result.returncode, 37, result.stderr)
        self.assertIn("pending", read(self.root / store.JOURNAL))
        self.execute("info")
        self.assertEqual(before, self.snapshot())

    def test_tampered_backup_refused(self):
        self.input["operators"][0]["n"] = "变更"
        self.save()
        self.execute()
        before = self.snapshot()
        ref = read(self.root / store.JOURNAL)["last"]
        (self.root / PRIVATE / "backups" / ref["id"] / DB).write_bytes(b"invalid")
        with self.assertRaises(ValueError):
            self.execute("restore")
        self.assertEqual(before, self.snapshot())

    def test_upstream_disappearance(self):
        old = read(self.root / DB)
        old["operators"].extend(profile(f"extra{x}") for x in range(100))
        merged, _, _ = updater.merge(old, self.input, self.messages.append)
        self.assertEqual(old, merged)
        self.assertTrue(any("全部保留" in s for s in self.messages))

    def test_first_baseline_no_recompression(self):
        (self.root / INDEX).unlink()
        before = self.snapshot()
        with patch.object(updater, "convert", side_effect=AssertionError):
            self.assertEqual(self.execute()["unconfirmed"], 2)
            self.assertEqual(before, self.snapshot())
            self.execute(baseline=True)
        self.assertEqual(digest(self.art), before["local-assets/art/demo_1.webp"])
        self.assertEqual(self.execute()["unconfirmed"], 0)

    def test_auto_opt_in_throttle_and_disable(self):
        with patch.object(sources, "heads", return_value={}) as get, redirect_stdout(io.StringIO()):
            sources.auto_check(self.root)
            self.assertFalse(get.called)
            self.execute("auto-on")
            sources.auto_check(self.root)
            sources.auto_check(self.root)
            self.assertEqual(get.call_count, 1)
            with patch.object(sources.time, "time", return_value=sources.time.time()+86401):
                sources.auto_check(self.root)
                self.assertEqual(get.call_count, 2)
            self.execute("auto-off")
            sources.auto_check(self.root)
            self.assertEqual(get.call_count, 2)


class TableTests(unittest.TestCase):
    def test_native_forms_plus_special_and_collision(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp).resolve()
            base, form = "char_sample", "char_form"
            character = {base: dict(name="示例", displayNumber="01", appellation="Sample",
                                    profession="CASTER", isNotObtainable=False)}
            (path / sources.TABLES[0]).write_bytes(encode(character))
            (path / sources.TABLES[2]).write_bytes(encode(dict(patchChars={form: dict(profession="MEDIC")})))
            skins = {}
            for stem, template, title in [("char_sample_1+", base, None), ("char_form_sale#9", form, "星")]:
                skins[stem] = dict(skinId=stem, portraitId=stem, charId=base, tmplId=template,
                                   illustId="illust_"+stem, spIllustId="sp_illust_"+stem if title else None,
                                   displaySkin=dict(skinName=title, skinGroupName="系列", drawerList=["甲", "乙"]))
            table = path / sources.TABLES[1]
            table.write_bytes(encode(dict(charSkins=skins)))
            data, names = sources.local_source(path)
            versions = data["operators"][0]["skins"]
            self.assertEqual(versions[0]["key"], "char_sample_1plus")
            self.assertEqual(versions[2]["title"], "医疗 · 星 · 特别版")
            self.assertEqual(versions[2]["by"], "甲、乙")
            self.assertEqual(names["art/char_form_sale-9_sp"], "skin/char_form_sale#9_spb.png")
            for file in names.values():
                picture(path / file)
            root = path / "test"
            root.mkdir()
            updater.update(root, "import", path, apply=True, log=lambda _: None)
            self.assertEqual(preview.validate_catalog(read(root / DB)), 3)
            extra = deepcopy(skins["char_sample_1+"])
            extra.update(skinId="other", portraitId="char_sample_1plus", illustId="illust_char_sample_1plus")
            skins["other"] = extra
            table.write_bytes(encode(dict(charSkins=skins)))
            with self.assertRaises(ValueError):
                sources.parse_tables(path)


if __name__ == "__main__":
    unittest.main(verbosity=2)
