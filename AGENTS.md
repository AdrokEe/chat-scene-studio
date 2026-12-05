# Agent authoring workflow

1. Copy a bundled scene with `python -m chat_scene init <directory> --template harbor` or `--template listening`. Write new user content only in that scene directory.
2. Read `chat_scene/schema.json`. Preserve stable IDs while editing people, messages, posts and programs. The three message body types are text, image and program. Use local jpg/jpeg/png/webp files next to scene.json.
3. Choose the initial chat history and script the timeline. All times are seconds. For pinyin type events, each part has a pinyin string and a committed text segment including any punctuation. Ensure typing completes before the next event.
4. Validate. Build a standalone HTML for preview. Render MP4 when the request includes video. Open the result at key actions and verify the authored content is readable.
5. For engine changes, run the unit tests and browser smoke tests. Keep generated media and private scenes outside source control. Publish only intended fictional examples or approved assets.
