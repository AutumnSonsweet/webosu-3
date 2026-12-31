// Interface language: English (source) or Simplified Chinese.
//
// Classic script, loaded first in <head> on every page. The English text
// in the HTML and scripts stays the source of truth. In Chinese mode a
// MutationObserver swaps text nodes (and a few attributes) for their
// translation as the parser or a script inserts them, so the pages, the
// fetched navbar, beatmap lists, toasts and the pause/result screens are
// all covered without touching each producer. Swaps happen before the
// next paint, and switching back restores the recorded source text.
// User content (titles, artists, difficulty names...) is skipped by
// selector. In English mode nothing is observed: zero cost.
//
// Choice: gamesettings.language ("auto" | "en" | "zh"); auto follows the
// browser language. Settings > Display > Language changes it live.
// A link can ask for a language with ?lang=en or ?lang=zh: it holds on
// every page of that visit (sessionStorage), until the setting is changed.
(function () {
    "use strict";

    var ZH = {
        // navigation, shared chrome
        "Home": "首页",
        "Latest": "最新",
        "Popular": "热门",
        "Genres": "分类",
        "Favourites": "收藏",
        "History": "历史",
        "FAQ": "常见问题",
        "Settings": "设置",
        "Close": "关闭",
        "Close (Esc)": "关闭（Esc）",
        "Fullscreen": "全屏",
        "Search": "搜索",
        "Beatmap name or Set ID": "谱面名称或谱面集 ID",
        "Scripts": "脚本",
        "Skin": "皮肤",
        "Hitsounds": "打击音效",
        "404 - Page Not Found": "404 - 页面不存在",
        "The page you are looking for was not found.": "找不到你要访问的页面。",
        "Back to home": "回到首页",
        // the footer
        "Goes well with": "可以和 ",
        ", which turns a laptop touchpad into a pen tablet.": " 搭配食用，把笔记本触控板变成数位板。",

        // pause menu, results
        "paused": "已暂停",
        "Continue": "继续",
        "Retry": "重试",
        "Quit": "退出",
        "Retry count:": "重试次数：",
        "Song progress:": "歌曲进度：",
        "Accuracy:": "准确率：",
        "Ranking": "评级",
        "Seeked: not saved to History": "拖动过进度：未记入历史",

        // home and lists
        "Random Beatmaps": "随机谱面",
        "Shuffle ⟳": "换一批 ⟳",
        "Latest Beatmaps": "最新谱面",
        "View more →": "查看更多 →",
        "Favourited Beatmaps": "收藏的谱面",
        "Popular Beatmaps": "热门谱面",
        "Load more": "加载更多",
        "Loading…": "加载中…",
        "Loading favourites…": "正在加载收藏…",
        "Could not load beatmaps (network error). Please retry.": "谱面加载失败（网络错误），请重试。",
        "Error loading liked beatmap list. Please reload.": "收藏列表加载出错，请刷新页面。",
        "Could not fetch play history.": "无法获取游玩记录。",
        "Play any beatmap to add them here.": "玩任意谱面后会显示在这里。",
        "Could not get liked beatmaps.": "无法获取收藏的谱面。",
        "Heart any beatmap to add them here.": "给任意谱面点亮爱心后会显示在这里。",
        "No favourites yet": "还没有收藏的谱面",
        "Tap the heart on a beatmap card to keep it here.": "点谱面卡片上的爱心，就会收藏到这里。",
        "Browse latest beatmaps": "浏览最新谱面",
        "Favourites need local storage support.": "收藏功能需要浏览器支持本地存储。",
        "no std map": "无 std 谱面",
        "VIDEO": "视频",
        "This beatmap has a background video": "这张谱面带有背景视频",
        "Favourite beatmap": "收藏谱面",
        "Download failed — retry later": "下载失败，请稍后重试",
        "Drag and drop a beatmap (.osz) file here": "把谱面文件（.osz）拖到这里",
        "Only supports osu! (std) mode beatmaps. Drop another file.": "只支持 osu!（std）模式的谱面，请换一个文件。",
        "Not a valid osz file. Drop another file.": "不是有效的 osz 文件，请换一个文件。",
        "Not receiving any file. Please retry.": "没有收到文件，请重试。",
        "Not an osz file. Drop another file.": "不是 osz 文件，请换一个文件。",
        "loading...": "加载中……",

        // ranked status: the badges and filters keep the osu! words
        // (Ranked, Loved, Graveyard...), as players know them
        "Status": "状态",
        "Any status": "全部状态",

        // search
        "Search beatmaps": "搜索谱面",
        "Title, artist, mapper, tags or set ID": "标题、艺术家、谱师、标签或谱面集 ID",
        "Search in": "搜索范围",
        "Title": "标题",
        "Artist": "艺术家",
        "Mapper": "谱师",
        "Difficulty name": "难度名",
        "Tags": "标签",
        "Source": "来源",
        "Sort": "排序",
        "Newest": "最新",
        "Most played": "游玩最多",
        "Most favourited": "收藏最多",
        "Highest difficulty": "难度最高",
        "Lowest difficulty": "难度最低",
        "Any": "不限",
        "Stars": "星级",
        "Length (s)": "长度（秒）",
        "Length": "长度",
        "min": "最小",
        "max": "最大",
        "Reset filters": "重置筛选",
        "Filters": "筛选",
        "No beatmaps match.": "没有符合条件的谱面。",
        "Try fewer filters or another keyword.": "试试减少筛选条件或换个关键词。",
        "Could not search (network error). Please retry.": "搜索失败（网络错误），请重试。",

        // local
        "Local": "本地",
        "Local Beatmaps": "本地谱面",
        "No local beatmaps": "还没有本地谱面",
        "No local beatmaps match.": "没有符合条件的本地谱面。",
        "Try another filter.": "换个关键词试试。",
        "Filter by title, artist or mapper": "按标题、艺术家或谱师筛选",
        "Last played": "最近游玩",
        "Recently added": "最近添加",
        "Title": "标题",
        "Artist": "艺术家",
        "Largest first": "占用最大",
        "Cancel": "取消",
        "Undo": "撤销",
        "Delete from this browser": "从这个浏览器删除",
        "Beatmaps you play are kept in this browser, so they open again without downloading.": "玩过的谱面会保存在这个浏览器里，再次打开时无需重新下载。",
        "The beatmap cache is off. Turn it on in Settings, under Beatmaps.": "谱面缓存已关闭，可以在设置的“谱面”中打开。",
        "The beatmap cache is not available in this browser.": "这个浏览器无法使用谱面缓存。",
        "Select": "选择",
        "Deselect": "取消选择",
        "Select all": "全选",
        "Batch download": "批量下载",
        "Download to Local": "下载到本地",
        "Pick the beatmaps to download": "选择要下载的谱面",
        "Stop": "停止",
        "Stopped.": "已停止。",
        "Local is full: stopped. A larger limit is in Settings, under Beatmaps.": "本地空间已满，已停止。可以在设置的“谱面”中调大上限。",
        "Download all": "全部下载",
        "Dismiss": "忽略",
        "Delete": "删除",
        "Details unavailable": "无法获取详情",
        "Exit fullscreen": "退出全屏",
        "Press F11 to leave fullscreen": "按 F11 退出全屏",
        "This is the browser's fullscreen: press F11 to leave it.": "这是浏览器自己的全屏，请按 F11 退出。",
        "The system took the three fingers for its own gesture (a three-finger screenshot or swipe), so the game lost them. Turn that gesture off in the system settings (search them for three finger).":
            "系统把这三根手指拿去做自己的手势了（三指截屏或三指滑动），游戏收不到这些触摸。请在系统设置里关闭这个手势（可在设置中搜索“三指”）。",
        "Back leaves the browser's fullscreen before the game can see it. Install WebOsu as an app (browser menu: Install app, or Add to Home screen) and Back pauses instead.":
            "浏览器全屏时，返回键会先被浏览器拿去退出全屏，游戏收不到。把 WebOsu 安装为应用（浏览器菜单里的“安装应用”或“添加到主屏幕”）后，返回键改为暂停。",

        // genres page
        "Beatmap Genres": "谱面分类",
        "Genre": "曲风",
        "All": "全部",
        "Games": "游戏",
        "Animation": "动画",
        "Rock": "摇滚",
        "Pop": "流行",
        "Novelty": "新奇",
        "Electronic": "电子",
        "Others": "其他",
        "Language": "语言",
        "Instrumental": "纯音乐",
        "English": "英语",
        "Japanese": "日语",
        "Korean": "韩语",
        "Chinese": "中文",
        "French": "法语",
        "German": "德语",
        "Video Game": "游戏",
        "Anime": "动画",
        "Hip Hop": "嘻哈",
        "Metal": "金属",
        "Classical": "古典",
        "Folk": "民谣",
        "Jazz": "爵士",
        "Other": "其他",
        "Unspecified": "未指定",
        "Swedish": "瑞典语",
        "Spanish": "西班牙语",
        "Italian": "意大利语",
        "Russian": "俄语",
        "Polish": "波兰语",

        // history page
        "Player": "玩家",
        "Beatmap": "谱面",
        "Combo": "连击",
        "Score": "分数",
        "Accuracy": "准确率",
        "Mods": "Mod",
        "Time": "时间",
        "You": "你",
        "Could not load play history.": "无法加载游玩记录。",
        "No plays yet": "还没有游玩记录",
        "Your results show up here after you play a beatmap.": "玩过谱面后，成绩会显示在这里。",
        "Play history needs local storage support.": "游玩记录需要浏览器支持本地存储。",
        "Filter by title, artist, mapper or difficulty": "按标题、艺术家、谱师或难度筛选",
        "Grades": "评级",
        "Best per difficulty": "只看最佳成绩",
        "Only the best play of each difficulty, and how many times it was played": "每个难度只显示成绩最好的一次，并注明玩了几次",
        "Highest pp": "pp 最高",
        "Highest score": "分数最高",
        "Best accuracy": "准确率最高",
        "Highest stars": "星级最高",
        "Highest combo": "连击最高",
        "Fewest misses": "Miss 最少",
        "No plays match.": "没有符合条件的游玩记录。",
        "Try fewer filters.": "试试减少筛选条件。",
        "Play again": "再玩一次",
        "Play again (current mods)": "再玩一次（当前 Mod）",
        "Play again (original mods)": "再玩一次（原 Mod）",
        "View beatmap": "查看谱面",
        "Delete record": "删除记录",
        "Record deleted.": "已删除记录。",

        // right-click menus of the beatmap cards (scripts/addbeatmaplist.js)
        "Show difficulties": "展开难度",
        "Hide difficulties": "收起难度",
        "Preview": "试听",
        "Add to favourites": "收藏",
        "Remove from favourites": "取消收藏",
        "Save .osz": "保存 .osz",
        "Delete from Local": "从本地删除",
        "Deleted from Local.": "已从本地删除。",
        "Copy beatmap set ID": "复制谱面集 ID",
        "Could not copy.": "无法复制。",
        "Open on the osu! website": "在 osu! 官网打开",
        "Search this artist": "搜索艺术家",
        "Search this mapper": "搜索谱师",

        // FAQ
        "How do I play Osu?": "怎么玩 osu!？",
        "The default keys are the left and right mouse buttons and the Z and X keys, which can be modified in the settings. The circles that appear on the game screen are called strike circles. When the circle outside the strike circle shrinks and falls just on the strike circle, click on the strike circle. Some circles have a slider that you need to hold down and follow as it moves. When a large disk appears on the screen, press and hold a button and quickly rotate your mouse around the center of the circle.":
            "默认按键是鼠标左右键和键盘的 Z、X 键，可以在设置中修改。屏幕上出现的圆圈叫作打击圈。当打击圈外侧的缩圈收缩到正好与打击圈重合时，点击打击圈。有些打击圈带有滑条，需要按住按键，让光标跟着滑条球移动。屏幕上出现大转盘时，按住任意按键，绕着转盘中心快速转动鼠标。",
        "The cursor movement seems to be delayed?": "光标移动好像有延迟？",
        "A key stays held after I let go?": "松开按键后，游戏仍认为它按着？",
        "If a key still counts as held after you let go (sliders keep following, its count stays lit), a browser extension is taking its release before the game gets it. Play in an incognito window, where extensions are off unless you allowed them, or turn your extensions off one at a time to find it.": "如果松开后键仍算按着（滑条继续跟随，按键计数一直亮着），是某个浏览器扩展在游戏收到之前拦下了它的松开。可以在无痕窗口里玩（扩展默认不在无痕模式下运行，除非你允许过），或者逐个停用扩展找出是哪一个。",
        "Check that Hardware cursor is on in Settings, under Display. It is on by default and has the lowest latency, because the system draws the cursor rather than the game. If the cursor flickers or does not show, turn it off and the game draws it instead.":
            "请在设置的「显示」中确认「硬件光标」已开启。它默认开启，延迟最低，因为光标由系统绘制，而不是游戏。如果光标闪烁或不显示，可以关闭它，改由游戏绘制。",
        "The game is stuck, what should I do?": "游戏卡顿怎么办？",
        "It may be that the browser itself consumes a large amount of resources, causing the lag, or it may be that some strange mechanism causes the browser to reduce the frequency of event sending. It is recommended to avoid excessive CPU usage, close anti-virus software/computer manager like Avast, try closing other tabs of the browser and restart the browser. Please make sure you are using a mainstream modern browser (such as Chrome, Firefox, or MS Edge). If it's still stuck,":
            "可能是浏览器本身占用了大量资源导致卡顿，也可能是某些机制让浏览器降低了事件发送频率。建议避免 CPU 占用过高，关闭 Avast 之类的杀毒软件或电脑管家，尝试关闭浏览器的其他标签页并重启浏览器。请确认你使用的是主流的现代浏览器（如 Chrome、Firefox 或 Microsoft Edge）。如果仍然卡顿，",
        "please file an issue on our github page": "请在我们的 GitHub 页面提交 issue",
        ".": "。",
        "Why is nothing displayed on the web page?": "为什么网页上什么都不显示？",
        "The beatmap source (": "可能是谱面来源（默认 ",
        "by default) may be having problems. Choose another source in Settings, under Beatmaps, or try again later.":
            "）出了问题。可以在设置的「谱面」中换一个来源，或稍后再试。",
        "Can I upload beatmaps locally?": "可以上传本地谱面吗？",
        "You can not upload beatmaps here. We get all of our beatmaps from the osu database, upload your own beatmap to osu for it to (eventually) show up here.":
            "不能在这里上传谱面。这里的谱面全部来自 osu! 数据库；把你的谱面上传到 osu!，它（最终）就会出现在这里。",
        "What should I do if the audio and/or video are out of sync?": "音频或视频不同步怎么办？",
        "Please file an issue on our github page": "请在我们的 GitHub 页面提交 issue",
        "I have other problems not shown here.": "我遇到了这里没有列出的其他问题。",
        "file an issue on our github page": "在我们的 GitHub 页面提交 issue",

        // settings
        "Display": "显示",
        "Interface language. Auto follows the browser.": "界面语言。「自动」跟随浏览器语言。",
        "Background dim": "背景暗化",
        "How dark the background gets in play.": "游戏时背景变暗的程度。",
        "Background blur": "背景模糊",
        "Blur applied to the background image.": "对背景图片应用模糊。",
        "Cursor size": "光标大小",
        "Scales the in-game cursor.": "缩放游戏内光标。",
        "Hardware cursor": "硬件光标",
        "Bypasses in-game rendering for the cursor. Turn off if you face issues.":
            "直接使用系统光标，不在游戏内绘制。遇到问题时请关闭。",
        "Slider snake in": "滑条蛇形展开",
        "Sliders grow out from the head as they approach.": "滑条接近时从头部逐渐延伸出来。",
        "Slider snake out": "滑条蛇形收回",
        "Sliders retract into the tail after being hit.": "击打后滑条向尾部收回。",
        "Cursor trail": "光标拖尾",
        "Fade small glow dots behind the cursor, like desktop osu!.": "在光标后留下逐渐淡出的小光点，和桌面版 osu! 一样。",
        "Cursor click feedback": "光标点击反馈",
        "The cursor grows while an action button is held.": "按住击打键时光标会变大。",
        "Fullscreen on start": "开始时全屏",
        "Automatically enter fullscreen when a map starts.": "开始谱面时自动进入全屏。",
        "Render resolution": "渲染分辨率",
        "Lower it if play stutters.": "游戏卡顿时可以调低。",
        "Auto (max 1.5x)": "自动（最高 1.5 倍）",
        "Native": "原生",
        "Key counter": "按键计数",
        "K1, K2, M1 and M2 at the right edge, as in osu!.": "在屏幕右边缘显示 K1、K2、M1、M2，和 osu! 一样。",
        "Key counter style": "按键计数样式",
        "Bars: each press slides away as a bar, with the count and tapping speed of each key. osu!: the skin's input overlay.": "按键条：每次按键化作一条滑走的色条，并显示每个键的次数和敲击速度（BPM）。osu!：皮肤自带的按键计数。",
        "Bars with BPM": "按键条（带 BPM）",
        "osu! (skin)": "osu!（皮肤）",
        "PP counter": "PP 计数器",
        "Grade, pp, 100s, 50s, misses and slider breaks at the bottom right.": "在右下角显示评级、pp、100、50、Miss 和断滑条（SB）次数。",
        "Unstable rate": "UR（不稳定率）",
        "Above the hit error meter: how much your hits spread, 10 times their standard deviation in ms. Lower is steadier.": "显示在命中误差条上方：击打时间的离散程度，即误差标准差（毫秒）的 10 倍。越低越稳。",
        "Statistics": "统计信息",
        "Shown at the left edge while playing, as in McOsu. PP and stars are estimates.": "游玩时显示在屏幕左边缘，和 McOsu 一样。pp 和星级是估算值。",
        "Show FPS": "显示帧率",
        "Frame rate, worst frame time and CPU time per frame, while playing.": "游玩时在角落显示帧率、最差帧耗时和每帧 CPU 耗时。",
        "Low-latency rendering (experimental)": "低延迟渲染（实验）",
        "Skips the browser's compositor for less delay. Turn off if it tears.": "绕过浏览器合成器，降低延迟。画面撕裂或闪烁时请关闭。",
        "Performance report": "性能报告",
        "Device details, a smoothness test and recent frame times.": "设备信息、流畅度测试和最近一局的帧时间。",
        "Copy report": "复制报告",
        "Measuring for 5 s…": "正在测量（5 秒）…",
        "Copied ✓": "已复制 ✓",
        "Select the text below and copy it": "请手动选中下方文字复制",
        "Beatmaps": "谱面",
        "Browse beatmaps with": "浏览谱面使用",
        "Source of lists, search, covers and previews. Default: SayoBot.": "谱面列表、搜索、封面和试听的来源，默认 SayoBot。",
        "Download beatmaps with": "下载谱面使用",
        "Mirror for .osz downloads. Default: Mino, the fastest.": "下载 .osz 用的镜像站，默认 Mino（最快）。",
        "Background videos": "背景视频",
        "Map videos behind the playfield, for maps downloaded with this on.": "在游玩区后方播放谱面视频，只对开启后下载的谱面有效。",
        "Keep downloaded beatmaps": "保留下载的谱面",
        "No download next time; when full, the oldest played go first.": "再次打开不用重新下载；空间满时，最久没玩的先被清掉。",
        "Kept beatmaps": "已保存的谱面",
        "Data": "数据",
        "Export data": "导出数据",
        "Settings, favourites, history and the list of kept beatmaps, in one file for another browser or device. The beatmap files are not in it.":
            "把设置、收藏、历史记录和本地谱面的列表存成一个文件，用于换浏览器或设备。不包含谱面文件本身。",
        "Export": "导出",
        "Import data": "导入数据",
        "Settings are replaced, favourites and history are added to, and the kept beatmaps can be downloaded again in Local.":
            "设置会被替换，收藏和历史记录会合并，本地谱面可以在“本地”里重新下载。",
        "Import": "导入",
        "Exported.": "已导出。",
        "Could not export.": "导出失败。",
        "Importing…": "正在导入…",
        "Could not import.": "导入失败。",
        "This is not a WebOsu data file.": "这不是 WebOsu 的数据文件。",
        "This file comes from a newer WebOsu. Reload the page and try again.": "这个文件来自更新版本的 WebOsu，请刷新页面后再试。",
        "Data imported.": "数据已导入。",
        "Settings replaced.": "设置已替换。",
        "What this browser holds now.": "这个浏览器当前保存的内容。",
        "Off": "关闭",
        "None": "无",
        "Unavailable": "不可用",
        "Clear": "清空",
        "Remove every kept beatmap from this browser? They download again when played.":
            "要从这个浏览器删除所有已保存的谱面吗？之后游玩时会重新下载。",
        "Kept in this browser: plays without downloading again": "已保存在这个浏览器里，游玩时不用重新下载",
        "Search settings": "搜索设置",
        "Settings sections": "设置分区",
        "No settings match.": "没有匹配的设置。",
        "Input": "输入",
        "Disable mouse wheel in game": "游戏中禁用鼠标滚轮",
        "Avoids accidentally changing the volume mid-play.": "避免游戏中误调音量。",
        "Disable mouse click in game": "游戏中禁用鼠标点击",
        "Avoids accidentally hitting objects with the mouse.": "避免用鼠标误击物件。",
        "High precision mouse": "高精度鼠标",
        "Locked pointer, raw movement, no acceleration. Not for tablets.": "锁定指针，读取原始移动，不经过系统加速。数位板请勿开启。",
        "Cursor sensitivity": "光标灵敏度",
        "Speed with high precision mouse on.": "开启高精度鼠标时的鼠标速度。",
        "Turn your phone sideways to play": "请把手机横过来玩",
        "Fullscreen, sideways": "全屏横屏",
        "Left click": "左键",
        "Keyboard key plus mouse button M1.": "键盘按键，另加鼠标按键 M1。",
        "Right click": "右键",
        "Keyboard key plus mouse button M2.": "键盘按键，另加鼠标按键 M2。",
        "Pause": "暂停",
        "Audio": "音频",
        "Master volume": "主音量",
        "Sound effect volume": "音效音量",
        "Music volume": "音乐音量",
        "Audio offset": "音频偏移",
        "Positive judges hits later. Calibrate with": "正值推后判定，校准：",
        "Enable beatmap hitsounds": "启用谱面打击音效",
        "Beatmap hitsounds": "谱面自带音效",
        "Local ranking": "本地排名",
        "New local best!": "刷新本地最佳！",
        "Play the hitsound files that come with the map instead of the skin's.": "播放谱面自带的打击音效文件，代替皮肤的音效。",
        "Easy": "简单 (EZ)",
        "This doesn't make things easier!": "这并不会让事情变简单！",
        "Hard Rock": "困难 (HR)",
        "Everything gets a bit harder...": "一切都变得更难了一点……",
        "DoubleTime": "双倍速 (DT)",
        "Everything gets faster... (1.5x speed, score x1.12)": "一切都变快了……（1.5 倍速，分数 ×1.12）",
        "Nightcore": "夜核 (NC)",
        "Everything gets faster...": "一切都变快了……",
        "HalfTime": "半速 (HT)",
        "Everything gets slower... (0.75x speed, score x0.30)": "一切都变慢了……（0.75 倍速，分数 ×0.30）",
        "Daycore": "日核 (DC)",
        "Everything gets slower...": "一切都变慢了……",
        "Hidden": "隐藏 (HD)",
        "No approach circles; circles and sliders fade out.": "没有缩圈，打击圈和滑条会渐隐消失。",
        "Relax": "放松 (RX)",
        "No clicking required.": "不需要点击。",
        "Autopilot": "自动导航 (AP)",
        "No cursor movement required.": "不需要移动光标。",
        // Mods screen (scripts/modspanel.js): CS, AR, OD, HP and the mod
        // names stay in English
        "Reset All Mods": "重置所有 Mod",
        "Score Multiplier": "分数倍率",
        "Difficulty Reduction": "降低难度",
        "Difficulty Increase": "提高难度",
        "Automation": "自动",
        "Custom Difficulty": "自定义难度",
        "Circle Size": "圆圈大小",
        "Approach Rate": "缩圈速度",
        "Overall Difficulty": "判定严格度",
        "HP Drain": "掉血速度",
        "Speed": "速度",
        "Hold Alt for finer steps.": "按住 Alt 可微调。",
        "Circle size (higher number = smaller circles).": "圆圈大小（数值越大，圆圈越小）。",
        "Approach rate (higher number = faster circles). Click to lock it: the lock keeps the approach rate you see at any speed.":
            "缩圈速度（数值越大，圆圈出现得越快）。点击可锁定：锁定后，任何速度下看到的缩圈速度都不变。",
        "Overall difficulty (higher number = stricter timing). Click to lock it: the lock keeps the hit windows at any speed.":
            "判定严格度（数值越大，判定越严）。点击可锁定：锁定后，任何速度下的判定区间都不变。",
        "HP drain (higher number = harder to survive).": "掉血速度（数值越大越难存活）。",
        "Song speed. Replaces the rate of DoubleTime and HalfTime; with Nightcore or Daycore on, the pitch follows the speed.":
            "歌曲速度。取代 DoubleTime 和 HalfTime 的倍率；开着 Nightcore 或 Daycore 时，音高随速度变化。",
        "Keep the approach rate you see at any speed.": "任何速度下都保持看到的缩圈速度。",
        "Keep the hit windows at any speed.": "任何速度下都保持判定区间。",
        "Autoplay": "自动游玩",
        "Watch a (probably) perfect automated play.": "观看一局（大概）完美的自动游玩。",
        "OWC Skin Remake by": "OWC Skin Remake 作者 ",
        "Beatmap colours": "谱面配色",
        "Circles and sliders in the map's colours. Off: the skin's.": "打击圈和滑条使用谱面的颜色。关闭时使用皮肤的颜色。",
        "Hide circle numbers": "隐藏打击圈数字",
        "Hide \"Great\" (300s)": "隐藏「Great」（300）判定",
        "Hide connecting lines": "隐藏连接线",
        "Restore to default settings": "恢复默认设置",

        // toasts and errors
        "Beatmap download failed. Please retry later.": "谱面下载失败，请稍后重试。",
        "Could not start WebGL: gameplay is disabled on this device/browser.": "无法启动 WebGL：此设备或浏览器无法进行游戏。",
        "Pitch-preserving speed is unavailable in this browser; DT/HT audio will change pitch.":
            "此浏览器不支持保持音调的变速，DT/HT 下音频的音调会改变。",
        "Audio decode failed. Please report by filing an issue on Github": "音频解码失败。请到 GitHub 提交 issue 反馈。",
        "Background video is on, but this download has no video file. Re-pick the map with Background videos enabled (needs the Mino/NeriNyan mirror).":
            "已开启背景视频，但这次下载的文件里没有视频。请在开启背景视频后重新选择这张谱面（需要使用 Mino 或 NeriNyan 镜像）。",
        "Background video failed to play (unsupported codec?).": "背景视频播放失败（可能是编码不受支持）。",
    };

    var MONTHS = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
    // Strings with a variable part (whole-string matches)
    var ZH_RULES = [
        [/^mapped by (.+)$/, "谱师：$1"],
        [/^Copied set ID (\d+)\.$/, "已复制谱面集 ID $1。"],
        [/^(\d+) beatmaps?, (.+)$/, "$1 张谱面，共 $2"],
        [/^Play (.+)$/, "开始游玩 $1"],
        [/^Local ranking, (\d+) plays?$/, "本地排名，共 $1 次游玩"],
        [/^Local ranking #(\d+) of (\d+)$/, "本地排名第 $1（共 $2 次）"],
        [/^(\d+) more in History$/, "还有 $1 次，见游玩历史"],
        [/^Could not start this difficulty \((.*)\)\.$/, "无法开始这个难度（$1）。"],
        [/^The browser did not allow fullscreen \((.*)\)\.$/, "浏览器没有允许全屏（$1）。"],
        [/^Audio clock glitch detected \((.*)\)\. If the game misbehaves, please report this\.$/,
            "检测到音频时钟异常（$1）。如果游戏表现异常，请反馈此问题。"],
        [/^This download has no playable audio \((.*)\)\. Try re-downloading the map\.$/,
            "下载的文件中没有可播放的音频（$1）。请尝试重新下载谱面。"],
        [/^This map's video \((.*)\) can't play in browsers\. Only mp4\/webm\/ogv\/mov work\.$/,
            "这张谱面的视频（$1）无法在浏览器中播放，只支持 mp4/webm/ogv/mov。"],
        [/^Sorted among the (\d+) newest matches\. A keyword or filters narrow it down\.$/,
            "已在最新的 $1 个结果中排序。加上关键词或筛选条件可以缩小范围。"],
        [/^Kept in this browser, up to (.+) \(Settings, Beatmaps\)\. When space runs out, those played longest ago are deleted first\.$/,
            "保存在这个浏览器里，最多 $1（可在设置的“谱面”中调整）。空间不够时，会自动删除最久没玩的谱面。"],
        [/^Deleted (\d+) beatmaps?\.$/, "已删除 $1 张谱面。"],
        [/^(\d+) selected, (.+)$/, "已选 $1 张，共 $2"],
        [/^(\d+) selected$/, "已选 $1 张"],
        // Batch download (scripts/batchdownload.js): the count, and the notice
        [/^(?:Downloading|Saving) \d+ of \d+(?:, Saving \d+ of \d+)?(?:, \d+ failed)?$/, function (m) {
            return m.split(", ").map(function (part) {
                return part.replace(/^Downloading (\d+) of (\d+)$/, "正在下载 $1/$2").replace(/^Saving (\d+) of (\d+)$/, "正在保存 $1/$2")
                    .replace(/^(\d+) failed$/, "失败 $1 张");
            }).join("，");
        }],
        [/^Downloaded (\d+) to Local(?:, (\d+) (?:was|were) already there)?(?:, (\d+) failed)?\.$/, function (m, done, already, failed) {
            return "已下载 " + done + " 张到本地" + (already ? "，" + already + " 张本来就在" : "") + (failed ? "，" + failed + " 张失败" : "") + "。";
        }],
        [/^Saved (\d+) \.osz(?:, (\d+) failed)?\.$/, function (m, done, failed) {
            return "已保存 " + done + " 个 .osz" + (failed ? "，" + failed + " 个失败" : "") + "。";
        }],
        [/^(\d+) beatmaps? from imported data (?:is|are) not downloaded yet\.$/, "导入的数据里还有 $1 张谱面没有下载。"],
        [/^Favourites: (\d+) added\.$/, "收藏新增 $1 张。"],
        [/^History: (\d+) plays? added\.$/, "历史记录新增 $1 次游玩。"],
        [/^Local: (\d+) beatmaps? to download again\.$/, "本地有 $1 张谱面待重新下载。"],
        [/^(\d+) plays?$/, "$1 次游玩"],
        [/^(\d+) of (\d+) plays?$/, "显示 $1 条，共 $2 次游玩"],
        [/^(\d+) favourited map\(s\) could not be loaded \(deleted or network error\)\.$/,
            "有 $1 张收藏的谱面无法加载（已删除或网络错误）。"],
        // the tab's title for a view of index.html (scripts/views.js)
        [/^(.+) - WebOsu 3\.0!$/, function (m, view) { return (translateTo("zh", view) || view) + " - WebOsu 3.0!"; }],
        // history timestamps ("#D# #MMM# #hhhh#:#mm#")
        [/^(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2}:\d{2})$/,
            function (m, d, mon, hm) { return MONTHS[mon] + "月" + d + "日 " + hm; }],
    ];

    // Never translated: user content and live readouts
    var SKIP = "[translate=\"no\"], script, style, textarea, .beatmaptitle, .beatmapartist, .beatmapauthor, " +
        ".versionline .version, .beatmap-info .title, .beatmap-info .artist, .beatmap-info .version, " +
        ".download-progress .title, #history-list .play-title, #fps-hud";
    var ATTRS = ["placeholder", "title", "aria-label"];
    var has = Object.prototype.hasOwnProperty;

    function translateTo(target, s) {
        if (target !== "zh" || typeof s !== "string") return null;
        if (!/[A-Za-z.]/.test(s)) return null; // numbers, already Chinese
        var key = s.replace(/\s+/g, " ").trim();
        if (!key) return null;
        if (has.call(ZH, key)) return ZH[key];
        for (var i = 0; i < ZH_RULES.length; ++i) {
            if (ZH_RULES[i][0].test(key)) return key.replace(ZH_RULES[i][0], ZH_RULES[i][1]);
        }
        return null;
    }

    var ASKED = "osulanguage";
    function readPref() {
        var asked = askedFor();
        if (asked) return asked;
        try {
            var s = JSON.parse(window.localStorage.getItem("osugamesettings") || "null");
            if (s && typeof s.language === "string") return s.language;
        } catch (e) { console.debug("language setting not read (blocked storage), automatic then:", e); }
        return "auto";
    }
    // the language the link here asked for, on this page or an earlier one of the visit
    function askedFor() {
        var asked = null;
        try {
            asked = new URLSearchParams(window.location.search).get("lang");
            if (asked !== "en" && asked !== "zh") asked = null;
            if (asked) window.sessionStorage.setItem(ASKED, asked);
            else asked = window.sessionStorage.getItem(ASKED);
        } catch (e) { console.debug("language of the link not kept:", e); }
        return asked;
    }
    // the setting takes over, also when this page is loaded again
    function forgetAsked() {
        try {
            var url = new URL(window.location.href);
            if (url.searchParams.has("lang")) {
                url.searchParams.delete("lang");
                window.history.replaceState(window.history.state, "", url);
            }
            window.sessionStorage.removeItem(ASKED);
        } catch (e) { console.debug("language of the link not forgotten:", e); }
    }
    function resolve(pref) {
        if (pref === "en" || pref === "zh") return pref;
        var nav = "";
        try { nav = (navigator.languages && navigator.languages[0]) || navigator.language || ""; } catch (e) { console.debug("browser language not read:", e); }
        return /^zh\b/i.test(nav) ? "zh" : "en";
    }

    var lang = resolve(readPref());

    function skipped(el) {
        return !!(el && el.nodeType === 1 && el.closest && el.closest(SKIP));
    }
    function doText(node) {
        var cur = node.data;
        var src = (node.__i18nOut !== undefined && cur === node.__i18nOut) ? node.__i18nSrc : cur;
        var out = translateTo(lang, src);
        if (out === null) {
            if (src !== cur) node.data = src; // back to English
            node.__i18nSrc = node.__i18nOut = undefined;
            return;
        }
        node.__i18nSrc = src;
        node.__i18nOut = out;
        if (cur !== out) node.data = out;
    }
    function doAttrs(el) {
        if (!el.hasAttribute) return;
        for (var i = 0; i < ATTRS.length; ++i) {
            var a = ATTRS[i];
            if (!el.hasAttribute(a)) continue;
            var cur = el.getAttribute(a);
            var memo = el.__i18nAttrs && el.__i18nAttrs[a];
            var src = (memo && cur === memo.out) ? memo.src : cur;
            var out = translateTo(lang, src);
            if (out === null) {
                if (src !== cur) el.setAttribute(a, src);
                if (memo) delete el.__i18nAttrs[a];
                continue;
            }
            (el.__i18nAttrs = el.__i18nAttrs || {})[a] = { src: src, out: out };
            if (cur !== out) el.setAttribute(a, out);
        }
        // <input type="button" value="..."> labels
        if (el.tagName === "INPUT" && (el.type === "button" || el.type === "submit") && el.value) {
            var vcur = el.value;
            var vsrc = (el.__i18nValOut !== undefined && vcur === el.__i18nValOut) ? el.__i18nValSrc : vcur;
            var vout = translateTo(lang, vsrc);
            if (vout === null) {
                if (vsrc !== vcur) el.value = vsrc;
                el.__i18nValSrc = el.__i18nValOut = undefined;
            } else {
                el.__i18nValSrc = vsrc;
                el.__i18nValOut = vout;
                if (vcur !== vout) el.value = vout;
            }
        }
    }
    function rejectSkipped(n) {
        return (n.nodeType === 1 && n.matches && n.matches(SKIP)) ? 2 /* FILTER_REJECT */ : 1 /* FILTER_ACCEPT */;
    }
    // Translate (or restore) everything under root.
    function apply(root) {
        if (!root || typeof document === "undefined") return;
        if (root.nodeType === 3) {
            if (!skipped(root.parentNode)) doText(root);
            return;
        }
        if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
        if (root.nodeType === 1) {
            if (skipped(root)) return;
            doAttrs(root);
        }
        var walker = document.createTreeWalker(root, 1 | 4 /* SHOW_ELEMENT | SHOW_TEXT */, { acceptNode: rejectSkipped });
        var n;
        while ((n = walker.nextNode())) {
            if (n.nodeType === 3) doText(n);
            else doAttrs(n);
        }
    }

    var observer = null;
    function onMutations(records) {
        for (var i = 0; i < records.length; ++i) {
            var r = records[i];
            if (r.type === "childList") {
                for (var j = 0; j < r.addedNodes.length; ++j) apply(r.addedNodes[j]);
            } else if (r.type === "attributes") {
                if (!skipped(r.target)) doAttrs(r.target);
            }
        }
    }
    function start() {
        if (observer || typeof MutationObserver === "undefined" || typeof document === "undefined") return;
        observer = new MutationObserver(onMutations);
        observer.observe(document.documentElement, {
            childList: true, subtree: true, attributes: true, attributeFilter: ATTRS,
        });
    }
    function stop() {
        if (observer) observer.disconnect();
        observer = null;
    }
    function markDocument() {
        try { document.documentElement.lang = lang === "zh" ? "zh-CN" : "en"; } catch (e) { console.debug("page language not set:", e); }
    }

    function setLanguage(pref) {
        forgetAsked();
        var next = resolve(pref);
        if (next === lang) return;
        lang = next;
        markDocument();
        if (lang === "zh") start(); else stop();
        apply(document.documentElement); // English: restores the sources
    }

    window.i18n = {
        get lang() { return lang; },
        // translation of s in the current language (s itself if none)
        t: function (s) { var r = translateTo(lang, String(s)); return r === null ? String(s) : r; },
        translateTo: translateTo,
        setLanguage: setLanguage,
        apply: apply,
    };

    if (lang === "zh" && typeof document !== "undefined" && document.documentElement) {
        markDocument();
        start(); // nodes the parser inserts from here on
        var full = function () { apply(document.documentElement); };
        if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", full);
        else full();
    }
})();
