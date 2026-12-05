"""Frame-accurate H.264 capture with synchronized interface sounds."""
from array import array
from contextlib import suppress
import math
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import wave

from playwright.sync_api import Error, sync_playwright

from .cli import package


def write_sound(scene, path):
    rate = 48000
    samples = array("f", [0]) * math.ceil(scene["duration"] * rate)

    def chime(at, hz, length, gain):
        start = round(at * rate)
        for i in range(min(round(length * rate), len(samples) - start)):
            t = i / rate
            env = min(1, t / .003) * math.exp(-6 * t / length)
            phase = math.tau * hz * t
            samples[start + i] += gain * env * (math.sin(phase) + .16 * math.sin(2 * phase))

    for e in scene["timeline"]:
        op, t = e["op"], e["at"]
        if op in ("message", "notify"):
            chime(t, 720, .21, .32)
            chime(t + .095, 988, .35, .27)
        elif op == "type":
            units = sum(len(p["pinyin"]) + 2 for p in e["parts"])
            for i in range(units):
                chime(t + e["duration"] * i / units, 435 + i % 4 * 76, .055, .22)
        elif op in ("send", "confirm"):
            chime(t, 590, .17, .23)
            chime(t + .06, 850, .25, .21)
        elif op != "swipeBack":
            chime(t, 480, .075, .14)
    pcm = array("h", (round(max(-1, min(1, s)) * 32767) for s in samples))
    if sys.byteorder != "little":
        pcm.byteswap()
    with wave.open(str(path), "wb") as wav:
        wav.setparams((1, 2, rate, 0, "NONE", "not compressed"))
        wav.writeframes(pcm.tobytes())


def launch(pw):
    for channel in (None, "chrome", "msedge"):
        try:
            return pw.chromium.launch(channel=channel, headless=True)
        except Error:
            continue
    raise RuntimeError("Chromium unavailable. Run: python -m playwright install chromium")


def render(scene, assets, output, fps, scale):
    if not shutil.which("ffmpeg"):
        raise RuntimeError("Install ffmpeg and add it to PATH")
    output = output.resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    intervals = [(e["at"] - .53, e["at"] + (e.get("duration", 0) + .38)) for e in scene["timeline"]]
    with TemporaryDirectory(dir=output.parent) as tmp:
        tmp = Path(tmp)
        html, wav, result = tmp / "scene.html", tmp / "audio.wav", tmp / "scene.mp4"
        package(scene, assets, html)
        write_sound(scene, wav)
        with sync_playwright() as pw:
            browser = launch(pw)
            page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=scale)
            page.goto(html.as_uri() + "?capture")
            page.evaluate("window.chatScene.ready")
            page.evaluate("document.fonts.ready")
            cmd = ["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", str(fps),
                   "-vcodec", "mjpeg", "-i", "pipe:0", "-i", str(wav), "-c:v", "libx264",
                   "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p",
                   "-vf", "scale=out_color_matrix=bt709:out_range=limited", "-colorspace", "bt709",
                   "-color_primaries", "bt709", "-color_trc", "bt709", "-c:a", "aac", "-af", "volume=6dB", "-b:a",
                   "128k", "-movflags", "+faststart", str(result)]
            proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
            try:
                previous, was_changing = None, False
                for frame in range(math.ceil(scene["duration"] * fps)):
                    t = frame / fps
                    changing = any(start <= t <= end for start, end in intervals)
                    if changing or was_changing or previous is None:
                        page.evaluate("t => window.chatScene.seek(t)", t)
                        previous = page.screenshot(type="jpeg", quality=96)
                    proc.stdin.write(previous)
                    was_changing = changing
                proc.stdin.close()
                if proc.wait():
                    raise RuntimeError("FFmpeg failed to encode the scene")
            finally:
                if proc.poll() is None:
                    proc.kill()
                    proc.wait()
                with suppress(OSError):
                    proc.stdin.close()
                browser.close()
        result.replace(output)
