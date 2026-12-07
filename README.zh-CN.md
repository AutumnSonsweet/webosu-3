<div align="center">

<img src="icons/icon-192.png" width="88" alt="">

# WebOsu 3

在浏览器里玩 osu! 标准模式。电脑、手机都能玩，不用安装。

**[开始游戏](https://autumnsonsweet.github.io/webosu-3/)** · [English](README.md) · 简体中文

[![CI](https://github.com/AutumnSonsweet/webosu-3/actions/workflows/js-syntax.yml/badge.svg)](https://github.com/AutumnSonsweet/webosu-3/actions/workflows/js-syntax.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

<img src="screenshots/gameplay.gif" width="640" alt="WebOsu 3 自动演示 Harumachi Clover (Swing Arrangement) [Extra]，使用 OWC 皮肤">

</div>

WebOsu 3 是 [osu!](https://osu.ppy.sh) 标准模式的非官方网页版，在 [WebOsu-2](https://github.com/WebOsu-2/webosu-2.github.io) 的基础上继续开发。WebOsu-2 本身基于[最早的 WebOsu](https://github.com/111116/webosu)，它的维护者在 2026 年 10 月转去做 [wosu!](https://github.com/Mostlime12195/wosu) 了。

目前只有标准模式，计分和判定与官方客户端不完全一样。

## 功能

**找谱面**

- 看最新、热门谱面，或者按标题、艺术家、谱师、标签、来源搜索。可以按上架状态、曲风、语言筛选，也可以限定星级、AR、OD、CS、HP、时长和 BPM 的范围。搜索条件写在地址栏里，能直接存成书签。
- 下载过的谱面留在浏览器里（默认最多 256 MB），下次打开不用再下。空间不够时，先删最久没玩的。
- 批量下载：勾选几张谱面，存进浏览器，或者另存为 `.osz` 文件。
- 每一局都记在“历史”里，有评级、Mod、各档判定数、pp 和准确率。可以排序、筛选，也能直接再玩一次。

**游玩**

- 鼠标、数位板、键盘、触屏都能玩。另有高精度鼠标模式，直接读鼠标的原始移动，相当于 osu! 的 Raw Input。
- Mod 界面（F1）：常用 Mod 之外，还能把速度调到 0.5 到 2 倍，自己设定 CS、AR、OD、HP。
- 游玩时左边显示实时 pp、星级、UR 等数据（和 McOsu 一样），右边有按键计数，底部有打击误差条。
- 两套皮肤：WebOsu 默认皮肤和 [OWC Skin Remake](https://skins.osuck.net/skins/3301)。

<p align="center"><img src="screenshots/mods-zh.png" width="720" alt="Mod 界面，选中了 DoubleTime 和 Hidden"></p>

**手机上**

- 触屏玩法参照 osu!droid，每根手指都是一个光标。一只手按在物件上，另一只手点哪里都能打；也可以两根手指轮流直接点物件。
- 点开谱面会自动全屏并横过来（浏览器允许的话）。
- 想让返回键只暂停，要先安装成应用，见[常见问题](#常见问题)。

**其他**

- 中文、英文界面。
- 设置、收藏和游玩历史可以导出成文件，换了设备再导入。
- 性能报告（设置 > 显示），排查卡顿用。

## 常见问题

**按返回键会退出全屏，而不是暂停。**
浏览器全屏时，安卓的返回键和边缘返回手势归浏览器管，网页拦不下来。谱面会跟着暂停，点一下暂停菜单就回到全屏。想让返回键只暂停，就在浏览器菜单里选“安装应用”或“添加到主屏幕”，以后从桌面图标打开。

**三根手指同时按下，所有手指都没反应了。**
这是手机系统的三指手势，多半是三指截屏，vivo、小米等手机都有。系统在浏览器之前就把触摸拿走了，游戏没法阻止。到系统设置里关掉就好，一般搜“三指”就能找到。

**游戏卡顿。**
卡顿的那一局结束后，打开“设置 > 显示 > 性能报告”，把报告复制下来贴到 [Issue](https://github.com/AutumnSonsweet/webosu-3/issues) 里。报告里有浏览器、显卡、帧时间，还有谱面每次暂停的原因。

**谱面加载不出来，或者下载失败。**
谱面来自公共镜像站，在“设置 > 谱面”里换一个试试。

**pp 和星级是官方的数值吗？**
不是，是用 wosu! 移植的 osu! 难度和表现公式估算出来的，和官网可能有一点出入。

## 本地运行

网站全是静态文件，不用构建。在仓库根目录随便起一个 Web 服务器：

```sh
python -m http.server 8000
```

然后打开 http://127.0.0.1:8000/。

## 开发

```sh
node tests/run.js                     # 测试，只要 Node.js，不用装依赖
npx -p typescript@5.9.3 tsc -p .      # 类型检查，只查带 // @ts-check 的文件
```

有三个游戏测试要用到测试谱面的歌曲，它不在仓库里。放到 `tests/fixtures/map1/audio.mp3` 就能跑，没有的话会跳过。

每次推送到 `master`，CI 会跑测试、类型检查、语法检查和压缩检查，再把压缩后的文件发布到 `gh-pages` 分支，网站由这个分支提供。

## 致谢

- [WebOsu](https://github.com/111116/webosu) 的作者 111116，以及 WebOsu-2 的各位贡献者。
- 渲染用的是 [PixiJS](https://pixijs.com) v8。
- [OWC Skin Remake](https://skins.osuck.net/skins/3301)，作者 R1gel，仿照 osu! 世界杯的比赛皮肤制作（见 [skins/README.md](skins/README.md)）。
- 星级和 pp 计算来自 [wosu!](https://github.com/Mostlime12195/wosu)（MIT 许可，见 `scripts/pp/LICENSE-wosu.txt`）。
- 设置里列出的各个谱面镜像站。
- 演示动图里的谱面是 Will Stetson 的 Harumachi Clover (Swing Arrangement)，谱师 Le Mirai。

## 许可

代码使用 [MIT 许可](LICENSE)。部分媒体文件的版权属于 [ppy](https://github.com/ppy/) 和其他作者，复用前请先确认各自的许可。
