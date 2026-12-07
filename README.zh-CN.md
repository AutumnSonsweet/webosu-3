<div align="center">

<img src="icons/logo.png" width="96" alt="">

# WebOsu 3

网页版 osu!（标准模式）

[在线游玩](https://autumnsonsweet.github.io/webosu-3/) | [English](README.md)

[![CI](https://github.com/AutumnSonsweet/webosu-3/actions/workflows/js-syntax.yml/badge.svg)](https://github.com/AutumnSonsweet/webosu-3/actions/workflows/js-syntax.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

<img src="screenshots/gameplay.gif" width="640" alt="WebOsu 3 自动演示 Harumachi Clover (Swing Arrangement) [Extra]，使用 OWC 皮肤">

</div>

## 简介

WebOsu 3 在 [WebOsu-2](https://github.com/WebOsu-2/webosu-2.github.io) 的基础上继续开发，WebOsu-2 则源自 111116 的 [WebOsu](https://github.com/111116/webosu)。WebOsu-2 已于 2026 年 10 月停止维护，原维护者转向了 [wosu!](https://github.com/Mostlime12195/wosu)。

本项目是 [osu!](https://osu.ppy.sh) 的非官方实现，目前只有标准模式，计分和判定与官方客户端会有差异。

## 功能

### 谱面

- 通过 SayoBot 搜索谱面，支持高级筛选，可以按状态、曲风、语言以及星级、AR、OD、CS、HP、时长、BPM 的范围查找。搜索条件保存在网址里，可以直接收藏
- 下载过的谱面缓存在浏览器中（默认上限 256 MB），再次打开不用重新下载
- 批量下载，可以存入缓存，也可以导出为 `.osz` 文件
- 游玩历史记录每一局的评级、Mod、pp 和准确率，支持筛选、排序和一键重玩

### 游玩

- 支持鼠标、数位板、键盘和触屏
- Mod 界面（F1）除了常规 Mod，还可以像 McOsu 一样细调速度和 CS、AR、OD、HP
- 游玩时显示实时 pp、星级、UR 等数据，以及按键计数和打击误差条
- 内置 WebOsu 默认皮肤和 [OWC Skin Remake](https://skins.osuck.net/skins/3301)
- 针对性能做了优化：物件按需创建、用完即回收；点击按事件发生的时间判定，滑条音效跟着音乐时钟走，掉帧时也不会错位

<p align="center"><img src="screenshots/mods-zh.png" width="720" alt="Mod 界面，选中了 DoubleTime 和 Hidden"></p>

### 手机

- 触屏玩法参照 osu!droid，每根手指都是独立的光标，可以一只手按住物件、另一只手在任意位置点击
- 游玩时屏蔽浏览器的滚动、缩放、长按菜单等手势，避免误触

### 其他

- 中文和英文界面
- 设置、收藏和游玩历史可以导出，方便换设备

## 常见问题

**游戏卡顿怎么办？**

卡顿的那一局结束后，在“设置 > 显示”中生成性能报告，复制后贴到 [Issue](https://github.com/AutumnSonsweet/webosu-3/issues) 里。报告包含浏览器、显卡和帧时间等信息，便于排查。

**谱面加载不出来，或者下载失败？**

谱面来自公共镜像站，可以在“设置 > 谱面”中换一个镜像站。

**pp 和星级准确吗？**

星级和 pp 由 wosu! 移植的 osu! 难度与表现公式计算，是估算值，和官网可能略有出入。

## 本地运行

项目是纯静态网站，不需要构建。在仓库根目录启动任意静态文件服务器即可，例如：

```sh
python -m http.server 8000
```

然后访问 http://127.0.0.1:8000/。

## 开发

```sh
node tests/run.js                  # 运行测试，只需要 Node.js
npx -p typescript@5.9.3 tsc -p .   # 类型检查
```

推送到 `master` 后，GitHub Actions 会运行测试和检查，并把压缩后的文件发布到 `gh-pages` 分支。

## 致谢

- 前身：111116 的 [WebOsu](https://github.com/111116/webosu)，以及 WebOsu-2 的各位贡献者
- 渲染：[PixiJS](https://pixijs.com) v8
- 星级与 pp 计算：[wosu!](https://github.com/Mostlime12195/wosu)（MIT 许可证，见 `scripts/pp/LICENSE-wosu.txt`）
- 内置皮肤：R1gel 的 [OWC Skin Remake](https://skins.osuck.net/skins/3301)，仿照 osu! 世界杯比赛皮肤制作（见 [skins/README.md](skins/README.md)）
- 谱面镜像：SayoBot、Mino（catboy.best）、NeriNyan
- 演示谱面：Will Stetson - Harumachi Clover (Swing Arrangement)，谱师 Le Mirai

## 许可证

代码以 [MIT 许可证](LICENSE) 发布。部分素材的版权归 [ppy](https://github.com/ppy/) 及其他作者所有，再次使用前请确认其授权。
