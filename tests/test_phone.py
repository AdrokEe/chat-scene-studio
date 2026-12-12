from pathlib import Path
import tempfile
import unittest

from chat_scene.agent import produce, template
from chat_scene.cli import load_scene

try:
    from chat_scene.video import launch, sync_playwright
except ImportError:
    sync_playwright = None


class PhoneScene(unittest.TestCase):
    def test_seeded_phone_content(self):
        self.assertEqual(template("gemini-phone", seed="demo"), template("gemini-phone", seed="demo"))
        variants = [template("gemini-phone", seed=i) for i in range(10)]
        self.assertGreater(len({s["account"] for s in variants}), 1)
        self.assertGreater(len({s["threads"][0]["title"] for s in variants}), 1)
        self.assertTrue(all("cameraImage" not in s for s in variants))

    def test_image_camera_still_supported(self):
        with tempfile.TemporaryDirectory() as tmp:
            job = produce({"template": "gemini-phone", "set": {"cameraImage": "pier.jpg"}}, tmp, video=False)
            scene, assets = load_scene(Path(job["directory"]) / job["files"]["scene"])
            self.assertIn(scene["cameraImage"], assets)

    def test_invalid_camera_timeline(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError, "open camera"):
                produce({"template": "gemini-phone", "set": {"timeline": [{"at": 1, "op": "flip"}]}},
                        tmp, video=False)

    @unittest.skipUnless(sync_playwright, "install the video extra for browser tests")
    def test_launcher_gemini_editor_and_video_call(self):
        with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
            job = produce({"template": "gemini-phone"}, tmp, video=False)
            scene, photos = load_scene(Path(job["directory"]) / job["files"]["scene"])
            self.assertEqual(photos, {})
            browser = launch(pw)
            try:
                page = browser.new_page(viewport={"width": 1000, "height": 940})
                page.goto((Path(job["directory"]) / job["files"]["preview"]).as_uri())
                page.evaluate("window.chatScene.ready")
                page.get_by_role("button", name="巨信", exact=True).click()
                chat = page.frame_locator("iframe")
                self.assertEqual(chat.locator("#clock").inner_text(), scene["time"])
                self.assertTrue(chat.locator(".chat-head").is_visible())
                page.get_by_role("button", name="返回手机桌面").click()
                page.get_by_role("button", name="Gemini", exact=True).click()
                page.get_by_label("打开菜单").click()
                page.get_by_text(scene["threads"][0]["title"], exact=True).click()
                page.get_by_text("问问 Gemini", exact=True).click()
                page.get_by_label("输入问题").fill("How do I introduce myself?\n请给一个例子。")
                page.get_by_label("发送", exact=True).click()
                self.assertIn("请给一个例子。", page.locator(".prompt").last.inner_text())
                page.get_by_label("进入 Live").click()
                page.get_by_label("切换摄像头画面").click()
                self.assertEqual(page.locator(".p-camera").count(), 0)
                self.assertTrue(page.locator("body.clear-camera").count())
                self.assertEqual(page.locator(".p-screen").evaluate("el=>getComputedStyle(el).backgroundColor"), "rgba(0, 0, 0, 0)")
                page.get_by_label("翻转镜头").click()
                page.get_by_label("静音", exact=True).click()
                self.assertTrue(page.get_by_label("取消静音").is_visible())
                page.get_by_label("对话字幕", exact=True).click()
                self.assertIn("对话字幕", page.locator(".p-pop").inner_text())
                page.get_by_label("结束通话").click()
                self.assertEqual(page.locator("#phone").get_attribute("data-screen"), "answer")
                for moment, view in [(21,"camera"), (13,"keyboard"), (7,"menu"), (4,"welcome")]:
                    page.evaluate("t=>chatScene.seek(t)", moment)
                    self.assertEqual(page.locator("#phone").get_attribute("data-screen"), view)
            finally:
                browser.close()
