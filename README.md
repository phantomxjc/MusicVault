# 音藏 MusicVault

> 给飞牛音乐补上「网络下载」这一块 —— 一个跑在 NAS 上的自建音乐搜索下载器。

飞牛音乐能听歌，但没有从网上直接下载的功能。音藏负责「把歌弄下来」，飞牛音乐负责「听歌」，两边配合着用：在音藏里搜歌、选音质、下载，文件自动落到飞牛音乐曲库，飞牛音乐扫一遍就能听到。

## 特性

- 多平台聚合搜索，支持 FLAC 无损 / Hi-Res 母带 / 320K / 128K
- 音源自带：兼容 LX Music 生态，支持上传 `.js`、URL 导入、批量导入、一键删除
- 音源健康检测：绿字正常、红字失效，悬停看失败原因
- 下载管理：实时进度、完成弹窗、角标提醒
- 三种入口共用一套后端：飞牛 FPK / 手机 PWA / Windows 客户端
- 前端源码级改版，含「关于作者」页

## 目录结构

```
web/                  前端 UI（音藏改版）
server/src/           后端 TS 源码（Fastify）
packaging/            打包脚本（见 ro-music-ui 仓库）
music-sources/        音源说明与导出脚本
README.upstream.md    上游 ro 项目的完整文档
```

上游项目：[ro-music](https://github.com/hereisderek/ro-music)，本仓库在其基础上做前端改版与功能增强。

## 快速开始

### 已有 ro 服务

把 `web/` 挂载覆盖到 ro 容器的 `/app/web`：

```yaml
volumes:
  - /vol3/1000/RO/web:/app/web:ro
  - /vol3/1000/影音/NAS音乐:/app/data/downloads:rw
```

重启容器后打开 `http://<NAS IP>:23330`。

### FPK 安装

1. 从 Releases 下载 `音藏_MusicVault_v1.0.5.fpk`
2. 飞牛应用中心 → 设置 → 手动安装应用 → 选中文件
3. 装好后桌面出现图标，点开即用

> FPK 版是 UI 壳，通过 `API_TARGET` 反代到 NAS 上已有的 ro 服务，需保持原 ro 容器运行。

### Windows 客户端

下载 Releases 里的 `音藏MusicVault.exe`，同目录 `config.json` 里把地址改成自己的 NAS IP。

## 配合飞牛音乐

1. 音藏「音源」页导入几个可用音源
2. 「搜索」页搜歌、选音质、下载
3. 文件自动落到飞牛音乐库，在飞牛音乐里「重新扫描」即可

## 音源

音源决定能从哪些平台搜到歌。`music-sources/` 提供当前所用音源清单与导出脚本。实际音源文件来自公开的 LX Music 音源生态，导入什么、保留什么由你决定。判断音源是否可用，以真实下载测试为准（健康检测偶尔误报）。

## 关于作者

**软件推手** · 一个爱折腾 NAS 的自建玩家。

- 公众号：软件推手
- GitHub：[@phantomxjc](https://github.com/phantomxjc)
- 博客：https://xjc.ccwu.cc

自己先用，好用再给别人。这类自建小工具还有 MailClientWeb、星尘邮件 StardustMail、aurora-blog 等。
