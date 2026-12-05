from array import array
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
import wave

from chat_scene.sound import RATE, browser_sound, write_sound


class PhoneFoley(unittest.TestCase):
    def test_preview_cues_and_rendered_mix_agree_at_scene_end(self):
        scene = {"duration": 2, "timeline": [
            {"op": "notify", "at": .25}, {"op": "send", "at": 1.98},
        ]}
        self.assertEqual(browser_sound(scene)["cues"], [(.25, "incoming", 1), (1.98, "press", 1)])
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "mix.wav"
            write_sound(scene, path)
            with wave.open(str(path), "rb") as output:
                self.assertEqual(output.getnframes(), 2 * RATE)
                pcm = array("h", output.readframes(output.getnframes()))
            if sys.byteorder != "little":
                pcm.byteswap()
            def audible(start, end):
                return any(pcm[round(start * RATE):round(end * RATE)])
            self.assertFalse(audible(0, .25))
            self.assertTrue(audible(.25, .35))
            self.assertFalse(audible(.37, .41))
            self.assertTrue(audible(.43, .55))
            self.assertFalse(audible(.6, 1.98))
            self.assertTrue(audible(1.98, 2))
