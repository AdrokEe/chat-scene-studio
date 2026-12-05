# Chat Scene Studio

用一份 JSON 把虚构的群聊写成可点击的 iPhone 竖屏场景，或者导出带操作音的 MP4。适合 Agent 批量制作聊天短片、分镜和功能演示。模拟内容在本地生成，翻译、朋友圈与小程序的数据都来自剧本。界面使用「巨信」作为演示名称。

**[下载样片和可点击预览](https://github.com/AdrokEe/chat-scene-studio/releases/latest)** · [场景格式](chat_scene/schema.json) · [Agent 工作流](AGENTS.md)

![灯塔见的三个群聊画面，依次为收到消息、拼音输入和回复送达](docs/harbor-preview.webp)

## 三步出预览

在仓库根目录使用 Python 3.10 或更高版本。

```sh
python -m pip install -e .
python -m chat_scene init my-scene --template harbor
python -m chat_scene build my-scene/scene.json -o build/preview.html
```

双击 HTML 即可离线打开，图片已经嵌入。点「播放」跟随时间轴，拖动进度条定位某步。「自由操作」允许自己长按英文气泡、点击翻译、输入和发送消息、打开成员头像、浏览朋友圈或点赞。进入朋友圈后，剧本中的群通知会出现，点击即可返回群聊打开小程序。桌面端也可用鼠标右键打开长按菜单，用实体键盘输入。手机端自由输入使用系统输入法。

## 导出视频

需要 FFmpeg（包含 libx264）和 Chromium。首次安装：

```sh
python -m pip install -e ".[video]"
python -m playwright install chromium
python -m chat_scene render my-scene/scene.json -o build/demo.mp4
```

默认逻辑画布 390 × 844，输出 780 × 1688、30 fps、H.264/AAC。可传 `--scale 3` 输出 1170 × 2532，或 `--fps 24`。渲染器也能使用已安装的 Chrome 或 Edge。中文渲染依赖系统字体，Linux 建议安装 Noto Sans CJK。录制仅包含手机画面。键音、提示音和按压位置跟随时间轴生成。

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
