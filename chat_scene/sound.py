"""Shared foley cues for browser playback and the offline PCM mix."""
from array import array
import base64
from functools import lru_cache
from io import BytesIO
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
        if op == "notify" and scene.get("app") == "phone":
            yield at, "chime", .65
        elif op in ("message", "notify"):
            yield at, "incoming", 1
        elif op in ("send", "confirm"):
            yield at, "press", 1
        elif op in ("type", "draft"):
            units = len(event["text"]) if op == "draft" else sum(len(p["pinyin"]) + 2 for p in event["parts"])
            count = min(units, max(1, int(event["duration"] / .045)))
            for i in range(count):
                yield at + event["duration"] * i / count, "key", (.45, .55, .49)[i % 3]
        elif op not in ("swipeBack", "setNetwork", "dismissNotify"):
            yield at, "press", .35


@lru_cache(maxsize=1)
def _chime():
    """Two overlapping, softly decaying sine tones for a phone push banner."""
    pcm = array("h", [0]) * round(.48 * RATE)
    for onset, frequency in ((0, 784), (.095, 1046.5)):
        offset = round(onset * RATE)
        for i in range(round(.38 * RATE)):
            t = i / RATE
            envelope = min(1, t / .009, (.38 - t) / .03) * math.exp(-11 * t)
            pcm[offset + i] += round(8300 * envelope * math.sin(math.tau * frequency * t))
    if sys.byteorder != "little":
        pcm.byteswap()
    output = BytesIO()
    with wave.open(output, "wb") as wav:
        wav.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        wav.writeframes(pcm.tobytes())
    return output.getvalue()


def _clips(scene):
    clips = {name: (AUDIO / f"{name}.wav").read_bytes() for name in CLIPS}
    if scene.get("app") == "phone" and any(e["op"] == "notify" for e in scene["timeline"]):
        clips["chime"] = _chime()
    return clips


def browser_sound(scene):
    clips = {name: base64.b64encode(data).decode("ascii") for name, data in _clips(scene).items()}
    return {"clips": clips, "cues": list(cues(scene))}


def write_sound(scene, path):
    clips = {}
    for name, data in _clips(scene).items():
        with wave.open(BytesIO(data), "rb") as source:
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
