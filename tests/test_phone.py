import base64
from io import BytesIO
import json
from pathlib import Path
import tempfile
import unittest
import wave

from chat_scene.agent import produce, template
from chat_scene.cli import TEMPLATES, load_scene, validate_scene
from chat_scene.sound import RATE, browser_sound, write_sound

try:
    from chat_scene.video import launch, sync_playwright
except ImportError:
    sync_playwright = None


class PhoneScene(unittest.TestCase):
    def test_question_image_portable_bundle(self):
        scene = template("gemini-phone")
        scene["threads"][1]["questionImage"] = "attachment.jpeg"
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            image = (TEMPLATES / "gemini-phone" / "pier.jpg").read_bytes()
            (root / "attachment.jpeg").write_bytes(image)
            job = produce(scene, root, asset_dir=root, video=False)
            run = Path(job["directory"])
            source = run / job["files"]["scene"]
            self.assertEqual((source.parent / "attachment.jpeg").read_bytes(), image)
            self.assertEqual(load_scene(source)[0], scene)
            html = (run / job["files"]["preview"]).read_text(encoding="utf8")
            config = json.loads(html.split('<script id="config" type="application/json">')[1].split('</script>')[0])
            uri = "data:image/jpeg;base64," + base64.b64encode(image).decode("ascii")
            self.assertEqual(config["assets"], {"attachment.jpeg": uri})

    def test_invalid_phone_fields_and_assets(self):
        scene = template("gemini-phone")
        root = TEMPLATES / "gemini-phone"
        for patch in ({"network": "4G"}, {"wifiSsid": 7}, {"offlineText": False}):
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                validate_scene({**scene, **patch}, root)
        for event in ({"op": "screen", "view": "welcome", "offline": 1},
                      {"op": "setNetwork", "network": "wifi", "glitch": "true"},
                      {"op": "wifiPanel", "open": True, "networks": [{"locked": True}]},
                      {"op": "notify", "title": "Missing body"},
                      {"op": "dismissNotify", "title": "Extra field"}):
            with self.subTest(event=event), self.assertRaises(ValueError):
                validate_scene({**scene, "timeline": [{"at": 1, **event}]}, root)
        for name in ("../pier.jpg", "pier.svg", "missing.webp"):
            scene["threads"][0]["questionImage"] = name
            with self.subTest(name=name), self.assertRaisesRegex(ValueError, "questionImage|missing local asset"):
                validate_scene(scene, root)

    def test_notification_during_draft_does_not_end_typing(self):
        scene = template("gemini-phone")
        scene["timeline"] = [{"at": 1, "op": "screen", "view": "keyboard"},
                             {"at": 2, "op": "draft", "text": "Hello", "duration": 2},
                             {"at": 3, "op": "notify", "title": "Hi", "body": "Hello"},
                             {"at": 4, "op": "send"}]
        validate_scene(scene, TEMPLATES / "gemini-phone")
        scene["timeline"][-1]["at"] = 3.5
        with self.assertRaisesRegex(ValueError, "overlapping"):
            validate_scene(scene, TEMPLATES / "gemini-phone")

    def test_signal_bars_schema(self):
        scene = template("gemini-phone")
        for bars in (1, 2, 3, 4, 0, 5, 1.5, "2", True):
            event = {"at": 1, "op": "setNetwork", "network": "LTE", "signalBars": bars}
            for patch in ({"signalBars": bars}, {"timeline": [event]}):
                with self.subTest(patch=patch):
                    if type(bars) is int and 1 <= bars <= 4:
                        validate_scene({**scene, **patch}, TEMPLATES / "gemini-phone")
                    else:
                        with self.assertRaises(ValueError):
                            validate_scene({**scene, **patch}, TEMPLATES / "gemini-phone")

    def test_phone_notification_chime_in_preview_and_pcm(self):
        scene = {"app": "phone", "duration": 2, "timeline": [
            {"at": .5, "op": "notify", "title": "Hi", "body": "Hello"},
            {"at": 1, "op": "dismissNotify"}]}
        sound = browser_sound(scene)
        self.assertEqual(sound["cues"], [(.5, "chime", .65)])
        with wave.open(BytesIO(base64.b64decode(sound["clips"]["chime"]))) as clip:
            self.assertEqual(clip.getframerate(), RATE)
            samples = clip.readframes(clip.getnframes())
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "sound.wav"
            write_sound(scene, path)
            with wave.open(str(path)) as mix:
                self.assertFalse(any(mix.readframes(RATE // 2)))
                rendered = mix.readframes(len(samples) // 2)
                self.assertTrue(any(rendered))
                self.assertFalse(any(mix.readframes(RATE)))

    @unittest.skipUnless(sync_playwright, "install the video extra for browser tests")
    def test_phone_system_overlays_and_reconnection(self):
        networks = [{"ssid": "SU_FREE_WIFI", "connecting": True}, {"ssid": "Office", "locked": True}]
        scene = {**template("gemini-phone"), "startScreen": "welcome", "wifiSsid": "Campus",
                 "offlineText": "Gemini 暂时离线", "timeline": [
                     {"at": .25, "op": "setNetwork", "network": "wifi"},
                     {"at": .5, "op": "wifiPanel", "open": True},
                     {"at": .75, "op": "wifiPanel", "open": False},
                     {"at": 1, "op": "screen", "view": "welcome", "offline": True},
                     {"at": 2, "op": "setNetwork", "network": "LTE"},
                     {"at": 3, "op": "setNetwork", "network": "none"},
                     {"at": 4, "op": "screen", "view": "answer"},
                     {"at": 5, "op": "wifiPanel", "open": True, "networks": networks},
                     {"at": 6, "op": "setNetwork", "network": "wifi", "ssid": "SU_FREE_WIFI", "glitch": True},
                     {"at": 6.5, "op": "wifiPanel", "open": True,
                      "networks": [{"ssid": "SU_FREE_WIFI", "connected": True}]},
                     {"at": 7, "op": "screen", "view": "juxin"},
                     {"at": 8, "op": "notify", "app": "校园", "title": "周舟", "body": "Meet <here>",
                      "translation": "这里见", "time": "12:38"},
                     {"at": 9, "op": "wifiPanel", "open": False},
                     {"at": 10, "op": "dismissNotify"}]}
        with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
            job = produce(scene, tmp, video=False)
            browser = launch(pw)
            try:
                page = browser.new_page(viewport={"width": 390, "height": 844})
                page.goto((Path(job["directory"]) / job["files"]["preview"]).as_uri() + "?capture")
                page.evaluate("chatScene.ready")
                def seek(t):
                    page.evaluate("t => chatScene.seek(t)", t)
                status = page.locator("#status .p-network")
                offline = page.locator(".p-offline")
                panel = page.get_by_role("dialog", name="Wi-Fi")
                self.assertEqual(status.inner_text(), "5G")
                self.assertEqual(status.locator(".p-cellular rect").evaluate_all(
                    "bars => bars.map(b => getComputedStyle(b).opacity)"), ["1"] * 4)
                seek(.5)
                self.assertEqual(status.locator(".p-cellular").count(), 0)
                self.assertTrue(panel.get_by_text("Campus").is_visible())
                self.assertTrue(panel.get_by_label("已连接").is_visible())
                seek(1)
                self.assertEqual(offline.inner_text(), scene["offlineText"])
                seek(2)
                self.assertEqual(status.inner_text(), "LTE")
                self.assertTrue(offline.is_hidden())
                seek(3)
                self.assertEqual(status.inner_text(), "无服务")
                self.assertEqual(status.locator(".p-cellular").count(), 0)
                self.assertTrue(offline.is_visible())
                seek(5)
                self.assertTrue(offline.is_visible())
                self.assertTrue(panel.get_by_text("正在连接…").is_visible())
                self.assertEqual(panel.get_by_label("加密网络").count(), 1)
                for t, lit in ((6.04, True), (6.12, False), (6.2, True), (6.4, False)):
                    seek(t)
                    self.assertEqual("glitch" in status.get_attribute("class").split(), lit)
                    self.assertTrue(offline.is_hidden())
                    self.assertIn("SU_FREE_WIFI", status.get_attribute("aria-label"))
                seek(8)
                self.assertTrue(panel.get_by_label("已连接").is_visible())
                child = page.frame_locator("iframe").locator(".p-network")
                self.assertEqual(child.get_attribute("aria-label"), "Wi-Fi · SU_FREE_WIFI")
                notice = page.locator(".p-notification")
                for value in ("校园", "周舟", "Meet <here>", "这里见", "12:38"):
                    self.assertIn(value, notice.inner_text())
                seek(9)
                self.assertTrue(notice.is_visible())
                self.assertTrue(panel.is_hidden())
                seek(10)
                self.assertTrue(notice.is_hidden())
                seek(5.5)
                self.assertTrue(panel.is_visible())
                self.assertTrue(notice.is_hidden())
                self.assertTrue(offline.is_visible())
            finally:
                browser.close()

    @unittest.skipUnless(sync_playwright, "install the video extra for browser tests")
    def test_cellular_signal_strength_in_phone_and_embedded_chat(self):
        scene = {**template("gemini-phone"), "startScreen": "welcome", "network": "LTE", "signalBars": 1,
                 "timeline": [{"at": 1, "op": "setNetwork", "network": "5G", "signalBars": 3},
                              {"at": 2, "op": "screen", "view": "juxin"},
                              {"at": 3, "op": "setNetwork", "network": "LTE"}]}
        with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
            job = produce(scene, tmp, video=False)
            browser = launch(pw)
            try:
                page = browser.new_page()
                page.goto((Path(job["directory"]) / job["files"]["preview"]).as_uri() + "?capture")
                page.evaluate("chatScene.ready")
                for t, network, active in ((0, "LTE", 1), (1, "5G", 3), (3, "LTE", 3), (0, "LTE", 1)):
                    with self.subTest(t=t):
                        page.evaluate("t => chatScene.seek(t)", t)
                        view = page.frame_locator("iframe") if t >= 2 else page
                        status = view.locator("#status .p-network")
                        self.assertTrue(status.is_visible())
                        self.assertEqual(status.inner_text(), network)
                        bars = status.locator(".p-cellular rect").evaluate_all("""bars => bars.map(bar => {
                            const style = getComputedStyle(bar), bounds = bar.getBoundingClientRect();
                            return [style.opacity, style.fill, bounds.left, bounds.right, bounds.height];
                        })""")
                        self.assertEqual([bar[0] for bar in bars], ["1"] * active + ["0.25"] * (4 - active))
                        ink = status.evaluate("el => getComputedStyle(el).color")
                        self.assertTrue(all(fill == ink and left < right and height > 0
                                            for _, fill, left, right, height in bars))
                        for left, right in zip(bars, bars[1:]):
                            self.assertLess(left[3], right[2])
                            self.assertLess(left[4], right[4])
            finally:
                browser.close()

    @unittest.skipUnless(sync_playwright, "install the video extra for browser tests")
    def test_photo_and_long_answer_scroll_at_capture_times(self):
        scene = template("gemini-phone")
        scene.update(network="none", startScreen="answer", timeline=[
            {"at": 1, "op": "setNetwork", "network": "5G"},
            {"at": 2, "op": "screen", "view": "answer", "scroll": .5},
            {"at": 3, "op": "screen", "view": "answer", "scroll": 1},
            {"at": 4, "op": "screen", "view": "answer", "thread": 1}])
        scene["threads"][0].update(questionImage="pier.jpg", answer="\n\n".join(
            f"{i}. Read this item carefully.\n" + "读完这一条，再看下一条。" * 8 for i in range(1, 11)))
        with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
            job = produce(scene, tmp, asset_dir=TEMPLATES / "gemini-phone", video=False)
            browser = launch(pw)
            try:
                page = browser.new_page(viewport={"width": 390, "height": 844})
                page.goto((Path(job["directory"]) / job["files"]["preview"]).as_uri() + "?capture")
                page.evaluate("chatScene.ready")
                self.assertEqual(page.locator(".p-offline").inner_text(), "无网络连接，无法连接至服务器")
                photo = page.locator(".prompt > img:first-child")
                self.assertGreater(photo.evaluate("img => img.naturalWidth"), 0)
                for t, expected in ((1, 0), (1.825, .25), (2, .5), (2.825, .75), (3, 1), (1.825, .25)):
                    page.evaluate("t => chatScene.seek(t)", t)
                    fraction = page.locator("#stage .p-thread").evaluate(
                        "el => el.scrollTop / (el.scrollHeight - el.clientHeight)")
                    self.assertAlmostEqual(fraction, expected, delta=.002)
                page.evaluate("chatScene.seek(4)")
                self.assertEqual(photo.count(), 0)
            finally:
                browser.close()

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

    def test_camera_turn_validation(self):
        scene=template("gemini-phone")
        first, second=scene["callTurns"]
        for patch in ({"at": first["at"]}, {"speaker": "other"}, {"end": 1}, {"reveal": 99}):
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                validate_scene({**scene, "callTurns": [first, {**second, **patch}]}, TEMPLATES/"gemini-phone")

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
                self.assertEqual(page.locator(".p-transcript").count(), 0)
                page.get_by_label("对话字幕", exact=True).click()
                page.evaluate("t=>chatScene.seek(t)", 21.6)
                caption = page.locator(".p-transcript")
                self.assertEqual(caption.get_attribute("data-speaker"), "user")
                self.assertEqual(caption.inner_text(), scene["callTurns"][0]["text"])
                page.evaluate("t=>chatScene.seek(t)", 23.8)
                self.assertEqual(caption.get_attribute("data-speaker"), "gemini")
                self.assertEqual(caption.inner_text(), scene["callTurns"][1]["text"])
                page.evaluate("t=>chatScene.seek(t)", 22.5)
                self.assertEqual(caption.count(), 0)
                page.get_by_label("结束通话").click()
                self.assertEqual(page.locator("#phone").get_attribute("data-screen"), "answer")
                for moment, view in [(21,"camera"), (13,"keyboard"), (7,"menu"), (4,"welcome")]:
                    page.evaluate("t=>chatScene.seek(t)", moment)
                    self.assertEqual(page.locator("#phone").get_attribute("data-screen"), view)
            finally:
                browser.close()
