---
name: chat-scene-studio
description: 用本地 Chat Scene Studio 制作和修改手机桌面、Gemini 与巨信 iPhone 界面、可交互 HTML 与带操作音的 MP4。适用于从剧本生成群聊、联系人、朋友圈、小程序、打字和未读状态演示。
---

# 手机场景制作

运行 `python -m chat_scene catalog` 获取本机版本的模板与示范动作。若模块尚未安装，从项目仓库或对应版本的 wheel 安装 `chat-scene-studio[video]`。首次录制需要 FFmpeg 和 Chromium，已有 Chrome 或 Edge 也可用。项目地址 https://github.com/AdrokEe/chat-scene-studio 。

用 `python -m chat_scene catalog --template harbor` 查看完整场景和 ID。`harbor` 包含七项操作和侧滑，`studio-door` 是私聊，`address-book` 是通讯录，`unread-states` 演示红点和已读联动。用 `catalog --schema` 查询字段和事件参数。

手机桌面、Gemini、Live 视频通话选 `gemini-phone`。用 `catalog --schema --app phone` 查看状态与动作，配方的 `set` 可改 `threads`、`cameraImage`、`frontImage` 与 `timeline`。手机模板随机抽取虚构资料。配方可设字符串 seed 复现。视频通话默认透明，指定本地图片可设置背景。取 examples/camera-overlay.json 生成场景，然后用 render <scene.json> -o overlay.mov 输出 ProRes 4444 透明图层。用 callTurns 数组编排视频字幕，每句填 at、end、speaker（user 斜体、gemini 正体）和 text，按需填 reveal 让文字渐次出现。时间从每次进入摄像头画面算起。

## 写内容

基于模板写一份 UTF-8 JSON 配方。下面的配方改变群名、群规模、成员和一条带译文的消息，复用已有操作时间轴。

```json
{
  "template": "harbor",
  "set": {
    "group": "周末摄影组",
    "memberCount": 8,
    "people": {"mia": {"name": "小满"}}
  },
  "edit": {
    "messages": {"meet": {"text": "See you at the pier!", "translation": "码头见！"}}
  }
}
```

`set` 递归合并对象，整体替换数组。`edit` 随后按已有 ID 改 `messages`、`posts`、`programs`、`inboxRows`。增删条目可直接编辑完整场景。将自定义图片与输入 JSON 放在同一目录，引用文件名。配方优先使用同目录图片，其次使用所选模板的素材。

按剧情修改 `timeline` 时，`at` 是从片头开始的秒数，严格递增。打字使用 `compose → type → send`，译文使用 `hold → translate`，个人相册使用 `profile → moments`。给打字和侧滑留够各自的 duration。列表的初始角标在 `inboxRows` 和 `otherUnread`，时间轴用 `setThreadState`、`readThread`、`setTabBadge` 改变状态。

已有项目可将配方中的 `template` 换成 `"baseScene": "../project/scene.json"`，继承自己的界面、素材和事件，继续用相同的 `set` 和 `edit`。路径相对于配方所在目录。

## 交付

```sh
python -m chat_scene produce recipe.json -o output
```

只要交互预览时加 `--preview-only`。完整 scene.json 也可直接传入同一命令。成功时解析 stdout 的 JSON，输出位置是 `directory` 与 `files` 各相对路径的组合。打开 HTML 的「自由操作」试用，视频尺寸默认 780 × 1688、30 fps。修改后再次调用会生成独立的 run。校验失败时从 stderr 的 `error` 定位字段或事件，再次生成。

在 Python 中调用 `from chat_scene.agent import catalog, template, produce`。`produce(spec, output_dir, asset_dir=..., video=True)` 接受 dict 或 JSON 路径，返回同一结构。传入 dict 时用 `asset_dir` 指定素材目录。返回的 `source/scene.json` 和同目录素材可一起移动、修改和重建。
