import json
from pathlib import Path
import shutil
import tempfile
import unittest

from chat_scene.cli import load_scene, package, TEMPLATES


class SceneContract(unittest.TestCase):
    def test_packaged_templates_build_offline(self):
        with tempfile.TemporaryDirectory() as tmp:
            for src in TEMPLATES.glob("*/scene.json"):
                scene, assets = load_scene(src)
                page = Path(tmp) / "preview.html"
                package(scene, assets, page)
                text = page.read_text(encoding="utf8")
                self.assertIn('id="config"', text)
                self.assertNotIn("/*PAYLOAD*/", text)
                self.assertNotIn("<script src=", text)

    def test_missing_reference_and_timeline_order(self):
        with tempfile.TemporaryDirectory() as tmp:
            dest = Path(tmp) / "demo"
            shutil.copytree(TEMPLATES / "listening", dest)
            path = dest / "scene.json"
            data = json.loads(path.read_text(encoding="utf8"))
            data["timeline"][0]["message"] = "absent"
            path.write_text(json.dumps(data), encoding="utf8")
            with self.assertRaisesRegex(ValueError, "unknown message"):
                load_scene(path)
            data["timeline"][0]["message"] = "meet"
            data["timeline"][1]["at"] = 0
            path.write_text(json.dumps(data), encoding="utf8")
            with self.assertRaisesRegex(ValueError, "times must increase"):
                load_scene(path)

    def test_user_text_cannot_close_script_element(self):
        scene, assets = load_scene(TEMPLATES / "listening/scene.json")
        scene["title"] = "</script><script>throw 42</script>"
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "preview.html"
            package(scene, assets, out)
            self.assertNotIn(scene["title"], out.read_text(encoding="utf8"))

