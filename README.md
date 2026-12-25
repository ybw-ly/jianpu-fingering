# 简谱指法 · 推流版

输入简谱 → 自动生成钢琴指法（左右手）→ 控制台每一步（每拍）实时 **推流** 到 `/display` 显示端。
显示端可当第二屏、手机、OBS 浏览器源。

## 启动

```
C:\nodejs\node.exe <WORKSPACE>\agentworkplace1\jianpu-fingering\server.js
```
或双击 `start.bat`。默认端口 **18800**（本机 8765 被别的服务占了），换端口：`set PORT=18801 && node server.js`。

常驻（按本机其它服务的模式）：`start.vbs`（wscript 隐藏启动）已挂进 `<WORKSPACE>\agentworkplace1\ops\startup_services.vbs` 的 `StartChecked "S18"`（开机自启）；
service-dashboard（8877）`services.json` 里也有本服务条目（id `3c5fdf05a3`，`/api/services/3c5fdf05a3/restart|start|stop` 可远程起停）；
公网入口 **https://ace.myfafeng.cn**（发疯 4180 网关 → 18800，readonly；`/score` 为 iPad 读谱页）。

| 地址 | 用途 |
|---|---|
| `http://<局域网IP>:18800/score` | **iPad 读谱页**：选曲、点/滑翻拍、指法、键盘、常亮（主用） |
| `http://localhost:18800/` | 控制台：输入简谱、播放、翻拍、MIDI 跟随（电脑上调谱用） |
| `http://localhost:18800/display` | 显示端：大字简谱 + 指法 + 键盘高亮（订阅 SSE，OBS/第二屏用） |

## iPad 用法

1. 电脑和 iPad 连**同一个 Wi-Fi**，电脑上先跑 `start.bat`（或 `node server.js`）。
2. iPad Safari 地址栏输入：`http://<LAN_IP>:18800/score`（电脑 IP 变了就在电脑上 `ipconfig` 看 IPv4）。
3. 第一次打不开 = Windows 防火墙挡了入站 18800：右键 **以管理员身份运行** `allow-firewall.bat`，再试。
4. 页面操作：
   - 顶栏下拉选曲；`指法` / `音名` / `键盘` 开关；`A− A+` 调字号；`常亮` 调用屏幕常亮（Safari 支持时）；`全屏` 在支持的浏览器上隐藏地址栏。
   - `◀ 上一拍` / `下一拍 ▶` 底部大按钮；**左右滑动**谱面翻拍；**点任意一拍**直接跳过去；点空白处右半边=下一拍、左半边=上一拍。
   - 当前拍放大高亮；每 4 拍一条分隔（不是真小节，只是视觉分组）。
   - 外接键盘 `←` `→` 空格 也能翻。
   - 设置（曲目、字号、开关）存 localStorage，下次打开还在。
   - iPad 上可以「分享 → 添加到主屏幕」，全屏打开没有地址栏（Safari 走 webclip）。
5. 读谱页**不需要电脑推流**也能独立用：曲库内置在 `songs.js`，纯前端算指法。电脑控制台推流走 `/display`，两条线互不依赖。

OBS：来源 → 浏览器 → URL 填 `http://localhost:18800/display`，建议 1920×1080，背景透明不需要（自带深色底）。

## 控制台操作

- 简谱语法：`1`–`7` 唱名，`0` 休止，`'` 升八度（可叠写），`,` 降八度，`#`/`b` 写在数字前（`#4`、`b7`），
  `-` 延长一拍（可叠写），`(1 3 5)` 和弦，`|` 小节线（忽略）。
- 调号 `1 = C … 1 = B`，`1 的八度` 3/4/5。
- 工具栏：上一步 / 播放 / 下一步 / 速度 / 复制指法 / **MIDI 跟随**。
- 键盘：`←` `→` 翻拍，空格 播放/停止（焦点不在输入框时）。
- 每次翻拍（手动、播放、MIDI）自动 `POST /api/state` → 服务端广播给所有显示端；新打开的显示端会立刻收到最后一次状态。
- MIDI 跟随：Chrome/Edge 支持 Web MIDI，插上 MIDI 键盘后点「MIDI 跟随」，弹到哪个音就跳到谱里对应的那一拍。
- 本地存储：输入内容、调号、速度记在 localStorage；文件直接双击打开（file://）也能单纯查指法，只是不推流。

## 推流协议（别的程序也能往显示端推）

显示端只认 SSE `GET /events` 的 data（JSON）。随便什么程序往 `POST /api/state` 发一个同样结构的 JSON 即可：

```json
{
  "playing": false,
  "step": 2, "total": 8,
  "cur":  { "beat": 2, "dur": 1, "items": [ { "hand": "R", "kind": "note", "notes": [ { "degree": 3, "accText": "", "oct": 0, "midi": 64, "finger": 3, "name": "E4" } ] } ] },
  "prev": { "...": "同上结构，可 null" },
  "next": { "...": "同上结构，可 null" },
  "keyLabel": "1 = C",
  "lo": 21, "hi": 35,
  "seqR": "1 2 3 1 2 3 4 5", "seqL": "5 4 3 2 1 3 2 1",
  "hasR": true, "hasL": true
}
```
- `lo` / `hi`：键盘显示范围，白键序号（0 = A0，51 = C8）。
- `notes[].degree / accText / oct` 用于画简谱（含八度点），`midi` 决定键盘位置，`finger` 1–5 是指法，`hand` `R`/`L`。

