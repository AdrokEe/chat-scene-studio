"""Validate, package and render standalone scenes."""
import argparse
import base64
import json
import mimetypes
import shutil
import sys
import tempfile
from pathlib import Path

from jsonschema import Draft202012Validator

from .sound import browser_sound

ROOT = Path(__file__).resolve().parent
TEMPLATES = ROOT / "templates"


def check(condition, message):
    if not condition:
        raise ValueError(message)


def indexed(items, kind):
    result = {item["id"]: item for item in items}
    check(len(result) == len(items), f"duplicate {kind} id")
    return result


def load_scene(source):
    source = Path(source)
    data = json.loads(source.read_text(encoding="utf-8-sig"))
    return data, validate_scene(data, source.parent)


def validate_scene(data, asset_dir, fallback=None):
    phone = isinstance(data, dict) and data.get("app") == "phone"
    schema = json.loads((ROOT / ("phone-schema.json" if phone else "schema.json")).read_text(encoding="utf8"))
    for error in Draft202012Validator(schema).iter_errors(data):
        location = ".".join(map(str, error.absolute_path)) or "scene"
        raise ValueError(f"{location}: {error.message}")
    if phone:
        chat = TEMPLATES / data["chatTemplate"] / "scene.json"
        check(chat.is_file() and "people" in json.loads(chat.read_text(encoding="utf8")), "unknown chat template")
        previous_end = 0
        for i, turn in enumerate(data.get("callTurns", [])):
            start, stop = turn["at"], turn["end"]
            check(previous_end <= start < stop and start + turn.get("reveal", 0) <= stop,
                  f"callTurns[{i}]: check order, end and reveal duration")
            previous_end = stop
        view, last, end = data["startScreen"], -1, 0
        for event in data["timeline"]:
            at = event["at"]
            system_event = event["op"] in ("setNetwork", "wifiPanel", "notify", "dismissNotify")
            check(last < at < data["duration"] and (system_event or at >= end),
                  "overlapping or unordered phone events")
            last = at
            if system_event:
                continue
            end = at + event.get("duration", 0)
            check(end <= data["duration"], "event exceeds scene duration")
            if event["op"] == "screen":
                view = event["view"]
                check(event.get("thread", 0) < len(data["threads"]), "unknown phone thread")
            elif event["op"] in ("draft", "send"):
                check(view == "keyboard", "open keyboard before typing or sending")
                if event["op"] == "send":
                    view = "answer"
            elif event["op"] == "flip":
                check(view == "camera", "open camera before flipping")
            elif event["op"] in ("mute", "captions"):
                check(view in ("live", "camera"), "open Live for call controls")
        names = [data[key] for key in ("cameraImage", "frontImage") if key in data]
        names.extend(thread["questionImage"] for thread in data["threads"] if "questionImage" in thread)
        return read_assets(names, asset_dir, fallback)
    people = data["people"]
    messages = indexed(data["messages"], "message")
    posts = indexed(data["posts"], "post")
    apps = indexed(data["programs"], "program")
    check(data["me"] in people, "unknown me")
    peer = data.get("peer")
    if peer is not None:
        check(peer in people and peer != data["me"], "unknown or invalid direct chat peer")
        check(all(m["from"] in (peer, data["me"]) for m in messages.values()), "direct chat has a third sender")
    for post in posts.values():
        check(all(uid in people for uid in post.get("likes", [])), "unknown like author")
        check(post["text"] or post.get("image"), "empty post")
        check(all(c["from"] in people for c in post.get("comments", [])), "unknown comment author")
    for item in [*messages.values(), *posts.values()]:
        check(item["from"] in people, f"unknown author in {item['id']}")
        if "program" in item:
            check(item["program"] in apps, f"unknown program in {item['id']}")
        if "translation" in item:
            check("text" in item, "only text messages can have translations")
    check(set(data.get("memberIds", [])) <= people.keys(), "unknown group member")
    entries = data.get("inboxRows", [])
    thread_ids = set(indexed(entries, "inbox row")) or {"current"}
    check(sum(bool(row.get("current")) for row in entries) <= 1, "multiple current inbox rows")
    for entry in entries:
        check(not entry.get("person") or entry["person"] in people, "unknown inbox contact")
    contacts = [entry["person"] for entry in data.get("directory", [])]
    check(len(set(contacts)) == len(contacts) and set(contacts) <= people.keys(), "invalid directory contacts")
    shown = set(data["initial"])
    check(shown <= messages.keys() and len(shown) == len(data["initial"]), "invalid initial messages")
    stack, selected, person, notice, draft = [data.get("startScreen", "chat")], None, None, None, False
    last = -1
    detail = None
    for i, e in enumerate(data["timeline"]):
        t, op = e["at"], e["op"]
        pos = f"timeline[{i}] {op}"
        screen = stack[-1]
        check(last < t < data["duration"], f"{pos}: times must increase inside duration")
        last = t
        mid = e.get("message")
        if mid:
            check(mid in messages, f"{pos}: unknown message {mid}")
        if op in ("setThreadState", "readThread"):
            check(e["thread"] in thread_ids, f"{pos}: unknown thread")
        elif op == "openThread":
            check(screen == "inbox" and e["thread"] in thread_ids, f"{pos}: unknown or unavailable thread")
            check(not any(r["id"] == e["thread"] and r.get("current") for r in entries), f"{pos}: use openChat for the current thread")
            stack.append("archivedChat")
        elif op in ("message", "notify"):
            check(mid not in shown, f"{pos}: message already shown")
            shown.add(mid)
            if op == "notify":
                notice = mid
        elif op in ("hold", "translate"):
            check(screen == "chat" and mid in shown and "translation" in messages[mid],
                  f"{pos}: expected a visible translatable message")
            if op == "translate":
                check(selected == mid, f"{pos}: hold this message first")
            selected = mid if op == "hold" else None
        elif op == "compose":
            check(screen == "chat" and not draft, f"{pos}: compose must start in chat")
            draft = "empty"
        elif op == "type":
            check(screen == "chat" and draft == "empty", f"{pos}: compose first")
            draft = "text"
            next_at = data["timeline"][i + 1]["at"] if i + 1 < len(data["timeline"]) else data["duration"]
            check(t + e["duration"] <= next_at, f"{pos}: typing overlaps next event")
        elif op == "send":
            check(screen == "chat" and draft == "text", f"{pos}: type first")
            draft = False
        elif op in ("inbox", "contacts", "discover", "account"):
            tabs = ("inbox", "contacts", "discover", "account")
            if screen in tabs:
                stack[-1] = op
            else:
                check(op == "inbox" and screen == "chat", f"{pos}: wrong screen")
                if len(stack) > 1 and stack[-2] in tabs:
                    stack.pop()
                    stack[-1] = op
                else:
                    stack.append(op)
        elif op in ("openChat", "members", "feed"):
            allowed = {"openChat": ("inbox",), "members": ("chat",), "feed": ("chat", "inbox", "discover")}
            check(screen in allowed[op], f"{pos}: wrong screen")
            stack.append("chat" if op == "openChat" else op)
        elif op == "profile":
            person = e["person"]
            check(screen in ("chat", "members", "contacts", "account") and person in people, f"{pos}: unknown member or wrong screen")
            stack.append("profile")
        elif op == "moments":
            check(screen == "profile", f"{pos}: open member profile first")
            stack.append("moments")
        elif op in ("postDetail", "postMenu", "like", "comment"):
            post = posts.get(e["post"])
            available = screen in ("moments", "feed") or (screen == "detail" and detail == e["post"])
            check(available and post and (screen != "moments" or post["from"] == person), f"{pos}: post unavailable")
            if op == "postDetail":
                check(screen in ("moments", "feed"), f"{pos}: open the album or feed first")
                detail = e["post"]
                stack.append("detail")
            if op == "comment":
                check(screen == "detail", f"{pos}: open the post first")
        elif op == "openNotice":
            check(notice, f"{pos}: show a notification first")
            notice, stack = None, ["chat"]
        elif op == "mini":
            check(screen == "chat" and any(messages[m].get("program") == e["program"] for m in shown),
                  f"{pos}: expected a visible program card")
            stack.append("mini")
        elif op == "confirm":
            check(screen == "mini", f"{pos}: open a program first")
        elif op in ("back", "swipeBack"):
            check(len(stack) > 1, f"{pos}: already at root")
            if op == "swipeBack":
                until = data["timeline"][i + 1]["at"] if i + 1 < len(data["timeline"]) else data["duration"]
                check(t + e["duration"] <= until, f"{pos}: gesture overlaps next event")
            if e.get("outcome") != "cancel":
                stack.pop()
    names = []
    for item in [*messages.values(), *posts.values(), *people.values(), *entries, {"previewImages": [*data.get("emojiImages", {}).values(), *data.get("directoryIcons", {}).values()]}]:
        media = [item[key] for key in ("image", "avatar", "cover") if key in item]
        names.extend([*media, *item.get("previewImages", [])])
    return read_assets(names, asset_dir, fallback)


