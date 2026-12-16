# 打包说明

`fnos/` 目录包含飞牛 FPK 应用包的打包配置与脚本。

## 打 FPK 包

打包脚本 `fnos/build-fpk.py` 依赖固定的目录结构（`PROJECT` 为脚本上两级，源码白名单在 `PROJECT` 根）。请在完整的项目结构下运行：

```bash
cd <项目根>
python packaging/fnos/build-fpk.py
```

产物为 `dist/romusic.fpk`。打包器 `fnpack.exe` 需自行放置（Windows 用 exe，Linux 用 `fnpack`），或用环境变量 `FNPACK_BIN` 指定。

## 说明

- `manifest`：应用清单（版本、平台、端口等）；`platform = all` 不限制架构
- `wizard/install`：安装向导（须为合法非空 JSON，空数组会导致飞牛安装 10111 错误）
- `cmd/`：安装/卸载/升级回调脚本
- `app/docker/src/`：随包分发的源码，镜像不存在时可就地构建
- FPK 版本无独立后端，通过 `API_TARGET` 反代到 NAS 上已有的 ro 服务

当前发布版本：**v1.0.5**