## 文件

| 文件 | 说明 |
|---|---|
| `fingering.js` | 核心：简谱解析 + 指法动态规划（无依赖，浏览器/Node 双用） |
| `server.js` | 零依赖 HTTP + SSE 广播 |
| `index.html` | 控制台 |
| `score.html` | iPad 读谱页（`/score`） |
| `songs.js` | 曲库（皇牌空战 8 首 + 4 首练习），简谱文本 |
| `display.html` | 显示端 |
| `allow-firewall.bat` | 放行 18800 入站（右键管理员运行） |
| `test.js` | Node 单测：`C:\nodejs\node.exe test.js`（22 项） |
| `sweep.js` | 指法权重参数对比脚本（调参用） |

## 指法算法

- 解析后每个音有：音高（midi）、简谱信息、**手位坐标**（按调内音级数，1 级 1 步；调外音落在半级，如 C 调 b7 = 5.5）。
  按调内音级数计坐标，任何调的唱名音阶都是等距的，调号里的升降号不会把代价算歪。
- 状态 = (当前音, 手指 1..5)，代价最小化（DP）：
  - 手掌平移 `|Δt|`（每秒一个音级 1.0）；
  - 相邻音同指 0.75；
  - 穿指 / 跨指 0.3（右手拇指下穿、跨指；左手镜像）；
  - 非拇指逆行交叉 1.5；
  - 非穿指的大幅移把（|Δt| ≥ 2.5）加 1.5；
  - 低号码手指偏置 0.03（破平局）。
- 和弦 `(1 3 5)`：按升序直接分配（RH `1 3 5` / 两个音按跨度 `1 3`、`1 4`、`1 5`；LH 镜像）。
- 实测：C D F G A Bb 大调一个八度的音阶，右手 `1 2 3 1 2 3 4 5`，左手 `5 4 3 2 1 3 2 1`；
  两个八度会得到「五指一组」的 `12345 12345 …`（可弹，但不是教科书 `123 12345` 的穿指版）；常见歌曲给出的指法可弹。

## 曲库来源（皇牌空战 11 首）

中文简谱站没有可用的 AC 简谱文本；外文站里 musescore / midishow / onlinesequencer / khinsider / chiptune.app / ninsheetmusic 直接访问都对本机 IP 返 403，
能走通的是：**vgmusic / bitmidi / midiclouds / mediafire 直链**，以及 **web.archive.org 存档**（NinSheetMusic 的钢琴谱 MIDI 走 wayback 存档拿到）。
转写管线：**MIDI → 主声部 skyline 取最高音 → 滤掉短于 16 分音符的碎音 → 调性检测（调外音占比最少为主 + Krumhansl 相关）→ 简谱**（度 + 升降 + 八度记号；时值四舍五入到拍、休止写 0、长音写 `-`；b3 这类写法已按简谱语义修正）。

| 曲目 | 调 | 来源 |
|---|---|---|
| AC0 · Zero（主题片段） | 1=C | midiclouds.com 试听 MIDI（DemoFile/2026-6/VBIDCBWGVSG.mid） |
| AC5 · The Unsung War（钢琴版） | 1=A | mediafire「Ace Combat 5 - Unsung War (Piano).mid」右手轨 |
| AC5 · Into the Dusk | 1=Db | NinSheetMusic「Into the Dusk」钢谱 MIDI（wayback mid/129） |
| AC5 · 15 Years Ago | 1=A | NinSheetMusic「15 Years Ago」钢谱 MIDI（wayback mid/5196） |
| AC5 · A Blue Dove For The Princess（Nagase 主题） | 1=C | NinSheetMusic MIDI（wayback mid/4891，短） |
| AC04 · Blockade | 1=F | vgmusic「Ace_Combat_04_-_Blockade.mid」Staff-4 轨 |
| AC7 · Daredevil（riff 片段） | 1=Bb | midiclouds 试听 MIDI（DemoFile/2026-6/VBIDCBWHCDR.mid） |
| AC2 · Hanger | 1=Eb | vgmusic「hanger.mid」Synthesizer 轨 |
| AC2 · Ending | 1=C | vgmusic「ClassicXG.mid」P4-Jazz Amp 轨 |
| AC1 · Map（循环段） | 1=Bb | vgmusic「ace-map.mid」ch3 轨 |

局限（老实说）：
- AC0 Zero、AC7 Daredevil、Blue Dove 只是片段（约 30–50 秒）。
- 被 403 挡住的：musescore（需登录）、midishow、onlinesequencer、khinsider、chiptune.app、ninsheetmusic 直连、reddit 帖（mediafire 链接只拿到 Unsung War 那条）。
- 旋律是自动提取的：和弦段落可能取到最高音的装饰音；节奏按拍取整是近似值，不是严格记谱。
- 要换曲 / 加曲：改 `songs.js` 里对应条目（`jianpu` 语法同控制台，`keyPc` 0–11，`oct` 是「1」的八度）。
