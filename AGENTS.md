# Agent authoring workflow

For template-based requests, use the packaged [Agent skill](chat_scene/skills/chat-scene-studio/SKILL.md). Discover templates with `python -m chat_scene catalog`, then call `python -m chat_scene produce recipe.json -o output` for an editable source, HTML and MP4. The same command accepts existing full scene files.

1. Copy a bundled scene with `python -m chat_scene init <directory> --template harbor` or `--template listening`; use `--template studio-door` for a two-person chat. Write new user content only in that scene directory.
2. Read `chat_scene/schema.json`. Preserve stable IDs while editing people, messages, posts and programs. The three message body types are text, image and program. Use local jpg/jpeg/png/webp files next to scene.json.
3. Choose the initial chat history and script the timeline. All times are seconds. For pinyin type events, each part has a pinyin string and a committed text segment including any punctuation. Ensure typing and swipeBack gestures complete before the next event. Give the audience time to see the result of both a short swipe cancellation and a committed return.
4. Validate. Build a standalone HTML for preview. Render MP4 when the request includes video. Open the result at key actions and verify the authored content is readable.
5. For engine changes, run the unit tests and browser smoke tests. Keep generated media and private scenes outside source control. Publish only intended fictional examples or approved assets.

Use the `unread-states` template to animate badges. Define per-thread counts once in `inboxRows` and the unlisted count with `otherUnread`. Use timeline events or the preview JavaScript API for updates. See the state controls in README.md.

For phone launcher and Gemini Live scenes, start from `gemini-phone` and inspect `catalog --schema --app phone`. Camera views default to transparency and support optional local image fixtures.
