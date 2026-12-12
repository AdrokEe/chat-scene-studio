# Phone Scene Studio

用一份 JSON 生成可点击的手机桌面、巨信和 Gemini 场景，或导出带操作音的 iPhone 竖屏 MP4。所有演示在本地回放，可由 Agent 替换内容和编排时间轴。

**[下载样片和可点击预览](https://github.com/AdrokEe/chat-scene-studio/releases/latest)** · [场景格式](chat_scene/schema.json) · [Agent 工作流](AGENTS.md)

![灯塔见的三个群聊画面，依次为收到消息、拼音输入和回复送达](docs/harbor-preview.webp)

## 手机桌面与 Gemini

每次创建手机模板都会抽取虚构的昵称、账户、笔记本和话题。配方加上 `"seed": "take-01"` 或在 init 后加 `--seed take-01` 可复现同一组内容。完整 scene.json 会保留已经选好的内容。

新建场景默认使用 `gemini-phone`。可以在同一台模拟 iPhone 上打开巨信和 Gemini。点击底部的系统横条返回桌面。在 Gemini 中打开侧栏、选择历史对话、输入多行问题或进入 Live。Live 支持摄像头预览、镜头切换、字幕和静音状态。设备画面、回答与字幕来自本地剧本。

```sh
python -m chat_scene init my-phone --template gemini-phone
python -m chat_scene produce my-phone/scene.json -o output
```

视频模式的 `callTurns` 是按时间排列的字幕数组。每次打开摄像头时从 0 秒开始计时。每句设置说话人、文字和起止秒数，可选的 `reveal` 指定文字逐步出现所用的秒数，默认整句显示。两句之间留空即可模拟停顿。字幕按钮可以随时隐藏或恢复当前句。

```json
"callTurns": [
  {"at": 0.2, "end": 2.3, "speaker": "user", "text": "叶脉看得清吗？", "reveal": 0.8},
  {"at": 2.5, "end": 5, "speaker": "gemini", "text": "看得清，中间这一条最明显。", "reveal": 1.2}
]
```

`user` 的文字倾斜，`gemini` 的文字直立。两者在通话按钮上方的半透明黑底字幕框内交替显示。

要制作可直接叠加在任意素材上的透明通话控件，先用示例生成场景，再渲染成 ProRes 4444 MOV。将 `<run>` 换成第一条命令返回的目录。可在场景中修改时长或添加静音、字幕等定时动作。

```sh
python -m chat_scene produce examples/camera-overlay.json -o output --preview-only
python -m chat_scene render "<run>/source/scene.json" -o overlay.mov
```

`app: "phone"` 选择手机模拟器，`chatTemplate` 选择桌面上的巨信场景。修改 `threads` 中的 `question`、`answer`、`reply` 来编排问答。视频通话默认透明。交互编辑器用棋盘格标出透明区域。需要相机画面时，把本地相机图片放在 JSON 旁，通过 `cameraImage`、`frontImage` 指定两个镜头。只提供一张时，翻转按钮用镜像演示切换。时间轴用 `screen` 指定画面，用 `draft` 指定输入文字与时长，`send`、`mute`、`flip`、`captions` 可独立定时。全部参数可用 `python -m chat_scene catalog --schema --app phone` 查询。

每条对话可用 `questionImage` 指定随问题显示的本地 JPG、JPEG、PNG 或 WebP。图片与场景 JSON 放在同一目录，生成的 HTML 会嵌入图片。

手机初始网络由 `network` 指定，默认是 `5G`，也可选 `LTE`、`wifi` 或 `none`。`signalBars` 指定 LTE 或 5G 的信号格数（1 到 4，默认 4）。时间轴上的 `setNetwork` 可以更新格数，省略时沿用上次的值。`wifiSsid` 指定 Wi-Fi 名称。离线时，Gemini 首页和回答页会显示 `offlineText`。在 `screen` 动作中设置 `offline: true` 可单独模拟 Gemini 离线；恢复网络后提示会消失。下面的时间轴片段演示连接网络和接收通知。

```json
[
  {"at": 1, "op": "wifiPanel", "open": true, "networks": [{"ssid": "Campus", "connecting": true}]},
  {"at": 2, "op": "setNetwork", "network": "wifi", "ssid": "Campus", "glitch": true},
  {"at": 2.1, "op": "wifiPanel", "open": true, "networks": [{"ssid": "Campus", "connected": true}]},
  {"at": 3, "op": "wifiPanel", "open": false},
  {"at": 4, "op": "notify", "title": "小满", "body": "See you there!", "translation": "到时见！"},
  {"at": 6, "op": "dismissNotify"}
]
```

阅读长回答时，在同一对话上连续安排 `screen` 动作，设置 `view: "answer"` 和 `scroll`。取值从顶部的 `0` 到底部的 `1`，画面会在指定时刻到达该位置，拖动预览进度条也可查看滚动途中的画面。

## 让 Agent 制作界面与视频

安装下面「导出视频」一节的依赖后，在仓库里运行这条命令，即可用 [拍船集合配方](examples/lighthouse.json) 生成一套可编辑源文件、离线 HTML 和 MP4。

```sh
python -m chat_scene produce examples/lighthouse.json -o output
```

Agent 可以用 `catalog` 列出模板与动作，用 `catalog --template harbor` 获取可编辑的完整 JSON 和 ID，用 `catalog --schema` 查询参数。配方的 `set` 递归合并对象、整体替换数组，`edit` 再按已有 ID 修改消息、帖子、小程序和会话列表项。自定义图片放在配方旁，同名文件优先于模板图。完整场景也能直接传给 `produce`。想基于已有项目出变体时，把 `template` 换成 `"baseScene": "../original/scene.json"`，原场景目录自动提供素材。

```python
from pathlib import Path
from chat_scene.agent import produce

job = produce({
    "template": "unread-states",
    "set": {"otherUnread": 2},
    "edit": {"inboxRows": {"photo": {"muted": True, "unread": 6}}}
}, "output", video=False)
preview = Path(job["directory"]) / job["files"]["preview"]
```

每次成功调用都会生成独立目录。CLI 在 stdout 返回 JSON，`directory` 为绝对路径，`files` 中的路径相对于该目录。目录中的 `manifest.json` 可以随交付物搬移。内容校验失败返回非零退出码，stderr 的 `error` 描述出错位置。只做预览加 `--preview-only`，录制可选 `--fps` 与 `--scale`。

Codex 用户可以把 `python -m chat_scene skill-path` 指向的整个目录复制到自己的 Codex skills 目录，然后在新对话中调用 `$chat-scene-studio`。[查看技能说明](chat_scene/skills/chat-scene-studio/SKILL.md)

## 三步出预览

在仓库根目录使用 Python 3.10 或更高版本。

```sh
python -m pip install -e .
python -m chat_scene init my-scene --template harbor
python -m chat_scene build my-scene/scene.json -o build/preview.html
```

双击 HTML 即可离线打开，图片已经嵌入。点「播放」跟随时间轴，拖动进度条定位某步。「自由操作」允许自己长按英文气泡、点击翻译、输入和发送消息、打开成员头像、浏览朋友圈或点赞。进入朋友圈后，剧本中的群通知会出现，点击即可返回群聊打开小程序。桌面端也可用鼠标右键打开长按菜单，用实体键盘输入。手机端自由输入使用系统输入法。

输入长消息时，输入框向上扩展到五行，之后在框内滚动。桌面用 `Shift+Enter` 换行、`Enter` 发送；触屏用回车换行，点「发送」发出。录屏会按相同宽度折行，时间轴的 `type.parts[].text` 也可用 JSON 的 `\n` 指定换行。[多行打字配方](examples/multiline.json)

## 导出视频

需要 FFmpeg（包含 libx264）和 Chromium。首次安装：

```sh
python -m pip install -e ".[video]"
python -m playwright install chromium
python -m chat_scene render my-scene/scene.json -o build/demo.mp4
```

默认逻辑画布 390 × 844，输出 780 × 1688、30 fps、H.264/AAC。可传 `--scale 3` 输出 1170 × 2532，或 `--fps 24`。渲染器也能使用已安装的 Chrome 或 Edge。中文渲染依赖系统字体，Linux 建议安装 Noto Sans CJK。录制仅包含手机画面。收消息时短振两下，发送时单振，键入时使用较轻的短触音。HTML 播放和 MP4 共用同一组采样与时间轴。振动音取自手持 iPhone 6 的马达实录，键入音取自轻点 iPhone 屏幕的录音。[音源与许可](chat_scene/audio/SOURCE.md)

## 可直接改的模板

| 模板 | 内容 |
| --- | --- |
| [address-book](chat_scene/templates/address-book/scene.json) | 从会话列表切到通讯录，打开联系人资料，侧滑返回，再从列表进群。 |
| [harbor](chat_scene/templates/harbor/scene.json) | 群友在红灯塔碰面，翻译集合地点、发回复、看朋友圈，再从通知打开渡轮小程序，设置登船提醒。 |
| [listening](chat_scene/templates/listening/scene.json) | 群友约在唱片店试听，切换为另一组人物、帖子和活动小程序，收藏试听场次。 |
| [studio-door](chat_scene/templates/studio-door/scene.json) | 两人私聊，按段显示时间，译文在原消息下方单独展开。 |

群聊导航栏按“群名(人数)”显示，人数默认取场景成员数。用 `memberCount` 指定完整群规模，`unreadCount` 设置返回按钮旁的未读数，`muted` 控制免打扰图标，`newMessages` 设置定位入口。朋友圈支持个人置顶相册、动态详情以及通过会话列表进入的好友动态流。时间轴可用 `inbox`、`members`、`feed` 打开对应页面。

设置 `peer` 为对方成员 ID 可生成私聊。消息可用 `timeLabel` 插入时间分隔。人物的 `nickname`、`tags`、`cover`、`visibility` 分别控制昵称、标签、相册封面和可见范围说明。动态支持 `pinned` 和 `comments`，评论引用场景内人物。

群聊支持自定义成员、图片、文字及小程序卡片。每个成员可以有独立资料和多条朋友圈。一份场景可以定义多个小程序卡片，各自配置标题、字段、按钮及完成反馈。小程序页面是模板化详情页。

## 编排动作

`initial` 指定片头已出现的消息。`timeline` 的 `at` 使用从片头开始的秒数，严格递增。动作按顺序改变场景状态，网页播放器和视频使用相同的回放逻辑。

| 动作 | 目标或参数 | 作用 |
| --- | --- | --- |
| `message` / `notify` | `message` | 加入消息。后者还弹出可点击的横幅。 |
| `hold` / `translate` | `message` | 长按一条有译文的消息，再显示其剧本译文。 |
| `compose` / `type` / `send` | `type` 使用 `duration` 和 `parts` | 展开输入区、逐键输入拼音并上屏、发送气泡。 |
| `profile` / `moments` / `like` | `person` / 无 / `post` | 打开成员资料和该成员的朋友圈，切换某条动态的赞。 |
| `openNotice` / `mini` / `confirm` / `back` | `mini` 使用 `program` | 从横幅回群、打开已分享的小程序、确认按钮或返回。 |

个人相册里的 `postDetail` 打开动态，`postMenu` 展开操作菜单，`like` 切换赞。`comment` 在详情页添加自己的评论，参数为 `post` 和 `text`。

**侧滑演示**　在自由操作中打开相册、动态详情或小程序，从手机画面左沿向右拖。短距离慢拖后松手会回弹，拖过约三分之一屏或快速划过则返回上一页。自动演示和 MP4 可以用同一种动作编排。下面两个事件依次演示取消和返回。
```json
[
  {"at":25.1,"op":"swipeBack","duration":1.05,"outcome":"cancel"},
  {"at":27.1,"op":"swipeBack","duration":0.94,"outcome":"return"}
]
```

若只拍其中几项，删掉不需要的时间轴事件即可。较晚的操作需要其前置画面已打开。运行 `python -m chat_scene validate my-scene/scene.json` 可检查字段、成员和消息引用、资源路径与操作顺序。

## 开发验证

```sh
python -m unittest discover -s tests -v
```

源码按 MIT 许可证发布。示例人物与对话为虚构内容，码头照片、相机头像和红围巾犬头像为本项目的 AI 生成示例素材。

会话入口可通过 `startScreen` 设为 `inbox` 或 `contacts`。`inboxRows` 定义各行的头像、预览、时间、置顶、未读红点、免打扰与草稿，`inboxOffset` 控制列表初始滚动距离。`directory` 的每条记录用 `person` 引用人物并用 `section` 指定字母分组。`memberIds` 只列当前会话成员，可与通讯录独立编排。

## 用代码控制会话状态

从 `unread-states` 模板开始。用 `inboxRows[].id` 定位会话。初始值和时间轴保存在同一份 scene.json 中，网页和 MP4 使用同一套逻辑。

```json
[
  {"at": 1, "op": "setThreadState", "thread": "ferry", "patch": {"unread": 3, "preview": "我到码头了。", "time": "8:24"}},
  {"at": 3, "op": "setThreadState", "thread": "ferry", "patch": {"muted": true, "previewCount": true}},
  {"at": 5, "op": "readThread", "thread": "ferry"}
]
```

| 字段 | 行为 |
| --- | --- |
| `unread` | 会话实际未读数。数字角标超过 99 显示 99+，首页标题保留实际合计。 |
| `muted`、`badgeMode` | 免打扰或 `badgeMode: "dot"` 的会话只显示红点，未读数不计入首页合计。恢复 `muted: false, badgeMode: "auto"` 后重新计入。 |
| `dot`、`previewCount` | `dot: true` 可单独点亮无数字红点。`previewCount: true` 在摘要前显示实际的 [N条]。 |
| `draftText`、`preview`、`time` | 非空草稿优先显示，清空草稿恢复最新摘要。发送会更新摘要并清除草稿。 |
| `pinned` | 置顶会话排在列表顶部。同组内沿用模板顺序。 |
| `otherUnread` | 场景未展示会话的未读数（可用 `setOtherUnread` 修改），加上可计数会话的未读数就是首页、底栏和返回键共用的合计。旧模板的 `unreadCount` 作为初始合计兼容读取。 |

`message` 和 `notify` 触发的是实际消息。收件会话在后台时累计未读，收件会话在前台时直接显示消息。打开会话会清除它的红点及未读数。`setThreadState` 可直接指定某个镜头的状态。用 `setTabBadge` 单独控制通讯录、发现或我的角标，值接受数字、`"dot"` 或 0，进入相应页签时清除。用 `setChatState` 控制群人数和聊天内的新消息定位条。

打开单场景 HTML 后，可在浏览器控制台直接试改。修改会立即进入自由操作模式。`seek` 按时间轴重新计算，可反复回看同一秒的状态。

```js
chatScene.setThreadState("ferry", {unread: 6, pinned: true, draftText: "马上到"})
chatScene.readThread("ferry")  // 清除这个会话的未读数和独立红点
chatScene.setTabBadge("contacts", "dot")
chatScene.setChatState({memberCount: 44, newMessages: 30})
console.log(chatScene.getInboxState(), chatScene.getChatState())
chatScene.seek(0)
```
