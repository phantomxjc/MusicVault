/* 音藏 MusicVault - 静态服务 + API 反代（仅用 Node 内置模块） */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = parseInt(process.env.UI_PORT || '8091', 10);
const ROOT = __dirname;
const API_TARGET = process.env.API_TARGET || 'http://100.66.1.3:23330';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.jpg': 'image/jpeg'
};

http.createServer(function (req, res) {
  let url;
  try { url = new URL(req.url, 'http://x'); } catch (e) { res.writeHead(400); return res.end(); }

  if (url.pathname.indexOf('/api/') === 0) {
    let target;
    try { target = new URL(url.pathname + url.search, API_TARGET); } catch (e) { res.writeHead(502); return res.end('bad target'); }
    const opts = {
      hostname: target.hostname, port: target.port || 80, path: target.pathname + target.search,
      method: req.method, headers: Object.assign({}, req.headers, { host: target.host })
    };
    const p = http.request(opts, function (pr) {
      res.writeHead(pr.statusCode || 502, pr.headers);
      pr.pipe(res);
    });
    p.on('error', function (e) { if (!res.headersSent) res.writeHead(502); res.end('upstream error: ' + e.message); });
    req.pipe(p);
    return;
  }

  if (url.pathname === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }

  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch (e) { rel = url.pathname; }
  if (rel === '/' || rel === '/index.html') rel = '/index.html';
  const file = path.resolve(ROOT, '.' + rel);
  if (file.indexOf(ROOT) !== 0) { res.writeHead(403); return res.end('forbidden'); }
  fs.readFile(file, function (err, data) {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}).listen(PORT, '0.0.0.0', function () {
  console.log('MusicVault UI listening on 0.0.0.0:' + PORT + ' -> ' + API_TARGET);
});
