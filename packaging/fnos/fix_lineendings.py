#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
把 romusic.fpk 里所有文本文件的 CRLF 统一成 LF。
不改动任何逻辑/字段/端口/版本号；二进制（图片、tar.gz）原样保留。
重算 app.tgz 的 md5 并同步更新 manifest 的 checksum，然后重新打包。
"""
import gzip
import hashlib
import io
import os
import shutil
import tarfile

SRC = r"H:\workbuddy_workspace\2026-11-20-09-59-35\ro-music-ui\dist\romusic.fpk"
OUT = SRC  # 覆盖原包；先写临时文件再替换

TMP = SRC + ".tmp"

# 视为文本、需要做 CRLF->LF 的扩展名/文件名
TEXT_NAMES = {"manifest", "cmd", "wizard/install", "config/privilege", "config/resource",
              "docker/src/Dockerfile", "docker/src/.dockerignore", "ui/config", "AUTHOR.txt"}
TEXT_EXTS = (".sh", ".py", ".js", ".html", ".css", ".json", ".webmanifest",
             ".yaml", ".yml", ".txt", ".md", ".conf", ".env", ".xml")


def is_text(name):
    base = name.rstrip("/")
    if base in TEXT_NAMES or any(base.endswith(e) for e in TEXT_EXTS):
        return True
    # cmd/ 与 wizard/ 与 config/ 下的无扩展名文件也当文本
    if base.startswith(("cmd/", "wizard/", "config/")) and "." not in os.path.basename(base):
        return True
    return False


def to_lf(data):
    return data.replace(b"\r\n", b"\n")


def rebuild_app_tgz(app_bytes):
    """解包 app.tgz -> 文本转 LF -> 重打包（保持成员顺序与路径）"""
    tf = tarfile.open(fileobj=io.BytesIO(app_bytes), mode="r:*")
    members = tf.getmembers()
    out = io.BytesIO()
    seen = set()
    with tarfile.open(fileobj=out, mode="w:gz", compresslevel=9) as ntf:
        for m in members:
            if m.name in seen:
                continue  # 跳过重复条目
            seen.add(m.name)
            data = tf.extractfile(m).read() if m.isfile() else b""
            if is_text(m.name):
                data = to_lf(data)
            nm = tarfile.TarInfo(name=m.name)
            nm.size = len(data)
            nm.mtime = m.mtime
            nm.mode = m.mode
            nm.type = m.type
            ntf.addfile(nm, io.BytesIO(data) if m.isfile() else None)
    return out.getvalue()


def main():
    # 备份原包
    bak = SRC + ".bak-crlf"
    if not os.path.exists(bak):
        shutil.copy2(SRC, bak)
        print("backup ->", bak)

    with gzip.open(SRC, "rb") as f:
        raw = f.read()
    outer = tarfile.open(fileobj=io.BytesIO(raw), mode="r:*")
    out = io.BytesIO()
    new_app_md5 = None
    seen = set()
    with tarfile.open(fileobj=out, mode="w:gz", compresslevel=9) as ntf:
        for m in outer.getmembers():
            if m.name in seen:
                continue
            seen.add(m.name)
            data = outer.extractfile(m).read() if m.isfile() else b""
            if m.name == "app.tgz":
                data = rebuild_app_tgz(data)
                new_app_md5 = hashlib.md5(data).hexdigest()
                print("new app.tgz md5 =", new_app_md5)
            elif is_text(m.name):
                data = to_lf(data)
            if m.name == "manifest":
                txt = data.decode("utf-8")
                lines = txt.splitlines()
                newlines = []
                for ln in lines:
                    if ln.strip().startswith("checksum"):
                        ln = "checksum              = " + new_app_md5
                    newlines.append(ln)
                data = ("\n".join(newlines) + "\n").encode("utf-8")
                print("manifest checksum updated")
            nm = tarfile.TarInfo(name=m.name)
            nm.size = len(data)
            nm.mtime = m.mtime
            nm.mode = m.mode
            nm.type = m.type
            ntf.addfile(nm, io.BytesIO(data) if m.isfile() else None)

    with open(TMP, "wb") as f:
        f.write(out.getvalue())
    os.replace(TMP, OUT)
    print("written:", OUT, os.path.getsize(OUT), "bytes")


if __name__ == "__main__":
    main()
