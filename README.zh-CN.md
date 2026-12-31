<div align="center">

<img src="icons/logo.png" width="96" alt="">

# WebOsu-3

随时随地，用手机或电脑来一局 osu!

[在线游玩](https://autumnsonsweet.github.io/webosu-3/) | [English](README.md)

[![CI](https://github.com/AutumnSonsweet/webosu-3/actions/workflows/checks.yml/badge.svg)](https://github.com/AutumnSonsweet/webosu-3/actions/workflows/checks.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

<img src="screenshots/gameplay.gif" width="640" alt="WebOsu-3 自动演示 Harumachi Clover (Swing Arrangement) [Extra]，使用 OWC 皮肤">

</div>

## 简介

WebOsu-3 在 [WebOsu-2](https://github.com/WebOsu-2/webosu-2.github.io) 的基础上继续开发，WebOsu-2 则源自 111116 的 [WebOsu](https://github.com/111116/webosu)。WebOsu-2 已于 2026 年 10 月停止维护，原维护者转向了 [wosu!](https://github.com/Mostlime12195/wosu)。

本项目是 [osu!](https://osu.ppy.sh) 的非官方实现，目前只有标准模式，计分和判定与官方客户端会有差异。

## 功能

### 谱面

- 通过 SayoBot 搜索谱面，支持高级筛选，可以按状态、曲风、语言以及星级、AR、OD、CS、HP、时长、BPM 的范围查找
- 下载过的谱面缓存在浏览器中（默认上限 256 MB）
- 批量下载，可以存入缓存，也可以导出为 `.osz` 文件
- 游玩历史记录每一局的评级、Mod、pp 和准确率，支持筛选、排序和一键重玩
- 每个难度都有本地排名：难度列表里显示最佳评级，点一下查看前几名成绩

### 游玩

- 支持鼠标、数位板、键盘和触屏
- 笔记本上可以和 [Pad2Tab](https://github.com/AutumnSonsweet/Pad2Tab) 搭配食用，把触控板变成数位板
- Mod 界面（F1）除了常规 Mod，还可以像 McOsu 一样细调速度和 CS、AR、OD、HP
- 右下角的 PP 计数器显示评级、pp、100、50、Miss 和断滑条次数；按键条显示每个键的次数和 BPM；打击误差条上方显示 UR
- 屏幕左边缘显示 McOsu 式的统计信息，默认为 SS pp、星级、BPM、AR、CS、OD、HP，可在“设置 > 显示”中选择
- 播放谱面自带的打击音效；按住 `` ` `` 快速重试
- 内置 WebOsu 默认皮肤和 [OWC Skin Remake](https://skins.osuck.net/skins/3301)
- 针对性能做了优化

<p align="center"><img src="screenshots/mods-zh.png" width="720" alt="Mod 界面，选中了 DoubleTime 和 Hidden"></p>

### 手机

- 多指触屏玩法参照 osu!droid
- 游玩时屏蔽浏览器的滚动、缩放、长按菜单等手势，避免误触

### 其他

- 中文和英文界面
- 设置、收藏和游玩历史可以导出，方便在设备间进行迁移

## 常见问题

**游戏卡顿怎么办？**

卡顿的那一局结束后，在“设置 > 显示”中生成性能报告，复制后贴到 [Issue](https://github.com/AutumnSonsweet/webosu-3/issues) 里。报告包含浏览器、显卡和帧时间等信息，便于排查。

**谱面加载不出来，或者下载失败？**

谱面来自公共镜像站，可以在“设置 > 谱面”中换一个镜像站。

**松开按键后，游戏仍认为它按着？**

表现为滑条继续跟随、按键计数一直亮着，原因是某个浏览器扩展在游戏收到之前拦下了按键的松开。可以在无痕窗口里玩（扩展默认不在无痕模式下运行，除非你允许过），或者逐个停用扩展找出是哪一个。

**pp 和星级准确吗？**

星级和 pp 由 [osu-pp-standard](https://github.com/dotremilie/osu-pp-standard) 根据 .osu 文件计算。它是 osu!lazer 中 osu!standard 难度与表现代码的 JavaScript 移植（2026 年 7 月版算法），作者称与 osu! 官方代码相差不超过 0.04pp。一局的 pp 仍可能与 osu! 略有出入，因为判定由 WebOsu 自己完成。

## 本地运行

项目是纯静态网站，不需要构建。在仓库根目录启动任意静态文件服务器即可，例如：

```sh
python -m http.server 8000
```

然后访问 http://127.0.0.1:8000/。

## 致谢

- 前身：111116 的 [WebOsu](https://github.com/111116/webosu)，以及 WebOsu-2 的各位贡献者
- 渲染：[PixiJS](https://pixijs.com) v8
- 星级与 pp 计算：[osu-pp-standard](https://github.com/dotremilie/osu-pp-standard)，以及 Kionell 的 [osu-classes](https://github.com/kionell/osu-classes) 和 [osu-parsers](https://github.com/kionell/osu-parsers)（MIT 许可证，见 `scripts/lib/osu-*.LICENSE.txt`）
- 内置皮肤：R1gel 的 [OWC Skin Remake](https://skins.osuck.net/skins/3301)，仿照 osu! 世界杯比赛皮肤制作（见 [skins/README.md](skins/README.md)）
- 谱面镜像：SayoBot、Mino（catboy.best）、NeriNyan
- 演示谱面：Will Stetson - Harumachi Clover (Swing Arrangement)，谱师 Le Mirai

## 许可证

代码以 [MIT 许可证](LICENSE) 发布。部分素材的版权归 [ppy](https://github.com/ppy/) 及其他作者所有，再次使用前请确认其授权。
