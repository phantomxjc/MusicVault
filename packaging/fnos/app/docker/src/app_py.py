#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""音藏 MusicVault - 静态服务 + API 反代（只用 Python 标准库）"""
import os
import mimetypes
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.request import Request as URequest, urlopen
from urllib.error import URLError

PORT = int(os.environ.get("UI_PORT", "8091"))
ROOT = os.path.dirname(os.path.abspath(__file__))
API_TARGET = os.environ.get("API_TARGET", "http://100.66.1.3:23330").rstrip("/")

MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".jpg": "image/jpeg",
}


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        pass

    def _send(self, code, body, ctype="text/plain; charset=utf-8", extra=None):
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def _proxy(self):
        target = API_TARGET + self.path
        length = int(self.headers.get("Content-Length", "0") or "0")
        payload = self.rfile.read(length) if length else None
        headers = {}
        for k, v in self.headers.items():
            if k.lower() in ("host", "content-length", "connection"):
                continue
            headers[k] = v
        try:
            req = URequest(target, data=payload, headers=headers, method=self.command)
            with urlopen(req, timeout=30) as resp:
                body = resp.read()
                ctype = resp.headers.get("Content-Type", "application/json; charset=utf-8")
                self._send(resp.status, body, ctype)
        except URLError as e:
            self._send(502, "upstream error: %s" % e)

    def do_GET(self):
        self._route()

    def do_POST(self):
        self._route()

    def do_PUT(self):
        self._route()

    def do_DELETE(self):
        self._route()

    def _route(self):
        path = self.path.split("?", 1)[0]
        if path.startswith("/api/"):
            return self._proxy()
        if path == "/healthz":
            return self._send(200, "ok")
        from urllib.parse import unquote
        rel = unquote(path)
        if rel in ("/", "/index.html"):
            rel = "/index.html"
        file = os.path.abspath(os.path.join(ROOT, "." + rel))
        if not file.startswith(ROOT):
            return self._send(403, "forbidden")
        if not os.path.isfile(file):
            return self._send(404, "not found")
        try:
            with open(file, "rb") as f:
                data = f.read()
        except OSError:
            return self._send(404, "not found")
        ctype = MIME.get(os.path.splitext(file)[1].lower(), "application/octet-stream")
        self._send(200, data, ctype)


if __name__ == "__main__":
    srv = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    print("MusicVault UI listening on 0.0.0.0:%d -> %s" % (PORT, API_TARGET), flush=True)
    srv.serve_forever()
