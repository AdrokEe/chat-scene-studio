"""Discover templates and produce editable scenes, offline HTML and MP4."""
import base64
from copy import deepcopy
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

from .cli import TEMPLATES, package, validate_scene


def _read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def catalog():
    """Return the available templates and the actions each one demonstrates."""
    result = []
    for path in sorted(TEMPLATES.glob("*/scene.json")):
        scene = _read(path)
        result.append({"template": path.parent.name, "title": scene["title"],
                       "duration": scene["duration"],
                       "actions": sorted({e["op"] for e in scene["timeline"]})})
    return result


def _template_path(name):
    if not isinstance(name, str) or name not in {p.parent.name for p in TEMPLATES.glob("*/scene.json")}:
        raise ValueError(f"Unknown template {name!r}. Use chat-scene catalog.")
    return TEMPLATES / name / "scene.json"


def template(name):
    """Return a fresh, fully editable scene dictionary."""
    return _read(_template_path(name))


def _merge(target, patch):
    for key, value in patch.items():
        if isinstance(target.get(key), dict) and isinstance(value, dict):
            _merge(target[key], value)
        else:
            target[key] = deepcopy(value)


def _expand(spec, asset_dir):
    spec = deepcopy(spec)
    if not isinstance(spec, dict):
        raise ValueError("Expected a JSON object")
    if not {"template", "baseScene"}.intersection(spec):
        return spec, None
    extra = spec.keys() - {"template", "baseScene", "set", "edit"}
    if extra:
        raise ValueError(f"Unknown recipe fields: {sorted(extra)}")
    if "baseScene" in spec:
        if "template" in spec or not isinstance(spec["baseScene"], str):
            raise ValueError("Choose one template or one baseScene file path")
        path = asset_dir / spec["baseScene"]
    else:
        path = _template_path(spec["template"])
    scene = _read(path)
    overrides, edits = spec.get("set", {}), spec.get("edit", {})
    if not isinstance(overrides, dict) or not isinstance(edits, dict):
        raise ValueError("set and edit must be objects")
    _merge(scene, overrides)
    for collection, patches in edits.items():
        if collection not in ("messages", "programs", "posts", "inboxRows") or not isinstance(patches, dict):
            raise ValueError(f"Unsupported edit collection: {collection}")
        rows = scene.get(collection, [])
        if not isinstance(rows, list) or not all(
            isinstance(row, dict) and isinstance(row.get("id"), str) for row in rows
        ):
            raise ValueError(f"{collection} must be an array of objects with string IDs")
        items = {row["id"]: row for row in rows}
        for key, patch in patches.items():
            if key not in items or not isinstance(patch, dict) or "id" in patch:
                raise ValueError(f"edit.{collection}.{key}: expected an existing ID and a patch without id")
            _merge(items[key], patch)
    return scene, path.parent


def produce(spec, output_dir, *, asset_dir=None, video=True, fps=30, scale=2):
    """Build one independent run from a scene/recipe path or dict. Return its file manifest."""
    if fps not in (24, 30) or scale not in (1, 2, 3):
        raise ValueError("fps must be 24 or 30 and scale must be 1, 2 or 3")
    if isinstance(spec, (str, Path)):
        path = Path(spec)
        spec = _read(path)
        if asset_dir is None:
            asset_dir = path.parent
    asset_dir = Path(asset_dir or ".")
    scene, fallback = _expand(spec, asset_dir)
    assets = validate_scene(scene, asset_dir, fallback)
    output_dir = Path(output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    directory = output_dir / f"run-{uuid4().hex}"
    with TemporaryDirectory(dir=output_dir) as tmp:
        stage = Path(tmp) / "run"
        source = stage / "source"
        source.mkdir(parents=True)
        (source / "scene.json").write_text(json.dumps(scene, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
        for name, uri in assets.items():
            (source / name).write_bytes(base64.b64decode(uri.split(",", 1)[1]))
        package(scene, assets, stage / "preview.html")
        files = {"scene": "source/scene.json", "preview": "preview.html"}
        if video:
            try:
                from .video import render
            except ModuleNotFoundError as error:
                if error.name == "playwright":
                    raise RuntimeError("Video requires chat-scene-studio[video] and Chromium") from error
                raise
            render(scene, assets, stage / "video.mp4", fps, scale)
            files["video"] = "video.mp4"
        manifest = {"version": 1, "title": scene["title"], "duration": scene["duration"], "files": files}
        if video:
            manifest["capture"] = {"width": 390 * scale, "height": 844 * scale, "fps": fps}
        (stage / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
        stage.rename(directory)
    return {"directory": str(directory), **manifest}