def read_assets(names, asset_dir, fallback):
    assets = {}
    for name in names:
        if name in assets:
            continue
        root = asset_dir
        if fallback is not None and not (root / name).exists():
            root = fallback
        path = (root / name).resolve()
        check(path.parent == root.resolve() and path.is_file(), f"missing local asset: {name}")
        check(path.stat().st_size <= 12_000_000, f"image exceeds 12 MB: {name}")
        encoded = base64.b64encode(path.read_bytes()).decode("ascii")
        assets[name] = f"data:{mimetypes.guess_type(name)[0]};base64,{encoded}"
    return assets


def render_html(data, assets, embedded=False):
    web = ROOT / "web"
    html = (web / "index.html").read_text(encoding="utf8")
    html = html.replace("/*STYLE*/", (web / "style.css").read_text(encoding="utf8"))
    phone = data.get("app") == "phone"
    extra = {}
    if phone:
        child, photos = load_scene(TEMPLATES / data["chatTemplate"] / "scene.json")
        child["time"] = data["time"]
        extra["chatHtml"] = render_html(child, photos, embedded=True)
        html = html.replace("</style>", (web / "phone.css").read_text(encoding="utf8") + "</style>")
    html = html.replace("/*STATE*/", (web / "state.js").read_text(encoding="utf8"))
    html = html.replace("/*DIRECTORY*/", (web / "directory.js").read_text(encoding="utf8"))
    html = html.replace("/*ENGINE*/", (web / ("phone.js" if phone else "engine.js")).read_text(encoding="utf8"))
    html = html.replace("/*SOUND*/", (web / "sound.js").read_text(encoding="utf8"))
    html = html.replace("/*EMBED*/", "true || " if embedded else "")
    payload = json.dumps({**extra, "scene": data, "assets": assets, "sound": browser_sound(data)}, ensure_ascii=True).replace("<", r"\u003c")
    return html.replace("/*PAYLOAD*/", payload)


