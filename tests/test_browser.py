"""Exercise author-visible paths in the packaged HTML."""
from pathlib import Path
import tempfile
import unittest

from chat_scene.cli import TEMPLATES, load_scene, package

try:
    from chat_scene.video import launch, sync_playwright
except ImportError:
    sync_playwright = None


@unittest.skipUnless(sync_playwright, "install the video extra for browser tests")
class OfflinePreview(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = launch(cls.pw)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def test_translation_stays_in_view_in_overflowing_chat(self):
        scene, assets = load_scene(TEMPLATES / "harbor/scene.json")
        history = [{"id": f"prior-{i}", "from": "lan", "text": f"Update {i}"} for i in range(20)]
        history[15]["translation"] = "An earlier update"
        scene["messages"].extend(history)
        scene["initial"] = [message["id"] for message in history] + ["meet"]
        scene["timeline"] = [
            {"at": 1, "op": "hold", "message": "meet"},
            {"at": 2, "op": "translate", "message": "meet"},
            {"at": 3, "op": "compose"},
        ]
        with tempfile.TemporaryDirectory() as tmp:
            preview = Path(tmp) / "translation.html"
            package(scene, assets, preview)
            page = self.browser.new_page(viewport={"width": 390, "height": 844})
            self.addCleanup(page.close)
            page.goto(preview.as_uri() + "?capture")
            log = page.locator(".log")
            bottom_card = log.locator(".line:last-child .translation")

            def assert_card_in_view(card):
                bounds = card.bounding_box()
                viewport = log.bounding_box()
                self.assertGreaterEqual(bounds["y"], viewport["y"])
                self.assertLessEqual(bounds["y"] + bounds["height"],
                                     viewport["y"] + log.evaluate("el => el.clientHeight"))

            self.assertTrue(log.evaluate("el => el.scrollHeight > el.clientHeight"))
            page.evaluate("chatScene.seek(2)")
            assert_card_in_view(bottom_card)
            expanded_scroll = log.evaluate("el => el.scrollTop")
            page.evaluate("chatScene.seek(3.5)")
            assert_card_in_view(bottom_card)
            page.evaluate("chatScene.seek(2)")
            self.assertEqual(log.evaluate("el => el.scrollTop"), expanded_scroll)
            assert_card_in_view(bottom_card)
            page.evaluate("chatScene.seek(1)")
            self.assertEqual(bottom_card.count(), 0)
            page.locator('[data-op="translate"]').click()
            assert_card_in_view(bottom_card)

            earlier = log.locator('[data-id="prior-15"]')
            earlier.evaluate("el => el.scrollIntoView({block: 'end'})")
            earlier.click(button="right")
            page.locator('[data-op="translate"]').click()
            assert_card_in_view(log.locator('[data-id="prior-15"] + .translation'))

    def test_multiline_draft_grows_shrinks_and_matches_capture(self):
        from chat_scene.agent import produce

        recipe = Path(__file__).resolve().parents[1] / "examples/multiline.json"
        with tempfile.TemporaryDirectory() as tmp:
            job = produce(recipe, tmp, video=False)
            page = self.browser.new_page(viewport={"width": 1100, "height": 950})
            self.addCleanup(page.close)
            page.goto((Path(job["directory"]) / job["files"]["preview"]).as_uri())
            field = page.locator(".entry-field")
            height = lambda: field.evaluate("el => el.offsetHeight")
            baseline = height()
            page.evaluate("chatScene.seek(7.4)")
            replay_height = height()
            self.assertGreaterEqual(replay_height, baseline + 2 * 23)
            keyboard_y = page.locator(".keyboard").bounding_box()["y"]
            page.locator("#manual").click()
            draft = page.locator("#draft")
            self.assertEqual(height(), replay_height)
            draft.fill("第一行")
            self.assertEqual(height(), baseline)
            draft.press("Shift+Enter")
            self.assertEqual(draft.input_value(), "第一行\n")
            self.assertEqual(height(), baseline + 23)
            draft.fill("沿着海边的小路往前走" * 20)
            self.assertEqual(height(), baseline + 4 * 23)
            self.assertTrue(draft.evaluate("el => el.scrollHeight > el.clientHeight"))
            self.assertEqual(page.locator(".keyboard").bounding_box()["y"], keyboard_y)
            draft.fill("码头见")
            self.assertEqual(height(), baseline)
            draft.fill("码头见\n我穿蓝色外套")
            draft.press("Enter")
            self.assertEqual(page.locator(".mine .bubble").last.inner_text(), "码头见\n我穿蓝色外套")
            self.assertEqual(height(), baseline)
            page.evaluate("chatScene.seek(9)")
            self.assertIn("在长椅旁边等我", page.locator(".mine .bubble").last.inner_text())
            self.assertEqual(height(), baseline)

    def test_long_group_title_preserves_count_and_composer(self):
        scene, assets = load_scene(TEMPLATES / "harbor/scene.json")
        scene["group"] = "约在红色灯塔旁边碰面的周末搭船旅行小组" * 3
        with tempfile.TemporaryDirectory() as tmp:
            preview = Path(tmp) / "long-title.html"
            package(scene, assets, preview)
            page = self.browser.new_page(viewport={"width":390, "height":844})
            self.addCleanup(page.close)
            page.goto(preview.as_uri() + "?capture")
            title = page.locator(".head-title strong")
            self.assertTrue(title.evaluate("n=>n.scrollWidth>n.clientWidth"))
            self.assertEqual(page.locator(".head-count").inner_text(), "(3)")
            self.assertLessEqual(title.bounding_box()["x"] + title.bounding_box()["width"],
                            page.locator(".head-count").bounding_box()["x"])
            page.evaluate("chatScene.seek(7.7)")
            self.assertFalse(page.locator(".send").is_visible())
            self.assertTrue(page.locator(".add-mark").is_visible())
            page.evaluate("chatScene.seek(11.9)")
            self.assertTrue(page.locator(".send").is_visible())
            self.assertFalse(page.locator(".add-mark").is_visible())
            keyboard = page.locator(".keyboard").bounding_box()
            field = page.locator(".entry-field").bounding_box()
            self.assertLessEqual(field["y"] + field["height"], keyboard["y"])

    def test_chat_navigation_and_emoji_input(self):
        with tempfile.TemporaryDirectory() as tmp:
            preview = Path(tmp) / "chat.html"
            package(*load_scene(TEMPLATES / "harbor/scene.json"), preview)
            page = self.browser.new_page()
            self.addCleanup(page.close)
            page.goto(preview.as_uri())
            self.assertEqual(page.locator(".unread").inner_text(), "10")
            self.assertTrue(page.get_by_label("消息免打扰").is_visible())
            page.get_by_label("返回会话列表").click()
            page.locator(".conversation-row").click()
            page.get_by_label("更多聊天信息").click()
            page.locator('.grouped [data-id="lan"]').click()
            self.assertIn("阿岚", page.locator(".identity").inner_text())
            page.locator('[data-op="back"]').click()
            page.locator('[data-op="back"]').click()
            page.get_by_label("选择表情").click()
            page.locator('[data-op="insertEmoji"]').first.click()
            page.locator(".send").click()
            self.assertIn("🙂", page.locator(".mine").last.inner_text())

    def test_feed_and_contact_chat_keep_separate_state(self):
        with tempfile.TemporaryDirectory() as tmp:
            preview = Path(tmp) / "multi.html"
            package(*load_scene(TEMPLATES / "harbor/scene.json"), preview)
            page = self.browser.new_page()
            self.addCleanup(page.close)
            page.goto(preview.as_uri())
            page.evaluate("chatScene.seek(46)")
            page.locator(".feed-list .wide").click()
            self.assertTrue(page.locator(".discussion").is_visible())
            page.evaluate("chatScene.seek(15.5)")
            page.get_by_role("button", name="发消息").click()
            self.assertEqual(page.locator(".head-title").inner_text(), "Mia")
            page.get_by_label("输入消息").click()
            page.locator("#draft").fill("一会儿见")
            page.locator(".send").click()
            self.assertIn("一会儿见", page.locator(".line").inner_text())
            page.locator(".inbox-link").click()
            page.locator(".bar [data-op=back]").click()
            self.assertNotIn("一会儿见", page.locator(".log").inner_text())

    def test_home_tabs_directory_and_draft_round_trip(self):
        with tempfile.TemporaryDirectory() as tmp:
            preview = Path(tmp) / "directory.html"
            package(*load_scene(TEMPLATES / "address-book/scene.json"), preview)
            page = self.browser.new_page(viewport={"width": 390, "height": 844})
            self.addCleanup(page.close)
            page.goto(preview.as_uri() + "?capture")
            self.assertEqual(page.locator(".list-head strong").inner_text(), "巨信(9)")
            page.locator('.tabbar [data-op="contacts"]').click()
            self.assertEqual(page.locator(".shortcut-icon").count(), 7)
            page.get_by_label("定位 M", exact=True).click()
            page.locator('.directory-list [data-id="mia"]').click()
            self.assertIn("Mia", page.locator(".idhead").inner_text())
            page.locator(".bar [data-op=back]").click()
            page.locator('.tabbar [data-op="inbox"]').click()
            page.locator('.thread-row[data-id="mia"]').click()
            page.get_by_label("输入消息").click()
            self.assertEqual(page.locator("#draft").input_value(), "一会见")
            page.locator("#draft").fill("码头见")
            page.locator(".send").click()
            page.locator(".bar [data-op=back]").click()
            self.assertIn("码头见", page.locator('.thread-row[data-id="mia"]').inner_text())
            page.get_by_label("搜索", exact=True).click()
            page.get_by_label("搜索会话与联系人").fill("Mia")
            self.assertTrue(page.locator(".results [data-op=profile]").is_visible())

    def test_programmable_badges_and_replay(self):
        with tempfile.TemporaryDirectory() as tmp:
            preview = Path(tmp) / "state.html"
            package(*load_scene(TEMPLATES / "unread-states/scene.json"), preview)
            page = self.browser.new_page(viewport={"width": 390, "height": 844})
            self.addCleanup(page.close)
            page.goto(preview.as_uri() + "?capture")
            read = lambda: page.evaluate("chatScene.getInboxState()")
            page.evaluate("chatScene.seek(4)")
            self.assertEqual(read()["total"], 2)
            self.assertEqual(page.locator(".tabbar [data-op=inbox] b").inner_text(), "2")
            self.assertIn("2", page.locator("[data-id=ferry] .row-count").inner_text())
            page.evaluate("chatScene.seek(6.5)")
            self.assertEqual(read()["total"], 0)
            self.assertEqual(page.locator(".chat-head .unread").count(), 0)
            page.evaluate("chatScene.seek(9)")
            page.evaluate("chatScene.setThreadState('ferry',{unread:103,pinned:true})")
            self.assertEqual(page.locator(".list-head strong").inner_text(),"巨信(103)")
            self.assertEqual(page.locator("[data-id=ferry] .row-count").inner_text(),"99+")
            page.evaluate("chatScene.setThreadState('ferry',{muted:true})")
            self.assertEqual(read()["total"],0)
            self.assertIn("[3条]",page.locator(".thread-row[data-id=photo]").inner_text())
            self.assertEqual(page.locator("[data-id=ferry] .thread-picture b").inner_text(),"")
            page.evaluate("chatScene.setTabBadge('discover','dot')")
            self.assertEqual(page.locator("[data-op=discover] .tab-dot").count(),1)
            page.locator(".tabbar [data-op=discover]").click()
            self.assertEqual(read()["tabBadges"]["discover"],0)
            page.evaluate("chatScene.seek(4)")
            self.assertEqual(read()["total"],2)
            self.assertFalse(read()["rows"]["ferry"]["muted"])
            page.evaluate("chatScene.setChatState({memberCount:44,newMessages:27})")
            page.locator(".thread-row[data-id=ferry]").click()
            self.assertEqual(page.locator(".head-count").inner_text(),"(44)")
            page.locator(".new-pill").click()
            self.assertEqual(page.evaluate("chatScene.getChatState().newMessages"),0)

    def test_seven_interactions_in_manual_mode(self):
        with tempfile.TemporaryDirectory() as tmp:
            preview = Path(tmp) / "demo.html"
            package(*load_scene(TEMPLATES / "harbor/scene.json"), preview)
            page = self.browser.new_page(viewport={"width": 1100, "height": 950})
            self.addCleanup(page.close)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(preview.as_uri())
            page.locator("#manual").click()
            bubble = page.locator('[data-op="hold"]')
            bubble.hover()
            page.mouse.down()
            page.locator(".menu").wait_for(timeout=2500)
            page.mouse.up()
            bb = bubble.bounding_box()
            menu = page.locator(".menu").bounding_box()
            gap = bb["y"] - menu["y"] - menu["height"]
            self.assertTrue(0 < gap < 12, gap)
            page.locator('[data-op="translate"]').click()
            self.assertIn("红色灯塔", page.locator(".translation").inner_text())
            page.locator('[data-op="compose"]').click()
            page.locator("#draft").fill("到啦，马上见！")
            page.locator('[data-op="send"]').click()
            self.assertIn("到啦，马上见！", page.locator(".mine").last.inner_text())
            page.locator('[data-op="profile"][data-id="mia"]').last.click()
            self.assertIn("mia.coast", page.locator(".idhead").inner_text())
            page.locator('[data-op="moments"]').click()
            page.locator('[data-op="postDetail"]').click()
            page.locator('[data-op="postMenu"]').click()
            page.locator('[data-op="like"]').click()
            self.assertIn("已赞", page.locator("article footer").inner_text())
            page.locator('[data-op="openNotice"]').click(timeout=5000)
            page.locator('[data-op="mini"]').click()
            page.locator('[data-op="confirm"]').click()
            self.assertIn("16:55", page.locator(".note").inner_text())
            page.locator('[data-op="back"]').click()
            self.assertTrue(page.locator(".log").is_visible())
            self.assertEqual(errors, [])

    def test_swipe_cancel_commit_and_deterministic_replay(self):
        with tempfile.TemporaryDirectory() as tmp:
            preview = Path(tmp) / "demo.html"
            package(*load_scene(TEMPLATES / "harbor/scene.json"), preview)
            page = self.browser.new_page(viewport={"width":390,"height":844})
            self.addCleanup(page.close)
            page.goto(preview.as_uri() + "?capture")
            page.evaluate("chatScene.seek(25.65)")
            self.assertEqual(page.locator(".page").count(), 2)
            self.assertGreater(page.locator(".page").last.bounding_box()["x"], 40)
            page.evaluate("chatScene.seek(26.3)")
            self.assertTrue(page.locator(".comment-form").is_visible())
            page.evaluate("chatScene.seek(28.3)")
            self.assertTrue(page.locator(".album-cover").is_visible())
            page.evaluate("chatScene.seek(26.3)")
            for end in (68, 200):
                page.mouse.move(7, 690)
                page.mouse.down()
                page.mouse.move(end, 690, steps=6)
                page.wait_for_timeout(120)
                page.mouse.up()
                page.wait_for_timeout(240)
                self.assertEqual(page.locator(".page").count(), 1)
                self.assertEqual(page.locator(".comment-form").is_visible(), end == 68)
            self.assertTrue(page.locator(".album-cover").is_visible())

    def test_direct_chat_and_comment_submission(self):
        with tempfile.TemporaryDirectory() as tmp:
            preview = Path(tmp) / "private.html"
            package(*load_scene(TEMPLATES / "studio-door/scene.json"), preview)
            page = self.browser.new_page()
            self.addCleanup(page.close)
            page.goto(preview.as_uri())
            page.evaluate("chatScene.seek(6.8)")
            self.assertEqual(page.locator(".by").count(), 0)
            self.assertEqual(page.locator(".bubble + .translation").count(), 1)
            page.evaluate("chatScene.seek(18.4)")
            page.locator('[data-op="postDetail"]').click()
            page.get_by_role("textbox", name="评论").fill("二楼见")
            page.locator(".comment-form button").click()
            self.assertIn("二楼见", page.locator(".discussion").inner_text())

    def test_touch_back_from_program(self):
        with tempfile.TemporaryDirectory() as tmp:
            preview = Path(tmp) / "demo.html"
            package(*load_scene(TEMPLATES / "harbor/scene.json"), preview)
            page = self.browser.new_page(viewport={"width":390,"height":844}, has_touch=True, is_mobile=True)
            self.addCleanup(page.close)
            page.goto(preview.as_uri() + "?capture")
            page.evaluate("chatScene.seek(38.5)")
            cdp = page.context.new_cdp_session(page)
            for kind, x in (("touchStart",8),("touchMove",42),("touchMove",100),("touchMove",205),("touchEnd",None)):
                points = [] if x is None else [{"x":x, "y":515}]
                cdp.send("Input.dispatchTouchEvent", {"type":kind,"touchPoints":points})
            page.locator(".log").wait_for()
            page.wait_for_timeout(240)
            self.assertFalse(page.locator(".minihero").is_visible())
            self.assertTrue(page.locator(".log").is_visible())

    def test_alternate_scene_seek_and_reset(self):
        with tempfile.TemporaryDirectory() as tmp:
            preview = Path(tmp) / "other.html"
            package(*load_scene(TEMPLATES / "listening/scene.json"), preview)
            page = self.browser.new_page(viewport={"width":390,"height":844})
            self.addCleanup(page.close)
            page.goto(preview.as_uri() + "?capture")
            page.evaluate("chatScene.seek(30.5)")
            self.assertIn("已收藏场次", page.locator(".primary").inner_text())
            page.evaluate("chatScene.seek(10)")
            self.assertTrue(page.locator(".keyboard").is_visible())
            page.evaluate("chatScene.seek(0)")
            self.assertEqual(page.locator(".line").count(), 2)
            self.assertFalse(page.locator("aside").is_visible())

