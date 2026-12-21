#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
自包含一体化 FPK 构建（含试听后端 + 内置基础镜像 + 安装免责声明）。
- FPK 外壳(cmd/config/wizard/ICON/manifest)取自已验证可安装的 v1.1.0 包
- 基础镜像 ro-music:latest 以 ro-base.tar.gz 内置于 app/docker/，安装时 docker load，不再依赖本地镜像或联网
- app 一体化镜像：ro 后端(含试听 dist) + UI 反代(8091) 同容器
- 向导第一步为免责声明：Tips 文案 + Checkbox 强制勾选
"""
import os, re, shutil, subprocess, tarfile

BASE = r"H:\workbuddy_workspace\2026-11-20-09-59-35\ro-music-ui\packaging\fnos"
UIROOT = r"H:\workbuddy_workspace\2026-11-20-09-59-35\ro-music-ui"
SERVER = r"H:\workbuddy_workspace\2026-11-20-09-59-35\ro-source\server"
SHELL_FPK = os.path.join(UIROOT, "dist", "romusic.fpk")
SRC = os.path.join(BASE, "integrated_v126")
FNPACK = os.path.join(BASE, "fnpack.exe")
IMAGE = "romusic:1.2.6"
VERSION = "1.2.6"
BASE_IMAGE_GZ = r"H:\workbuddy_workspace\2026-11-20-09-59-35\output\音藏交付包\镜像源\ro-music-base.tar.gz"


def lf(b):
    return b.replace(b"\r\n", b"\n").replace(b"\r", b"\n")


def put(rel, data, binary=False):
    """写入 staging 文件。文本做 LF 归一化（shell 脚本需要），二进制原样写入。"""
    p = os.path.join(SRC, rel.replace("/", os.sep))
    os.makedirs(os.path.dirname(p), exist_ok=True)
    if isinstance(data, str):
        data = data.encode("utf-8")
    if not binary:
        data = lf(data)
    with open(p, "wb") as f:
        f.write(data)


if os.path.exists(SRC):
    shutil.rmtree(SRC)
os.makedirs(SRC)

# ---------- 1. FPK 外壳 ----------
with tarfile.open(SHELL_FPK, "r:gz") as t:
    shell = {m.name: t.extractfile(m).read() for m in t.getmembers() if m.isfile()}

for n in ["cmd/config_callback", "cmd/config_init", "cmd/install_callback",
          "cmd/install_init", "cmd/main", "cmd/uninstall_callback",
          "cmd/uninstall_init", "cmd/upgrade_callback", "cmd/upgrade_init"]:
    s = shell[n].decode("utf-8")
    s = re.sub(r"romusic:1\.\d+\.\d+", IMAGE, s)
    put(n, s)

# ---- 自包含 install_callback：优先 load 内置镜像，无网络依赖 ----
install_cb = r"""#!/bin/bash
# 音藏 MusicVault —— 安装完成后执行（自包含版）
# 内置 ro-music 基础镜像 tar.gz，安装时离线 load，不再依赖本地已有镜像或联网拉取。
# 构建失败不阻断安装（写日志），用户可 SSH 手动补构建。

FILE_PATH="${TRIM_APPDEST}/docker/docker-compose.yaml"
BASE_TAR="${TRIM_APPDEST}/docker/ro-base.tar.gz"
BASE_TAG="ro-base:local"
IMAGE="romusic:1.2.6"

LOG_DIR="${TRIM_PKGVAR}"
[ -d "$LOG_DIR" ] || LOG_DIR="/tmp"
LOG_FILE="${LOG_DIR}/build.log"
log () { echo "[$(date +'%Y-%m-%d %H:%M:%S')] $*" >> "$LOG_FILE"; }

compose_cmd () {
    if docker compose version >/dev/null 2>&1; then
        docker compose "$@"
    elif command -v docker-compose >/dev/null 2>&1; then
        docker-compose "$@"
    else
        return 127
    fi
}

log "===== install_callback 开始（音藏 MusicVault 自包含版 v1.2.6）====="
log "作者：软件推手（phantomxjc）；更新请关注微信公众号「软件推手」"
log "免责声明：本应用仅供个人学习与研究使用；音源由使用者自行导入，作者不提供任何音源内容，不对音源合法性负责；下载内容的版权归原权利方所有，请在24小时内删除并支持正版；使用者须遵守所在地区法律法规，因使用产生的任何责任由使用者自行承担。"