def package(data, assets, output):
    html = render_html(data, assets)
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=output.parent, delete=False, suffix=".tmp") as f:
        tmp = Path(f.name)
    try:
        tmp.write_text(html, encoding="utf8")
        tmp.replace(output)
    finally:
        tmp.unlink(missing_ok=True)


def main(argv=None):
    parser = argparse.ArgumentParser(prog="chat-scene")
    sub = parser.add_subparsers(dest="cmd", required=True)
    init = sub.add_parser("init", help="copy an editable example scene")
    init.add_argument("directory", type=Path)
    init.add_argument("--template", choices=sorted(p.parent.name for p in TEMPLATES.glob("*/scene.json")), default="gemini-phone")
    init.add_argument("--seed", help="repeat fictional phone content")
    catalog = sub.add_parser("catalog", help="inspect templates or the full scene schema as JSON")
    group = catalog.add_mutually_exclusive_group()
    group.add_argument("--template", help="print one complete editable scene")
    group.add_argument("--schema", action="store_true")
    catalog.add_argument("--app", choices=("juxin", "phone"), default="juxin", help="schema to inspect")
    sub.add_parser("skill-path", help="print the bundled Agent skill directory")
    produce = sub.add_parser("produce", help="generate a complete run from a scene or template recipe")
    produce.add_argument("scene", type=Path)
    produce.add_argument("-o", "--output", required=True, type=Path, help="parent directory for finished runs")
    produce.add_argument("--preview-only", action="store_true")
    produce.add_argument("--fps", type=int, choices=[24, 30], default=30)
    produce.add_argument("--scale", type=int, choices=[1, 2, 3], default=2)
    for cmd in ("validate", "build", "render"):
        p = sub.add_parser(cmd)
        p.add_argument("scene", type=Path)
        if cmd != "validate":
            p.add_argument("-o", "--output", type=Path, required=True)
        if cmd == "render":
            p.add_argument("--fps", type=int, choices=[24, 30], default=30)
            p.add_argument("--scale", type=int, choices=[1, 2, 3], default=2)
    args = parser.parse_args(argv)
    try:
        if args.cmd == "skill-path":
            print(ROOT / "skills" / "chat-scene-studio")
            return 0
        if args.cmd == "catalog":
            from .agent import catalog, template
            if args.schema:
                result = json.loads((ROOT / ("phone-schema.json" if args.app == "phone" else "schema.json")).read_text(encoding="utf8"))
            elif args.template:
                result = template(args.template)
            else:
                result = catalog()
            print(json.dumps(result))
            return 0
        if args.cmd == "produce":
            from .agent import produce
            result = produce(args.scene, args.output, video=not args.preview_only, fps=args.fps, scale=args.scale)
            print(json.dumps(result))
            return 0
        if args.cmd == "init":
            from .agent import template
            scene = template(args.template, seed=args.seed)
            shutil.copytree(TEMPLATES / args.template, args.directory)
            (args.directory / "scene.json").write_text(json.dumps(scene, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
            print(args.directory / "scene.json")
            return 0
        scene, assets = load_scene(args.scene)
        if args.cmd != "validate":
            check(args.output.suffix.lower() == (".html" if args.cmd == "build" else ".mp4"), "unexpected output extension")
            if args.cmd == "build":
                package(scene, assets, args.output)
            else:
                from .video import render
                render(scene, assets, args.output, args.fps, args.scale)
        print("OK", args.scene if args.cmd == "validate" else args.output)
        return 0
    except (ValueError, OSError, ImportError, RuntimeError) as error:
        print(json.dumps({"error": str(error)}) if args.cmd == "produce" else str(error), file=sys.stderr)
        return 1
