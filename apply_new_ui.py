#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 ro 项目的 web/ 前端换成新版 Ro 音乐 UI。后端不动。"""
import os, shutil

RO = os.path.dirname(os.path.abspath(__file__))
UI = r"H:\workbuddy_workspace\2026-11-20-09-59-35\ro-music-ui"
WEB = os.path.join(RO, "web")
BACKUP = os.path.join(RO, "web.orig")

# 1) 备份原生 web
if not os.path.exists(BACKUP):
    shutil.copytree(WEB, BACKUP)
    print("原生 web 已备份 ->", BACKUP)

# 2) 清空 web，重建
shutil.rmtree(WEB)
os.makedirs(WEB)

# 3) 拷入新 UI 文件
main_html = open(os.path.join(UI, "ro-music.html"), "rb").read()
for fn in ["app.js", "manifest.webmanifest", "sw.js", "icon-192.png", "icon-512.png"]:
    shutil.copy2(os.path.join(UI, fn), os.path.join(WEB, fn))

# 首页：新 UI 作为 index.html（后端默认入口）
open(os.path.join(WEB, "index.html"), "wb").write(main_html)
# 同时保留 ro-music.html（PWA start_url 及兼容旧链接）
open(os.path.join(WEB, "ro-music.html"), "wb").write(main_html)

# 4) manifest start_url 改为根目录 /
mf = open(os.path.join(UI, "manifest.webmanifest"), encoding="utf-8").read()
mf = mf.replace('"start_url": "./ro-music.html"', '"start_url": "/"')
open(os.path.join(WEB, "manifest.webmanifest"), "w", encoding="utf-8", newline="\n").write(mf)

# 5) 保留登录闭环：从备份拷 login.html/login.js，并美化登录页样式
for fn in ["login.html", "login.js"]:
    shutil.copy2(os.path.join(BACKUP, fn), os.path.join(WEB, fn))

# 登录页内联同风格样式（不依赖原生 style.css）
login = open(os.path.join(WEB, "login.html"), encoding="utf-8").read()
login = login.replace('<title>登录 · Ro 音乐下载</title>', '<title>登录 · Ro 音乐</title>')
login = login.replace('<link rel="stylesheet" href="/style.css" />', '''<link rel="manifest" href="/manifest.webmanifest" />
    <style>
      *{box-sizing:border-box;margin:0;padding:0}
      body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(160deg,#f4f7fb 0%,#eef3fb 50%,#eef0f8 100%);color:#1e293b}
      .login-card{width:min(92vw,380px);background:#fff;border:1px solid #e8edf5;border-radius:20px;padding:38px 32px;box-shadow:0 18px 50px rgba(37,99,235,.12);display:flex;flex-direction:column;gap:16px}
      .login-card h1{font-size:22px;font-weight:800;letter-spacing:.5px;text-align:center;background:linear-gradient(90deg,#2563eb,#0891b2);-webkit-background-clip:text;background-clip:text;color:#2563eb}
      .login-sub{text-align:center;color:#64748b;font-size:13px;margin-top:-8px}
      .login-card input{height:46px;border:1px solid #dbe3ef;border-radius:12px;padding:0 14px;font-size:15px;outline:none;transition:.2s}
      .login-card input:focus{border-color:#2563eb;box-shadow:0 0 0 3px rgba(37,99,235,.12)}
      .login-card button{height:46px;border:0;border-radius:12px;background:linear-gradient(90deg,#2563eb,#0891b2);color:#fff;font-size:15px;font-weight:700;cursor:pointer;transition:.2s}
      .login-card button:hover{filter:brightness(1.06)} .login-card button:disabled{opacity:.5;cursor:not-allowed}
      .login-hint,.login-err{font-size:13px;line-height:1.6;padding:10px 12px;border-radius:10px}
      .login-hint{background:#eff6ff;color:#1d4ed8} .login-err{background:#fef2f2;color:#dc2626}
    </style>''')
login = login.replace('<h1>Ro 音乐下载</h1>', '<h1>Ro 音乐</h1>')
open(os.path.join(WEB, "login.html"), "w", encoding="utf-8", newline="\n").write(login)

# 6) 图标副本（style 里可能引用 /icon_*.png）
for a, b in [("icon-512.png", "icon_256.png"), ("icon-192.png", "icon_64.png")]:
    shutil.copy2(os.path.join(UI, a), os.path.join(WEB, b))

print("=== 改造后的 web/ ===")
for root, dirs, files in os.walk(WEB):
    for f in files:
        p = os.path.join(root, f)
        print("  ", os.path.relpath(p, WEB), os.path.getsize(p))