# 用户向导设置的存储路径：预先建目录并放开权限，同时写入 .env（双通道，确保 compose 一定拿到）
ENV_FILE="${TRIM_APPDEST}/docker/.env"
DL_DIR="${MV_DOWNLOAD_DIR:-/var/apps/romusic/shares/romusic/data/downloads}"
PV_DIR="${MV_PREVIEW_DIR:-/var/apps/romusic/shares/romusic/data/preview}"
for D in "$DL_DIR" "$PV_DIR"; do
    case "$D" in /*) mkdir -p "$D" && chmod -R 777 "$D" >> "$LOG_FILE" 2>&1 && log "存储目录就绪：$D" ;; *) log "跳过非绝对路径：$D" ;; esac
done
{
    echo "MV_DOWNLOAD_DIR=$DL_DIR"
    echo "MV_PREVIEW_DIR=$PV_DIR"
} > "$ENV_FILE" 2>/dev/null && log "向导路径已写入 $ENV_FILE"

if [ ! -f "$FILE_PATH" ]; then
    log "找不到 compose 文件（$FILE_PATH），跳过镜像构建"
    exit 0
fi
if ! command -v docker >/dev/null 2>&1; then
    log "docker 命令不可用，跳过镜像构建"
    exit 0
fi

# 1) 离线载入内置基础镜像（自包含核心）
if [ -f "$BASE_TAR" ]; then
    if docker image inspect "$BASE_TAG" >/dev/null 2>&1; then
        log "基础 tag $BASE_TAG 已存在，跳过 load"
    else
        log "从内置 ro-base.tar.gz 离线载入基础镜像（约300MB，稍候）..."
        if gzip -dc "$BASE_TAR" | docker load >> "$LOG_FILE" 2>&1; then
            log "内置镜像载入成功"
            # docker load 载入的是原 tag a914599611/ro-music:latest，标记为构建用 tag
            if docker image inspect a914599611/ro-music:latest >/dev/null 2>&1; then
                docker tag a914599611/ro-music:latest "$BASE_TAG" >> "$LOG_FILE" 2>&1
            fi
        else
            log "内置镜像载入失败，尝试兜底方案"
        fi
    fi
fi

# 2) 兜底：本地已有镜像则 tag；否则联网 pull（正常情况不会走到）
if ! docker image inspect "$BASE_TAG" >/dev/null 2>&1; then
    if docker image inspect a914599611/ro-music:latest >/dev/null 2>&1; then
        log "本地已有 a914599611/ro-music:latest，标记为 $BASE_TAG"
        docker tag a914599611/ro-music:latest "$BASE_TAG" >> "$LOG_FILE" 2>&1
    else
        log "内置与本地镜像均不可用，尝试联网拉取"
        docker pull a914599611/ro-music:latest >> "$LOG_FILE" 2>&1 \
            && docker tag a914599611/ro-music:latest "$BASE_TAG" >> "$LOG_FILE" 2>&1 \
            || log "拉取失败：离线内置镜像也未载入，构建可能无法完成"
    fi
fi

# 3) 构建一体化镜像
if docker image inspect "$IMAGE" >/dev/null 2>&1; then
    log "镜像 $IMAGE 已存在，无需重建"
else
    log "构建一体化镜像 $IMAGE ..."
    if compose_cmd -f "$FILE_PATH" build >> "$LOG_FILE" 2>&1; then
        log "一体化镜像构建成功"
    else
        log "镜像构建失败。可在飞牛 SSH 手动重试："
        log "  docker compose -f $FILE_PATH build"
        if [ -n "${TRIM_TEMP_LOGFILE}" ]; then
            echo "镜像构建未完成，应用中心首次启动时会自动重试。详见 $LOG_FILE" > "${TRIM_TEMP_LOGFILE}"
        fi
    fi
fi

log "===== install_callback 结束 ====="
exit 0
"""
put("cmd/install_callback", install_cb)

# ---- 自包含 upgrade_callback：升级时同样优先 load 内置镜像（修复 v1.2.0 更新失败）----
upgrade_cb = r"""#!/bin/bash
# 音藏 MusicVault —— 升级完成后执行（自包含版）
# 与 install_callback 一致：优先 load 内置基础镜像，离线构建新镜像，不联网 pull。

FILE_PATH="${TRIM_APPDEST}/docker/docker-compose.yaml"
BASE_TAR="${TRIM_APPDEST}/docker/ro-base.tar.gz"
BASE_TAG="ro-base:local"
IMAGE="romusic:1.2.6"

LOG_DIR="${TRIM_PKGVAR}"
[ -d "$LOG_DIR" ] || LOG_DIR="/tmp"
LOG_FILE="${LOG_DIR}/build.log"
log () { echo "[$(date +'%Y-%m-%d %H:%M:%S')] $*" >> "$LOG_FILE"; }

compose_cmd () {
    if docker compose version >/dev/null 2>&1; then
        docker compose "$@"
    elif command -v docker-compose >/dev/null 2>&1; then
        docker-compose "$@"
    else
        return 127
    fi
}

log "===== upgrade_callback 开始（音藏 MusicVault v1.2.6 自包含升级）====="

# 升级同样尊重用户向导设置的存储路径，并写回 .env；留空则沿用当前值
ENV_FILE="${TRIM_APPDEST}/docker/.env"
OLD_DL=$(grep -E '^MV_DOWNLOAD_DIR=' "$ENV_FILE" 2>/dev/null | tail -1 | cut -d= -f2-)
OLD_PV=$(grep -E '^MV_PREVIEW_DIR=' "$ENV_FILE" 2>/dev/null | tail -1 | cut -d= -f2-)
DL_DIR="${MV_DOWNLOAD_DIR:-${OLD_DL:-/var/apps/romusic/shares/romusic/data/downloads}}"
PV_DIR="${MV_PREVIEW_DIR:-${OLD_PV:-/var/apps/romusic/shares/romusic/data/preview}}"
for D in "$DL_DIR" "$PV_DIR"; do
    case "$D" in /*) mkdir -p "$D" && chmod -R 777 "$D" >> "$LOG_FILE" 2>&1 && log "存储目录就绪：$D" ;; *) log "跳过非绝对路径：$D" ;; esac
done
{
    echo "MV_DOWNLOAD_DIR=$DL_DIR"
    echo "MV_PREVIEW_DIR=$PV_DIR"
} > "$ENV_FILE" 2>/dev/null && log "向导路径已写入 $ENV_FILE"

if [ ! -f "$FILE_PATH" ]; then
    log "找不到 compose 文件（$FILE_PATH），跳过镜像构建"
    exit 0
fi
if ! command -v docker >/dev/null 2>&1; then
    log "docker 命令不可用，跳过镜像构建"
    exit 0
fi

# 1) 离线载入内置基础镜像（升级同样自包含，绝不联网 pull）
if [ -f "$BASE_TAR" ]; then
    if docker image inspect "$BASE_TAG" >/dev/null 2>&1; then
        log "基础 tag $BASE_TAG 已存在，跳过 load"
    else
        log "从内置 ro-base.tar.gz 离线载入基础镜像（约300MB，稍候）..."
        if gzip -dc "$BASE_TAR" | docker load >> "$LOG_FILE" 2>&1; then
            log "内置镜像载入成功"
            if docker image inspect a914599611/ro-music:latest >/dev/null 2>&1; then
                docker tag a914599611/ro-music:latest "$BASE_TAG" >> "$LOG_FILE" 2>&1
            fi
        else
            log "内置镜像载入失败，尝试兜底方案"
        fi
    fi
fi

# 2) 兜底：本地已有镜像则 tag
if ! docker image inspect "$BASE_TAG" >/dev/null 2>&1; then
    if docker image inspect a914599611/ro-music:latest >/dev/null 2>&1; then
        log "本地已有 a914599611/ro-music:latest，标记为 $BASE_TAG"
        docker tag a914599611/ro-music:latest "$BASE_TAG" >> "$LOG_FILE" 2>&1
    else
        log "警告：基础镜像不可用，构建可能失败（本包内置镜像应已覆盖此情况）"
    fi
fi

# 3) 升级到新镜像 tag，必须重新构建
log "构建升级镜像 $IMAGE ..."
if compose_cmd -f "$FILE_PATH" build >> "$LOG_FILE" 2>&1; then
    log "升级镜像构建成功"
else
    log "升级镜像构建失败。可 SSH 手动重试：docker compose -f $FILE_PATH build"
    if [ -n "${TRIM_TEMP_LOGFILE}" ]; then
        echo "镜像构建未完成，详见 $LOG_FILE" > "${TRIM_TEMP_LOGFILE}"
    fi
fi

log "===== upgrade_callback 结束 ====="
exit 0
"""
put("cmd/upgrade_callback", upgrade_cb)
for n in ["ICON.PNG", "ICON_256.PNG"]:
    put(n, shell[n], binary=True)   # 二进制不 LF
for n in ["config/privilege", "config/resource"]:
    put(n, shell[n].decode("utf-8"))
import json
# 免责声明向导：Tips 文案 + Checkbox 强制勾选（飞牛向导支持 text/password/radio/checkbox/select/switch/tips）
disclaimer_text = (
    "<b>音藏 MusicVault · 安装前须知</b><br><br>"
    "1. 本应用仅供个人学习与研究使用，请勿用于任何商业用途。<br>"
    "2. 应用本身不含任何音源；音源需由您自行导入，作者不提供也不分发任何音源内容，不对音源的合法性与可用性负责。<br>"
    "3. 通过本应用获取的音乐，其版权归原权利方所有；请在 24 小时内删除，并支持正版。<br>"
    "4. 使用者须遵守所在地区的法律法规；因使用本应用产生的任何责任，由使用者自行承担。<br>"
    "5. 本应用为自包含离线包，内置基础镜像，安装/升级时会离线载入并构建（约 1-3 分钟，请耐心等待）。<br><br>"
    "<b>继续即表示您已阅读并同意以上条款。</b>"
)


def disclaimer_step():
    return {
        "stepTitle": "免责声明",
        "items": [
            {
                "type": "tips",
                "field": "disclaimer_tips",
                "label": "",
                "helpText": disclaimer_text,
                "rules": [],
                "options": [],
                "initValue": ""
            },
            {
                "type": "checkbox",
                "field": "disclaimer_agree",
                "label": "我已阅读并同意上述免责声明",
                "helpText": "",
                "rules": [{"required": True, "message": "请先勾选同意免责声明"}],
                "options": [{"label": "同意", "value": "yes"}],
                "initValue": ""
            }
        ]
    }


def storage_step(with_defaults=False):
    return {
        "stepTitle": "存储路径（可选）",
        "items": [
            {
                "type": "text",
                "field": "MV_DOWNLOAD_DIR",
                "label": "下载文件保存目录（NAS 上的绝对路径）；留空保持当前设置。",
                "helpText": "示例：/vol3/1000/影音/NAS音乐",
                "rules": [],
                "options": [],
                "initValue": "/var/apps/romusic/shares/romusic/data/downloads" if with_defaults else ""
            },
            {
                "type": "text",
                "field": "MV_PREVIEW_DIR",
                "label": "试听缓存目录（NAS 上的绝对路径，1 小时后自动清理）；留空保持当前设置。",
                "helpText": "试听文件会按最后修改时间每小时自动清理，不会混入正式曲库。",
                "rules": [],
                "options": [],
                "initValue": "/var/apps/romusic/shares/romusic/data/preview" if with_defaults else ""
            }
        ]
    }


# 三个入口都要有向导：全新安装 / 更新 / 应用设置。
# 飞牛 install.info 读 wizard/install，update.info 读 wizard/upgrade，设置页读 wizard/config；
# v1.2.5 只写了 install，所以已装应用点“更新”时看不到任何步骤。
put("wizard/install", json.dumps([disclaimer_step(), storage_step(with_defaults=True)], ensure_ascii=False, indent=4))
put("wizard/upgrade", json.dumps([disclaimer_step(), storage_step()], ensure_ascii=False, indent=4))
put("wizard/config", json.dumps([storage_step()], ensure_ascii=False, indent=4))

# 设置页保存后要把路径写进 .env 并建目录；飞牛随后会重建容器使挂载生效
config_cb = r"""#!/bin/bash
# 音藏 MusicVault —— 应用设置保存后执行（v1.2.6）
LOG_DIR="${TRIM_PKGVAR}"
[ -d "$LOG_DIR" ] || LOG_DIR="/tmp"
LOG_FILE="${LOG_DIR}/build.log"
log () { echo "[$(date +'%Y-%m-%d %H:%M:%S')] $*" >> "$LOG_FILE"; }

ENV_FILE="${TRIM_APPDEST}/docker/.env"
OLD_DL=$(grep -E '^MV_DOWNLOAD_DIR=' "$ENV_FILE" 2>/dev/null | tail -1 | cut -d= -f2-)
OLD_PV=$(grep -E '^MV_PREVIEW_DIR=' "$ENV_FILE" 2>/dev/null | tail -1 | cut -d= -f2-)
DL_DIR="${MV_DOWNLOAD_DIR:-${OLD_DL:-/var/apps/romusic/shares/romusic/data/downloads}}"
PV_DIR="${MV_PREVIEW_DIR:-${OLD_PV:-/var/apps/romusic/shares/romusic/data/preview}}"

log "===== config_callback：保存应用设置 ====="
for D in "$DL_DIR" "$PV_DIR"; do
    case "$D" in /*) mkdir -p "$D" && chmod -R 777 "$D" >> "$LOG_FILE" 2>&1 && log "存储目录就绪：$D" ;; *) log "跳过非绝对路径：$D" ;; esac
done
{
    echo "MV_DOWNLOAD_DIR=$DL_DIR"
    echo "MV_PREVIEW_DIR=$PV_DIR"
} > "$ENV_FILE" 2>/dev/null && log "向导路径已写入 $ENV_FILE（容器将重建使挂载生效）"
exit 0
"""
put("cmd/config_callback", config_cb)

mf = shell["manifest"].decode("utf-8")
mf = re.sub(r"version\s*=.*", f"version               = {VERSION}", mf)
mf = re.sub(r"platform\s*=.*", "platform              = all", mf)
mf = re.sub(r"os_min_version\s*=.*\n", "", mf)
mf = re.sub(r"checksum\s*=.*\n", "", mf)
mf = re.sub(r"desc\s*=.*", "desc                  = 音藏 MusicVault · 自包含离线版（内置基础镜像+试听），卸载原版亦可独立安装。作者：软件推手", mf)
mf = re.sub(r"changelog\s*=.*", "changelog             = v1.2.6 修复更新/设置流程缺少向导的问题：免责声明与下载/试听路径设置在安装、升级、应用设置里都会显示；继承v1.2.5全部改进", mf)
put("manifest", mf)

# ---------- 2. app 一体化 ----------
start_sh = r"""#!/bin/bash
set -m
RO_PORT="${RO_SERVER_PORT:-23330}"
UI_PORT="${UI_PORT:-8091}"
mkdir -p /app/data/preview /app/data/downloads /app/data/sources /app/data/db
echo "[MusicVault] 启动后端 :$RO_PORT"
cd /app/server && node dist/index.js &
RO_PID=$!
echo "[MusicVault] 启动 UI :$UI_PORT (反代 127.0.0.1:$RO_PORT)"
cd /app/ui && API_TARGET="http://127.0.0.1:$RO_PORT" UI_PORT="$UI_PORT" node server.js &
UI_PID=$!
while true; do
    if ! kill -0 "$RO_PID" 2>/dev/null; then
        echo "[MusicVault] 后端退出，重启"
        cd /app/server && node dist/index.js & RO_PID=$!
    fi
    if ! kill -0 "$UI_PID" 2>/dev/null; then
        echo "[MusicVault] UI 退出，重启"
        cd /app/ui && API_TARGET="http://127.0.0.1:$RO_PORT" UI_PORT="$UI_PORT" node server.js & UI_PID=$!
    fi
    sleep 5
done
"""
put("app/docker/start.sh", start_sh)

dockerfile = f"""FROM a914599611/ro-music:latest
ENV RO_SERVER_HOST=0.0.0.0 RO_SERVER_PORT=23330 UI_PORT=8091 TZ=Asia/Shanghai
COPY server-dist/ /app/server/dist/
COPY config.yaml /app/config.yaml
COPY src/ /app/ui/
COPY start.sh /app/start.sh
RUN chmod +x /app/start.sh && mkdir -p /app/data/preview /app/data/downloads /app/data/sources /app/data/db
EXPOSE 8091 23330
CMD ["/app/start.sh"]
"""
put("app/docker/Dockerfile", dockerfile)

compose = f"""services:
  romusic:
    container_name: romusic
    image: {IMAGE}
    build:
      context: .
      dockerfile: Dockerfile
    restart: unless-stopped
    ports:
      - "8091:8091"
    environment:
      TZ: Asia/Shanghai
      RO_SERVER_HOST: 0.0.0.0
      RO_SERVER_PORT: "23330"
      RO_DB_DIR: /app/data/db
      UI_PORT: "8091"
    volumes:
      - "/var/apps/romusic/shares/romusic/data/db:/app/data/db"
      - "${{MV_DOWNLOAD_DIR:-/var/apps/romusic/shares/romusic/data/downloads}}:/app/data/downloads"
      - "/var/apps/romusic/shares/romusic/data/sources:/app/data/sources"
      - "${{MV_PREVIEW_DIR:-/var/apps/romusic/shares/romusic/data/preview}}:/app/data/preview"
"""
put("app/docker/docker-compose.yaml", compose)

for fn in ["server.js", "index.html", "app.js", "manifest.webmanifest", "sw.js",
           "logo-new.png", "author-avatar.png", "icon-192-v2.png", "icon-512-v2.png", "icon-192.png", "icon-512.png"]:
    p = os.path.join(UIROOT, fn)
    if os.path.isfile(p):
        put("app/docker/src/" + fn, open(p, "rb").read(), binary=True)

dist_dir = os.path.join(SERVER, "dist")
cnt = 0
for root, _, files in os.walk(dist_dir):
    for fn in files:
        rel = os.path.relpath(os.path.join(root, fn), dist_dir).replace("\\", "/")
        put("app/docker/server-dist/" + rel, open(os.path.join(root, fn), "rb").read(), binary=True)
        cnt += 1
put("app/docker/config.yaml", open(os.path.join(os.path.dirname(SERVER), "config.yaml"), "rb").read().decode("utf-8"))

# ui/config 与图标在旧包的 app.tgz 里（不在 fpk 外层）
import io
with tarfile.open(SHELL_FPK, "r:gz") as t:
    inner = tarfile.open(fileobj=io.BytesIO(t.extractfile("app.tgz").read()), mode="r:gz")
    inner_members = {m.name: inner.extractfile(m).read() for m in inner.getmembers() if m.isfile()}
if "ui/config" in inner_members:
    put("app/ui/config", inner_members["ui/config"].decode("utf-8"))
os.makedirs(os.path.join(SRC, "app", "ui", "images"), exist_ok=True)
for key, out in [("ui/images/icon_256.png", "icon_256.png"), ("ui/images/icon_64.png", "icon_64.png")]:
    if key in inner_members:
        with open(os.path.join(SRC, "app", "ui", "images", out), "wb") as f:
            f.write(inner_members[key])

# ---- 内置基础镜像 tar.gz（自包含核心，约102MB）----
if not os.path.isfile(BASE_IMAGE_GZ):
    raise SystemExit("!! 找不到内置基础镜像: " + BASE_IMAGE_GZ)
with open(BASE_IMAGE_GZ, "rb") as f:
    put("app/docker/ro-base.tar.gz", f.read(), binary=True)
print("内置基础镜像已加入:", os.path.getsize(BASE_IMAGE_GZ), "bytes")

print("源码就绪，后端 dist 文件数:", cnt)

# ---------- 3. 直接 fnpack 打包 ----------
for old in os.listdir(SRC):
    if old.endswith(".fpk"):
        os.remove(os.path.join(SRC, old))
proc = subprocess.run([FNPACK, "build"], cwd=SRC, capture_output=True, text=True)
print("fnpack stdout:", proc.stdout[-1500:])
print("fnpack stderr:", proc.stderr[-800:])
print("returncode:", proc.returncode)

built = [os.path.join(SRC, f) for f in os.listdir(SRC) if f.endswith(".fpk")]
if not built:
    # 可能落在父子目录
    built = [os.path.join(BASE, f) for f in os.listdir(BASE) if f.endswith(".fpk")]
if built:
    dst = os.path.join(UIROOT, "dist", "romusic_full.fpk")
    shutil.copy2(built[0], dst)
    print("一体化产物:", dst, os.path.getsize(dst), "bytes")
else:
    print("!! 未找到产物")
