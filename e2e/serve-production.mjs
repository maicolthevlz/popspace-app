/** Disposable preview of the production build with the same-origin API proxy. */
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root = resolve('dist/frontend/browser');
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
};
const server = http.createServer(async (req, res) => {
  if (req.url.startsWith('/api/')) {
    const upstream = http.request(
      {
        hostname: '127.0.0.1',
        port: 8000,
        path: req.url,
        method: req.method,
        headers: req.headers,
      },
      (reply) => {
        res.writeHead(reply.statusCode, reply.headers);
        reply.pipe(res);
      },
    );
    upstream.on('error', () => {
      res.writeHead(502);
      res.end();
    });
    req.pipe(upstream);
    return;
  }
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    let file = resolve(root, '.' + pathname);
    if (file !== root && !file.startsWith(root + sep)) {
      res.writeHead(403);
      res.end();
      return;
    }
    if (
      !(await stat(file)
        .then((s) => s.isFile())
        .catch(() => false))
    )
      file = resolve(root, 'index.html');
    const bytes = await readFile(file);
    res.writeHead(200, {
      'Content-Type': mime[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(bytes);
  } catch {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});
server.on('upgrade', (req, socket, head) => {
  if (!req.url.startsWith('/api/')) {
    socket.destroy();
    return;
  }
  const upstream = http.request({
    hostname: '127.0.0.1',
    port: 8000,
    path: req.url,
    headers: req.headers,
  });
  upstream.on('upgrade', (reply, peer, extra) => {
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        Object.entries(reply.headers)
          .map(([key, value]) => `${key}: ${value}\r\n`)
          .join('') +
        '\r\n',
    );
    if (extra.length) socket.write(extra);
    if (head.length) peer.write(head);
    peer.pipe(socket);
    socket.pipe(peer);
    peer.on('error', () => socket.destroy());
    socket.on('error', () => peer.destroy());
  });
  upstream.on('error', () => socket.destroy());
  upstream.end();
});
server.listen(4302, '127.0.0.1', () => console.log('Production preview: http://127.0.0.1:4302'));
