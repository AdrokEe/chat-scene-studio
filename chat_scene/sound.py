"""Shared foley cues for browser playback and the offline PCM mix."""
from array import array
import base64
import math
from pathlib import Path
import sys
import wave


RATE = 48000
AUDIO = Path(__file__).with_name("audio")
CLIPS = ("incoming", "press", "key")


def cues(scene):
    for event in scene["timeline"]:
        op, at = event["op"], event["at"]
        if op in ("message", "notify"):
            yield at, "incoming", 1
        elif op in ("send", "confirm"):
            yield at, "press", 1
        elif op in ("type", "draft"):
            units = len(event["text"]) if op == "draft" else sum(len(p["pinyin"]) + 2 for p in event["parts"])
            count = min(units, max(1, int(event["duration"] / .045)))
            for i in range(count):
                yield at + event["duration"] * i / count, "key", (.83, 1, .88)[i % 3]
        elif op != "swipeBack":
            yield at, "press", .35


def browser_sound(scene):
    clips = {name: base64.b64encode((AUDIO / f"{name}.wav").read_bytes()).decode("ascii") for name in CLIPS}
    return {"clips": clips, "cues": list(cues(scene))}


def write_sound(scene, path):
    clips = {}
    for name in CLIPS:
        with wave.open(str(AUDIO / f"{name}.wav"), "rb") as source:
            pcm = array("h", source.readframes(source.getnframes()))
        if sys.byteorder != "little":
            pcm.byteswap()
        clips[name] = pcm
    mix = array("f", [0]) * math.ceil(scene["duration"] * RATE)
    for at, name, gain in cues(scene):
        start = round(at * RATE)
        clip = clips[name]
        for i in range(min(len(clip), len(mix) - start)):
            mix[start + i] += clip[i] * gain
    pcm = array("h", (round(max(-32768, min(32767, s))) for s in mix))
    if sys.byteorder != "little":
        pcm.byteswap()
    with wave.open(str(path), "wb") as wav:
        wav.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        wav.writeframes(pcm.tobytes())
