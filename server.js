'use strict';
/* 简谱指法推流服务：静态页面 + SSE 广播
 *   GET  /           控制台（输入简谱、播放、MIDI 跟随，每次翻拍 POST /api/state）
 *   GET  /score      iPad 读谱页（选曲、点/滑翻拍、指法、键盘、常亮）
 *   GET  /display    显示端（OBS 浏览器源 / 第二屏 / 手机），订阅 /events
 *   GET  /events     SSE 流
 *   POST /api/state  控制端推状态，服务端广播给所有显示端
 *   GET  /api/status 在线显示端数量
 * 运行：C:\nodejs\node.exe server.js   （环境变量 PORT 可改端口，默认 8765）
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 18800); // 8765 已被本机其他服务占着，默认用 18800
const HOST = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

let lastState = null;
const clients = new Set();

function broadcast() {
  if (!lastState) return;
  const msg = 'data: ' + JSON.stringify(lastState) + '\n\n';
  for (const res of clients) {
    try { res.write(msg); } catch (e) { /* 连接已断，由 close 事件清理 */ }
  }
}

const server = http.createServer((req, res) => {
  let u;
  try { u = new URL(req.url, 'http://localhost'); } catch (e) { res.writeHead(400); res.end(); return; }

  if (req.method === 'GET' && u.pathname === '/events') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(': connected\n\n');
    if (lastState) res.write('data: ' + JSON.stringify(lastState) + '\n\n');
    clients.add(res);
    req.on('close', () => { clients.delete(res); });
    return;
  }

  if (req.method === 'POST' && u.pathname === '/api/state') {
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 2e6) { req.destroy(); } });
    req.on('end', () => {
      try { lastState = JSON.parse(body); } catch (e) { res.writeHead(400, { 'Content-Type': 'text/plain' }); res.end('bad json'); return; }
      broadcast();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, clients: clients.size }));
    });
    return;
  }

  if (req.method === 'GET' && u.pathname === '/favicon.ico') {
    res.writeHead(204); res.end(); return;
  }

  if (req.method === 'GET' && u.pathname === '/api/status') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, clients: clients.size, hasState: !!lastState }));
    return;
  }

  if (req.method === 'GET') {
    let p = u.pathname === '/' ? '/index.html'
      : (u.pathname === '/score' || u.pathname === '/score/') ? '/score.html'
      : (u.pathname === '/display' || u.pathname === '/display/') ? '/display.html'
      : u.pathname;
    let rel;
    try { rel = decodeURIComponent(p); } catch (e) { res.writeHead(400); res.end(); return; }
    const file = path.normalize(path.join(ROOT, rel));
    if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403); res.end('forbidden'); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(data);
    });
    return;
  }

  res.writeHead(405); res.end();
});

// SSE 心跳，防止代理/浏览器超时断开
setInterval(() => {
  for (const res of clients) { try { res.write(': ping\n\n'); } catch (e) {} }
}, 15000).unref();

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error('PORT ' + PORT + ' 被占用，换端口：set PORT=8766 && node server.js');
    process.exit(1);
  }
  throw err;
});

server.listen(PORT, HOST, () => {
  console.log('简谱指法 推流服务已启动');
  console.log('  控制台  http://localhost:' + PORT + '/');
  console.log('  显示端  http://localhost:' + PORT + '/display');
  const ifs = os.networkInterfaces();
  for (const name of Object.keys(ifs)) {
    for (const a of ifs[name] || []) {
      if (a.family === 'IPv4' && !a.internal) {
        console.log('  局域网  http://' + a.address + ':' + PORT + '/display   (' + name + ')');
      }
    }
  }
});
