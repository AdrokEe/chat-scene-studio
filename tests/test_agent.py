import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from chat_scene.agent import catalog, produce, template
from chat_scene.cli import TEMPLATES, load_scene


class AgentProduction(unittest.TestCase):
    def test_recipe_and_portable_source(self):
        recipe = {"template": "harbor", "set": {"people": {"mia": {"name": "小满"}}},
                  "edit": {"messages": {"meet": {"translation": "海边见。"}}}}
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            override = (TEMPLATES / "harbor" / "camera.jpg").read_bytes()
            (root / "harbor.jpg").write_bytes(override)
            path = root / "recipe.json"
            path.write_text(json.dumps(recipe), encoding="utf8")
            result = produce(path, root / "out", video=False)
            run = Path(result["directory"])
            source = run / result["files"]["scene"]
            self.assertEqual((source.parent / "harbor.jpg").read_bytes(), override)
            scene, _ = load_scene(source)
            self.assertEqual(scene["people"]["mia"]["name"], "小满")
            self.assertEqual(next(m for m in scene["messages"] if m["id"] == "meet")["translation"], "海边见。")
            self.assertTrue((run / result["files"]["preview"]).is_file())
            self.assertNotIn("video", result["files"])
            second = produce(source, root / "out", video=False)
            self.assertNotEqual(second["directory"], result["directory"])
            self.assertEqual(second["title"], result["title"])

    def test_local_base_resolves_from_recipe(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            first = produce({"template": "harbor", "set": {"memberCount": 8}}, root, video=False)
            path = root / "next.json"
            base = Path(first["directory"]).relative_to(root) / first["files"]["scene"]
            path.write_text(json.dumps({"baseScene": str(base), "set": {"title": "第二版"}}), encoding="utf8")
            second = produce(path, root, video=False)
            scene, assets = load_scene(Path(second["directory"]) / second["files"]["scene"])
            self.assertEqual((scene["title"], scene["memberCount"]), ("第二版", 8))
            self.assertIn("harbor.jpg", assets)

    def test_unknown_ids_and_failed_build_leave_no_run(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            with self.assertRaisesRegex(ValueError, "existing ID"):
                produce({"template": "harbor", "edit": {"messages": {"typo": {}}}}, root, video=False)
            with patch("chat_scene.agent.package", side_effect=OSError("disk full")):
                with self.assertRaisesRegex(OSError, "disk full"):
                    produce({"template": "harbor"}, root, video=False)
            self.assertEqual(list(root.iterdir()), [])

    def test_catalog_matches_engine(self):
        for item in catalog():
            scene = template(item["template"])
            self.assertEqual(set(item["actions"]), {event["op"] for event in scene["timeline"]})
