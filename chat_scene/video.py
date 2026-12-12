"""Frame-accurate H.264 capture with synchronized interface sounds."""
from contextlib import suppress
import math
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import Error, sync_playwright

from .cli import package
from .sound import write_sound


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
    alpha = output.suffix.lower() == ".mov"
    output.parent.mkdir(parents=True, exist_ok=True)
    intervals = [(e["at"] - .53, e["at"] + (e.get("duration", 0) + .38)) for e in scene["timeline"]]
    view = scene.get("startScreen")
    entries = [0] if view == "camera" else []
    for event in scene["timeline"]:
        if event["op"] == "screen":
            if event["view"] == "camera" and view != "camera":
                entries.append(event["at"])
            view = event["view"]
    for entry in entries:
        for turn in scene.get("callTurns", []):
            start, end = entry + turn["at"], entry + turn["end"]
            intervals.extend([(start - 1/fps, start + turn.get("reveal", 0) + 1/fps),
                              (end - 1/fps, end + 1/fps)])
    with TemporaryDirectory(dir=output.parent) as tmp:
        tmp = Path(tmp)
        html, wav, result = tmp / "scene.html", tmp / "audio.wav", tmp / ("scene.mov" if alpha else "scene.mp4")
        package(scene, assets, html)
        write_sound(scene, wav)
        with sync_playwright() as pw:
            browser = launch(pw)
            page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=scale)
            page.goto(html.as_uri() + "?capture")
            page.evaluate("window.chatScene.ready")
            page.evaluate("document.fonts.ready")
            if alpha:
                encoder = ["-c:v", "prores_ks", "-profile:v", "4", "-pix_fmt", "yuva444p10le",
                           "-alpha_bits", "16", "-c:a", "pcm_s16le"]
            else:
                encoder = ["-c:v", "libx264",
                   "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p",
                   "-vf", "scale=out_color_matrix=bt709:out_range=limited", "-colorspace", "bt709",
                   "-color_primaries", "bt709", "-color_trc", "bt709", "-c:a", "aac", "-b:a",
                   "128k", "-movflags", "+faststart"]
            cmd = ["ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", str(fps),
                   "-vcodec", "png" if alpha else "mjpeg", "-i", "pipe:0", "-i", str(wav), *encoder, str(result)]
            proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
            try:
                previous, was_changing = None, False
                for frame in range(math.ceil(scene["duration"] * fps)):
                    t = frame / fps
                    changing = any(start <= t <= end for start, end in intervals)
                    if changing or was_changing or previous is None:
                        page.evaluate("t => window.chatScene.seek(t)", t)
                        previous = (page.screenshot(type="png", omit_background=True) if alpha
                                    else page.screenshot(type="jpeg", quality=96))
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
