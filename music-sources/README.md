# 音源说明 Music Sources

音源决定音藏能从哪些平台搜到歌。音藏兼容 [LX Music](https://github.com/lyswhut/lx-music-desktop) 生态的音源脚本（`.js`）。

## 当前使用的音源

| ID | 名称 | 说明 |
|----|------|------|
| `fish` | fish_music | 综合音乐源 |
| `helloworld` | HelloWorld | 多平台聚合 |
| `jiexiang` | 杰翔聚合音源 | 多平台聚合 |
| `qdy` | 全豆要聚合音源 | 多平台聚合 |
| `qingliang` | 轻量音源 | 四平台多源并行 |
| `xinglan` | 星澜聚合音源 StellarWave | 多平台聚合 |

## 如何导入

在音藏「音源」页：

- **上传**：选本地 `.js` 文件
- **URL 导入**：粘贴音源 JS 链接（GitHub 链接建议走 `gh-proxy.org` 加速）
- **批量导入**：文本框一行一个链接，逐个导入

导入立即生效，无需重启。

## 如何导出自己 NAS 上的音源

音源文件存放在 ro 的数据目录 `data/sources/`。在 NAS 上执行 `export_sources.sh`，会把所有 `.js` 拷到当前目录的 `exported/` 下，方便备份或迁移。

```bash
bash export_sources.sh
```

## 音源健康

「我的」页有「批量测试」，绿字正常、红字失效。注意健康检测偶尔误报（防盗链会导致假红），判断音源是否可用，以真实下载一首歌为准。

## 免责声明

音源脚本来自公开社区，版权归各自作者所有，本项目不内置、不分发第三方音源代码，仅提供导入与管理能力。请遵守当地法律法规，仅用于个人学习与合法用途。
